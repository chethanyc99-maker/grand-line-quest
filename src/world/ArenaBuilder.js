import * as THREE from 'three';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';

let cachedArenaTex = null;
function getArenaTextures() {
  if (cachedArenaTex) return cachedArenaTex;
  const mk = (drawFn, rx = 4, ry = 4) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    drawFn(c.getContext('2d'));
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  };

  const stoneTile = mk((ctx) => {
    ctx.fillStyle = '#e5cfad';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#9c8360';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 248, 224, 0.35)';
    ctx.fillRect(6, 6, 52, 52);
    ctx.fillRect(134, 70, 52, 52);
    ctx.fillRect(70, 198, 52, 52);
  }, 5, 5);

  const woodBridge = mk((ctx) => {
    ctx.fillStyle = '#9b6434';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#5a3516';
    for (let y = 0; y < 256; y += 32) {
      ctx.fillRect(0, y + 28, 256, 4);
    }
  }, 2, 4);

  cachedArenaTex = { stoneTile, woodBridge };
  return cachedArenaTex;
}

function addPalmTree(group, x, y, z, scale = 1, leafColor = 0x2ea043) {
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.scale.setScalar(scale);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.38, 5.2, 8),
    createToonMaterial({ color: 0x8f5b34 })
  );
  trunk.position.y = 2.6;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  addAnimeOutline(trunk, 0.025);
  tree.add(trunk);

  const leafMat = createToonMaterial({ color: leafColor });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.9, 5), leafMat);
    frond.position.set(Math.cos(a) * 1.2 + 0.16, 4.9, Math.sin(a) * 1.2);
    frond.rotation.z = Math.PI * 0.38;
    frond.rotation.y = -a;
    frond.castShadow = true;
    addAnimeOutline(frond, 0.022);
    tree.add(frond);
  }
  group.add(tree);
}

function buildTreasureFlag(group, id, pos) {
  const fg = new THREE.Group();
  fg.position.copy(pos);

  // Golden treasure pile
  const goldMat = createToonMaterial({ color: 0xffd166 });
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.1, 0.72, 12), goldMat);
  mound.position.y = 0.36;
  mound.castShadow = true;
  addAnimeOutline(mound, 0.028);
  fg.add(mound);

  // Ground capture ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 4.75, 32),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  fg.add(ring);

  // Flagpole
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 6.2, 8),
    createToonMaterial({ color: 0x334155 })
  );
  pole.position.y = 3.1;
  addAnimeOutline(pole, 0.02);
  fg.add(pole);

  // Fluttering banner cloth
  const bannerMat = createToonMaterial({ color: 0xff3b5c, side: THREE.DoubleSide });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), bannerMat);
  banner.position.set(1.32, 5.1, 0);
  fg.add(banner);

  // Tall vertical golden sky beam
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 1.15, 28, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  beam.position.y = 14;
  fg.add(beam);

  group.add(fg);

  return {
    id,
    pos: pos.clone(),
    progress: 0, // 0..100
    captured: false,
    banner,
    bannerMat,
    ring,
    beam,
    radius: 5.0
  };
}

/**
 * Builds a bright cel-shaded OPBR-style Coastal Fortress Arena (skinned per season biome!).
 */
export function buildArenaIsland(group, season) {
  const tex = getArenaTextures();
  const radius = 34;
  const obstacles = [];

  // Biome palette overrides
  let floorTint = 0xfff5e0;
  let wallColor = 0xcfb997;
  let trimColor = 0xd94848;
  let leafColor = 0x2ea043;

  if (season.biome === 'desert') {
    floorTint = 0xffdfb0;
    wallColor = 0xd69e5c;
    trimColor = 0xc91c22;
    leafColor = 0x4b9e3e;
  } else if (season.biome === 'snowGothic') {
    floorTint = season.landmark === 'thrillerMansion' ? 0x64748b : 0xe8f4ff;
    wallColor = season.landmark === 'thrillerMansion' ? 0x334155 : 0x94a3b8;
    trimColor = season.landmark === 'thrillerMansion' ? 0x9333ea : 0x0284c7;
    leafColor = 0x1e6091;
  } else if (season.biome === 'skyCloud') {
    floorTint = 0xf8fafc;
    wallColor = 0xbae6fd;
    trimColor = 0xf59e0b;
    leafColor = 0x22c55e;
  } else if (season.biome === 'samuraiFortress') {
    floorTint = 0xe8dcc4;
    wallColor = 0x8c2323;
    trimColor = 0x1e293b;
    leafColor = 0xf472b6;
  } else if (season.biome === 'sciFiLab') {
    floorTint = 0xe0f2fe;
    wallColor = 0xf1f5f9;
    trimColor = 0x06b6d4;
    leafColor = 0x38bdf8;
  }

  // Main Sunlit Stone Courtyard Platform
  const court = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 3, 2.4, 32),
    createToonMaterial({ map: tex.stoneTile, color: floorTint })
  );
  court.position.y = 0.0;
  court.receiveShadow = true;
  addAnimeOutline(court, 0.03);
  group.add(court);

  // Fortress Castle Battlements along North/East/West perimeter (with wide dock opening at South!)
  const wallMat = createToonMaterial({ color: wallColor });
  const trimMat = createToonMaterial({ color: trimColor });
  const segCount = 16;
  for (let i = 0; i < segCount; i++) {
    const a = (i / segCount) * Math.PI * 2;
    const wx = Math.cos(a) * (radius - 1.4);
    const wz = Math.sin(a) * (radius - 1.4);
    // Keep wide open South Harbor Bridge entrance (+Z)
    if (wz > 22 && Math.abs(wx) < 11) continue;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.6, 2.2), wallMat);
    wall.position.set(wx, 3.0, wz);
    wall.rotation.y = -a + Math.PI / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    addAnimeOutline(wall, 0.032);
    group.add(wall);

    // Merlon crenellations on top of battlements
    for (let m = -1; m <= 1; m += 2) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 2.4), trimMat);
      const localOff = new THREE.Vector3(m * 2.5, 2.3, 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        -a + Math.PI / 2
      );
      merlon.position.copy(wall.position).add(localOff);
      merlon.rotation.y = wall.rotation.y;
      addAnimeOutline(merlon, 0.025);
      group.add(merlon);
    }

    obstacles.push({ x: wx, z: wz, r: 3.4, maxY: 8 });
  }

  // Corner Watchtowers framing the arena vista
  const towerPositions = [
    [-22, -22],
    [22, -22],
    [-26, 10],
    [26, 10]
  ];
  towerPositions.forEach(([tx, tz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.6, 11.0, 10), wallMat);
    tower.position.set(tx, 6.2, tz);
    tower.castShadow = true;
    addAnimeOutline(tower, 0.04);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 4.0, 10), trimMat);
    roof.position.set(tx, 13.7, tz);
    roof.castShadow = true;
    addAnimeOutline(roof, 0.04);
    group.add(tower, roof);
    obstacles.push({ x: tx, z: tz, r: 3.9, maxY: 16 });
  });

  // Wooden Bridge Overhang leading straight to South Harbor Dock (+Z = 32..39)
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.65, 16),
    createToonMaterial({ map: tex.woodBridge })
  );
  bridge.position.set(0, 0.92, 33.5);
  bridge.castShadow = true;
  bridge.receiveShadow = true;
  addAnimeOutline(bridge, 0.03);
  group.add(bridge);

  const postMat = createToonMaterial({ color: 0x5c3718 });
  [
    [-3.1, 29],
    [3.1, 29],
    [-3.1, 40],
    [3.1, 40]
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.8, 8), postMat);
    post.position.set(px, 1.4, pz);
    addAnimeOutline(post, 0.02);
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    lantern.position.set(px, 2.95, pz);
    group.add(post, lantern);
  });

  // Tropical Palm Trees around courtyard rim
  [
    [-16, 1.2, 16],
    [16, 1.2, 16],
    [-19, 1.2, -5],
    [19, 1.2, -5],
    [-11, 1.2, -23],
    [11, 1.2, -23]
  ].forEach(([px, py, pz]) => addPalmTree(group, px, py, pz, 1.05, leafColor));

  // Center raised dais & decorative stone arches
  const dais = new THREE.Mesh(
    new THREE.CylinderGeometry(6.2, 7.0, 0.55, 20),
    createToonMaterial({ color: season.isFinal ? 0xffd166 : 0xf1e1c6 })
  );
  dais.position.set(0, 1.22, -2);
  dais.receiveShadow = true;
  addAnimeOutline(dais, 0.025);
  group.add(dais);

  // 3 Treasure Flags (A, B, C) for OPBR Capture Objective!
  const flags = season.isFinal
    ? []
    : [
        buildTreasureFlag(group, 'A', new THREE.Vector3(-15, 1.2, 5)),
        buildTreasureFlag(group, 'B', new THREE.Vector3(0, 1.5, -2)),
        buildTreasureFlag(group, 'C', new THREE.Vector3(15, 1.2, -12))
      ];

  // Laugh Tale Triangulation Beams
  if (season.isFinal) {
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a3c, transparent: true, opacity: 0.65 });
    const target = new THREE.Vector3(0, 12, -14);
    [
      new THREE.Vector3(-80, 50, 70),
      new THREE.Vector3(80, 50, 70),
      new THREE.Vector3(-75, 50, -90),
      new THREE.Vector3(75, 50, -90)
    ].forEach((src) => {
      const dist = src.distanceTo(target);
      const geo = new THREE.CylinderGeometry(0.45, 0.45, dist, 8);
      geo.translate(0, dist / 2, 0);
      geo.rotateX(Math.PI / 2);
      const b = new THREE.Mesh(geo, beamMat);
      b.position.copy(src);
      b.lookAt(target);
      group.add(b);
    });
  }

  const getGroundHeight = (wx, wz) => {
    if (Math.abs(wx) <= 3.5 && wz >= 25.5 && wz <= 41.5) return 1.25;
    if (Math.hypot(wx, wz + 2) <= 6.2) return 1.5;
    return 1.2;
  };

  return {
    radius,
    obstacles,
    flags,
    spawnPos: new THREE.Vector3(0, 1.2, 22),
    shipDockPos: new THREE.Vector3(7.0, 0, 41),
    shipDockYaw: -Math.PI * 0.5,
    rewardPos: season.isFinal ? new THREE.Vector3(0, 1.5, -14) : new THREE.Vector3(0, 1.5, -2),
    getGroundHeight
  };
}
