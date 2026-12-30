import * as THREE from 'three';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';

let cachedFoamTex = null;
let cachedWaterfallTex = null;
let cachedDirtTex = null;
let cachedCottageTex = null;

export function getCottageWallTexture() {
  if (cachedCottageTex) return cachedCottageTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Warm cream plaster
  ctx.fillStyle = '#fbf3de';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle stone base plinth
  ctx.fillStyle = '#b9aa95';
  ctx.fillRect(0, 212, 256, 44);
  // Dark timber framing
  ctx.fillStyle = '#6f4b32';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);
  ctx.fillRect(0, 118, 256, 10);
  // Warm arched wooden door
  ctx.fillStyle = '#7c4424';
  ctx.beginPath();
  ctx.roundRect(102, 160, 52, 92, [22, 22, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = '#3e2212';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Golden doorknob
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(142, 210, 4, 0, Math.PI * 2);
  ctx.fill();
  // Glowing cozy windows with wood shutters
  const drawWin = (x, y, w, h) => {
    ctx.fillStyle = '#5c412d';
    ctx.fillRect(x - 10, y - 3, w + 20, h + 6);
    ctx.fillStyle = '#8ad4f5';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(x + 4, y + 4, w - 8, h * 0.45);
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
  };
  drawWin(46, 44, 48, 52);
  drawWin(162, 44, 48, 52);
  drawWin(38, 152, 44, 44);
  drawWin(174, 152, 44, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  cachedCottageTex = tex;
  return tex;
}

export function getShoreFoamTexture() {
  if (cachedFoamTex) return cachedFoamTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 10;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    const r = 100 + i * 7;
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.2) {
      const wobble = Math.sin(a * 8 + i * 1.4) * 3.5;
      const x = 128 + Math.cos(a) * (r + wobble);
      const y = 128 + Math.sin(a) * (r + wobble);
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.globalAlpha = 1 - i * 0.2;
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.userData = { shared: true };
  cachedFoamTex = tex;
  return tex;
}

export function getWaterfallTexture() {
  if (cachedWaterfallTex) return cachedWaterfallTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, '#4dd9e8');
  grad.addColorStop(0.5, '#c8f8ff');
  grad.addColorStop(1, '#3bc3dc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  for (let i = 0; i < 24; i++) {
    const x = (i * 23) % 120;
    const y = (i * 47) % 256;
    ctx.fillRect(x, y, 5 + (i % 6), 34 + (i % 28));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  cachedWaterfallTex = tex;
  return tex;
}

export function getPathDirtTexture() {
  if (cachedDirtTex) return cachedDirtTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ead8ae';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(186, 152, 102, 0.32)';
  for (let i = 0; i < 40; i++) {
    ctx.fillRect((i * 37) % 128, (i * 71) % 128, 4, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  return tex;
}

/**
 * Animated white wave-foam ring ShaderMaterial hugging an island's shoreline perimeter.
 */
export function createShoreFoamRing(innerR, outerR, color = 0xffffff) {
  const geo = new THREE.RingGeometry(innerR, outerR, 48);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uInner: { value: innerR },
      uOuter: { value: outerR },
      uColor: { value: new THREE.Color(color) }
    },
    vertexShader: `
      varying vec2 vLocal;
      void main() {
        vLocal = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uInner;
      uniform float uOuter;
      uniform vec3 uColor;
      varying vec2 vLocal;
      void main() {
        float r = length(vLocal);
        float a = atan(vLocal.y, vLocal.x);
        float norm = (r - uInner) / max(0.001, (uOuter - uInner));
        float wave1 = sin(norm * 14.0 - uTime * 2.8 + sin(a * 7.0) * 1.4);
        float wave2 = sin(norm * 9.0 - uTime * 1.9 - cos(a * 5.0) * 1.1);
        float band = smoothstep(0.32, 0.72, max(wave1, wave2 * 0.85));
        float edgeFade = smoothstep(0.0, 0.14, norm) * (1.0 - smoothstep(0.75, 1.0, norm));
        float alpha = clamp(band * edgeFade * 0.92 + (1.0 - smoothstep(0.0, 0.22, norm)) * 0.55, 0.0, 0.95);
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.26;
  return {
    mesh,
    update(dt, time) {
      mat.uniforms.uTime.value = time;
    }
  };
}

/**
 * Reusable Animated Waterfall Ribbon Mesh with scrolling UVs, top-lip foam & base mist puffs.
 */
export function createWaterfall({ width = 6, height = 14, color = 0xa9f5ff, mistColor = 0xffffff }) {
  const group = new THREE.Group();

  // Clone texture offset via shader uniform so each waterfall scrolls smoothly without leaking textures!
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: getWaterfallTexture() },
      uTint: { value: new THREE.Color(color) }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uMap;
      uniform vec3 uTint;
      varying vec2 vUv;
      void main() {
        vec2 uv = vec2(vUv.x, vUv.y + uTime * 1.45);
        vec3 tex = texture2D(uMap, uv).rgb;
        float topFoam = smoothstep(0.84, 1.0, vUv.y);
        float botFoam = 1.0 - smoothstep(0.0, 0.16, vUv.y);
        vec3 col = mix(tex * uTint, vec3(1.0), clamp(topFoam * 0.8 + botFoam * 0.7, 0.0, 1.0));
        float edge = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        gl_FragColor = vec4(col, (0.78 + topFoam * 0.2) * edge);
      }
    `
  });

  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height, 2, 4), mat);
  plane.position.y = -height / 2;
  group.add(plane);

  // Top-lip white foam bar
  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.96, 0.45, 0.65),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
  );
  lip.position.set(0, 0.05, 0.1);
  group.add(lip);

  // Animated base mist puffs
  const mistGroup = new THREE.Group();
  mistGroup.position.y = -height + 0.35;
  const mistMat = new THREE.MeshBasicMaterial({ color: mistColor, transparent: true, opacity: 0.65 });
  const puffs = [];
  const puffCount = Math.min(6, Math.max(3, Math.floor(width * 0.6)));
  for (let i = 0; i < puffCount; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.95 + (i % 2) * 0.35, 8, 6), mistMat);
    p.position.set(((i / (puffCount - 1)) - 0.5) * width * 0.85, 0, (i % 2) * 0.6);
    mistGroup.add(p);
    puffs.push({ mesh: p, phase: i * 1.15 });
  }
  group.add(mistGroup);

  return {
    group,
    update(dt, time) {
      mat.uniforms.uTime.value = time;
      for (const p of puffs) {
        const s = 0.82 + Math.sin(time * 3.1 + p.phase) * 0.26;
        p.mesh.scale.setScalar(s);
        p.mesh.position.y = Math.sin(time * 2.2 + p.phase) * 0.25;
      }
    }
  };
}

/**
 * Layered Island Base:
 * 1) Golden sand beach rim + shallow rock shelves + animated foam ring
 * 2) Faceted warm-brown/terracotta vertical cliff walls (flatShading: true + toon outline)
 * 3) Rolling emerald-green terraced grass plateau with winding dirt path
 * 4) Wooden harbor pier extending into turquoise water
 */
export function buildLayeredIslandBase(group, animators, opts = {}) {
  const {
    radius = 34,
    beachColor = 0xf2d79c,
    cliffColor = 0x9b6441,
    grassColor = 0x4fb353,
    hasSandBeach = true,
    hasHarborPier = true,
    hasFoamRing = true,
    foamColor = 0xffffff,
    pathColor = 0xead8ae
  } = opts;

  if (hasFoamRing) {
    const foam = createShoreFoamRing(radius - 0.5, radius + 7.5, foamColor);
    group.add(foam.mesh);
    animators.push(foam);
  }

  // Tier 1: Golden sand beach rim + shallow rock shelves
  if (hasSandBeach) {
    const beachGeo = new THREE.CylinderGeometry(radius - 0.8, radius + 3.8, 1.3, 28);
    const beach = new THREE.Mesh(
      beachGeo,
      createToonMaterial({ color: beachColor, flatShading: true })
    );
    beach.position.y = -0.15;
    beach.receiveShadow = true;
    addAnimeOutline(beach, 0.025);
    group.add(beach);
  }

  // Tier 2: Faceted cliff walls (terracotta/brown rock with flatShading)
  const cliffGeo = new THREE.CylinderGeometry(radius - 4.0, radius - 1.6, 2.5, 20, 1);
  const pos = cliffGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const r = Math.hypot(vx, vz);
    if (r > 5) {
      const ang = Math.atan2(vz, vx);
      const jitter = 1 + Math.sin(ang * 5) * 0.035 + Math.cos(ang * 9) * 0.022;
      pos.setX(i, vx * jitter);
      pos.setZ(i, vz * jitter);
    }
  }
  cliffGeo.computeVertexNormals();
  const cliff = new THREE.Mesh(
    cliffGeo,
    createToonMaterial({ color: cliffColor, flatShading: true })
  );
  cliff.position.y = 0.0;
  cliff.receiveShadow = true;
  cliff.castShadow = true;
  addAnimeOutline(cliff, 0.032);
  group.add(cliff);

  // Tier 3: Terraced grass top plateau
  const grassGeo = new THREE.CylinderGeometry(radius - 4.1, radius - 3.9, 0.5, 28);
  const grass = new THREE.Mesh(
    grassGeo,
    createToonMaterial({ color: grassColor, flatShading: true })
  );
  grass.position.y = 1.05;
  grass.receiveShadow = true;
  group.add(grass);

  // Winding cream dirt harbor road from pier inward
  if (hasHarborPier) {
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 28),
      createToonMaterial({ map: getPathDirtTexture(), color: pathColor })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 1.32, 16);
    road.receiveShadow = true;
    group.add(road);
  }

  // Tier 4: Wooden harbor pier extending into turquoise water
  if (hasHarborPier) {
    const pierMat = createToonMaterial({ color: 0x8f5b34 });
    const pier = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.6, 15.5), pierMat);
    pier.position.set(0, 0.95, radius - 0.5);
    pier.castShadow = true;
    pier.receiveShadow = true;
    addAnimeOutline(pier, 0.03);
    group.add(pier);

    const postMat = createToonMaterial({ color: 0x5c3718 });
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    [
      [-2.8, radius - 4],
      [2.8, radius - 4],
      [-2.8, radius + 6],
      [2.8, radius + 6]
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.6, 7), postMat);
      post.position.set(px, 1.4, pz);
      addAnimeOutline(post, 0.02);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 6), lanternMat);
      bulb.position.set(px, 2.85, pz);
      group.add(post, bulb);
    });
  }
}

/**
 * Instanced low-poly palm trees with curved trunks & radiating fronds (2 draw calls total!)
 */
export function addInstancedPalms(group, positions, leafColor = 0x2ea043) {
  if (!positions.length) return;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 5.4, 6);
  const trunkMat = createToonMaterial({ color: 0x8c5b34, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  trunks.castShadow = true;

  // 5 radiating flat palm fronds per tree -> single merged InstancedMesh
  const frondsPerTree = 5;
  const frondGeo = new THREE.BoxGeometry(0.62, 0.14, 2.55);
  frondGeo.translate(0, 0, 1.25);
  const frondMat = createToonMaterial({ color: leafColor, flatShading: true });
  const fronds = new THREE.InstancedMesh(frondGeo, frondMat, positions.length * frondsPerTree);
  fronds.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const baseCol = new THREE.Color(leafColor);
  let fi = 0;

  positions.forEach(([x, y, z, s = 1], i) => {
    const lean = (i % 2 === 0 ? 1 : -1) * 0.12;
    dummy.position.set(x, y + 2.5 * s, z);
    dummy.rotation.set(lean * 0.4, i * 1.1, lean);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const topX = x - Math.sin(lean) * 2.5 * s;
    const topY = y + 5.1 * s;
    for (let f = 0; f < frondsPerTree; f++) {
      const ang = (f / frondsPerTree) * Math.PI * 2 + i * 0.65;
      dummy.position.set(topX, topY, z);
      dummy.rotation.set(0.38, ang, 0);
      dummy.scale.setScalar(s * (0.9 + (f % 2) * 0.16));
      dummy.updateMatrix();
      fronds.setMatrixAt(fi, dummy.matrix);
      color.copy(baseCol).offsetHSL(0, 0, ((f % 2) - 0.5) * 0.08);
      fronds.setColorAt(fi, color);
      fi++;
    }
  });
  if (fronds.instanceColor) fronds.instanceColor.needsUpdate = true;
  group.add(trunks, fronds);
}

/**
 * Instanced lush emerald/pine/sakura trees with multi-puff crowns (2 draw calls total!)
 */
export function addInstancedTrees(group, positions, trunkColor = 0x6b4226, foliageColor = 0x2f9e44, cone = false) {
  if (!positions.length) return;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 6);
  const trunkMat = createToonMaterial({ color: trunkColor, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  trunks.castShadow = true;

  const puffsPerTree = cone ? 2 : 3;
  const topGeo = cone ? new THREE.ConeGeometry(1.9, 3.6, 7) : new THREE.IcosahedronGeometry(1.55, 0);
  const topMat = createToonMaterial({ color: 0xffffff, flatShading: true });
  const tops = new THREE.InstancedMesh(topGeo, topMat, positions.length * puffsPerTree);
  tops.castShadow = true;

  const dummy = new THREE.Object3D();
  const baseCol = new THREE.Color(foliageColor);
  const color = new THREE.Color();
  let ti = 0;

  positions.forEach(([x, y, z, s = 1], i) => {
    dummy.position.set(x, y + 1.5 * s, z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    if (cone) {
      [
        [0, 3.5, 1.05, 0],
        [0, 5.2, 0.72, 0.08]
      ].forEach(([ox, oy, sc, l]) => {
        dummy.position.set(x + ox * s, y + oy * s, z);
        dummy.rotation.set(0, i * 0.6 + l * 4, 0);
        dummy.scale.setScalar(s * sc);
        dummy.updateMatrix();
        tops.setMatrixAt(ti, dummy.matrix);
        color.copy(baseCol).offsetHSL(0, 0, l);
        tops.setColorAt(ti, color);
        ti++;
      });
    } else {
      [
        [0, 3.7, 1.05, 0.04],
        [-0.85, 3.3, 0.76, -0.06],
        [0.85, 3.45, 0.78, 0.0]
      ].forEach(([ox, oy, sc, l], k) => {
        dummy.position.set(x + ox * s, y + oy * s, z + (k === 1 ? 0.45 : k === 2 ? -0.35 : 0) * s);
        dummy.rotation.set(k * 0.4, i * 0.8 + k, 0);
        dummy.scale.setScalar(s * sc);
        dummy.updateMatrix();
        tops.setMatrixAt(ti, dummy.matrix);
        color.copy(baseCol).offsetHSL(((i + k) % 3 - 1) * 0.015, 0, l);
        tops.setColorAt(ti, color);
        ti++;
      });
    }
  });
  if (tops.instanceColor) tops.instanceColor.needsUpdate = true;
  group.add(trunks, tops);
}

/**
 * Instanced coastal cottages with warm plaster/timber window textures, colorful pitched roofs & chimneys
 */
export function addInstancedCottages(group, items) {
  if (!items.length) return;
  const wallGeo = new THREE.BoxGeometry(3.8, 2.8, 3.6);
  const wallMat = createToonMaterial({ map: getCottageWallTexture(), flatShading: true });
  const walls = new THREE.InstancedMesh(wallGeo, wallMat, items.length);
  walls.castShadow = true;
  walls.receiveShadow = true;

  const roofGeo = new THREE.ConeGeometry(3.25, 2.15, 4);
  const roofMat = createToonMaterial({ color: 0xffffff, flatShading: true });
  const roofs = new THREE.InstancedMesh(roofGeo, roofMat, items.length);
  roofs.castShadow = true;

  const chimneyGeo = new THREE.BoxGeometry(0.55, 1.35, 0.55);
  const chimneyMat = createToonMaterial({ color: 0x7c5a44, flatShading: true });
  const chimneys = new THREE.InstancedMesh(chimneyGeo, chimneyMat, items.length);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  items.forEach(([x, y, z, rotY = 0, roofHex = 0xd64545, scale = 1], i) => {
    dummy.position.set(x, y + 1.4 * scale, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    walls.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 3.8 * scale, z);
    dummy.rotation.set(0, rotY + Math.PI / 4, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);
    color.setHex(roofHex);
    roofs.setColorAt(i, color);

    dummy.position.set(
      x + Math.cos(rotY) * 0.9 * scale,
      y + 4.35 * scale,
      z - Math.sin(rotY) * 0.9 * scale
    );
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    chimneys.setMatrixAt(i, dummy.matrix);
  });
  if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
  group.add(walls, roofs, chimneys);
}

/**
 * Instanced coastal cliff boulders & shallow rock outcrops hugging island shorelines.
 */
export function addCoastalRocks(group, rocks, rockColor = 0x7e5a40) {
  if (!rocks.length) return;
  const geo = new THREE.DodecahedronGeometry(1.0, 0);
  const mat = createToonMaterial({ color: rockColor, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, rocks.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  rocks.forEach(([x, y, z, sx = 2.0, sy = 1.4, sz = 1.8], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(i * 0.5, i * 1.1, i * 0.3);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(mesh);
}

/**
 * Lightweight wooden pasture fence posts & rails (for Windmill Village & coastal towns).
 */
export function addFenceRun(group, points, color = 0x7c5333) {
  if (!points || points.length < 2) return;
  const mat = createToonMaterial({ color, flatShading: true });
  const postGeo = new THREE.BoxGeometry(0.18, 0.95, 0.18);
  const fg = new THREE.Group();
  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i];
    const post = new THREE.Mesh(postGeo, mat);
    post.position.set(x, y + 0.48, z);
    fg.add(post);
    if (i < points.length - 1) {
      const [nx, ny, nz] = points[i + 1];
      const dx = nx - x;
      const dz = nz - z;
      const len = Math.hypot(dx, dz);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.1), mat);
      rail.position.set((x + nx) / 2, (y + ny) / 2 + 0.65, (z + nz) / 2);
      rail.rotation.y = -Math.atan2(dz, dx);
      fg.add(rail);
    }
  }
  group.add(fg);
}

/**
 * Distant anime mountain silhouettes along the horizon matching the reference video framing.
 */
export function addDistantMountains(group, specs, rockColor = 0x4f6d82, snowCap = false) {
  if (!specs.length) return;
  const mat = createToonMaterial({ color: rockColor, flatShading: true });
  const capMat = snowCap ? createToonMaterial({ color: 0xf8fafc, flatShading: true }) : null;
  specs.forEach(([x, z, r, h]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat);
    m.position.set(x, h * 0.4 - 2, z);
    group.add(m);
    if (capMat) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, h * 0.36, 7), capMat);
      cap.position.set(x, h * 0.68 - 2, z);
      group.add(cap);
    }
  });
}

/**
 * Shared OPBR Treasure Flag builder (A, B, C) with golden coin pile, capture ring, banner & sky beam.
 */
export function buildTreasureFlag(group, id, pos) {
  const fg = new THREE.Group();
  fg.position.copy(pos);

  const mound = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 2.1, 0.72, 10),
    createToonMaterial({ color: 0xffd166, flatShading: true })
  );
  mound.position.y = 0.36;
  mound.castShadow = true;
  addAnimeOutline(mound, 0.028);
  fg.add(mound);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 4.75, 28),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  fg.add(ring);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 6.2, 7),
    createToonMaterial({ color: 0x334155 })
  );
  pole.position.y = 3.1;
  addAnimeOutline(pole, 0.02);
  fg.add(pole);

  const bannerMat = createToonMaterial({ color: 0xff3b5c, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), bannerMat);
  banner.position.set(1.32, 5.1, 0);
  fg.add(banner);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 1.15, 28, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  beam.position.y = 14;
  fg.add(beam);

  group.add(fg);

  return {
    id,
    group: fg,
    pos: pos.clone(),
    progress: 0,
    captured: false,
    banner,
    bannerMat,
    ring,
    beam,
    radius: 5.0
  };
}
