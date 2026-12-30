import * as THREE from 'three';
import { createToonMaterial, addAnimeOutline } from '../../vfx/ToonMaterial.js';
import {
  buildLayeredIslandBase,
  createWaterfall,
  createShoreFoamRing,
  addInstancedPalms,
  addInstancedTrees,
  addInstancedCottages,
  addCoastalRocks,
  addFenceRun,
  addDistantMountains,
  buildTreasureFlag,
  getPathDirtTexture
} from '../IslandShaders.js';

function mkFlags(group, isFinal, positions) {
  if (isFinal) return [];
  const defaultPos = positions || [
    new THREE.Vector3(-15, 1.32, 6),
    new THREE.Vector3(0, 1.35, -3),
    new THREE.Vector3(15, 1.32, -11)
  ];
  return ['A', 'B', 'C'].map((id, i) => buildTreasureFlag(group, id, defaultPos[i]));
}

// =========================================================================
// 1. WINDMILL VILLAGE (S01 — East Blue / Foosha) — matches video 00:00
// =========================================================================
function buildWindmillVillage(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xf5dc9e,
    cliffColor: 0x8f6241,
    grassColor: 0x52bd56
  });

  // Distant coastal mountain peaks framing the horizon
  addDistantMountains(group, [
    [-75, -135, 34, 46],
    [0, -145, 42, 58],
    [72, -130, 32, 42]
  ], 0x567a8a, false);

  // Rolling emerald hills
  const hillMat = createToonMaterial({ color: 0x44a64a, flatShading: true });
  [
    [-16, 1.2, -12, 11, 4.4],
    [15, 1.2, -13, 10, 4.0],
    [0, 1.2, -23, 14, 5.4]
  ].forEach(([x, y, z, r, h]) => {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    hill.position.set(x, y, z);
    hill.scale.y = h / r;
    hill.receiveShadow = true;
    group.add(hill);
  });

  // Y-Shaped cream dirt path
  const pathMat = createToonMaterial({ map: getPathDirtTexture(), color: 0xf3e2b8 });
  [
    [-6, 1.34, -3, 3.8, 18, 0.52],
    [6, 1.34, -3, 3.8, 18, -0.52],
    [0, 1.34, 14, 4.2, 18, 0]
  ].forEach(([x, y, z, w, l, rot]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, l), pathMat);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rot;
    p.position.set(x, y, z);
    group.add(p);
  });

  // Wooden pasture fences along the rolling hills
  addFenceRun(group, [
    [-14, 1.35, 8], [-11, 1.35, 2], [-9, 1.35, -4], [-13, 1.35, -9]
  ]);
  addFenceRun(group, [
    [14, 1.35, 8], [11, 1.35, 2], [9, 1.35, -4], [13, 1.35, -9]
  ]);

  // 4 Detailed Stone-and-Timber Windmills with balconies & angled lattice sail blades
  const stoneMat = createToonMaterial({ color: 0xe6d9be, flatShading: true });
  const timberMat = createToonMaterial({ color: 0x7c5032, flatShading: true });
  const roofMat = createToonMaterial({ color: 0x78553b, flatShading: true });
  const bladeMat = createToonMaterial({ color: 0xfff8e7, side: THREE.DoubleSide });
  const millSpecs = [
    [-18, 1.3, -11, 0.35],
    [17, 1.3, -12, -0.35],
    [-9, 2.0, -21, 0.14],
    [10, 1.8, -21, -0.18]
  ];
  millSpecs.forEach(([x, y, z, ry], idx) => {
    const mill = new THREE.Group();
    mill.position.set(x, y, z);
    mill.rotation.y = ry;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.85, 2.2, 8), stoneMat);
    base.position.y = 1.1;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.3, 8.2, 8), stoneMat);
    tower.position.y = 5.4;
    tower.castShadow = true;
    addAnimeOutline(tower, 0.03);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.45, 8), timberMat);
    belt.position.y = 3.2;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 0.3), timberMat);
    door.position.set(0, 0.8, 2.55);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.05, 2.4, 8), roofMat);
    cap.position.y = 10.6;
    addAnimeOutline(cap, 0.028);

    const hub = new THREE.Group();
    hub.position.set(0, 8.2, 1.85);
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.7, 8), timberMat);
    hubCap.rotation.x = Math.PI / 2;
    hub.add(hubCap);
    for (let b = 0; b < 4; b++) {
      const armGrp = new THREE.Group();
      armGrp.rotation.z = (b * Math.PI) / 2 + 0.3;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.9, 0.14), timberMat);
      spar.position.y = 2.45;
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.85, 0.06), bladeMat);
      cloth.position.set(0.55, 2.75, 0.04);
      cloth.rotation.y = 0.22;
      armGrp.add(spar, cloth);
      hub.add(armGrp);
    }
    mill.add(base, tower, belt, door, cap, hub);
    group.add(mill);
    obstacles.push({ x, z, r: 2.7, maxY: 12 });
    animators.push({
      update(dt) {
        hub.rotation.z += dt * (0.85 + idx * 0.14);
      }
    });
  });

  // Back valley cottages + lush green tree clusters + coastal boulders
  addInstancedCottages(group, [
    [-20, 1.3, 9, 0.45, 0xd64545, 0.88],
    [20, 1.3, 8, -0.35, 0x2b7de9, 0.88],
    [-4, 1.3, -24, 0.1, 0xd64545, 0.65],
    [4, 1.3, -25, -0.1, 0x2b7de9, 0.65]
  ]);
  addInstancedTrees(group, [
    [-24, 1.3, 12, 1.15], [24, 1.3, 12, 1.05], [-25, 1.3, -5, 1.25],
    [25, 1.3, -7, 1.15], [-13, 1.3, -25, 1.35], [14, 1.3, -24, 1.3],
    [-12, 1.3, 4, 0.72], [12, 1.3, 3, 0.78], [-22, 1.3, 1, 0.95], [22, 1.3, 0, 0.95]
  ]);
  addCoastalRocks(group, [
    [-28, 0.9, 18, 2.8, 1.8, 2.4], [29, 0.8, 17, 3.1, 1.9, 2.2],
    [-31, 0.9, -4, 3.2, 2.2, 2.6], [31, 0.9, -6, 3.0, 2.0, 2.5],
    [-16, 0.8, 29, 2.4, 1.4, 2.0], [18, 0.8, 28, 2.6, 1.5, 2.1]
  ], 0x876246);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// 2. HILLSIDE HARBOR (S02 / S05 / S07 / S22) — matches video 00:01
// =========================================================================
function buildHillsideHarbor(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xf2d9a0,
    cliffColor: 0x8b6246,
    grassColor: 0x4ba856
  });

  addDistantMountains(group, [
    [-70, -135, 30, 42],
    [55, -140, 36, 48]
  ], 0x628395, false);

  // Sloped terraced headland rising to a grassy-rocky peak on the right/north side
  const peakBase = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 15.5, 5.5, 9),
    createToonMaterial({ color: 0x4ba856, flatShading: true })
  );
  peakBase.position.set(14, 3.8, -14);
  const peak = new THREE.Mesh(
    new THREE.ConeGeometry(10.5, 14, 8),
    createToonMaterial({ color: 0x448d4e, flatShading: true })
  );
  peak.position.set(14, 12.2, -16);
  peak.castShadow = true;
  addAnimeOutline(peak, 0.035);
  group.add(peakBase, peak);
  obstacles.push({ x: 14, z: -16, r: 6.2, maxY: 18 });

  // Dense tiered colorful cottages stepping up the hillside!
  addInstancedCottages(group, [
    [-19, 1.3, 12, 0.5, 0xd64545, 0.88],
    [-13, 1.3, 14, 0.35, 0x2563eb, 0.84],
    [-19, 1.3, 3, 0.4, 0xd97706, 0.92],
    [-12, 1.3, 3, 0.25, 0xd64545, 0.85],
    [-17, 1.3, -6, 0.2, 0x2563eb, 0.92],
    [-9, 1.3, -9, 0.1, 0x16a34a, 0.88],
    [-1, 1.3, -15, 0.0, 0xd97706, 0.95],
    [12, 1.3, 11, -0.4, 0xd64545, 0.92],
    [19, 1.3, 6, -0.5, 0x2563eb, 0.88],
    [14, 6.2, -11, -0.2, 0xd64545, 0.82] // Summit cottage!
  ]);
  addInstancedTrees(group, [
    [-24, 1.3, 10, 1.0], [-24, 1.3, -2, 1.15], [24, 1.3, 11, 1.15],
    [23, 1.3, -4, 1.2], [6, 1.3, -23, 1.25], [-4, 1.3, -24, 1.18],
    [18, 6.1, -15, 0.95], [10, 6.1, -15, 0.9]
  ]);
  addCoastalRocks(group, [
    [-29, 0.9, 16, 2.8, 1.7, 2.2], [29, 0.9, 14, 3.0, 2.1, 2.4],
    [29, 1.0, -10, 3.5, 2.6, 2.8], [-28, 0.9, -12, 2.8, 1.9, 2.5]
  ], 0x7c5a44);

  // Moored fishing boat next to pier
  const boat = new THREE.Group();
  const bHull = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.75, 4.0),
    createToonMaterial({ color: 0x8f562b })
  );
  const bMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6),
    createToonMaterial({ color: 0x5c3718 })
  );
  bMast.position.y = 1.2;
  boat.add(bHull, bMast);
  boat.position.set(-7.8, 0.4, 34);
  addAnimeOutline(bHull, 0.025);
  group.add(boat);
  animators.push({
    update(dt, time) {
      boat.position.y = 0.4 + Math.sin(time * 2) * 0.18;
      boat.rotation.z = Math.sin(time * 1.6) * 0.08;
    }
  });

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// 3. PAGODA GROVE (S04 / S12 / S17 / S19) — matches video 00:02
// =========================================================================
function buildPagodaGrove(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xf4dca1,
    cliffColor: 0xa8643a,
    grassColor: 0x4ba84f
  });

  addDistantMountains(group, [
    [-75, -135, 32, 40],
    [70, -135, 34, 44]
  ], 0x5b8294, false);

  // Grand rectangular stone fortress courtyard with crenellated walls & corner turrets
  const stoneMat = createToonMaterial({ color: 0xd8cdb8, flatShading: true });
  const court = new THREE.Mesh(new THREE.BoxGeometry(26, 1.8, 17), stoneMat);
  court.position.set(0, 1.6, -12);
  court.receiveShadow = true;
  addAnimeOutline(court, 0.025);
  group.add(court);

  // Corner turrets & curtain walls
  [
    [-12.5, -4], [12.5, -4], [-12.5, -20], [12.5, -20]
  ].forEach(([tx, tz]) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(2.8, 5.4, 2.8), stoneMat);
    t.position.set(tx, 4.4, tz);
    addAnimeOutline(t, 0.022);
    group.add(t);
    obstacles.push({ x: tx, z: tz, r: 1.8, maxY: 8 });
  });
  [
    [0, -20, 24, 3.6, 1.6],
    [-12.5, -12, 1.6, 3.6, 15],
    [12.5, -12, 1.6, 3.6, 15]
  ].forEach(([wx, wz, ww, wh, wd]) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), stoneMat);
    w.position.set(wx, 3.8, wz);
    group.add(w);
  });

  // Grand staircase & turquoise reflecting pool in front of courtyard
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.2, 3.4), stoneMat);
  stairs.position.set(0, 1.65, -2.5);
  const pool = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 4.6, 0.2, 20),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
  );
  pool.position.set(0, 1.38, 4.8);
  group.add(stairs, pool);

  // 5-Tier Curved-Roof Blue/Red Pagoda with Gold Finial Spire
  const pagoda = new THREE.Group();
  pagoda.position.set(0, 2.5, -13);
  const bodyMat = createToonMaterial({ color: 0xb91c1c, flatShading: true });
  const roofMat = createToonMaterial({ color: 0x1e40af, flatShading: true });
  const goldMat = createToonMaterial({ color: 0xfacc15, flatShading: true });
  for (let t = 0; t < 5; t++) {
    const s = 1 - t * 0.15;
    const tb = new THREE.Mesh(new THREE.BoxGeometry(5.8 * s, 2.1, 5.8 * s), bodyMat);
    tb.position.y = t * 2.4 + 1.05;
    tb.castShadow = true;
    addAnimeOutline(tb, 0.024);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(5.9 * s, 1.2, 4), roofMat);
    rf.position.y = t * 2.4 + 2.45;
    rf.rotation.y = Math.PI / 4;
    addAnimeOutline(rf, 0.024);
    pagoda.add(tb, rf);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, 3.2, 6), goldMat);
  spire.position.y = 14.5;
  pagoda.add(spire);
  group.add(pagoda);
  obstacles.push({ x: 0, z: -13, r: 3.4, maxY: 18 });

  // Lush palm groves + golden-orange fruit trees + colorful coastal harbor cottages
  addInstancedPalms(group, [
    [-21, 1.3, 12, 1.1], [21, 1.3, 12, 1.1], [-24, 1.3, -1, 1.15],
    [24, 1.3, -1, 1.15], [-20, 1.3, -16, 1.2], [20, 1.3, -16, 1.2],
    [-16, 1.3, 18, 0.95], [16, 1.3, 18, 0.95]
  ]);
  addInstancedTrees(group, [
    [-17, 1.3, 4, 0.85], [17, 1.3, 4, 0.85], [-18, 1.3, -5, 0.9], [18, 1.3, -5, 0.9]
  ], 0x6b4226, 0xf59e0b);
  addInstancedCottages(group, [
    [-18, 1.3, 17, 0.35, 0xd64545, 0.88],
    [-11, 1.3, 18, 0.2, 0x2563eb, 0.85],
    [11, 1.3, 18, -0.2, 0xd97706, 0.88],
    [18, 1.3, 17, -0.35, 0xd64545, 0.85]
  ]);
  addCoastalRocks(group, [
    [-28, 0.9, 17, 2.7, 1.6, 2.2], [28, 0.9, 16, 2.9, 1.7, 2.3]
  ], 0x9b5f3a);

  return {
    radius,
    flags: mkFlags(group, season.isFinal, [
      new THREE.Vector3(-12, 1.32, 8),
      new THREE.Vector3(0, 2.5, -5),
      new THREE.Vector3(12, 1.32, 8)
    ]),
    getGroundHeight: (x, z) => {
      if (Math.abs(x) <= 3.3 && z >= 26 && z <= 41) return 1.25;
      if (Math.abs(x) <= 13 && z <= -3.5 && z >= -20.5) return 2.5;
      return 1.32;
    }
  };
}

// =========================================================================
// 4. SNOW PEAK PORT (S03 — Drum Kingdom / Loguetown) — matches video 00:03
// =========================================================================
function buildSnowPeakPort(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xdcebf7,
    cliffColor: 0x52637a,
    grassColor: 0xf1f7fc,
    pathColor: 0xcbd5e1
  });

  // Distant snowy horizon peaks
  addDistantMountains(group, [
    [-75, -135, 34, 48],
    [72, -135, 36, 52]
  ], 0x546e85, true);

  // 3 Jagged Snow-Capped Mountain Peaks
  const rockMat = createToonMaterial({ color: 0x475569, flatShading: true });
  const snowMat = createToonMaterial({ color: 0xffffff, flatShading: true });
  [
    [0, 14, -20, 10.2, 26],
    [-15, 10.5, -18, 8.2, 19],
    [15, 10.5, -18, 8.2, 19]
  ].forEach(([x, y, z, r, h]) => {
    const pk = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
    pk.position.set(x, y, z);
    pk.castShadow = true;
    addAnimeOutline(pk, 0.036);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.48, h * 0.45, 7), snowMat);
    cap.position.set(x, y + h * 0.3, z);
    group.add(pk, cap);
    obstacles.push({ x, z, r: r * 0.65, maxY: h });
  });

  // Fairy-tale multi-tower Castle perched on center peak + red fluttering flag
  const castleMat = createToonMaterial({ color: 0xe2e8f0, flatShading: true });
  const roofMat = createToonMaterial({ color: 0x2563eb, flatShading: true });
  const castleMain = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.4, 4.2), castleMat);
  castleMain.position.set(0, 26.8, -20);
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 6), rockMat);
  flagPole.position.set(0, 32.8, -20);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.2),
    createToonMaterial({ color: 0xdc2626, side: THREE.DoubleSide })
  );
  flag.position.set(1.1, 33.8, -20);
  [-2.6, 2.6].forEach((tx) => {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 6.2, 8), castleMat);
    tw.position.set(tx, 27.5, -19.2);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(1.65, 2.8, 8), roofMat);
    rf.position.set(tx, 31.8, -19.2);
    group.add(tw, rf);
  });
  const cCenter = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.4, 6), roofMat);
  cCenter.position.set(0, 30.6, -20);
  group.add(castleMain, cCenter, flagPole, flag);

  // Paved central stone plaza + raised wooden execution scaffold
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(13.5, 14.0, 0.25, 20),
    createToonMaterial({ color: 0xd4dbe4, flatShading: true })
  );
  plaza.position.set(0, 1.35, 6);
  group.add(plaza);

  const scaffold = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 1.45, 5.8),
    createToonMaterial({ color: 0x6b3e1d })
  );
  scaffold.position.set(0, 1.95, 6);
  addAnimeOutline(scaffold, 0.025);
  group.add(scaffold);

  // Semicircular coastal harbor town ringing the plaza
  addInstancedCottages(group, [
    [-19, 1.3, 12, 0.6, 0x0284c7, 0.9],
    [-21, 1.3, 3, 0.4, 0x1e3a8a, 0.88],
    [-18, 1.3, -6, 0.2, 0xd64545, 0.85],
    [19, 1.3, 12, -0.6, 0x0284c7, 0.9],
    [21, 1.3, 3, -0.4, 0xd97706, 0.88],
    [18, 1.3, -6, -0.2, 0x991b1b, 0.85]
  ]);
  addInstancedTrees(group, [
    [-24, 1.3, 15, 1.15], [24, 1.3, 15, 1.15], [-24, 1.3, -9, 1.2], [24, 1.3, -9, 1.2]
  ], 0x3b2f2f, 0x1e6091, true);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => {
      if (Math.abs(x) <= 3.3 && z >= 26 && z <= 41) return 1.25;
      if (Math.abs(x) <= 3.0 && z >= 3.0 && z <= 9.0) return 2.68;
      return 1.35;
    }
  };
}

// =========================================================================
// 5. SKULL JUNGLE (S18 — Jaya / Skull Island) — matches video 00:04
// =========================================================================
function buildSkullJungle(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xf4dca1,
    cliffColor: 0xb25c2b,
    grassColor: 0x2f8f46
  });

  // High jungle cliff ridge behind skull
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(28, 7.5, 14),
    createToonMaterial({ color: 0xa4572c, flatShading: true })
  );
  ridge.position.set(0, 4.5, -18);
  group.add(ridge);

  // Giant Mossy White Stone Skull embedded into central ridge!
  const skullGroup = new THREE.Group();
  skullGroup.position.set(-4, 8.6, -14.5);
  skullGroup.rotation.y = 0.25;
  const boneMat = createToonMaterial({ color: 0xebe6d6, flatShading: true });
  const socketMat = new THREE.MeshBasicMaterial({ color: 0x121218 });

  const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(7.2, 1), boneMat);
  cranium.scale.set(1.08, 1.1, 0.92);
  addAnimeOutline(cranium, 0.04);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, 5.2), boneMat);
  jaw.position.set(0, -5.2, 2.2);
  addAnimeOutline(jaw, 0.032);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(1.75, 10, 8), socketMat);
  eyeL.position.set(-2.6, 0.2, 5.9);
  const eyeR = eyeL.clone();
  eyeR.position.x = 2.6;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.1, 4), socketMat);
  nose.position.set(0, -2.0, 6.2);
  skullGroup.add(cranium, jaw, eyeL, eyeR, nose);
  // Teeth slits
  for (let t = -2; t <= 2; t++) {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 0.4), socketMat);
    slit.position.set(t * 1.15, -5.3, 4.85);
    skullGroup.add(slit);
  }
  group.add(skullGroup);
  obstacles.push({ x: -4, z: -14.5, r: 7.5, maxY: 16 });

  // Wide turquoise waterfall pouring down cliff face into sheltered sandy cove
  const wf = createWaterfall({ width: 8.5, height: 10.5 });
  wf.group.position.set(8, 9.8, -11.2);
  wf.group.rotation.y = -0.18;
  group.add(wf.group);
  animators.push(wf);

  // Dense emerald jungle canopy & palms
  addInstancedTrees(group, [
    [-19, 1.3, 12, 1.35], [19, 1.3, 12, 1.35], [-23, 1.3, 0, 1.45], [23, 1.3, 0, 1.45],
    [-18, 1.3, -10, 1.4], [18, 1.3, -7, 1.4], [-21, 1.3, -18, 1.55], [21, 1.3, -18, 1.55],
    [-11, 8.2, -19, 1.25], [11, 8.2, -19, 1.3]
  ], 0x5c3718, 0x1e7e34);
  addInstancedPalms(group, [
    [-16, 1.3, 20, 1.05], [16, 1.3, 20, 1.05], [14, 1.3, 2, 1.1]
  ]);
  addCoastalRocks(group, [
    [-26, 0.9, 18, 3.0, 2.0, 2.5], [26, 0.9, 18, 3.2, 2.1, 2.6]
  ], 0x9c5328);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// 6. ABYSS REEF (S15 — Fish-Man Island) — matches video 00:05
// =========================================================================
function buildAbyssReef(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xf7e3cf,
    cliffColor: 0x0e7490,
    grassColor: 0x2dd4bf,
    foamColor: 0xa5f3fc
  });

  // Central golden temple spire on upper tier
  const temple = new THREE.Mesh(
    new THREE.ConeGeometry(5.5, 11.5, 8),
    createToonMaterial({ color: 0xf59e0b, flatShading: true })
  );
  temple.position.set(0, 7.0, -14);
  addAnimeOutline(temple, 0.03);
  group.add(temple);
  obstacles.push({ x: 0, z: -14, r: 4.5, maxY: 14 });

  // Glowing magenta/cyan coral reef abyss center + Translucent Rainbow Arc!
  const reefGlow = new THREE.Mesh(
    new THREE.RingGeometry(4.8, 12.5, 28),
    new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  reefGlow.rotation.x = -Math.PI / 2;
  reefGlow.position.set(0, 1.38, -5);
  group.add(reefGlow);

  const rainbowColors = [0xff4d6d, 0xffd166, 0x4ade80, 0x38bdf8, 0xa855f7];
  rainbowColors.forEach((hex, idx) => {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(13.5 + idx * 0.65, 0.32, 6, 32, Math.PI),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.7 })
    );
    arc.position.set(0, 1.5, -14);
    group.add(arc);
  });

  // 4 Wide radial waterfalls cascading off edges into glowing reef abyss
  [0, 1, 2, 3].forEach((i) => {
    const a = (i / 4) * Math.PI * 2 + 0.75;
    const wf = createWaterfall({ width: 6.8, height: 11.0, color: 0x67e8f9 });
    wf.group.position.set(Math.cos(a) * 30.5, 1.35, Math.sin(a) * 30.5);
    wf.group.rotation.y = -a + Math.PI / 2;
    group.add(wf.group);
    animators.push(wf);
  });

  addInstancedPalms(group, [
    [-20, 1.3, 12, 1.15], [20, 1.3, 12, 1.15], [-22, 1.3, -12, 1.2], [22, 1.3, -12, 1.2]
  ], 0xec4899);
  addInstancedCottages(group, [
    [-16, 1.3, 17, 0.3, 0x0ea5e9, 0.8],
    [16, 1.3, 17, -0.3, 0xd946ef, 0.8]
  ]);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// 7. CANAL CITADEL (S08 / S09 — Water Seven / Enies Lobby) — matches video 00:06
// =========================================================================
function buildCanalCitadel(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xe2e8f0,
    cliffColor: 0x5c6f82,
    grassColor: 0x6ab36d,
    pathColor: 0xf1f5f9
  });

  // Concentric turquoise water canal ring + inner stone bastion ring
  const canal = new THREE.Mesh(
    new THREE.RingGeometry(15.2, 21.6, 40),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide })
  );
  canal.rotation.x = -Math.PI / 2;
  canal.position.y = 1.35;
  group.add(canal);

  const innerWall = new THREE.Mesh(
    new THREE.RingGeometry(14.5, 15.3, 40),
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide })
  );
  innerWall.rotation.x = -Math.PI / 2;
  innerWall.position.y = 1.37;
  group.add(innerWall);

  // Arched stone bridges crossing the canal at N/S/E/W
  const bridgeMat = createToonMaterial({ color: 0xf8fafc, flatShading: true });
  [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((a) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 7.6), bridgeMat);
    b.position.set(Math.sin(a) * 18.4, 1.56, Math.cos(a) * 18.4);
    b.rotation.y = a;
    addAnimeOutline(b, 0.025);
    group.add(b);
  });

  // Central twin-tower stone gateway + arched bridge + turquoise fountain
  const towerMat = createToonMaterial({ color: 0xf1f5f9, flatShading: true });
  const roofMat = createToonMaterial({ color: 0x334155, flatShading: true });
  [-5.4, 5.4].forEach((tx) => {
    const tw = new THREE.Mesh(new THREE.BoxGeometry(3.4, 12.2, 3.4), towerMat);
    tw.position.set(tx, 7.0, -14.5);
    tw.castShadow = true;
    addAnimeOutline(tw, 0.03);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(2.9, 3.6, 4), roofMat);
    rf.position.set(tx, 14.9, -14.5);
    rf.rotation.y = Math.PI / 4;
    group.add(tw, rf);
    obstacles.push({ x: tx, z: -14.5, r: 2.3, maxY: 16 });
  });
  const archSpan = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.2, 2.8), towerMat);
  archSpan.position.set(0, 10.6, -14.5);
  const fountain = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.1, 0.5, 18),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
  );
  fountain.position.set(0, 1.52, -7.2);
  group.add(archSpan, fountain);

  // Massive wide front cliff waterfall plunging into deep ocean pit
  const bigFall = createWaterfall({ width: 14, height: 15, color: 0x67e8f9 });
  bigFall.group.position.set(0, 1.35, -31.8);
  bigFall.group.rotation.y = Math.PI;
  group.add(bigFall.group);
  animators.push(bigFall);

  // Neat classical white villas with slate-blue roofs lining the inner ring
  addInstancedCottages(group, [
    [-11, 1.3, -4, 0.4, 0x334155, 0.88], [11, 1.3, -4, -0.4, 0x334155, 0.88],
    [-10, 1.3, 6, 0.3, 0x475569, 0.84], [10, 1.3, 6, -0.3, 0x475569, 0.84],
    [-25, 1.3, 4, 0.4, 0x334155, 0.85], [25, 1.3, 4, -0.4, 0x334155, 0.85],
    [-25, 1.3, -8, 0.2, 0x475569, 0.85], [25, 1.3, -8, -0.2, 0x475569, 0.85]
  ]);
  addDistantMountains(group, [
    [-82, -135, 32, 46],
    [82, -135, 30, 42]
  ], 0x475569, false);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.35)
  };
}

// =========================================================================
// 8. GOTHIC SHIP-CASTLE (S10 / S13 — Thriller Bark) — matches video 00:07
// =========================================================================
function buildGothicShipCastle(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    hasSandBeach: false,
    cliffColor: 0x261d24,
    grassColor: 0x312a38,
    foamColor: 0x94a3b8,
    pathColor: 0x475569
  });

  // Distant jagged gothic sea-stack spires silhouetted in the storm mist
  addDistantMountains(group, [
    [-75, -130, 22, 58],
    [74, -125, 24, 54],
    [0, -155, 30, 62]
  ], 0x1f2937, false);

  // Colossal dark-timber pirate ship hull outer walls framing the island
  const hullMat = createToonMaterial({ color: 0x3b2218, flatShading: true });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - 3.5, 2.3, 6, 20), hullMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 2.6;
  addAnimeOutline(rim, 0.03);
  const bowsprit = new THREE.Mesh(new THREE.ConeGeometry(1.1, 14, 6), hullMat);
  bowsprit.rotation.x = Math.PI * 0.42;
  bowsprit.position.set(0, 6.2, -33);
  group.add(rim, bowsprit);

  // Jagged multi-spire gothic castle with softly glowing amber windows
  const spireMat = createToonMaterial({ color: 0x1e1b2e, flatShading: true });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  [
    [0, 12.5, -16, 4.4, 20],
    [-9.5, 9.0, -18, 2.7, 14],
    [9.5, 9.0, -18, 2.7, 14],
    [-5.0, 11.0, -13.5, 1.9, 16],
    [5.0, 11.0, -13.5, 1.9, 16]
  ].forEach(([x, y, z, r, h]) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, h * 0.62, 6), spireMat);
    body.position.set(x, y * 0.6, z);
    addAnimeOutline(body, 0.036);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.12, h * 0.64, 6), spireMat);
    roof.position.set(x, y + 3.4, z);
    addAnimeOutline(roof, 0.036);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.9, 0.38), winMat);
    win.position.set(x, y * 0.72, z + r * 0.86);
    group.add(body, roof, win);
    obstacles.push({ x, z, r: r * 0.85, maxY: 24 });
  });

  // Low-lying pale fog rings over dark water
  const fogRing = new THREE.Mesh(
    new THREE.RingGeometry(radius - 2, radius + 16, 32),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
  );
  fogRing.rotation.x = -Math.PI / 2;
  fogRing.position.y = 0.6;
  group.add(fogRing);

  // Twisted leafless black dead trees
  addInstancedTrees(group, [
    [-20, 1.3, 12, 1.15], [20, 1.3, 12, 1.15], [-22, 1.3, -4, 1.35], [22, 1.3, -4, 1.35],
    [-14, 1.3, 18, 0.95], [14, 1.3, 18, 0.95]
  ], 0x111116, 0x262030, true);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// 9. GIANT MANGROVE (S11 — Sabaody Archipelago) — matches video 00:08
// =========================================================================
function buildGiantMangrove(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xf4dca1,
    cliffColor: 0x7c5c3e,
    grassColor: 0x52c26e
  });

  // 1 Colossal Ancient Mangrove Tree with sweeping buttress roots (run under arches!)
  const trunkMat = createToonMaterial({ color: 0x6b4423, flatShading: true });
  const canopyMat = createToonMaterial({ color: 0x2ea043, flatShading: true });
  const canopyLight = createToonMaterial({ color: 0x4cc45d, flatShading: true });

  const giantTrunk = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.4, 20, 10), trunkMat);
  giantTrunk.position.set(0, 16, -6);
  giantTrunk.castShadow = true;
  addAnimeOutline(giantTrunk, 0.036);

  // Layered wide Ghibli canopy puffs
  const canopyMain = new THREE.Mesh(new THREE.IcosahedronGeometry(15, 1), canopyMat);
  canopyMain.position.set(0, 27.5, -6);
  canopyMain.scale.set(1.15, 0.56, 1.05);
  const canopyL = new THREE.Mesh(new THREE.IcosahedronGeometry(9.5, 1), canopyLight);
  canopyL.position.set(-11, 25.5, -3);
  canopyL.scale.y = 0.55;
  const canopyR = new THREE.Mesh(new THREE.IcosahedronGeometry(9.8, 1), canopyLight);
  canopyR.position.set(11, 25.5, -4);
  canopyR.scale.y = 0.55;
  group.add(giantTrunk, canopyMain, canopyL, canopyR);

  // Sweeping arched buttress roots framing center Flag B
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const root = new THREE.Mesh(new THREE.TorusGeometry(9.8, 1.0, 7, 14, Math.PI * 0.55), trunkMat);
    root.position.set(0, 1.3, -6);
    root.rotation.y = a;
    addAnimeOutline(root, 0.028);
    group.add(root);
  }

  // Hanging mangrove vines
  const vineMat = createToonMaterial({ color: 0x22863a });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 10 + (i % 3) * 3, 5), vineMat);
    v.position.set(Math.cos(a) * 12, 20.5, -6 + Math.sin(a) * 12);
    group.add(v);
  }

  // Waterfall pouring through mangrove roots
  const wf = createWaterfall({ width: 5.0, height: 12.5, color: 0x7dd3fc });
  wf.group.position.set(0, 13.8, -10.2);
  group.add(wf.group);
  animators.push(wf);

  // Continuous emitter spawning giant translucent iridescent soap bubbles!
  const bubbles = [];
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.45
  });
  for (let i = 0; i < 20; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.9 + (i % 4) * 0.45, 12, 10), bubbleMat);
    b.position.set((Math.random() - 0.5) * 42, 2 + Math.random() * 24, (Math.random() - 0.5) * 42);
    group.add(b);
    bubbles.push({
      mesh: b,
      speed: 1.6 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      baseX: b.position.x
    });
  }
  animators.push({
    update(dt, time) {
      for (const b of bubbles) {
        b.mesh.position.y += b.speed * dt;
        b.mesh.position.x = b.baseX + Math.sin(time * 1.2 + b.phase) * 1.8;
        if (b.mesh.position.y > 33) b.mesh.position.y = 2.0;
      }
    }
  });

  addInstancedPalms(group, [
    [-21, 1.3, 14, 1.05], [21, 1.3, 14, 1.05], [-24, 1.3, -8, 1.1], [24, 1.3, -8, 1.1],
    [-16, 1.3, 18, 0.9], [16, 1.3, 18, 0.9]
  ]);
  addInstancedCottages(group, [
    [-22, 1.3, 6, 0.3, 0xd64545, 0.78],
    [22, 1.3, 6, -0.3, 0x2563eb, 0.78]
  ]);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// 10. ICEBERG FORTRESS (S14 / S16 / S20 — Marineford / Wano Bay)
// =========================================================================
function buildIcebergFortress(group, season, animators, obstacles) {
  const isMarineford = season.id === 'S14';
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xe2effa,
    cliffColor: 0x475569,
    grassColor: isMarineford ? 0xe6f2fc : 0xdbeafe,
    foamColor: 0xe0f2fe
  });

  // Towering snow-capped volcanic mountain backing crescent keep
  const volcano = new THREE.Mesh(
    new THREE.ConeGeometry(14, 24, 8),
    createToonMaterial({ color: 0x334155, flatShading: true })
  );
  volcano.position.set(0, 12.5, -24);
  const snowCap = new THREE.Mesh(
    new THREE.ConeGeometry(6.5, 10, 8),
    createToonMaterial({ color: 0xffffff, flatShading: true })
  );
  snowCap.position.set(0, 19.5, -24);
  group.add(volcano, snowCap);
  obstacles.push({ x: 0, z: -24, r: 9.0, maxY: 25 });

  // Tiered Japanese central keep (pushed slightly back for the Execution Scaffold!)
  const keepZ = isMarineford ? -19.5 : -12;
  const keepBody = new THREE.Mesh(
    new THREE.BoxGeometry(10, 7, 6.5),
    createToonMaterial({ color: 0xf8fafc, flatShading: true })
  );
  keepBody.position.set(0, 4.8, keepZ);
  addAnimeOutline(keepBody, 0.03);
  const keepRoof = new THREE.Mesh(
    new THREE.ConeGeometry(8.5, 2.8, 4),
    createToonMaterial({ color: 0x1e3a8a, flatShading: true })
  );
  keepRoof.position.set(0, 9.7, keepZ);
  keepRoof.rotation.y = Math.PI / 4;
  group.add(keepBody, keepRoof);
  obstacles.push({ x: 0, z: keepZ, r: 4.5, maxY: 12 });

  // Giant faceted crystalline blue icebergs flanking left & right
  const iceMat = createToonMaterial({ color: 0x67e8f9, flatShading: true });
  [
    [-38, 0, 18, 9, 20],
    [38, 0, 18, 10, 22],
    [-42, 0, -6, 8, 18],
    [42, 0, -6, 8.5, 19]
  ].forEach(([x, y, z, r, h]) => {
    const berg = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), iceMat);
    berg.position.set(x, h * 0.42, z);
    berg.rotation.z = (x < 0 ? 1 : -1) * 0.14;
    addAnimeOutline(berg, 0.04);
    group.add(berg);
  });

  if (isMarineford) {
    // TWIN TRANSLUCENT-BLUE FROZEN TSUNAMI ICE WALLS curving around harbor flanks!
    const tsunamiMat = createToonMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      flatShading: true,
      side: THREE.DoubleSide
    });
    const crestMat = createToonMaterial({ color: 0xe0f2fe, flatShading: true });
    [-1, 1].forEach((side) => {
      const waveWall = new THREE.Mesh(
        new THREE.CylinderGeometry(14, 16, 22, 10, 1, true, side < 0 ? 0 : Math.PI, Math.PI * 0.75),
        tsunamiMat
      );
      waveWall.position.set(side * 30, 10.5, 16);
      waveWall.rotation.z = side * 0.24;
      group.add(waveWall);

      const crest = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 26), crestMat);
      crest.position.set(side * 32, 20.5, 16);
      crest.rotation.y = side * -0.18;
      group.add(crest);
    });

    // THE MOBY DICK — Whitebeard's giant white whale-prow flagship behind Luffy's spawn!
    const moby = new THREE.Group();
    moby.position.set(-14, 1.4, 34);
    moby.rotation.y = Math.PI * 0.35;
    const wbWhite = createToonMaterial({ color: 0xf8fafc, flatShading: true });
    const wbWood = createToonMaterial({ color: 0x7c4a2d, flatShading: true });
    const wbSailMat = createToonMaterial({ color: 0xfff8eb, side: THREE.DoubleSide });
    const mobyHull = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.8, 18.5), wbWhite);
    mobyHull.position.y = 1.9;
    addAnimeOutline(mobyHull, 0.03);
    const whaleProw = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 10), wbWhite);
    whaleProw.scale.set(0.95, 0.85, 1.75);
    whaleProw.position.set(0, 2.6, -10.5);
    const whaleFinL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 2.4), wbWhite);
    whaleFinL.position.set(-4.2, 1.2, -6.5);
    whaleFinL.rotation.y = 0.4;
    const whaleFinR = whaleFinL.clone();
    whaleFinR.position.x = 4.2;
    whaleFinR.rotation.y = -0.4;
    [-3.2, 3.2].forEach((mz) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 12.5, 8), wbWood);
      m.position.set(0, 8.8, mz);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 4.6), wbSailMat);
      sail.position.set(0, 9.8, mz - 0.5);
      moby.add(m, sail);
    });
    moby.add(mobyHull, whaleProw, whaleFinL, whaleFinR);
    group.add(moby);
  }

  if (!isMarineford) {
    return {
      radius,
      flags: mkFlags(group, season.isFinal),
      getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
    };
  }

  // ---- S14 MARINEFORD: PARAMOUNT WAR SIEGE ARCHITECTURE & ATMOSPHERE ----
  const wallMat = createToonMaterial({ color: 0xcbd5e1, flatShading: true });
  const trimMat = createToonMaterial({ color: 0x1e3a8a, flatShading: true });
  const woodMat = createToonMaterial({ color: 0x7c4a2d, flatShading: true });
  const goldMat = createToonMaterial({ color: 0xf59e0b, flatShading: true });
  const crimsonMat = createToonMaterial({ color: 0xb91c1c, flatShading: true });

  // Curved crescent siege walls framing Plaza (leaving center gate opening at x ∈ [-5.2, 5.2])
  [
    [-13.5, -7.2, 16, 4.2, 2.2, 0.22],
    [13.5, -7.2, 16, 4.2, 2.2, -0.22]
  ].forEach(([x, z, w, h, d, ry]) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.set(x, 1.32 + h * 0.5, z);
    wall.rotation.y = ry;
    wall.castShadow = true;
    wall.receiveShadow = true;
    addAnimeOutline(wall, 0.025);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.65, d + 0.4), trimMat);
    cap.position.set(x, 1.32 + h + 0.2, z);
    cap.rotation.y = ry;
    group.add(wall, cap);
  });

  // Flanking fortress watchtowers
  [-21, 21].forEach((tx) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 8.2, 8), wallMat);
    tower.position.set(tx, 5.4, -9.5);
    addAnimeOutline(tower, 0.028);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.4, 8), trimMat);
    roof.position.set(tx, 10.6, -9.5);
    group.add(tower, roof);
    obstacles.push({ x: tx, z: -9.5, r: 2.6, maxY: 12 });
  });

  // Frozen ice plaza crack decals / bay boundary stripe
  const bayIce = new THREE.Mesh(
    new THREE.RingGeometry(18.5, 20.0, 28),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  bayIce.rotation.x = -Math.PI / 2;
  bayIce.position.set(0, 1.35, 11);
  group.add(bayIce);

  // Fortress Gate Energy Barrier (breaks when Flag B is captured!)
  const gateBarrier = new THREE.Group();
  const gateSlab = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 4.8, 0.7),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide
    })
  );
  gateSlab.position.set(0, 3.7, -7.0);
  const gateFrame = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 0.45, 0.9),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  gateFrame.position.set(0, 6.1, -7.0);
  gateBarrier.add(gateSlab, gateFrame);
  group.add(gateBarrier);

  // Execution Scaffold platform in front of the central keep
  const scaffold = new THREE.Group();
  scaffold.position.set(0, 1.32, -15.2);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.6, 5.2), woodMat);
  deck.position.y = 0.8;
  deck.castShadow = true;
  deck.receiveShadow = true;
  addAnimeOutline(deck, 0.024);
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 2.2), woodMat);
  step1.position.set(0, 0.27, 3.4);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 1.4), woodMat);
  step2.position.set(0, 0.55, 2.6);
  [-3.8, 3.8].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.8, 8), crimsonMat);
    post.position.set(px, 3.9, -2.0);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), goldMat);
    finial.position.set(px, 6.3, -2.0);
    scaffold.add(post, finial);
  });
  const archBar = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.36, 0.4), crimsonMat);
  archBar.position.set(0, 6.0, -2.0);
  scaffold.add(deck, step1, step2, archBar);

  // PORTGAS D. ACE chained at the top of the Execution Scaffold + golden objective beam!
  const aceGroup = new THREE.Group();
  aceGroup.position.set(0, 1.65, -0.35);
  const aceSkin = createToonMaterial({ color: 0xf0be96 });
  const aceShorts = createToonMaterial({ color: 0x1e293b });
  const aceHat = createToonMaterial({ color: 0xf97316 });
  const aceTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.95, 8), aceSkin);
  aceTorso.position.y = 0.72;
  const aceLegs = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.35, 0.55), aceShorts);
  aceLegs.position.y = 0.2;
  const aceHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), aceSkin);
  aceHead.position.y = 1.42;
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 10), aceHat);
  hatBrim.position.y = 1.64;
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 10), aceHat);
  hatTop.position.y = 1.78;
  aceGroup.add(aceTorso, aceLegs, aceHead, hatBrim, hatTop);

  // Glowing shackles & chains around Ace
  const aceChains = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.09, 6, 14),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
  );
  aceChains.rotation.x = Math.PI / 2;
  aceChains.position.y = 0.85;
  aceGroup.add(aceChains);

  // Tall glowing golden objective sky beam over Ace
  const aceBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.95, 32, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  aceBeam.position.y = 16.5;
  aceGroup.add(aceBeam);
  scaffold.add(aceGroup);
  group.add(scaffold);

  // Flying glowing orange war embers drifting across the bay
  const emberGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff7b00 });
  const embers = [];
  for (let i = 0; i < 20; i++) {
    const em = new THREE.Mesh(emberGeo, emberMat);
    em.position.set((Math.random() - 0.5) * 48, 2 + Math.random() * 18, (Math.random() - 0.5) * 40);
    group.add(em);
    embers.push({ mesh: em, speed: 2.2 + Math.random() * 2.4, phase: i * 0.7 });
  }
  animators.push({
    update(dt, time) {
      for (const e of embers) {
        e.mesh.position.y += e.speed * dt;
        e.mesh.position.x += Math.sin(time * 2.1 + e.phase) * dt * 1.6;
        if (e.mesh.position.y > 22) e.mesh.position.y = 1.8;
      }
      if (aceBeam.visible) {
        aceBeam.material.opacity = 0.22 + Math.sin(time * 3.5) * 0.1;
      }
    }
  });

  // Distant rising battle smoke columns (lightweight low-poly puffs)
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.48
  });
  const smokeGeo = new THREE.DodecahedronGeometry(2.2, 0);
  const smokePuffs = [];
  const smokeSources = [
    [-26, -16],
    [26, -15],
    [-29, 4],
    [29, 6],
    [0, -28]
  ];
  smokeSources.forEach(([sx, sz], si) => {
    for (let p = 0; p < 3; p++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat);
      m.position.set(sx + (p - 1) * 1.1, 4 + p * 6.5, sz);
      group.add(m);
      smokePuffs.push({ mesh: m, sx, sz, phase: p / 3 + si * 0.17 });
    }
  });

  // Occasional background cannon flashes near fortress walls
  const flashGeo = new THREE.SphereGeometry(2.0, 8, 6);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffa726,
    transparent: true,
    opacity: 0.0
  });
  const flashPos = [
    [-19, 6.2, -7.2],
    [19, 6.2, -7.2],
    [-12, 6.5, -8.5],
    [12, 6.5, -8.5]
  ];
  const flashMeshes = flashPos.map(([fx, fy, fz]) => {
    const fm = new THREE.Mesh(flashGeo, flashMat.clone());
    fm.position.set(fx, fy, fz);
    fm.visible = false;
    group.add(fm);
    return fm;
  });

  // Floating low-lying ice mist patches over the frozen bay
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.24,
    depthWrite: false
  });
  const mistGeo = new THREE.PlaneGeometry(14, 8);
  const mistPatches = [];
  [
    [-12, 1.55, 13],
    [12, 1.55, 15],
    [0, 1.58, 7],
    [-15, 1.55, 1],
    [15, 1.55, 1]
  ].forEach(([mx, my, mz], i) => {
    const mp = new THREE.Mesh(mistGeo, mistMat);
    mp.rotation.x = -Math.PI / 2;
    mp.position.set(mx, my, mz);
    group.add(mp);
    mistPatches.push({ mesh: mp, baseX: mx, baseZ: mz, phase: i * 1.3 });
  });

  let nextFlashTime = 1.4;
  animators.push({
    update(dt, time) {
      // Rise & expand smoke columns
      for (const s of smokePuffs) {
        const u = (time * 0.14 + s.phase) % 1;
        s.mesh.position.set(
          s.sx + Math.sin(time * 0.6 + s.phase * 8) * 1.6,
          2.5 + u * 22,
          s.sz + Math.cos(time * 0.5 + s.phase * 6) * 1.2
        );
        s.mesh.scale.setScalar(0.75 + u * 1.55);
      }
      // Drift ice mist
      for (const mp of mistPatches) {
        mp.mesh.position.x = mp.baseX + Math.sin(time * 0.45 + mp.phase) * 2.8;
        mp.mesh.position.z = mp.baseZ + Math.cos(time * 0.38 + mp.phase) * 1.6;
      }
      // Background cannon muzzle flashes
      for (const fm of flashMeshes) {
        if (fm.visible) {
          fm.material.opacity -= dt * 3.8;
          fm.scale.multiplyScalar(1 + dt * 3.2);
          if (fm.material.opacity <= 0.02) fm.visible = false;
        }
      }
      if (time >= nextFlashTime) {
        nextFlashTime = time + 1.8 + Math.random() * 2.6;
        const pick = flashMeshes[Math.floor(Math.random() * flashMeshes.length)];
        pick.visible = true;
        pick.scale.setScalar(0.6);
        pick.material.opacity = 0.92;
      }
    }
  });

  // Two progressive flags for S14: Flag A (Ice Bay) & Flag B (Plaza)
  const flagA = buildTreasureFlag(group, 'A', new THREE.Vector3(0, 1.32, 11.5));
  const flagB = buildTreasureFlag(group, 'B', new THREE.Vector3(0, 1.32, -2.5));
  flagB.group.visible = false;

  return {
    radius,
    flags: [flagA, flagB],
    rewardPos: new THREE.Vector3(0, 2.95, -15.2),
    marinefordRefs: {
      gateBarrier,
      gateSlab,
      aceGroup,
      aceChains,
      aceBeam,
      scaffoldPos: new THREE.Vector3(0, 2.95, -15.2),
      bossSpawnPos: new THREE.Vector3(0, 1.32, -10.8),
      bayCenter: new THREE.Vector3(0, 1.32, 11.5),
      plazaCenter: new THREE.Vector3(0, 1.32, -1.5)
    },
    getGroundHeight: (x, z) => {
      if (Math.abs(x) <= 3.3 && z >= 26 && z <= 41) return 1.25;
      if (Math.abs(x) <= 4.5 && z <= -12.6 && z >= -18.0) return 2.92;
      if (Math.abs(x) <= 2.4 && z <= -10.8 && z > -12.6) return 1.85;
      return 1.32;
    }
  };
}

// =========================================================================
// 11. EGGHEAD FUSION (S21 — Futuristic Lab + Giant Tree + Skull + Sakura) — video 00:10
// =========================================================================
function buildEggheadFusion(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    beachColor: 0xe6f2fa,
    cliffColor: 0x5f6f7e,
    grassColor: 0x56b962,
    pathColor: 0xdbeafe
  });

  // Back rock plateau supporting the giant central tree & waterfall
  const plateau = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 18.5, 8.5, 10),
    createToonMaterial({ color: 0x7c5a44, flatShading: true })
  );
  plateau.position.set(0, 5.0, -22);
  group.add(plateau);

  // Giant central emerald tree on top of the plateau!
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 4.2, 12, 8),
    createToonMaterial({ color: 0x6b4226, flatShading: true })
  );
  trunk.position.set(0, 14.5, -22);
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(11.5, 1),
    createToonMaterial({ color: 0x2ea043, flatShading: true })
  );
  crown.position.set(0, 22.5, -22);
  crown.scale.set(1.25, 0.58, 1.0);
  group.add(trunk, crown);

  // Pink sakura tree & small mossy stone skull on left terrace
  addInstancedTrees(group, [[-13, 9.2, -19, 1.7]], 0x4b301d, 0xf9a8d4);
  const miniSkull = new THREE.Mesh(
    new THREE.IcosahedronGeometry(3.4, 1),
    createToonMaterial({ color: 0xebe6d6, flatShading: true })
  );
  miniSkull.position.set(-13, 5.2, -13);
  addAnimeOutline(miniSkull, 0.03);
  group.add(miniSkull);
  obstacles.push({ x: -13, z: -13, r: 3.6, maxY: 9 });

  // White curved sci-fi lab domes & angular glass-and-steel towers
  const whiteMat = createToonMaterial({ color: 0xf8fafc, flatShading: true });
  const glassMat = createToonMaterial({ color: 0x38bdf8, flatShading: true });
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78 });

  const mainDome = new THREE.Mesh(
    new THREE.SphereGeometry(8.5, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    whiteMat
  );
  mainDome.position.set(-14, 1.3, -4);
  addAnimeOutline(mainDome, 0.028);
  const rightTower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.8, 17, 6), whiteMat);
  rightTower.position.set(16, 9.6, -12);
  addAnimeOutline(rightTower, 0.032);
  const glassTower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 13.5, 2.8), glassMat);
  glassTower.position.set(12, 8.0, -7);
  group.add(mainDome, rightTower, glassTower);
  obstacles.push({ x: -14, z: -4, r: 6.4, maxY: 10 }, { x: 16, z: -12, r: 4.0, maxY: 18 });

  // Glowing cyan holographic billboards
  [-9, 9].forEach((bx) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.1), cyanGlow);
    panel.position.set(bx, 6.2, -3.5);
    group.add(panel);
  });

  // Central glowing energy sphere plaza
  const orb = new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 12), cyanGlow);
  orb.position.set(0, 5.2, -9.5);
  const orbRing = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 4.2, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  orbRing.rotation.x = -Math.PI / 2;
  orbRing.position.set(0, 1.38, -9.5);
  group.add(orb, orbRing);
  animators.push({
    update(dt, time) {
      orb.position.y = 5.2 + Math.sin(time * 2.8) * 0.45;
      orb.scale.setScalar(0.95 + Math.sin(time * 4) * 0.08);
    }
  });

  // Dramatic cliff waterfalls flanking center & right
  const wf = createWaterfall({ width: 5.5, height: 9.2, color: 0x67e8f9 });
  wf.group.position.set(0, 9.2, -13.5);
  group.add(wf.group);
  animators.push(wf);
  const wf2 = createWaterfall({ width: 4.5, height: 10.5, color: 0x67e8f9 });
  wf2.group.position.set(22, 10.5, -14);
  wf2.group.rotation.y = -0.35;
  group.add(wf2.group);
  animators.push(wf2);

  addInstancedTrees(group, [
    [19, 1.3, 12, 1.1], [-19, 1.3, 14, 1.15]
  ], 0x4b301d, 0xf9a8d4);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// 12. FLOATING SKY SANCTUARY (S06 Skypiea & LAUGH TALE Finale) — video 00:12–00:18
// =========================================================================
function buildFloatingSkySanctuary(group, season, animators, obstacles) {
  const radius = 34;
  buildLayeredIslandBase(group, animators, {
    radius,
    hasSandBeach: false,
    cliffColor: 0x8b6240,
    grassColor: 0x52bd56,
    hasFoamRing: false
  });

  // Massive jagged underside rock cone so it floats dramatically in midair!
  const underRock = new THREE.Mesh(
    new THREE.ConeGeometry(radius - 1.2, 26, 14),
    createToonMaterial({ color: 0x6e4e35, flatShading: true })
  );
  underRock.rotation.x = Math.PI;
  underRock.position.y = -13.5;
  addAnimeOutline(underRock, 0.03);
  group.add(underRock);

  // 10 Smaller Bobbing Floating Rock Islets orbiting around
  const islets = [];
  const rockMat = createToonMaterial({ color: 0x8b6240, flatShading: true });
  const topMat = createToonMaterial({ color: 0x4cb553, flatShading: true });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const ig = new THREE.Group();
    const dist = 46 + (i % 3) * 8;
    ig.position.set(Math.cos(a) * dist, -2 + (i % 3) * 6, Math.sin(a) * dist);
    const r = new THREE.Mesh(new THREE.ConeGeometry(3.8, 7.2, 6), rockMat);
    r.rotation.x = Math.PI;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.6, 1.1, 6), topMat);
    cap.position.y = 3.4;
    ig.add(r, cap);
    group.add(ig);
    islets.push({ mesh: ig, baseY: ig.position.y, phase: i * 0.9 });
  }
  animators.push({
    update(dt, time) {
      for (const isl of islets) {
        isl.mesh.position.y = isl.baseY + Math.sin(time * 1.4 + isl.phase) * 1.3;
      }
    }
  });

  // Ancient Golden-White Classical Marble Temple Ruins, Colonnades & Domed Rotunda
  const marbleMat = createToonMaterial({ color: 0xfff8eb, flatShading: true });
  const goldMat = createToonMaterial({ color: 0xffd166, flatShading: true });
  [-13, -7, -1, 5, 11].forEach((cx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 9.5, 10), marbleMat);
    col.position.set(cx, 5.8, -18);
    addAnimeOutline(col, 0.022);
    group.add(col);
    obstacles.push({ x: cx, z: -18, r: 1.4, maxY: 12 });
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(29, 1.6, 3.2), goldMat);
  lintel.position.set(-1, 11.2, -18);
  const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 5.2, 12), marbleMat);
  rotunda.position.set(16, 3.9, -12);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    goldMat
  );
  dome.position.set(16, 6.5, -12);
  addAnimeOutline(lintel, 0.022);
  group.add(lintel, rotunda, dome);
  obstacles.push({ x: 16, z: -12, r: 4.5, maxY: 12 });

  // 5 Colossal Animated Waterfalls pouring straight down through the clouds!
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    const wf = createWaterfall({ width: 7.2, height: 28, color: 0xcffafe });
    wf.group.position.set(Math.cos(a) * (radius - 2.0), 1.35, Math.sin(a) * (radius - 2.0));
    wf.group.rotation.y = -a + Math.PI / 2;
    group.add(wf.group);
    animators.push(wf);
  }

  addInstancedTrees(group, [
    [-20, 1.3, 12, 1.2], [20, 1.3, 12, 1.2], [-23, 1.3, -8, 1.3], [23, 1.3, -6, 1.25],
    [-12, 1.3, 16, 1.0], [12, 1.3, 16, 1.0]
  ], 0x6b4226, 0x3b9e46, true);

  return {
    radius,
    flags: mkFlags(group, season.isFinal),
    getGroundHeight: (x, z) => (Math.abs(x) <= 3.3 && z >= 26 && z <= 41 ? 1.25 : 1.32)
  };
}

// =========================================================================
// DISPATCHER
// =========================================================================
const BUILDERS = {
  windmillVillage: buildWindmillVillage,
  hillsideHarbor: buildHillsideHarbor,
  pagodaGrove: buildPagodaGrove,
  snowPeakPort: buildSnowPeakPort,
  skullJungle: buildSkullJungle,
  abyssReef: buildAbyssReef,
  canalCitadel: buildCanalCitadel,
  gothicShipCastle: buildGothicShipCastle,
  giantMangrove: buildGiantMangrove,
  icebergFortress: buildIcebergFortress,
  eggheadFusion: buildEggheadFusion,
  floatingSkySanctuary: buildFloatingSkySanctuary
};

export function buildSignatureIsland(group, season) {
  const animators = [];
  const obstacles = [];
  const fn = BUILDERS[season.template] || BUILDERS.windmillVillage;
  const info = fn(group, season, animators, obstacles);

  return {
    radius: info.radius || 34,
    obstacles,
    flags: info.flags || [],
    animators,
    spawnPos: new THREE.Vector3(0, 1.35, 22),
    shipDockPos: new THREE.Vector3(7.0, 0, 41),
    shipDockYaw: -Math.PI * 0.5,
    rewardPos:
      info.rewardPos ||
      (season.isFinal ? new THREE.Vector3(0, 1.35, -12) : new THREE.Vector3(0, 1.35, -3)),
    marinefordRefs: info.marinefordRefs || null,
    getGroundHeight: info.getGroundHeight
  };
}
