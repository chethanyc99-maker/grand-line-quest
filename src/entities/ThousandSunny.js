import * as THREE from 'three';
import { getWaveHeight } from '../world/Ocean.js';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';

/**
 * Thousand Sunny 3D Pirate Ship — built closely matching the uploaded reference figurine:
 * - Rounded plump cedar hull with black flank trim & Soldier Dock "1" wheel on both sides
 * - Crimson flank panels with cream trim, yellow rivets, yellow side ornaments & white-rimmed portholes
 * - Iconic Lion-Sun figurehead (studded golden ring, crossed white bones, orange mane petals, yellow head + snout)
 * - Green grassy waist deck, white balustrades, pale-yellow cabin with arched windows, coral-orange stern roof
 * - Twin masts: main billowing Straw Hat Jolly Roger sail + red/yellow striped crow's nest + top black Jolly Roger flag
 * - Rear mast: blank cream sail + orange/black striped aft sail + red/yellow striped stern dome
 * - Golden docking beacon & dynamic water wake particles
 */
export class ThousandSunny {
  constructor() {
    this.group = new THREE.Group();
    this.wakeParticles = [];
    this.wakeTimer = 0;
    this.beaconActive = false;
    this.isMoving = false;
    this.deckCrewGroup = new THREE.Group();
    this.deckCrewGroup.visible = false;
    this.deckCrewKey = '';
    this.deckCrewFigures = [];
    this._buildShip();
    this._buildWakePool();
    this.shipPivot.add(this.deckCrewGroup);
  }

  /**
   * Renders lightweight simplified cameos of all recruited crewmates on the Thousand Sunny deck.
   * Shown during AUTO_SAIL and MANUAL_SAIL while Luffy stands on the lion figurehead bow.
   */
  setDeckCrew(members = [], visible = false) {
    this.deckCrewGroup.visible = Boolean(visible && members.length > 0);
    const key = members.map((m) => m.id).join(',');
    if (key === this.deckCrewKey) return;
    this.deckCrewKey = key;

    // Dispose previous cameo geometries/materials cleanly
    while (this.deckCrewGroup.children.length > 0) {
      const ch = this.deckCrewGroup.children[0];
      this.deckCrewGroup.remove(ch);
      ch.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          const list = Array.isArray(o.material) ? o.material : [o.material];
          list.forEach((m) => m.dispose?.());
        }
      });
    }
    this.deckCrewFigures = [];

    for (const m of members) {
      const slot = m.deckSlot || { x: 0, y: 3.68, z: 0.5 };
      const s = Math.max(0.42, (m.targetHeight || 1.8) * 0.34);
      const fig = new THREE.Group();
      fig.position.set(slot.x, slot.y, slot.z);

      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28 * s, 0.32 * s, 0.95 * s, 6),
        createToonMaterial({ color: m.outfitHex || 0x334155 })
      );
      torso.position.y = 0.48 * s;

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.26 * s, 7, 7),
        createToonMaterial({ color: m.id === 'jinbe' ? 0x60a5fa : m.id === 'brook' ? 0xf8fafc : m.id === 'chopper' ? 0xc28a5c : 0xf1c29b })
      );
      head.position.y = 1.15 * s;

      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.28 * s, 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
        createToonMaterial({ color: m.hairHex || 0x111827 })
      );
      hair.position.y = 1.2 * s;

      fig.add(torso, head, hair);
      this.deckCrewGroup.add(fig);
      this.deckCrewFigures.push({ fig, baseY: slot.y, phase: Math.random() * Math.PI * 2 });
    }
  }

  _createWoodTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#9b6436';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 24) {
      ctx.fillStyle = y % 48 === 0 ? '#8c572d' : '#a86f3e';
      ctx.fillRect(0, y, 256, 22);
      ctx.fillStyle = '#5c3618';
      ctx.fillRect(0, y + 22, 256, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _createStripeDomeTexture(c1, c2, stripes = 12) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    const w = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fillRect(i * w, 0, w + 1, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _createJollyRogerTexture(darkBg = false) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = darkBg ? '#232329' : '#f7f0de';
    ctx.fillRect(0, 0, 512, 512);

    const drawBone = (x1, y1, x2, y2) => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 22;
      ctx.stroke();

      [
        [x1, y1],
        [x2, y2]
      ].forEach(([bx, by]) => {
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(bx - 10, by - 10, 16, 0, Math.PI * 2);
        ctx.arc(bx + 10, by + 10, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx - 10, by - 10, 10, 0, Math.PI * 2);
        ctx.arc(bx + 10, by + 10, 10, 0, Math.PI * 2);
        ctx.fill();
      });
    };
    drawBone(112, 138, 400, 412);
    drawBone(400, 138, 112, 412);

    // Skull
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 266, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillRect(204, 316, 104, 58);
    ctx.strokeRect(204, 316, 104, 58);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(208, 306, 96, 24);

    // Round black eyes & nose
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(222, 270, 23, 0, Math.PI * 2);
    ctx.arc(290, 270, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(256, 304, 10, 0, Math.PI * 2);
    ctx.fill();

    // Teeth grid
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(204, 345);
    ctx.lineTo(308, 345);
    ctx.stroke();
    [228, 256, 284].forEach((tx) => {
      ctx.beginPath();
      ctx.moveTo(tx, 318);
      ctx.lineTo(tx, 372);
      ctx.stroke();
    });

    // Golden Straw Hat
    ctx.fillStyle = '#f4c538';
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 212, 82, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d1262c';
    ctx.fillRect(175, 190, 162, 22);
    ctx.strokeRect(175, 190, 162, 22);
    ctx.fillStyle = '#f4c538';
    ctx.beginPath();
    ctx.ellipse(256, 212, 148, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _createNumberOneTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#a06a3a';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b92626';
    ctx.font = 'bold 84px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1', 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _createCabinWindowTexture(bgHex = '#f5dc82') {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#3d4554';
    ctx.strokeStyle = '#6c5a3f';
    ctx.lineWidth = 4;
    [32, 96, 160, 224].forEach((wx) => {
      ctx.beginPath();
      ctx.roundRect(wx - 14, 34, 28, 50, [12, 12, 2, 2]);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e6d8b5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx, 34);
      ctx.lineTo(wx, 84);
      ctx.moveTo(wx - 14, 58);
      ctx.lineTo(wx + 14, 58);
      ctx.stroke();
      ctx.strokeStyle = '#6c5a3f';
      ctx.lineWidth = 4;
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { shared: true };
    return tex;
  }

  _makeBillowingSail(width, height, curveAmt, mat) {
    const geo = new THREE.PlaneGeometry(width, height, 10, 8);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const u = vx / (width * 0.5);
      const v = vy / (height * 0.5);
      const bulge = Math.cos(u * Math.PI * 0.48) * Math.cos(v * Math.PI * 0.48) * curveAmt;
      pos.setZ(i, bulge);
      // Slight gentle curved bottom hem matching reference figurine!
      if (v < -0.5) {
        pos.setY(i, vy + Math.cos(u * Math.PI * 0.5) * 0.42);
      }
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  _buildShip() {
    this.shipPivot = new THREE.Group();
    this.group.add(this.shipPivot);

    const woodMat = createToonMaterial({ map: this._createWoodTexture() });
    const mastMat = createToonMaterial({ color: 0x87542e });
    const creamMat = createToonMaterial({ color: 0xf6eedb });
    const redMat = createToonMaterial({ color: 0xc9312e });
    const goldMat = createToonMaterial({ color: 0xf4c63a });
    const orangeMat = createToonMaterial({ color: 0xed7728 });
    const darkMat = createToonMaterial({ color: 0x262930 });
    const grassMat = createToonMaterial({ color: 0x5da446 });
    const boneMat = createToonMaterial({ color: 0xfaf7ef });
    const snoutMat = createToonMaterial({ color: 0xf2e2b8 });
    const redYellowStripeMat = createToonMaterial({
      map: this._createStripeDomeTexture('#d12d28', '#f5cb3d', 12)
    });
    const orangeBlackStripeMat = createToonMaterial({
      map: this._createStripeDomeTexture('#ec6a22', '#262120', 10),
      side: THREE.DoubleSide
    });
    const num1Mat = createToonMaterial({ map: this._createNumberOneTexture() });

    // =========================================================================
    // 1. PLUMP ROUNDED WOODEN HULL (bowl-like curved figurine proportions!)
    // =========================================================================
    const hull = new THREE.Mesh(new THREE.SphereGeometry(4.6, 22, 16, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52), woodMat);
    hull.scale.set(0.62, 0.72, 1.38);
    hull.position.set(0, 2.55, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    addAnimeOutline(hull, 0.018);
    this.shipPivot.add(hull);

    // Keel flat base under water so hull looks plump & solid
    const upperHull = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 2.8, 1.6, 20), woodMat);
    upperHull.scale.set(0.95, 1, 2.02);
    upperHull.position.set(0, 2.7, 0);
    upperHull.castShadow = true;
    this.shipPivot.add(upperHull);

    // White/cream upper deck rail trim wrapping hull perimeter
    const railRing = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.19, 8, 28), creamMat);
    railRing.rotation.x = Math.PI / 2;
    railRing.scale.set(0.96, 1.98, 1.0);
    railRing.position.set(0, 3.65, 0);
    this.shipPivot.add(railRing);

    // Bold dark curved bottom stripe across both flanks
    const darkStripe = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.15, 6, 28), darkMat);
    darkStripe.rotation.x = Math.PI / 2;
    darkStripe.scale.set(0.98, 1.98, 1.0);
    darkStripe.position.set(0, 1.45, 0);
    this.shipPivot.add(darkStripe);

    // =========================================================================
    // 2. SOLDIER DOCK "1" WHEEL + CRIMSON FLANK PANELS + PORTHOLES (PORT & STARBOARD)
    // =========================================================================
    [-1, 1].forEach((side) => {
      // Big dark-rimmed circular "1" Soldier Dock hatch
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.23, 8, 22), darkMat);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(side * 2.82, 1.65, -0.3);
      this.shipPivot.add(wheel);

      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.98, 20), num1Mat);
      disc.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      disc.position.set(side * 2.85, 1.65, -0.3);
      this.shipPivot.add(disc);

      // Front Bow Red Cheek Panel with cream trim & yellow rivet dots
      const bowPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.05, 3.2), redMat);
      bowPanel.position.set(side * 2.38, 2.55, 3.05);
      bowPanel.rotation.y = side * -0.32;
      this.shipPivot.add(bowPanel);

      const bowTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.25, 3.45), creamMat);
      bowTrim.position.set(side * 2.34, 2.55, 3.05);
      bowTrim.rotation.y = side * -0.32;
      this.shipPivot.add(bowTrim);

      // Yellow rivet dots on front red panel
      [
        [2.9, 3.5],
        [2.05, 2.95],
        [1.95, 3.7]
      ].forEach(([ry, rz]) => {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), goldMat);
        dot.position.set(side * (2.52 + (rz - 3.05) * -0.14), ry, rz);
        this.shipPivot.add(dot);
      });

      // Cute yellow anchor/claw-ball ornament near bow rail
      const bowOrb = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), goldMat);
      bowOrb.position.set(side * 2.65, 3.42, 2.55);
      this.shipPivot.add(bowOrb);

      // Mid & Aft Red Flank Panels with white-rimmed circular portholes
      const aftPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.45, 3.6), redMat);
      aftPanel.position.set(side * 2.74, 2.85, -1.6);
      this.shipPivot.add(aftPanel);

      [-2.7, -1.5, 0.85].forEach((pz, idx) => {
        const py = idx === 2 ? 2.95 : 2.95 + (idx === 1 ? -0.35 : 0);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 12), creamMat);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(side * 2.88, py, pz);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.17, 10), darkMat);
        hole.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        hole.position.set(side * 2.89, py, pz);
        this.shipPivot.add(rim, hole);
      });
    });

    // =========================================================================
    // 3. GRASSY LAWN DECK, CABIN WALL, ORANGE STERN ROOF & STRIPED STERN DOME
    // =========================================================================
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 6.2), grassMat);
    lawn.position.set(0, 3.55, 0.4);
    lawn.receiveShadow = true;
    this.shipPivot.add(lawn);

    // Pale yellow aft cabin wall with arched windows
    const cabinMat = createToonMaterial({ map: this._createCabinWindowTexture('#f4dc85') });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.35, 3.0), cabinMat);
    cabin.position.set(0, 4.2, -2.5);
    cabin.castShadow = true;
    this.shipPivot.add(cabin);

    // Coral-orange rounded cabin roof at stern
    const orangeRoof = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.65, 4.65, 10), orangeMat);
    orangeRoof.rotation.z = Math.PI / 2;
    orangeRoof.scale.set(0.6, 1, 0.9);
    orangeRoof.position.set(0, 5.05, -2.85);
    this.shipPivot.add(orangeRoof);

    // Stern observation room + Red & Yellow Striped Dome!
    const sternBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 0.95, 0.95, 14),
      createToonMaterial({ map: this._createCabinWindowTexture('#f5ebd0') })
    );
    sternBase.position.set(0, 5.4, -4.45);
    const sternDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.24, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      redYellowStripeMat
    );
    sternDome.position.set(0, 5.82, -4.45);
    const sternTip = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.32, 10), creamMat);
    sternTip.position.set(0, 7.05, -4.45);
    this.shipPivot.add(sternBase, sternDome, sternTip);

    // =========================================================================
    // 4. ICONIC LION-SUN FIGUREHEAD (BOW +Z)
    // =========================================================================
    const figurehead = new THREE.Group();
    figurehead.position.set(0, 2.85, 5.55);

    // Studded golden collar ring + dark inner recess
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.28, 10, 20), goldMat);
    figurehead.add(collar);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), createToonMaterial({ color: 0xd99b1c }));
      stud.position.set(Math.cos(a) * 1.28, Math.sin(a) * 1.28, 0.22);
      figurehead.add(stud);
    }
    const recess = new THREE.Mesh(new THREE.CircleGeometry(1.12, 18), darkMat);
    recess.position.z = -0.05;
    figurehead.add(recess);

    // Big White Crossed Bones emerging X-shaped behind lion head
    const makeBone = (rotZ) => {
      const bg = new THREE.Group();
      bg.rotation.z = rotZ;
      bg.position.z = 0.22;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.1, 8), boneMat);
      bg.add(shaft);
      [-1.52, 1.52].forEach((ey) => {
        [-0.14, 0.14].forEach((ex) => {
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), boneMat);
          knob.position.set(ex, ey, 0);
          bg.add(knob);
        });
      });
      return bg;
    };
    figurehead.add(makeBone(Math.PI * 0.25), makeBone(-Math.PI * 0.25));

    // 9 Bold Orange Curved Sun-Petal Mane Rays
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.15;
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.05, 6), orangeMat);
      petal.position.set(Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0.56);
      petal.rotation.z = a - Math.PI / 2;
      addAnimeOutline(petal, 0.015);
      figurehead.add(petal);
    }

    // Yellow Lion Head + Cute Snout + Nose + Round Eyes
    const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.92, 18, 14), goldMat);
    lionHead.position.set(0, 0, 0.72);
    lionHead.castShadow = true;
    addAnimeOutline(lionHead, 0.018);
    figurehead.add(lionHead);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), snoutMat);
    snout.scale.set(1.05, 0.85, 1.15);
    snout.position.set(0, -0.22, 1.48);
    figurehead.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), darkMat);
    nose.position.set(0, -0.14, 1.94);
    figurehead.add(nose);

    [-0.36, 0.36].forEach((ex) => {
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), boneMat);
      white.position.set(ex, 0.18, 1.46);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), darkMat);
      pupil.position.set(ex, 0.18, 1.58);
      figurehead.add(white, pupil);
    });
    this.shipPivot.add(figurehead);

    // =========================================================================
    // 5. MAIN MAST, JOLLY ROGER SAIL, RED/YELLOW CROW'S NEST & TOP BLACK FLAG
    // =========================================================================
    const mainMast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 9.8, 12), mastMat);
    mainMast.position.set(0, 8.2, 0.9);
    mainMast.castShadow = true;
    this.shipPivot.add(mainMast);

    const mainYard = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 6.8, 10), mastMat);
    mainYard.rotation.z = Math.PI / 2;
    mainYard.position.set(0, 10.1, 1.15);
    this.shipPivot.add(mainYard);

    const mainSailMat = createToonMaterial({
      map: this._createJollyRogerTexture(false),
      side: THREE.DoubleSide
    });
    this.sailMesh = this._makeBillowingSail(6.1, 5.1, 0.95, mainSailMat);
    this.sailMesh.position.set(0, 7.55, 1.25);
    this.sailMesh.castShadow = true;
    this.shipPivot.add(this.sailMesh);

    // Crow's Nest Turret + Striped Red/Yellow Umbrella Roof
    const nestBase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.65, 0.72, 14), creamMat);
    nestBase.position.set(0, 11.4, 0.9);
    const nestDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      redYellowStripeMat
    );
    nestDome.position.set(0, 11.72, 0.9);
    this.shipPivot.add(nestBase, nestDome);

    // Top Black Jolly Roger Flag fluttering at mast peak!
    const topFlagMat = createToonMaterial({
      map: this._createJollyRogerTexture(true),
      side: THREE.DoubleSide
    });
    this.topFlag = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.95), topFlagMat);
    this.topFlag.rotation.y = Math.PI / 2;
    this.topFlag.position.set(0, 13.0, 0.15);
    this.shipPivot.add(this.topFlag);

    // =========================================================================
    // 6. REAR (MIZZEN) MAST, BLANK CREAM SAIL & ORANGE/BLACK STRIPED AFT SAIL
    // =========================================================================
    const aftMast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 7.8, 12), mastMat);
    aftMast.position.set(0, 8.6, -2.55);
    aftMast.castShadow = true;
    this.shipPivot.add(aftMast);

    const aftYard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 5.2, 10), mastMat);
    aftYard.rotation.z = Math.PI / 2;
    aftYard.position.set(0, 11.4, -2.3);
    this.shipPivot.add(aftYard);

    const aftSail = this._makeBillowingSail(4.7, 3.8, 0.75, createToonMaterial({ color: 0xf7f0de, side: THREE.DoubleSide }));
    aftSail.position.set(0, 9.4, -2.2);
    aftSail.castShadow = true;
    this.shipPivot.add(aftSail);

    // Iconic Orange-and-Black Vertically Striped Rear Sail
    const stripeSail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), orangeBlackStripeMat);
    stripeSail.rotation.y = Math.PI / 2;
    stripeSail.rotation.x = 0.14;
    stripeSail.position.set(0, 7.05, -3.75);
    this.shipPivot.add(stripeSail);

    // Golden Docking Beacon
    this.beaconGroup = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.35, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    beam.position.y = 13.0;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.8, 0.13, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 3.8;
    this.beaconGroup.add(beam, halo);
    this.beaconGroup.visible = false;
    this.group.add(this.beaconGroup);
  }

  _buildWakePool() {
    this.wakeGroup = new THREE.Group();
    const wakeGeo = new THREE.SphereGeometry(0.45, 8, 6);
    wakeGeo.scale(1.4, 0.3, 1.4);
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xe6f8ff,
      transparent: true,
      opacity: 0.72
    });
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(wakeGeo, wakeMat.clone());
      m.visible = false;
      this.wakeGroup.add(m);
      this.wakeParticles.push({ mesh: m, life: 0, maxLife: 1.0 });
    }
  }

  getWakeGroup() {
    return this.wakeGroup;
  }

  setBeaconActive(active) {
    this.beaconActive = Boolean(active);
    this.beaconGroup.visible = this.beaconActive;
  }

  getBowWorldPosition(out = new THREE.Vector3()) {
    out.set(0, 3.85, 4.1);
    this.shipPivot.localToWorld(out);
    return out;
  }

  update(dt, time, moving = false) {
    this.isMoving = moving;
    const wx = this.group.position.x;
    const wz = this.group.position.z;
    const waveY = getWaveHeight(wx, wz, time);
    this.shipPivot.position.y = waveY * 0.65 - 0.8;
    this.shipPivot.rotation.z = Math.sin(time * 1.4 + wx * 0.05) * 0.045;
    this.shipPivot.rotation.x = Math.cos(time * 1.2 + wz * 0.05) * 0.035;

    if (this.topFlag) {
      this.topFlag.rotation.y = Math.PI / 2 + Math.sin(time * 4.2) * 0.14;
    }

    if (this.deckCrewGroup.visible && this.deckCrewFigures.length > 0) {
      for (const item of this.deckCrewFigures) {
        item.fig.position.y = item.baseY + Math.sin(time * 3.1 + item.phase) * 0.04;
      }
    }

    if (this.beaconActive) {
      this.beaconGroup.rotation.y += dt * 1.2;
      this.beaconGroup.position.y = Math.sin(time * 3) * 0.25;
    }

    if (moving) {
      this.wakeTimer += dt;
      if (this.wakeTimer > 0.045) {
        this.wakeTimer = 0;
        const p = this.wakeParticles.find((item) => item.life <= 0);
        if (p) {
          const side = Math.random() > 0.5 ? 1.5 : -1.5;
          const sternLocal = new THREE.Vector3(side + (Math.random() - 0.5) * 0.8, 0.25, -4.8);
          this.group.localToWorld(sternLocal);
          p.mesh.position.copy(sternLocal);
          p.mesh.scale.setScalar(0.8 + Math.random() * 0.5);
          p.mesh.visible = true;
          p.life = 1.1;
          p.maxLife = 1.1;
        }
      }
    }

    for (const p of this.wakeParticles) {
      if (p.life > 0) {
        p.life -= dt;
        const ratio = Math.max(0, p.life / p.maxLife);
        p.mesh.scale.setScalar(1.9 - ratio * 0.9);
        p.mesh.material.opacity = ratio * 0.68;
        if (p.life <= 0) p.mesh.visible = false;
      }
    }
  }
}
