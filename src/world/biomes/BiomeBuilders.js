import * as THREE from 'three';

/**
 * Shared reusable procedural textures (tagged shared: true so LevelManager keeps them across loads).
 */
function createSharedBiomeTextures() {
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

  const sand = mk((ctx) => {
    ctx.fillStyle = '#e7cf98';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(205, 175, 114, 0.35)' : 'rgba(255, 246, 214, 0.35)';
      ctx.fillRect((i * 73) % 256, (i * 41) % 256, 3, 3);
    }
  }, 6, 6);

  const dock = mk((ctx) => {
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 24) {
      ctx.fillStyle = '#5a3516';
      ctx.fillRect(0, y + 21, 256, 3);
    }
  }, 2, 4);

  const snow = mk((ctx) => {
    ctx.fillStyle = '#eaf4fc';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(190, 218, 242, 0.45)' : 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect((i * 59) % 256, (i * 83) % 256, 5, 5);
    }
  }, 5, 5);

  const sciFiGrid = mk((ctx) => {
    ctx.fillStyle = '#dde9f5';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }, 5, 5);

  return { sand, dock, snow, sciFiGrid };
}

let cachedTextures = null;
function getTextures() {
  if (!cachedTextures) cachedTextures = createSharedBiomeTextures();
  return cachedTextures;
}

/**
 * Builds the standardized wooden Harbor Dock on the South shore (+Z = 32) of every island.
 */
function buildHarborDock(group, tex) {
  const dock = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.55, 13.5),
    new THREE.MeshStandardMaterial({ map: tex.dock, roughness: 0.82 })
  );
  dock.position.set(0, 0.85, 32);
  dock.castShadow = true;
  dock.receiveShadow = true;
  group.add(dock);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c3718, roughness: 0.85 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  [
    [-2.5, 28],
    [2.5, 28],
    [-2.5, 37.8],
    [2.5, 37.8]
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 2.4, 8), postMat);
    post.position.set(px, 1.1, pz);
    post.castShadow = true;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), bulbMat);
    bulb.position.set(px, 2.4, pz);
    group.add(post, bulb);
  });
}

function addPalmTree(group, x, y, z, scale = 1, leafHex = 0x2f9e44) {
  const tree = new THREE.Group();
  tree.position.set(x, y, z);
  tree.scale.setScalar(scale);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.34, 4.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.9 })
  );
  trunk.position.y = 2.2;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  tree.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: leafHex, roughness: 0.75 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.6, 5), leafMat);
    frond.position.set(Math.cos(a) * 1.1 + 0.15, 4.2, Math.sin(a) * 1.1);
    frond.rotation.z = Math.PI * 0.38;
    frond.rotation.y = -a;
    frond.castShadow = true;
    tree.add(frond);
  }
  group.add(tree);
}

/**
 * Adds a high floating deck (y = 26, center z = -6, radius = 21) for jumpPadAscent seasons.
 */
function buildElevatedAscentDeck(group, variant, tex) {
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, 26, -6);

  const isSnow = variant === 'drumCastle';
  const isSciFi = variant === 'eggheadLab';
  const isElbaph = variant === 'elbaphGiantTree';

  const baseColor = isSnow ? 0xeef7ff : isSciFi ? 0xe2f3ff : isElbaph ? 0x3b8f44 : 0xf8fafc;
  const deckMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    map: isSciFi ? tex.sciFiGrid : isSnow ? tex.snow : null,
    roughness: isSciFi ? 0.4 : 0.9
  });

  const platform = new THREE.Mesh(new THREE.CylinderGeometry(21, 22, 1.8, 32), deckMat);
  platform.position.y = -0.9;
  platform.receiveShadow = true;
  deckGroup.add(platform);

  // Fluffy cloud puffs or icy/foliage rim puffs
  const puffMat = new THREE.MeshStandardMaterial({
    color: isElbaph ? 0x2e7d32 : isSciFi ? 0xcffafe : 0xf8fafc,
    roughness: 0.92
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(3.3 + (i % 3) * 0.7, 10, 8), puffMat);
    puff.position.set(Math.cos(a) * 20.5, -1.2, Math.sin(a) * 20.5);
    deckGroup.add(puff);
  }

  // Central Altar Disc
  const altarMat = new THREE.MeshStandardMaterial({
    color: isSciFi ? 0x22d3ee : isSnow ? 0xf472b6 : 0xf6c445,
    emissive: isSciFi ? 0x0891b2 : 0x000000,
    emissiveIntensity: isSciFi ? 0.35 : 0,
    roughness: 0.45
  });
  const altar = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 0.25, 24), altarMat);
  altar.position.y = 0.08;
  altar.receiveShadow = true;
  deckGroup.add(altar);

  // Variant skyline props on the elevated deck
  if (variant === 'sabaodyMangrove' || variant === 'fishmanDome') {
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: variant === 'fishmanDome' ? 0x5eead4 : 0xe0f2fe,
      transparent: true,
      opacity: 0.48,
      roughness: 0.1
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.5 + (i % 2) * 0.8, 12, 10), bubbleMat);
      b.position.set(Math.cos(a) * 15, 2.5 + (i % 3) * 1.4, Math.sin(a) * 15);
      deckGroup.add(b);
    }
  } else if (variant === 'eggheadLab') {
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(15, 0.25, 8, 32), holoMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 3.5;
    deckGroup.add(ring);
  } else if (variant === 'drumCastle') {
    const turret = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.0, 6.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
    );
    turret.position.set(0, 3.1, -16);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.4, 2.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x991b1b })
    );
    roof.position.set(0, 7.4, -16);
    deckGroup.add(turret, roof);
  }

  group.add(deckGroup);
}

/**
 * Generates an island biome inside `group` centered at (0,0,0) and returns spatial descriptor.
 */
export function buildBiomeIsland(group, season) {
  const tex = getTextures();
  const radius = 34;
  const obstacles = [];
  const hasElevatedDeck = season.puzzleType === 'jumpPadAscent';
  const isSamuraiTerrace = season.biome === 'samuraiFortress' && !hasElevatedDeck;

  // Base Island colors by biome
  let beachMap = tex.sand;
  let plateauColor = 0x4ca64c;
  let plateauMap = null;

  if (season.biome === 'desert') {
    plateauColor = season.landmark === 'wholeCakeChateau' ? 0xfbcfe8 : season.landmark === 'amazonLily' ? 0x3d9956 : 0xe5be73;
  } else if (season.biome === 'snowGothic') {
    beachMap = tex.snow;
    plateauColor = season.landmark === 'thrillerMansion' || season.landmark === 'impelPrison' ? 0x334155 : 0xe2effa;
    plateauMap = season.landmark === 'drumCastle' || season.landmark === 'marinefordBay' ? tex.snow : null;
  } else if (season.biome === 'skyCloud') {
    plateauColor = season.landmark === 'fishmanDome' ? 0x2dd4bf : 0x62bf77;
  } else if (season.biome === 'samuraiFortress') {
    plateauColor = 0x4f8a4b;
  } else if (season.biome === 'sciFiLab') {
    plateauColor = 0xdbeafe;
    plateauMap = tex.sciFiGrid;
  }

  // Beach rim + Inner Plateau
  const beach = new THREE.Mesh(
    new THREE.CylinderGeometry(radius - 2, radius + 3, 2.2, 32),
    new THREE.MeshStandardMaterial({ map: beachMap, roughness: 0.9 })
  );
  beach.position.y = 0.2;
  beach.receiveShadow = true;
  group.add(beach);

  const plateau = new THREE.Mesh(
    new THREE.CylinderGeometry(radius - 6, radius - 4, 1.8, 32),
    new THREE.MeshStandardMaterial({ color: plateauColor, map: plateauMap, roughness: 0.85 })
  );
  plateau.position.y = 0.6;
  plateau.receiveShadow = true;
  group.add(plateau);

  buildHarborDock(group, tex);

  // =========================================================================
  // BIOME & LANDMARK PROPS
  // =========================================================================
  const lm = season.landmark;

  if (lm === 'laughTaleSanctuary') {
    const obMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      metalness: 0.65,
      roughness: 0.25
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.45, 16), goldMat);
    bridge.position.set(0, 1.58, -5);
    group.add(bridge);
    for (let bz = 2; bz >= -12; bz -= 3.5) {
      [-2.35, 2.35].forEach((bx) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.25, 8), goldMat);
        p.position.set(bx, 2.2, bz);
        group.add(p);
      });
    }
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.5, 1.2, 16), obMat);
    dais.position.set(0, 1.7, -17);
    group.add(dais);
  } else if (season.biome === 'coastal') {
    // Village buildings / landmarks
    const houseColors = [0xd64545, 0x3b82f6, 0xeab308];
    [
      [-15, 1.5, 8, houseColors[0]],
      [15, 1.5, 8, houseColors[1]],
      [-16, 1.5, -10, houseColors[2]]
    ].forEach(([hx, hy, hz, col]) => {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 3.0, 4.0),
        new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.8 })
      );
      body.position.set(hx, hy + 1.5, hz);
      body.castShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(3.4, 2.2, 4),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      roof.position.set(hx, hy + 4.1, hz);
      roof.rotation.y = Math.PI / 4;
      group.add(body, roof);
      obstacles.push({ x: hx, z: hz, r: 2.7, maxY: 6 });
    });

    if (lm === 'reverseMountain') {
      const peakMat = new THREE.MeshStandardMaterial({ color: 0xb94a3e, roughness: 0.88 });
      [-11, 11].forEach((px) => {
        const peak = new THREE.Mesh(new THREE.ConeGeometry(6.5, 16, 7), peakMat);
        peak.position.set(px, 8.5, -18);
        peak.castShadow = true;
        group.add(peak);
        obstacles.push({ x: px, z: -18, r: 5.5, maxY: 16 });
      });
    } else if (lm === 'elbaphGiantTree') {
      // Colossal Giant Adam Tree + Megaliths
      const giantTrunk = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 5.2, 26, 12),
        new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.92 })
      );
      giantTrunk.position.set(0, 14, -22);
      giantTrunk.castShadow = true;
      group.add(giantTrunk);
      obstacles.push({ x: 0, z: -22, r: 4.8, maxY: 26 });
    } else {
      // Foosha windmill / G-8 stone tower
      const mill = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 2.0, 7.2, 10),
        new THREE.MeshStandardMaterial({ color: 0xede5d0, roughness: 0.75 })
      );
      mill.position.set(16, 5.1, -11);
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(1.8, 2.0, 10),
        new THREE.MeshStandardMaterial({ color: 0xbe2b2b })
      );
      cap.position.set(16, 9.7, -11);
      group.add(mill, cap);
      obstacles.push({ x: 16, z: -11, r: 2.2, maxY: 11 });
    }

    [
      [-21, 1.4, 15],
      [21, 1.4, 15],
      [-21, 1.4, -15],
      [21, 1.4, -15]
    ].forEach(([px, py, pz]) => addPalmTree(group, px, py, pz, 1.0));
  } else if (season.biome === 'desert') {
    if (lm === 'corridaColosseum' || lm === 'arabastaPalace') {
      const arenaMat = new THREE.MeshStandardMaterial({ color: 0xe6d5b8, roughness: 0.78 });
      const trimMat = new THREE.MeshStandardMaterial({
        color: lm === 'corridaColosseum' ? 0xb91c1c : 0x0284c7,
        roughness: 0.65
      });
      const arenaR = 13.5;
      for (let i = 0; i < 16; i++) {
        if (i % 4 === 0) continue; // 4 wide open archways!
        const a = (i / 16) * Math.PI * 2;
        const wx = Math.cos(a) * arenaR;
        const wz = -4 + Math.sin(a) * arenaR;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.0, 2.1), arenaMat);
        seg.position.set(wx, 4.0, wz);
        seg.rotation.y = -a + Math.PI / 2;
        seg.castShadow = true;
        const banner = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 2.24), trimMat);
        banner.position.set(wx, 5.8, wz);
        banner.rotation.y = -a + Math.PI / 2;
        group.add(seg, banner);
        obstacles.push({ x: wx, z: wz, r: 2.0, maxY: 8 });
      }
      // Flower patches around Dressrosa
      if (lm === 'corridaColosseum') {
        const cols = [0xff4d6d, 0xffd166, 0xe879f9, 0x38bdf8];
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          const fx = Math.cos(a) * 24;
          const fz = Math.sin(a) * 24;
          if (Math.abs(fx) < 6 && fz > 14) continue;
          const patch = new THREE.Mesh(
            new THREE.CylinderGeometry(1.1, 1.3, 0.32, 7),
            new THREE.MeshStandardMaterial({ color: cols[i % cols.length] })
          );
          patch.position.set(fx, 1.55, fz);
          group.add(patch);
        }
      }
    } else if (lm === 'punkHazardSplit') {
      const lavaHalf = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 6, radius - 5, 0.25, 24, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xea580c, emissive: 0x9a3412, emissiveIntensity: 0.3 })
      );
      lavaHalf.position.y = 1.48;
      const iceHalf = new THREE.Mesh(
        new THREE.CylinderGeometry(radius - 6, radius - 5, 0.25, 24, 1, false, Math.PI, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.3 })
      );
      iceHalf.position.y = 1.48;
      group.add(lavaHalf, iceHalf);
    } else if (lm === 'wholeCakeChateau') {
      const towerMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.65 });
      const icingMat = new THREE.MeshStandardMaterial({ color: 0xfff1f2, roughness: 0.5 });
      [-14, 14].forEach((tx) => {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 8.5, 12), towerMat);
        t.position.set(tx, 5.6, -15);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3.0, 12), icingMat);
        cap.position.set(tx, 11.2, -15);
        group.add(t, cap);
        obstacles.push({ x: tx, z: -15, r: 3.1, maxY: 13 });
      });
    } else {
      // Amazon Lily jungle trees
      [
        [-17, 1.5, 10],
        [17, 1.5, 10],
        [-18, 1.5, -14],
        [18, 1.5, -14]
      ].forEach(([px, py, pz]) => addPalmTree(group, px, py, pz, 1.15, 0x15803d));
    }
  } else if (season.biome === 'snowGothic') {
    const isGothic = lm === 'thrillerMansion' || lm === 'impelPrison';
    const spireMat = new THREE.MeshStandardMaterial({
      color: isGothic ? 0x1e293b : 0xf1f5f9,
      roughness: 0.72
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: isGothic ? 0x581c87 : 0x0284c7,
      roughness: 0.58
    });
    [
      [-16, -14],
      [16, -14],
      [0, -21]
    ].forEach(([sx, sz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.5, 8.2, 10), spireMat);
      col.position.set(sx, 5.4, sz);
      col.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 3.2, 10), capMat);
      roof.position.set(sx, 11.0, sz);
      group.add(col, roof);
      obstacles.push({ x: sx, z: sz, r: 2.5, maxY: 12 });
    });
  } else if (season.biome === 'skyCloud') {
    [
      [-18, 1.4, 10],
      [18, 1.4, 10],
      [-18, 1.4, -14],
      [18, 1.4, -14]
    ].forEach(([px, py, pz]) => addPalmTree(group, px, py, pz, 1.1));
  } else if (season.biome === 'samuraiFortress') {
    // Elevated Cliff Terrace + Walkable Ramp + Curved Wooden Pagoda + Torii Gate
    const cliffMat = new THREE.MeshStandardMaterial({ color: 0x6b6054, roughness: 0.92 });
    const cliffTopMat = new THREE.MeshStandardMaterial({ color: 0x447542, roughness: 0.88 });
    const cliffBlock = new THREE.Mesh(new THREE.BoxGeometry(44, 3.2, 24), cliffMat);
    cliffBlock.position.set(0, 3.0, -16);
    cliffBlock.castShadow = true;
    cliffBlock.receiveShadow = true;
    const cliffCap = new THREE.Mesh(new THREE.BoxGeometry(44.4, 0.35, 24.4), cliffTopMat);
    cliffCap.position.set(0, 4.6, -16);
    cliffCap.receiveShadow = true;
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.6, 10.5), cliffMat);
    ramp.position.set(0, 2.85, -1.5);
    ramp.rotation.x = 0.32;
    group.add(cliffBlock, cliffCap, ramp);

    // Curved Pagoda
    const bodyMat = new THREE.MeshStandardMaterial({
      color: lm === 'eniesGate' ? 0xe2e8f0 : 0x8c2323,
      roughness: 0.68
    });
    const eaveMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.58 });
    [0, 1, 2].forEach((tier) => {
      const s = 1 - tier * 0.22;
      const tb = new THREE.Mesh(new THREE.BoxGeometry(7.0 * s, 2.5, 7.0 * s), bodyMat);
      tb.position.set(0, 4.75 + tier * 3.0 + 1.25, -20);
      tb.castShadow = true;
      const rf = new THREE.Mesh(new THREE.ConeGeometry(6.6 * s, 1.4, 4), eaveMat);
      rf.position.set(0, 4.75 + tier * 3.0 + 2.8, -20);
      rf.rotation.y = Math.PI / 4;
      group.add(tb, rf);
    });
    obstacles.push({ x: 0, z: -20, r: 4.4, maxY: 16 });

    // Torii Gate
    const toriiMat = new THREE.MeshStandardMaterial({ color: 0xd62828 });
    [-4.2, 4.2].forEach((tx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.2, 10), toriiMat);
      post.position.set(tx, 4.0, 4.5);
      group.add(post);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.65, 0.75), eaveMat);
    beam.position.set(0, 6.7, 4.5);
    group.add(beam);

    // Cherry Blossom Trees
    const blossomMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.78 });
    [
      [-18, 1.5, 11],
      [18, 1.5, 11],
      [-16, 4.7, -14],
      [16, 4.7, -14]
    ].forEach(([tx, ty, tz]) => {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x4b301d }));
      tr.position.set(tx, ty + 1.7, tz);
      const cp = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), blossomMat);
      cp.position.set(tx, ty + 3.9, tz);
      group.add(tr, cp);
    });
  } else if (season.biome === 'sciFiLab') {
    const labMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.2 });
    const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    [
      [-16, -12],
      [16, -12]
    ].forEach(([lx, lz]) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 5.2, 14), labMat);
      pod.position.set(lx, 4.0, lz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 8, 20), cyanGlow);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(lx, 6.6, lz);
      group.add(pod, ring);
      obstacles.push({ x: lx, z: lz, r: 2.8, maxY: 8 });
    });
  }

  if (hasElevatedDeck) {
    buildElevatedAscentDeck(group, lm, tex);
  }

  // Deterministic terrain height function for this island
  const getGroundHeight = (wx, wz, currentY) => {
    if (hasElevatedDeck && currentY > 14) {
      if (Math.hypot(wx, wz + 6) <= 21.5) return 26.15;
      return -20; // Off cloud ledge -> triggers glider!
    }

    // Wooden Harbor Dock
    if (Math.abs(wx) <= 2.9 && wz >= 25.0 && wz <= 38.8) {
      return 1.15;
    }

    if (isSamuraiTerrace) {
      if (Math.abs(wx) <= 4.9 && wz <= 3.5 && wz >= -6.0) {
        const t = THREE.MathUtils.clamp((3.5 - wz) / 9.5, 0, 1);
        return THREE.MathUtils.lerp(1.5, 4.78, t);
      }
      if (Math.abs(wx) <= 22.0 && wz <= -4.0 && wz >= -28.2) {
        return 4.78;
      }
    }

    if (lm === 'laughTaleSanctuary') {
      if (Math.hypot(wx, wz + 17) <= 7.0) return 2.3;
      if (Math.abs(wx) <= 2.7 && wz <= 3.0 && wz >= -13.0) return 1.82;
    }

    const dist = Math.hypot(wx, wz);
    if (dist <= radius - 6) return 1.52;
    if (dist <= radius - 1) return 1.25;
    return 0.9;
  };

  return {
    radius,
    hasElevatedDeck,
    isSamuraiTerrace,
    obstacles,
    dockPos: new THREE.Vector3(0, 1.0, 32),
    shipDockPos: new THREE.Vector3(6.5, 0, 39),
    shipDockYaw: -Math.PI * 0.5,
    spawnPos: new THREE.Vector3(0, 1.2, 24),
    rewardPos: hasElevatedDeck
      ? new THREE.Vector3(0, 26.2, -6)
      : isSamuraiTerrace
      ? new THREE.Vector3(0, 4.78, -14)
      : new THREE.Vector3(0, 1.52, -4),
    getGroundHeight
  };
}
