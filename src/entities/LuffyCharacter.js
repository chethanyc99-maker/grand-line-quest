import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';

const DEFAULT_MODEL_URL = '/models/luffy_gear5.glb';
const DEFAULT_MODEL_NAME = 'luffy_gear5.glb';

/**
 * Builds a closed organic tapered tube along a CatmullRomCurve3.
 */
function createTaperedTubeGeometry(curve, tubularSegments = 36, radialSegments = 12, radiusFn = () => 0.08, scaleZ = 1.0) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.002, radiusFn(t));

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);
      positions.push(
        p.x + r * (cos * N.x + sin * B.x * scaleZ),
        p.y + r * (cos * N.y + sin * B.y * scaleZ),
        p.z + r * (cos * N.z + sin * B.z * scaleZ)
      );
      uvs.push(t, v);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Single Authoritative Player Character Module (only file rendering Luffy!)
 * Primary Mode: Loads /models/luffy_gear5.glb (or user-uploaded .glb/.gltf via URL.createObjectURL)
 *   - Auto-scales total height to exact 1.8 world units via THREE.Box3
 *   - Grounds feet flush at y = 0 (model.position.y = -scaledBox.min.y)
 *   - Preserves original model materials & textures (no white toon override or BackSide shell)
 *   - Logs all embedded gltf.animations clip names & plays first Idle/Run clip via AnimationMixer
 * Status Badge: Updates #hud-model-badge green on load or red with exact failure reason.
 */
export class LuffyCharacter {
  constructor() {
    this.group = new THREE.Group();
    this.animTime = 0;
    this.state = 'idle';
    this.prevState = 'idle';
    this.prevGroupYaw = 0;
    this.currentBankZ = 0;
    this.lungeZ = 0;
    this.squashImpulse = 0;
    this.mode = 'FALLBACK';
    this.modelStatusLabel = 'Loading luffy_gear5.glb...';
    this.hatOnHead = false;
    this.hakiActive = false;

    this.mixer = null;
    this.gltfRoot = null;
    this.gltfAnimCount = 0;
    this.defaultClipAction = null;
    this.heartbeatTimer = 0;
    this.heartbeatCount = 0;
    this.autoRig = null; // { bones, lateralAxis } for unrigged static GLB figurines
    this.actions = {};
    this.currentAction = null;

    // Facing-offset wrapper -> Procedural motion wrapper -> gltf.scene
    this.modelPivot = new THREE.Group();
    // Apply Ry (-PI/2 facing alignment) BEFORE parent-space Rz (left/right turn banking)
    this.modelPivot.rotation.order = 'ZYX';
    this.modelMotionPivot = new THREE.Group();
    this.modelPivot.add(this.modelMotionPivot);
    this.group.add(this.modelPivot);

    this.fallbackGroup = new THREE.Group();
    this.group.add(this.fallbackGroup);

    this.elBadge = document.getElementById('hud-model-badge');
    this.elBanner = document.getElementById('active-build-banner');
    this.elSettingsStatus = document.getElementById('model-status-text');

    this._createMaterials();
    this._buildGear5Fallback();
    this._bindHudUploader();
    this._loadDefaultGlb();
  }

  _setStatus(loaded, text, bannerText = null, isLoading = false) {
    this.modelStatusLabel = text;
    if (this.elBadge) {
      this.elBadge.textContent = text;
      this.elBadge.classList.toggle('badge-loaded', loaded);
      this.elBadge.classList.toggle('badge-fallback', !loaded);
    }
    if (this.elBanner) {
      this.elBanner.textContent = bannerText || text;
      this.elBanner.classList.toggle('build-loaded', loaded);
      this.elBanner.classList.toggle('build-loading', isLoading);
      this.elBanner.classList.toggle('build-fallback', !loaded && !isLoading);
    }
    if (this.elSettingsStatus) {
      this.elSettingsStatus.textContent = text;
    }
  }

  _bindHudUploader() {
    const hudInput = document.getElementById('hud-glb-input');
    if (hudInput) {
      hudInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        this.loadCustomGlbFile(file).catch((err) => {
          const reason = err?.message || String(err);
          this._setStatus(false, `USING FALLBACK MESH (Reason: ${reason})`);
        });
        hudInput.value = '';
      });
    }
  }

  _loadDefaultGlb() {
    this._setStatus(
      false,
      `USING FALLBACK MESH (Reason: Loading ${DEFAULT_MODEL_NAME}...)`,
      `ACTIVE BUILD • LOADING ${DEFAULT_MODEL_NAME}...`,
      true
    );
    const loader = new GLTFLoader();
    loader.load(
      DEFAULT_MODEL_URL,
      (gltf) => {
        console.log("ACTIVE MODEL ANIMS:", gltf.animations.map((a) => a.name));
        this._installGltf(gltf, DEFAULT_MODEL_NAME);
      },
      undefined,
      (err) => {
        const reason = err?.message || `Failed to load ${DEFAULT_MODEL_URL}`;
        console.warn(`[LuffyCharacter] Fallback active — ${reason}`);
        this._setStatus(
          false,
          `USING FALLBACK MESH (Reason: ${reason})`,
          `ACTIVE BUILD • FALLBACK MESH (${reason})`,
          false
        );
      }
    );
  }

  loadCustomGlbFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => {
          console.log("ACTIVE MODEL ANIMS:", gltf.animations.map((a) => a.name));
          this._installGltf(gltf, file.name);
          URL.revokeObjectURL(url);
          resolve(this.modelStatusLabel);
        },
        undefined,
        (err) => {
          URL.revokeObjectURL(url);
          const reason = err?.message || `Could not parse ${file.name}`;
          console.error(`[LuffyCharacter] Custom GLB load error:`, err);
          this._setStatus(false, `USING FALLBACK MESH (Reason: ${reason})`);
          reject(err);
        }
      );
    });
  }

  rotateModelPivot90() {
    this.modelPivot.rotation.y = (this.modelPivot.rotation.y + Math.PI / 2) % (Math.PI * 2);
    const deg = Math.round(THREE.MathUtils.radToDeg(this.modelPivot.rotation.y));
    console.log(
      `[LuffyCharacter] modelPivot.rotation.y = ${this.modelPivot.rotation.y.toFixed(4)} rad (${deg} deg)`
    );
    return deg;
  }

  /**
   * Runtime Auto-Rigger for unrigged static figurines (e.g. Tripo3D single-mesh GLBs).
   * Detects lateral axis automatically (X vs Z), builds a 6-bone THREE.Skeleton
   * (hips, torso, leftArm, rightArm, leftLeg, rightLeg), computes smooth vertex weights,
   * and returns a genuine THREE.SkinnedMesh preserving original UVs & bright toon textures!
   */
  _autoRigStaticMesh(mesh) {
    const geo = mesh.geometry;
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bb.getSize(size);
    bb.getCenter(center);

    // Detect true left-right shoulder/leg axis (luffy_gear5.glb is wider along Z: 0.465 > 0.284!)
    const latIsZ = size.z > size.x;
    const latSpan = latIsZ ? size.z : size.x;
    const latCenter = latIsZ ? center.z : center.x;
    const fwdSpan = latIsZ ? size.x : size.z;
    const fwdCenter = latIsZ ? center.x : center.z;
    const h = Math.max(0.001, size.y);

    // Bone local coordinates in mesh space (calibrated directly to measured silhouette slices!)
    const makeVec = (lat, y, fwd = 0) =>
      latIsZ ? new THREE.Vector3(fwd, y, lat) : new THREE.Vector3(lat, y, fwd);

    const hipsY = bb.min.y + h * 0.40;
    const shoulderY = bb.min.y + h * 0.64;
    const legOff = latSpan * 0.19;   // ~0.088 on luffy_gear5.glb
    const armOff = latSpan * 0.18;   // ~0.083 on luffy_gear5.glb (exact arm center!)

    const hipsBone = new THREE.Bone();
    hipsBone.position.copy(makeVec(latCenter, hipsY, 0));

    const torsoBone = new THREE.Bone();
    torsoBone.position.set(0, h * 0.04, 0);
    hipsBone.add(torsoBone);

    const leftArmBone = new THREE.Bone();
    leftArmBone.position.copy(makeVec(-armOff, shoulderY - (hipsY + h * 0.04), fwdSpan * 0.05));
    torsoBone.add(leftArmBone);

    const rightArmBone = new THREE.Bone();
    rightArmBone.position.copy(makeVec(armOff, shoulderY - (hipsY + h * 0.04), fwdSpan * 0.05));
    torsoBone.add(rightArmBone);

    const leftLegBone = new THREE.Bone();
    leftLegBone.position.copy(makeVec(-legOff, -h * 0.02, 0));
    hipsBone.add(leftLegBone);

    const rightLegBone = new THREE.Bone();
    rightLegBone.position.copy(makeVec(legOff, -h * 0.02, 0));
    hipsBone.add(rightLegBone);

    const bones = [hipsBone, torsoBone, leftArmBone, rightArmBone, leftLegBone, rightLegBone];
    const skeleton = new THREE.Skeleton(bones);

    // Smooth vertex weights (0:hips, 1:torso, 2:leftArm, 3:rightArm, 4:leftLeg, 5:rightLeg)
    const pos = geo.attributes.position;
    const vCount = pos.count;
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);

    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let i = 0; i < vCount; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ny = (vy - bb.min.y) / h;
      const lat = (latIsZ ? vz : vx) - latCenter;
      const fwd = (latIsZ ? vx : vz) - fwdCenter;
      const absLat = Math.abs(lat) / (latSpan * 0.5); // 0..1 relative to widest width (cloud scarf)
      const nFwd = fwd / (fwdSpan * 0.5);             // -1 (back) .. +1 (front hands)

      let b0 = 1, w0 = 1.0, b1 = 0, w1 = 0.0;

      if (ny < 0.42) {
        // Legs & sandals: cleanly split left (<0) vs right (>=0), blending smoothly at shorts waist
        const legBone = lat < 0 ? 4 : 5;
        const hipBlend = smoothstep(0.32, 0.42, ny);
        b0 = legBone;
        w0 = 1.0 - hipBlend;
        b1 = 0;
        w1 = hipBlend;
      } else if (ny >= 0.42 && ny <= 0.70) {
        // Arms & HANDS region: captures BOTH outer sleeves/arms (absLat > 0.16)
        // AND forward-crossed forearms/hands sitting in front of chest (nFwd > 0.36)!
        const sideMask = smoothstep(0.16, 0.30, absLat);
        const frontHandMask = smoothstep(0.34, 0.54, nFwd) * (1.0 - smoothstep(0.62, 0.70, ny));
        const vertFade = smoothstep(0.42, 0.46, ny) * (1.0 - smoothstep(0.65, 0.70, ny));
        const armWeight = Math.min(1.0, Math.max(sideMask, frontHandMask) * vertFade);

        if (armWeight > 0.01) {
          const armBone = lat < 0 ? 2 : 3;
          b0 = armBone;
          w0 = armWeight;
          b1 = 1;
          w1 = 1.0 - armWeight;
        }
      } else if (ny < 0.46) {
        b0 = 0;
        w0 = 0.75;
        b1 = 1;
        w1 = 0.25;
      }

      const base = i * 4;
      skinIndices[base] = b0;
      skinIndices[base + 1] = b1;
      skinWeights[base] = w0;
      skinWeights[base + 1] = w1;
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

    const skinned = new THREE.SkinnedMesh(geo, mesh.material);
    skinned.name = `${mesh.name}_AutoRigged`;
    skinned.position.copy(mesh.position);
    skinned.rotation.copy(mesh.rotation);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;

    skinned.add(hipsBone);
    skinned.bind(skeleton);

    this.autoRig = {
      hips: hipsBone,
      torso: torsoBone,
      leftArm: leftArmBone,
      rightArm: rightArmBone,
      leftLeg: leftLegBone,
      rightLeg: rightLegBone,
      latIsZ
    };

    console.log(
      `[LuffyCharacter] Auto-rigged static figurine (${vCount} verts, lateralAxis=${latIsZ ? 'Z' : 'X'}). Arms & legs now articulated!`
    );
    return skinned;
  }

  _installGltf(gltf, modelName) {
    this.autoRig = null;
    if (this.gltfRoot) {
      this.modelMotionPivot.remove(this.gltfRoot);
      this.gltfRoot.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose?.());
        }
      });
      this.gltfRoot = null;
    }

    this.modelPivot.rotation.y = 0;
    this.modelMotionPivot.position.set(0, 0, 0);
    this.modelMotionPivot.rotation.set(0, 0, 0);
    this.modelMotionPivot.scale.set(1, 1, 1);

    const model = gltf.scene;
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
    model.scale.setScalar(1);

    // Fix dark gray Gear 5 colors: strip metalness, ensure sRGB map, convert to bright MeshToonMaterial keeping original textures!
    const convertToBrightToon = (origMat, hasVertexColors) => {
      if (!origMat) return createToonMaterial({ color: 0xffffff, vertexColors: hasVertexColors });
      if ('metalness' in origMat) origMat.metalness = 0;
      if ('roughness' in origMat) origMat.roughness = 0.85;
      if (origMat.map) {
        origMat.map.colorSpace = THREE.SRGBColorSpace;
        origMat.map.needsUpdate = true;
      }
      const toonParams = {
        color: origMat.color ? origMat.color.clone() : new THREE.Color(0xffffff),
        map: origMat.map || null,
        vertexColors: hasVertexColors,
        transparent: Boolean(origMat.transparent),
        opacity: typeof origMat.opacity === 'number' ? origMat.opacity : 1.0,
        alphaTest: origMat.alphaTest || 0,
        side: origMat.side !== undefined ? origMat.side : THREE.FrontSide
      };
      if (origMat.emissive) {
        toonParams.emissive = origMat.emissive.clone();
        toonParams.emissiveIntensity = origMat.emissiveIntensity || 0;
      }
      return createToonMaterial(toonParams);
    };

    let skinnedCount = 0;
    model.traverse((obj) => {
      if (obj.isSkinnedMesh) skinnedCount++;
      if (obj.isMesh) {
        // Keep SkinnedMesh strictly as SkinnedMesh (never clone/convert or add BackSide hull outline!)
        obj.castShadow = true;
        obj.receiveShadow = true;
        const hasVC = Boolean(obj.geometry?.attributes?.color);
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => convertToBrightToon(m, hasVC));
        } else {
          obj.material = convertToBrightToon(obj.material, hasVC);
        }
      }
    });
    console.log(`[LuffyCharacter] Mesh audit for "${modelName}": SkinnedMeshes=${skinnedCount}`);

    // If static 0-anim figurine with no skeleton, auto-rig into a 6-bone SkinnedMesh so arms & legs move!
    const clips = gltf.animations || [];
    this.gltfAnimCount = clips.length;
    this.heartbeatTimer = 0;
    this.heartbeatCount = 0;

    if (clips.length === 0 && skinnedCount === 0) {
      const staticMeshes = [];
      model.traverse((obj) => {
        if (obj.isMesh && !obj.isSkinnedMesh) staticMeshes.push(obj);
      });
      if (staticMeshes.length === 1) {
        const orig = staticMeshes[0];
        const parent = orig.parent;
        const skinned = this._autoRigStaticMesh(orig);
        parent.remove(orig);
        parent.add(skinned);
        // Align figurine forward face straight to +Z when lateral axis is Z
        if (this.autoRig?.latIsZ) {
          this.modelPivot.rotation.y = -Math.PI / 2;
        }
      }
    }

    // Compute Box3 & auto-scale total height to exact 1.8 world units
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = size.y > 0.001 ? 1.8 / size.y : 1;
    model.scale.setScalar(scale);

    // Recompute Box3 after scaling & offset model.position.y = -scaledBox.min.y so feet touch y = 0
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y = -scaledBox.min.y;
    model.userData.baseY = model.position.y;

    this.gltfRoot = model;
    this.fallbackGroup.visible = false;
    this.modelMotionPivot.add(model);
    this.mode = 'GLTF';

    // Animation diagnostics: log all clip names & play first Idle/Run/Attack clip via AnimationMixer
    this.actions = {};
    this.currentAction = null;
    this.defaultClipAction = null;
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }

    console.log("GLB CLIPS:", clips.map((c, i) => `${i}: ${c.name}`));

    if (clips.length > 0) {
      this.mixer = new THREE.AnimationMixer(gltf.scene);
      this.defaultClipAction = this.mixer.clipAction(clips[0]);

      clips.forEach((clip) => {
        const n = clip.name.toLowerCase();
        const act = this.mixer.clipAction(clip);
        if (n.includes('idle') || n.includes('stand')) {
          this.actions.idle = this.actions.idle || act;
        }
        if (n.includes('run') || n.includes('sprint') || n.includes('walk')) {
          this.actions.sprint = this.actions.sprint || act;
          this.actions.walk = this.actions.walk || act;
        }
        if (n.includes('attack') || n.includes('punch') || n.includes('strike') || n.includes('atk')) {
          this.actions.attack1 = this.actions.attack1 || act;
          this.actions.attack2 = this.actions.attack2 || act;
          this.actions.attack3 = this.actions.attack3 || act;
          this.actions.skill1_punch = this.actions.skill1_punch || act;
          this.actions.skill2_gatling = this.actions.skill2_gatling || act;
        }
        if (n.includes('dodge') || n.includes('dash') || n.includes('roll')) {
          this.actions.dodge = this.actions.dodge || act;
        }
        if (n.includes('jump')) {
          this.actions.jump = this.actions.jump || act;
        }
      });

      // Play EXACTLY ONE initial clip (matched idle/run, or unconditionally fall back to clip 0!)
      const firstClip = this.actions.idle || this.actions.walk || this.actions.sprint || this.defaultClipAction;
      if (firstClip) {
        firstClip.setLoop(THREE.LoopRepeat, Infinity);
        firstClip.enabled = true;
        firstClip.setEffectiveWeight(1.0);
        firstClip.play();
        this.currentAction = firstClip;
      }
    }

    const modeSuffix = this.autoRig ? 'AUTO-RIGGED HANDS+ARMS+LEGS' : `${clips.length} anims`;
    this._setStatus(
      true,
      `MODEL: ${modelName} LOADED (${modeSuffix})`,
      `ACTIVE BUILD • ${modelName} • ${modeSuffix}`,
      false
    );
  }

  _createStrawTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e8bd4c';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(166, 110, 20, 0.38)' : 'rgba(255, 240, 170, 0.28)';
      ctx.fillRect(0, y, 256, 4);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _createGear5FaceTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f2bc92';
    ctx.fillRect(0, 0, 512, 512);

    const browShadow = ctx.createLinearGradient(0, 145, 0, 222);
    browShadow.addColorStop(0, 'rgba(155, 86, 52, 0.45)');
    browShadow.addColorStop(1, 'rgba(155, 86, 52, 0.0)');
    ctx.fillStyle = browShadow;
    ctx.fillRect(0, 145, 512, 80);

    const drawEye = (cx, cy, rightSide) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#181418';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 24, 19, rightSide ? -0.08 : 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe4e6';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 8, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#3b0714';
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 4, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineCap = 'round';
      ctx.strokeStyle = '#181418';
      ctx.lineWidth = 10;
      ctx.beginPath();
      if (!rightSide) {
        ctx.moveTo(cx - 24, cy - 26);
        ctx.quadraticCurveTo(cx + 2, cy - 16, cx + 22, cy - 14);
      } else {
        ctx.moveTo(cx + 24, cy - 26);
        ctx.quadraticCurveTo(cx - 2, cy - 16, cx - 22, cy - 14);
      }
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 6;
      ctx.stroke();
    };
    drawEye(218, 240, false);
    drawEye(294, 240, true);

    ctx.strokeStyle = '#2a1212';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(280, 272);
    ctx.quadraticCurveTo(300, 278, 319, 267);
    ctx.stroke();
    ctx.lineWidth = 2.6;
    [291, 307].forEach((sx) => {
      ctx.beginPath();
      ctx.moveTo(sx - 2, 264);
      ctx.lineTo(sx + 2, 280);
      ctx.stroke();
    });

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#181418';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(212, 300);
    ctx.quadraticCurveTo(256, 314, 300, 300);
    ctx.quadraticCurveTo(292, 338, 256, 340);
    ctx.quadraticCurveTo(220, 338, 212, 300);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _createTorsoScarTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f2bc92';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(130, 62, 38, 0.52)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256, 172);
    ctx.lineTo(256, 422);
    ctx.stroke();
    [274, 330, 386].forEach((ay) => {
      ctx.beginPath();
      ctx.moveTo(222, ay);
      ctx.quadraticCurveTo(256, ay + 10, 290, ay);
      ctx.stroke();
    });

    const arm = (x1, y1, x2, y2) => {
      const steps = 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#8d2125';
      ctx.lineWidth = 10;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const j = (i % 2 === 0 ? 1 : -1) * (i === 0 || i === steps ? 0 : 6);
        const px = THREE.MathUtils.lerp(x1, x2, t) + j;
        const py = THREE.MathUtils.lerp(y1, y2, t) - j * 0.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    arm(204, 146, 308, 250);
    arm(308, 146, 204, 250);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _createMaterials() {
    this.skinMat = createToonMaterial({ color: 0xf2bc92 });
    this.hairMat = createToonMaterial({ color: 0xf6f8ff });
    this.shirtMat = createToonMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide });
    this.cloudMat = createToonMaterial({ color: 0xffffff });
    this.shortsMat = createToonMaterial({ color: 0xeef2f7 });
    this.purpleSashMat = createToonMaterial({ color: 0x6d28d9 });
    this.purpleSashDarkMat = createToonMaterial({ color: 0x4c1d95 });
    this.strawMat = createToonMaterial({ map: this._createStrawTexture(), color: 0xf5d460 });
    this.ribbonMat = createToonMaterial({ color: 0xc91c22 });
    this.cordMat = createToonMaterial({ color: 0x2a1f1b });
    this.sandalMat = createToonMaterial({ map: this._createStrawTexture(), color: 0x9b6b34 });
    this.faceMat = createToonMaterial({ map: this._createGear5FaceTexture() });
    this.torsoScarMat = createToonMaterial({ map: this._createTorsoScarTexture() });

    this.hakiArmMat = new THREE.MeshPhongMaterial({
      color: 0x141219,
      emissive: 0x8f0e1c,
      emissiveIntensity: 0.72,
      specular: 0xff4d5a,
      shininess: 95
    });
  }

  _buildStrawHat() {
    const hat = new THREE.Group();
    const brim = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.28, -0.015),
          new THREE.Vector2(0.62, -0.025),
          new THREE.Vector2(0.65, 0.0),
          new THREE.Vector2(0.61, 0.022),
          new THREE.Vector2(0.30, 0.025)
        ],
        24
      ),
      this.strawMat
    );
    addAnimeOutline(brim, 0.012);
    const crown = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, 0.02),
          new THREE.Vector2(0.31, 0.03),
          new THREE.Vector2(0.28, 0.17),
          new THREE.Vector2(0.18, 0.235),
          new THREE.Vector2(0.01, 0.25)
        ],
        22
      ),
      this.strawMat
    );
    addAnimeOutline(crown, 0.012);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.308, 0.316, 0.068, 22, 1, true), this.ribbonMat);
    band.position.y = 0.058;
    hat.add(brim, crown, band);
    return hat;
  }

  _buildGear5Fallback() {
    this.hips = new THREE.Group();
    this.hips.position.y = 0.92;
    this.fallbackGroup.add(this.hips);

    const pelvis = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, -0.11),
          new THREE.Vector2(0.23, -0.1),
          new THREE.Vector2(0.27, 0.0),
          new THREE.Vector2(0.25, 0.12),
          new THREE.Vector2(0.01, 0.12)
        ],
        18
      ),
      this.shortsMat
    );
    pelvis.scale.set(1.08, 1.0, 0.84);
    addAnimeOutline(pelvis, 0.015);
    this.hips.add(pelvis);

    const sash = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.235, 0.03),
          new THREE.Vector2(0.275, 0.09),
          new THREE.Vector2(0.28, 0.19),
          new THREE.Vector2(0.245, 0.25)
        ],
        20
      ),
      this.purpleSashMat
    );
    sash.scale.set(1.08, 1.0, 0.86);
    addAnimeOutline(sash, 0.014);
    this.hips.add(sash);

    this.sashTailPivot = new THREE.Group();
    this.sashTailPivot.position.set(0.21, 0.13, 0.16);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.09, -0.14, -0.12),
      new THREE.Vector3(0.15, -0.32, -0.26),
      new THREE.Vector3(0.18, -0.5, -0.38)
    ]);
    const tailMesh = new THREE.Mesh(
      createTaperedTubeGeometry(tailCurve, 18, 10, (t) => 0.068 * (1 - t * 0.45), 0.42),
      this.purpleSashMat
    );
    this.sashTailPivot.add(tailMesh);
    this.hips.add(this.sashTailPivot);

    this.torso = new THREE.Group();
    this.torso.position.y = 0.22;
    this.hips.add(this.torso);

    const chest = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.21, 0.02),
          new THREE.Vector2(0.23, 0.18),
          new THREE.Vector2(0.29, 0.44),
          new THREE.Vector2(0.275, 0.56),
          new THREE.Vector2(0.14, 0.62),
          new THREE.Vector2(0.01, 0.62)
        ],
        22
      ),
      this.torsoScarMat
    );
    chest.scale.set(1.06, 1.0, 0.8);
    chest.rotation.y = Math.PI;
    addAnimeOutline(chest, 0.015);
    this.torso.add(chest);

    const shirt = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.232, 0.01),
          new THREE.Vector2(0.252, 0.18),
          new THREE.Vector2(0.312, 0.44),
          new THREE.Vector2(0.295, 0.57),
          new THREE.Vector2(0.18, 0.625)
        ],
        20,
        Math.PI * 0.22,
        Math.PI * 1.56
      ),
      this.shirtMat
    );
    shirt.scale.set(1.07, 1.0, 0.82);
    this.torso.add(shirt);

    this.backHatGroup = this._buildStrawHat();
    this.backHatGroup.position.set(0.14, 0.34, -0.34);
    this.backHatGroup.rotation.set(Math.PI * 0.55, 0.08, -0.32);
    this.backHatGroup.scale.setScalar(0.86);
    this.torso.add(this.backHatGroup);

    this.hagoromoGroup = new THREE.Group();
    const hagoromoCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62, 0.58, -0.18),
      new THREE.Vector3(-0.56, 0.84, -0.30),
      new THREE.Vector3(-0.28, 0.90, -0.36),
      new THREE.Vector3(0.0, 0.88, -0.38),
      new THREE.Vector3(0.28, 0.90, -0.36),
      new THREE.Vector3(0.56, 0.84, -0.30),
      new THREE.Vector3(0.62, 0.58, -0.18)
    ]);
    const hagoromoMesh = new THREE.Mesh(
      createTaperedTubeGeometry(hagoromoCurve, 36, 12, (t) => 0.02 + Math.sin(t * Math.PI) * 0.09),
      this.cloudMat
    );
    addAnimeOutline(hagoromoMesh, 0.014);
    this.hagoromoGroup.add(hagoromoMesh);
    this.torso.add(this.hagoromoGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 0.65;
    this.torso.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.09, 6, 12), this.skinMat);
    neck.position.y = 0.03;
    this.headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 20), this.faceMat);
    head.position.y = 0.28;
    head.rotation.y = -Math.PI / 2;
    addAnimeOutline(head, 0.016);
    this.headGroup.add(head);

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.295, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
      this.hairMat
    );
    hairCap.position.set(0, 0.31, -0.02);
    hairCap.rotation.x = -0.18;
    addAnimeOutline(hairCap, 0.014);
    this.headGroup.add(hairCap);

    this.headHatGroup = this._buildStrawHat();
    this.headHatGroup.position.set(0, 0.52, -0.02);
    this.headHatGroup.rotation.x = -0.12;
    this.headHatGroup.visible = false;
    this.headGroup.add(this.headHatGroup);

    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.36, 0.53, 0);
      const sleeve = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.095, -0.3),
            new THREE.Vector2(0.12, -0.25),
            new THREE.Vector2(0.105, -0.12),
            new THREE.Vector2(0.098, 0.02),
            new THREE.Vector2(0.01, 0.07)
          ],
          14
        ),
        this.shirtMat
      );
      addAnimeOutline(sleeve, 0.013);
      shoulder.add(sleeve);

      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.01, -0.27),
            new THREE.Vector2(0.056, -0.26),
            new THREE.Vector2(0.072, -0.12),
            new THREE.Vector2(0.068, 0.0),
            new THREE.Vector2(0.01, 0.02)
          ],
          12
        ),
        this.skinMat
      );
      addAnimeOutline(forearm, 0.012);
      elbow.add(forearm);

      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), this.skinMat);
      fist.position.y = -0.31;
      addAnimeOutline(fist, 0.013);
      elbow.add(fist);

      return { shoulder, elbow, forearm, fist };
    };
    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.torso.add(this.leftArm.shoulder, this.rightArm.shoulder);

    const makeLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.145, -0.04, 0);
      const shortLeg = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.01, -0.36),
            new THREE.Vector2(0.155, -0.35),
            new THREE.Vector2(0.138, -0.2),
            new THREE.Vector2(0.122, -0.02),
            new THREE.Vector2(0.01, 0.03)
          ],
          16
        ),
        this.shortsMat
      );
      addAnimeOutline(shortLeg, 0.014);
      hip.add(shortLeg);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.045, 8, 16), this.cloudMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.35;
      hip.add(cuff);

      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);

      const calf = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.01, -0.39),
            new THREE.Vector2(0.052, -0.38),
            new THREE.Vector2(0.076, -0.18),
            new THREE.Vector2(0.068, -0.02),
            new THREE.Vector2(0.01, 0.02)
          ],
          12
        ),
        this.skinMat
      );
      addAnimeOutline(calf, 0.012);
      knee.add(calf);

      const sandal = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.14, 6, 10), this.sandalMat);
      sandal.rotation.x = Math.PI / 2;
      sandal.scale.set(1.22, 1.0, 0.38);
      sandal.position.set(0, -0.415, 0.045);
      knee.add(sandal);

      return { hip, knee };
    };
    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.hips.add(this.leftLeg.hip, this.rightLeg.hip);
  }

  setHatOnHead(onHead) {
    this.hatOnHead = Boolean(onHead);
    if (this.mode === 'FALLBACK' && this.backHatGroup && this.headHatGroup) {
      this.backHatGroup.visible = !this.hatOnHead;
      this.headHatGroup.visible = this.hatOnHead;
    }
  }

  setRightArmHaki(active) {
    this.hakiActive = Boolean(active);
    if (this.mode === 'FALLBACK' && this.rightArm) {
      const mat = this.hakiActive ? this.hakiArmMat : this.skinMat;
      this.rightArm.forearm.material = mat;
      this.rightArm.fist.material = mat;
    }
  }

  getRightFistWorldPosition(out = new THREE.Vector3()) {
    if (this.mode === 'FALLBACK' && this.rightArm) {
      return this.rightArm.fist.getWorldPosition(out);
    }
    return this.group.position.clone().add(new THREE.Vector3(0.45, 1.25, 0.75));
  }

  setAnimationState(state) {
    if (this.state === state) return;
    this.prevState = this.state;
    this.state = state;

    // Trigger forward lunge + squash-and-stretch impulse on punch/skill presses
    if (
      state === 'attack1' ||
      state === 'attack2' ||
      state === 'attack3' ||
      state === 'skill1_punch' ||
      state === 'skill2_gatling'
    ) {
      this.lungeZ = state === 'skill1_punch' ? 0.65 : 0.36;
      this.squashImpulse = state === 'skill1_punch' ? 0.24 : 0.14;
    }

    if (this.mode === 'GLTF' && this.mixer) {
      const moving = state === 'walk' || state === 'sprint' || state === 'run';
      const next =
        this.actions[state] ||
        (moving ? this.actions.walk || this.actions.sprint || this.defaultClipAction : this.defaultClipAction);
      if (next && this.currentAction !== next) {
        if (this.currentAction) this.currentAction.fadeOut(0.12);
        next.reset().fadeIn(0.12).play();
        this.currentAction = next;
      }
    }
  }

  update(dt) {
    this.animTime += dt;
    if (this.mode === 'GLTF') {
      // Always tick AnimationMixer every frame with shared dt (in seconds) + 1s heartbeat for first 5s
      if (this.mixer) {
        this.mixer.update(dt);
        if (this.heartbeatCount < 5) {
          this.heartbeatTimer += dt;
          if (this.heartbeatTimer >= 1.0) {
            this.heartbeatTimer -= 1.0;
            this.heartbeatCount++;
            console.log(`[LuffyCharacter] mixer.time heartbeat #${this.heartbeatCount}: ${this.mixer.time.toFixed(3)}s`);
          }
        }
      }

      // Compute turn angular velocity for smooth turn banking
      let yawDelta = this.group.rotation.y - this.prevGroupYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      this.prevGroupYaw = this.group.rotation.y;
      const turnRate = dt > 0.0001 ? THREE.MathUtils.clamp(yawDelta / dt, -6, 6) : 0;

      // Decay punch/skill lunge & squash-and-stretch impulses smoothly
      this.lungeZ = THREE.MathUtils.lerp(this.lungeZ, 0, Math.min(1, dt * 10));
      this.squashImpulse = THREE.MathUtils.lerp(this.squashImpulse, 0, Math.min(1, dt * 11));

      if (this.autoRig) {
        // Real skeletal limb animation for auto-rigged static Gear 5 Luffy!
        const { hips, torso, leftArm, rightArm, leftLeg, rightLeg, latIsZ } = this.autoRig;
        const axis = latIsZ ? 'z' : 'x';
        const t = this.animTime;
        const s = this.state;

        let legSwing = 0;
        let armSwing = 0;
        let armFlare = 0;
        let lArmOverride = null;
        let rArmOverride = null;
        let torsoLean = 0;
        let torsoTwist = 0;
        let bounceY = Math.sin(t * 2.8) * 0.015;

        if (s === 'walk') {
          const f = t * 10.5;
          legSwing = Math.sin(f) * 0.54;
          armSwing = -Math.sin(f) * 0.72;
          armFlare = 0.14;
          torsoLean = 0.09;
          bounceY = Math.abs(Math.sin(f)) * 0.08;
        } else if (s === 'sprint' || s === 'run') {
          const f = t * 16.0;
          legSwing = Math.sin(f) * 0.82;
          armSwing = -Math.sin(f) * 1.02;
          armFlare = 0.22;
          torsoLean = 0.24;
          torsoTwist = Math.sin(f) * 0.14;
          bounceY = Math.abs(Math.sin(f)) * 0.14;
        } else if (s === 'attack1') {
          rArmOverride = 1.65;
          lArmOverride = -0.55;
          legSwing = 0.34;
          torsoLean = 0.18;
          torsoTwist = -0.28;
        } else if (s === 'attack2') {
          lArmOverride = 1.65;
          rArmOverride = -0.55;
          legSwing = -0.34;
          torsoLean = 0.18;
          torsoTwist = 0.28;
        } else if (s === 'attack3') {
          rArmOverride = 1.7;
          lArmOverride = 1.7;
          torsoLean = 0.28;
        } else if (s === 'skill1_windup') {
          rArmOverride = -1.25;
          lArmOverride = 0.85;
          torsoTwist = 0.48;
          torsoLean = 0.1;
        } else if (s === 'skill1_punch') {
          rArmOverride = 1.75;
          lArmOverride = -0.8;
          legSwing = 0.52;
          torsoLean = 0.3;
          torsoTwist = -0.4;
        } else if (s === 'skill2_gatling') {
          const f = t * 42;
          rArmOverride = 1.15 + Math.sin(f) * 0.65;
          lArmOverride = 1.15 - Math.sin(f) * 0.65;
          armFlare = 0.18;
          torsoLean = 0.24;
        } else if (s === 'dodge') {
          legSwing = 0.58;
          armSwing = -0.85;
          armFlare = 0.25;
          torsoLean = 0.42;
          bounceY = 0.08;
        } else if (s === 'jump') {
          legSwing = 0.52;
          rArmOverride = 1.55;
          lArmOverride = -0.45;
          armFlare = 0.2;
        } else if (s === 'bow_pose') {
          rArmOverride = 0.78 + Math.sin(t * 3.0) * 0.14;
          lArmOverride = Math.sin(t * 2.5) * 0.22;
          armFlare = 0.14;
          torsoLean = -0.04;
        } else {
          // Idle: lively Gear 5 breathing & clearly visible hand sway!
          armSwing = Math.sin(t * 3.2) * 0.26;
          armFlare = 0.08 + Math.sin(t * 2.2) * 0.05;
        }

        const lerpRate = Math.min(1, dt * 16);
        const flareAxis = latIsZ ? 'x' : 'z';
        // When latIsZ is true (+X = forward, +Z = right), negate torsoLean so forward lean tilts toward +X
        // and flip flare/twist signs so arms flare outward and shoulders twist into punches naturally.
        const leanAngle = latIsZ ? -torsoLean : torsoLean;
        const twistAngle = latIsZ ? -torsoTwist : torsoTwist;
        const flareSign = latIsZ ? 1 : -1;
        leftLeg.rotation[axis] = THREE.MathUtils.lerp(leftLeg.rotation[axis], legSwing, lerpRate);
        rightLeg.rotation[axis] = THREE.MathUtils.lerp(rightLeg.rotation[axis], -legSwing, lerpRate);
        leftArm.rotation[axis] = THREE.MathUtils.lerp(
          leftArm.rotation[axis],
          lArmOverride !== null ? lArmOverride : armSwing,
          lerpRate
        );
        rightArm.rotation[axis] = THREE.MathUtils.lerp(
          rightArm.rotation[axis],
          rArmOverride !== null ? rArmOverride : -armSwing,
          lerpRate
        );
        leftArm.rotation[flareAxis] = THREE.MathUtils.lerp(leftArm.rotation[flareAxis], armFlare * flareSign, lerpRate);
        rightArm.rotation[flareAxis] = THREE.MathUtils.lerp(rightArm.rotation[flareAxis], -armFlare * flareSign, lerpRate);
        torso.rotation[axis] = THREE.MathUtils.lerp(torso.rotation[axis], leanAngle, lerpRate);
        torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, twistAngle, lerpRate);

        const targetBank = THREE.MathUtils.clamp(-turnRate * 0.08, -0.26, 0.26);
        this.currentBankZ = THREE.MathUtils.lerp(this.currentBankZ, targetBank, Math.min(1, dt * 10));
        hips.rotation.y = 0;

        this.modelPivot.position.set(0, bounceY, this.lungeZ);
        this.modelPivot.rotation.z = this.currentBankZ;
        this.modelMotionPivot.position.set(0, 0, 0);
        this.modelMotionPivot.rotation.set(0, 0, 0);
        const stretchZ = 1 + this.squashImpulse * 0.7;
        const squashY = 1 - this.squashImpulse * 0.4;
        const squashX = 1 + this.squashImpulse * 0.25;
        this.modelMotionPivot.scale.set(squashX, squashY, stretchZ);
      } else if (this.gltfAnimCount === 0) {
        // Lively procedural motion so static 0-anim GLB never slides like a rigid statue!
        const t = this.animTime;
        const s = this.state;
        const isSprinting = s === 'sprint' || s === 'run';
        const isWalking = s === 'walk';
        const isDodging = s === 'dodge';

        let bounceY = Math.sin(t * 2.8) * 0.018;
        let leanX = Math.sin(t * 1.9) * 0.02;
        let wobbleZ = 0;

        if (isSprinting) {
          bounceY = Math.abs(Math.sin(t * 16)) * 0.16;
          leanX = 0.24;
          wobbleZ = Math.sin(t * 16) * 0.06;
        } else if (isWalking) {
          bounceY = Math.abs(Math.sin(t * 11)) * 0.1;
          leanX = 0.12;
          wobbleZ = Math.sin(t * 11) * 0.045;
        } else if (isDodging) {
          bounceY = 0.08;
          leanX = 0.42;
        }

        const targetBank = THREE.MathUtils.clamp(-turnRate * 0.085, -0.28, 0.28);
        this.currentBankZ = THREE.MathUtils.lerp(this.currentBankZ, targetBank, Math.min(1, dt * 10));

        this.modelMotionPivot.position.set(0, bounceY, this.lungeZ);
        this.modelMotionPivot.rotation.set(leanX, 0, this.currentBankZ + wobbleZ);

        // Squash-and-stretch impulse on punch/skill presses
        const stretchZ = 1 + this.squashImpulse * 0.9;
        const squashY = 1 - this.squashImpulse * 0.55;
        const squashX = 1 + this.squashImpulse * 0.35;
        this.modelMotionPivot.scale.set(squashX, squashY, stretchZ);
      } else {
        this.modelMotionPivot.position.set(0, 0, this.lungeZ);
        this.modelMotionPivot.rotation.set(0, 0, 0);
        this.modelMotionPivot.scale.set(1, 1, 1);
      }
      return;
    }

    const t = this.animTime;
    let bobY = 0, torsoTiltX = 0, torsoRotY = 0;
    let lArmX = 0, rArmX = 0, lArmZ = 0.14, rArmZ = -0.14;
    let lElbX = -0.22, rElbX = -0.22;
    let lLegX = 0, rLegX = 0, lKneeX = 0, rKneeX = 0;
    let sashSwish = Math.sin(t * 2.4) * 0.1;

    if (this.state === 'idle') {
      this.torso.position.y = 0.22 + Math.sin(t * 2.6) * 0.015;
    } else if (this.state === 'walk') {
      const f = t * 9.5;
      bobY = Math.abs(Math.sin(f)) * 0.035;
      lLegX = Math.sin(f) * 0.6; rLegX = -Math.sin(f) * 0.6;
      lKneeX = Math.max(0, -Math.sin(f)) * 0.45; rKneeX = Math.max(0, Math.sin(f)) * 0.45;
      lArmX = -Math.sin(f) * 0.48; rArmX = Math.sin(f) * 0.48;
      torsoTiltX = 0.08;
    } else if (this.state === 'sprint' || this.state === 'run') {
      const f = t * 16.0;
      bobY = Math.abs(Math.sin(f)) * 0.06;
      lLegX = Math.sin(f) * 0.98; rLegX = -Math.sin(f) * 0.98;
      lKneeX = Math.max(0, -Math.sin(f)) * 0.85; rKneeX = Math.max(0, Math.sin(f)) * 0.85;
      lArmX = -1.05 + Math.sin(f) * 0.28; rArmX = -1.05 - Math.sin(f) * 0.28;
      torsoTiltX = 0.28;
    } else if (this.state === 'attack1') {
      torsoRotY = -0.35; torsoTiltX = 0.18; rArmX = -1.55; lArmX = 0.52;
    } else if (this.state === 'attack2') {
      torsoRotY = 0.4; torsoTiltX = 0.18; lArmX = -1.6; rArmX = 0.48;
    } else if (this.state === 'attack3') {
      torsoTiltX = 0.26; rArmX = -1.92; lArmX = -1.92;
    } else if (this.state === 'skill1_windup') {
      torsoRotY = 0.65; rArmX = 0.85; rArmZ = -0.45; lArmX = -0.85;
    } else if (this.state === 'skill1_punch') {
      torsoRotY = -0.45; torsoTiltX = 0.32; rArmX = -1.58; lArmX = 0.85;
    } else if (this.state === 'skill2_gatling') {
      const f = t * 44;
      torsoTiltX = 0.24;
      rArmX = -1.55 + Math.sin(f) * 0.42; lArmX = -1.55 - Math.sin(f) * 0.42;
    } else if (this.state === 'dodge') {
      torsoTiltX = 0.88; lLegX = -0.58; rLegX = -0.35; lArmX = 0.6; rArmX = 0.6;
    } else if (this.state === 'jump') {
      lLegX = -0.5; rLegX = 0.32; rArmX = -2.1;
    } else if (this.state === 'bow_pose') {
      torsoTiltX = -0.05; rArmX = -2.15; rArmZ = 0.32; lArmX = 0.15;
    }

    if (this.hagoromoGroup) {
      this.hagoromoGroup.position.y = Math.sin(t * 2.8) * 0.032;
      this.hagoromoGroup.rotation.z = Math.sin(t * 2.1) * 0.04;
    }

    this.hips.position.y = 0.92 + bobY;
    this.torso.rotation.set(torsoTiltX, torsoRotY, 0);
    this.leftArm.shoulder.rotation.set(lArmX, 0, lArmZ);
    this.rightArm.shoulder.rotation.set(rArmX, 0, rArmZ);
    this.leftArm.elbow.rotation.x = lElbX;
    this.rightArm.elbow.rotation.x = rElbX;
    this.leftLeg.hip.rotation.x = lLegX;
    this.rightLeg.hip.rotation.x = rLegX;
    this.leftLeg.knee.rotation.x = lKneeX;
    this.rightLeg.knee.rotation.x = rKneeX;
    this.sashTailPivot.rotation.x = sashSwish;
    this.sashTailPivot.rotation.z = Math.sin(t * 3.5) * 0.1;
  }
}
