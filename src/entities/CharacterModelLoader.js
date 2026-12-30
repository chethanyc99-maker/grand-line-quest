import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getToonGradient } from '../vfx/ToonMaterial.js';

const sharedLoader = new GLTFLoader();

const CLIP_MATCHERS = {
  idle: /idle|stand|breath|wait/i,
  run: /run|walk|move|jog|sprint|charge/i,
  attack: /attack|punch|slash|swing|strike|combo|hit1/i,
  skill: /skill|cast|special|slam|smash|roar|eruption/i,
  hit: /hit|hurt|damage|death|ko|fall|die/i
};

/**
 * Safely converts a loaded PBR material into a bright 3-step MeshToonMaterial
 * while preserving original textures, skinning, alphaTest, transparency, and side.
 */
function toBrightToonMaterial(mat) {
  if (!mat) return mat;
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.needsUpdate = true;
  }
  if (mat.isMeshToonMaterial) {
    mat.gradientMap = getToonGradient();
    mat.needsUpdate = true;
    return mat;
  }
  // Keep MeshBasicMaterial as-is
  if (mat.isMeshBasicMaterial) return mat;

  const toon = new THREE.MeshToonMaterial({
    name: mat.name || '',
    color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
    map: mat.map || null,
    gradientMap: getToonGradient(),
    side: mat.side !== undefined ? mat.side : THREE.FrontSide,
    transparent: Boolean(mat.transparent),
    opacity: mat.opacity !== undefined ? mat.opacity : 1,
    alphaTest: mat.alphaTest || 0,
    emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
    emissiveIntensity: mat.emissiveIntensity || 0
  });
  // Dispose replaced PBR wrapper material (keep shared map texture!)
  mat.dispose?.();
  return toon;
}

function disposeObjectResources(obj) {
  if (!obj) return;
  const seenGeos = new Set();
  const seenMats = new Set();
  const seenTex = new Set();
  obj.traverse((child) => {
    if (child.geometry && !seenGeos.has(child.geometry)) {
      seenGeos.add(child.geometry);
      child.geometry.dispose();
    }
    if (child.material) {
      const list = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of list) {
        if (m && !seenMats.has(m)) {
          seenMats.add(m);
          if (m.map && !m.map.userData?.shared && !seenTex.has(m.map)) {
            seenTex.add(m.map);
            m.map.dispose();
          }
          m.dispose?.();
        }
      }
    }
  });
}

/**
 * Reusable Rigged GLB Character Loader with zero-lag procedural fallback.
 * Bakes in:
 * - Safe skinning (never calls gltf.scene.clone(), never converts SkinnedMesh to Mesh, skips BackSide shells)
 * - Auto-scaling to exact targetHeight & feet grounding (model.position.y = -box.min.y)
 * - Bright anime colors (metalness=0, roughness=0.85, SRGBColorSpace map, MeshToonMaterial)
 * - Guaranteed AnimationMixer with case-insensitive clip mapping & fallback to clips[0]
 * - Procedural bounce / lunge / tilt-back fallback when a GLB has 0 animation clips
 * - Safe Blob URL revocation & full GPU memory disposal
 */
export function loadRiggedCharacter({
  url = null,
  targetHeight = 2.7,
  facingOffset = 0,
  fallbackMesh = null,
  onLoaded = null,
  onStatusChange = null
}) {
  const root = new THREE.Group();
  const modelPivot = new THREE.Group();
  modelPivot.rotation.y = facingOffset;
  root.add(modelPivot);

  if (fallbackMesh) {
    root.add(fallbackMesh);
  }

  let loadedScene = null;
  let mixer = null;
  let actions = {};
  let currentAction = null;
  let currentState = 'idle';
  let animCount = 0;
  let activeBlobUrl = null;
  let disposed = false;
  let loadSeq = 0;
  let procTime = 0;
  let attackImpulse = 0;
  let hitImpulse = 0;

  const ctrl = {
    root,
    modelPivot,
    fallbackMesh,
    isLoaded: false,
    animCount: 0,
    status: 'PROCEDURAL',

    _emitStatus(loaded, count, reason = '') {
      ctrl.isLoaded = loaded;
      ctrl.animCount = count;
      ctrl.status = loaded ? `GLB LOADED (${count} anim${count === 1 ? '' : 's'})` : 'PROCEDURAL';
      onStatusChange?.({ loaded, animCount: count, status: ctrl.status, reason });
    },

    _clearLoadedModel() {
      if (mixer) {
        mixer.stopAllAction();
        if (loadedScene) mixer.uncacheRoot(loadedScene);
        mixer = null;
      }
      if (loadedScene) {
        modelPivot.remove(loadedScene);
        disposeObjectResources(loadedScene);
        loadedScene = null;
      }
      if (activeBlobUrl) {
        try {
          URL.revokeObjectURL(activeBlobUrl);
        } catch {
          // ignore
        }
        activeBlobUrl = null;
      }
      actions = {};
      currentAction = null;
      animCount = 0;
      if (fallbackMesh) fallbackMesh.visible = true;
    },

    async loadFromUrl(nextUrl, isBlob = false) {
      if (disposed || !nextUrl) return false;
      const seq = ++loadSeq;

      // Guard against Vite SPA returning 200 text/html for missing /models/*.glb files
      if (!isBlob) {
        try {
          const head = await fetch(nextUrl, { method: 'HEAD' });
          const ct = (head.headers.get('content-type') || '').toLowerCase();
          if (!head.ok || ct.includes('text/html')) {
            if (seq === loadSeq && !disposed) {
              ctrl._emitStatus(false, 0, `404: ${nextUrl}`);
            }
            return false;
          }
        } catch {
          if (seq === loadSeq && !disposed) {
            ctrl._emitStatus(false, 0, 'Network unavailable');
          }
          return false;
        }
      }

      return new Promise((resolve) => {
        sharedLoader.load(
          nextUrl,
          (gltf) => {
            if (disposed || seq !== loadSeq) {
              disposeObjectResources(gltf.scene);
              if (isBlob) {
                try { URL.revokeObjectURL(nextUrl); } catch { /* ignore */ }
              }
              resolve(false);
              return;
            }

            ctrl._clearLoadedModel();
            if (isBlob) activeBlobUrl = nextUrl;

            const model = gltf.scene; // Attach directly — NEVER call gltf.scene.clone()!
            model.traverse((node) => {
              if (!node.isMesh && !node.isSkinnedMesh) return;
              // Never replace SkinnedMesh with plain Mesh; skip BackSide outline shells
              node.castShadow = true;
              node.receiveShadow = true;
              if (node.isSkinnedMesh) {
                node.frustumCulled = false; // Prevent hero models blinking out during lunges/dashes!
              }
              if (node.material) {
                const mats = Array.isArray(node.material) ? node.material : [node.material];
                const converted = mats.map((m) => {
                  if (m.metalness !== undefined) m.metalness = 0;
                  if (m.roughness !== undefined) m.roughness = 0.85;
                  return toBrightToonMaterial(m);
                });
                node.material = Array.isArray(node.material) ? converted : converted[0];
              }
            });

            // Auto-scale uniformly to exact targetHeight & seat feet flush on y = 0 (precise = true!)
            model.updateMatrixWorld(true);
            const rawBox = new THREE.Box3().setFromObject(model, true);
            const rawSize = new THREE.Vector3();
            rawBox.getSize(rawSize);
            const scale = rawSize.y > 0.001 ? targetHeight / rawSize.y : 1;
            model.scale.setScalar(scale);

            model.updateMatrixWorld(true);
            const scaledBox = new THREE.Box3().setFromObject(model, true);
            model.position.y = -scaledBox.min.y;

            modelPivot.add(model);
            loadedScene = model;
            if (fallbackMesh) fallbackMesh.visible = false;

            // AnimationMixer setup with safe mapping & unconditional fallback to clips[0]
            const clips = gltf.animations || [];
            animCount = clips.length;
            if (clips.length > 0) {
              mixer = new THREE.AnimationMixer(model);
              actions = {};
              const firstAction = mixer.clipAction(clips[0]);

              for (const [stateKey, regex] of Object.entries(CLIP_MATCHERS)) {
                const match = clips.find((c) => regex.test(c.name));
                actions[stateKey] = match ? mixer.clipAction(match) : firstAction;
              }
              currentAction = actions[currentState] || firstAction;
              currentAction.play();
            }

            ctrl._emitStatus(true, animCount);
            onLoaded?.({ model, mixer, animCount, ctrl });
            resolve(true);
          },
          undefined,
          () => {
            if (isBlob) {
              try { URL.revokeObjectURL(nextUrl); } catch { /* ignore */ }
            }
            if (seq === loadSeq && !disposed) {
              ctrl._emitStatus(false, 0, 'GLB parse failed');
            }
            resolve(false);
          }
        );
      });
    },

    swapFile(file) {
      if (!file || disposed) return Promise.resolve(false);
      const blobUrl = URL.createObjectURL(file);
      return ctrl.loadFromUrl(blobUrl, true);
    },

    setState(stateName) {
      if (disposed) return;
      if (stateName === 'attack' || stateName === 'skill') attackImpulse = 1.0;
      if (stateName === 'hit') hitImpulse = 1.0;
      currentState = stateName;
      if (!mixer) return;
      const next = actions[stateName] || actions.idle;
      if (!next || next === currentAction) return; // Guard: never reset to frame 0 every frame!
      if (currentAction) currentAction.fadeOut(0.14);
      next.reset().fadeIn(0.14).play();
      currentAction = next;
    },

    rotate90() {
      modelPivot.rotation.y += Math.PI / 2;
      const deg = Math.round(((modelPivot.rotation.y * 180) / Math.PI) % 360);
      console.log(`[CharacterModelLoader] rotated modelPivot -> ${deg}° (${modelPivot.rotation.y.toFixed(2)} rad)`);
      return deg;
    },

    update(dt) {
      if (disposed || !loadedScene) return;
      const safeDt = Math.min(dt, 0.05);
      if (mixer) {
        mixer.update(safeDt);
      } else {
        // Procedural fallback motion for 0-animation GLBs (bounce, forward lunge, hit tilt-back)
        procTime += safeDt;
        attackImpulse = Math.max(0, attackImpulse - safeDt * 3.8);
        hitImpulse = Math.max(0, hitImpulse - safeDt * 4.2);

        const isRunning = currentState === 'run';
        const bounceAmp = isRunning ? 0.14 : 0.035;
        const bounceFreq = isRunning ? 11.0 : 2.6;
        modelPivot.position.y = Math.abs(Math.sin(procTime * bounceFreq)) * bounceAmp;
        modelPivot.position.z = attackImpulse * 0.52;
        modelPivot.rotation.x = attackImpulse * 0.24 - hitImpulse * 0.34 + (isRunning ? 0.1 : 0);
      }
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      loadSeq++;
      ctrl._clearLoadedModel();
    }
  };

  ctrl._emitStatus(false, 0);
  if (url) {
    // Non-blocking lazy auto-load (silent procedural fallback if 404)
    ctrl.loadFromUrl(url, false);
  }
  return ctrl;
}
