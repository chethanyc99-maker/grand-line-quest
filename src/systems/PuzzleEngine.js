import * as THREE from 'three';

function makeRuneBadgeTexture(symbol, bgColor, fgColor) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(symbol, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Parameterized 5-Engine Puzzle Builder for all 21 Seasons + Bonus S22 + Laugh Tale.
 * Engines: switchCipher | mirrorBeam | timedValve | stealthTotem | jumpPadAscent | finalBridge
 */
export class PuzzleEngine {
  constructor(group, season, bioInfo, callbacks) {
    this.group = group;
    this.season = season;
    this.bio = bioInfo;
    this.cb = callbacks; // { onSolved, onException, onToast, onGuardSpotted, onShatterDome, onKnockUp, onSound, onSyncHud }

    this.interactables = [];
    this.guards = [];
    this.state = {
      type: season.puzzleType,
      solved: false,
      chips: [],
      hint: '',
      timerRemaining: null,
      timerRunning: false
    };

    this.knockUpPadPos = null;
    this.knockUpTargetPos = null;
    this.shrineDome = null;

    this._buildPuzzle();
  }

  _buildPuzzle() {
    const cfg = this.season.puzzleConfig || {};
    switch (this.season.puzzleType) {
      case 'switchCipher':
        this._buildSwitchCipher(cfg);
        break;
      case 'mirrorBeam':
        this._buildMirrorBeam(cfg);
        break;
      case 'timedValve':
        this._buildTimedValve(cfg);
        break;
      case 'stealthTotem':
        this._buildStealthTotem(cfg);
        break;
      case 'jumpPadAscent':
        this._buildJumpPadAscent(cfg);
        break;
      case 'finalBridge':
        this.state.hint = 'Cross the glowing golden bridge and claim the ONE PIECE!';
        break;
      default:
        this._buildSwitchCipher({ count: 3, decoys: 1 });
    }
  }

  _spawnGuards(count, speed = 3.4) {
    if (!count || count <= 0) return;
    const marineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.7 });
    const coneRange = 9.2;
    const coneHalfAngle = THREE.MathUtils.degToRad(29);

    const routes = this.bio.isSamuraiTerrace
      ? [
          { points: [new THREE.Vector3(-13, 1.5, 7), new THREE.Vector3(13, 1.5, 7)] },
          { points: [new THREE.Vector3(-14, 4.78, -12), new THREE.Vector3(14, 4.78, -12)] },
          { points: [new THREE.Vector3(12, 4.78, -22), new THREE.Vector3(-10, 4.78, -22)] },
          { points: [new THREE.Vector3(-16, 1.5, 16), new THREE.Vector3(16, 1.5, 16)] }
        ]
      : [
          { points: [new THREE.Vector3(-14, 1.5, 8), new THREE.Vector3(14, 1.5, 8)] },
          { points: [new THREE.Vector3(15, 1.5, -10), new THREE.Vector3(-15, 1.5, -10)] },
          { points: [new THREE.Vector3(-12, 1.5, -18), new THREE.Vector3(12, 1.5, -18)] },
          { points: [new THREE.Vector3(10, 1.5, 17), new THREE.Vector3(-10, 1.5, 17)] }
        ];

    for (let i = 0; i < Math.min(count, routes.length); i++) {
      const route = routes[i];
      const guard = new THREE.Group();
      guard.position.copy(route.points[0]);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 1.3, 10), marineMat);
      body.position.y = 0.85;
      body.castShadow = true;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xf1c29b })
      );
      head.position.y = 1.72;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.16, 10), blueMat);
      cap.position.y = 1.96;

      // Sector vision cone aligned along +Z using -PI/2 Y rotation
      const coneGeo = new THREE.CircleGeometry(coneRange, 18, -coneHalfAngle, coneHalfAngle * 2);
      coneGeo.rotateX(-Math.PI / 2);
      coneGeo.rotateY(-Math.PI / 2);
      const coneMesh = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff2a3c,
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      coneMesh.position.y = 0.18;
      guard.add(body, head, cap, coneMesh);
      this.group.add(guard);

      this.guards.push({
        group: guard,
        route,
        speed: speed + (i % 2) * 0.35,
        coneRange,
        coneHalfAngle,
        t: (i * 0.27) % 1,
        dir: i % 2 === 0 ? 1 : -1
      });
    }
  }

  // =========================================================================
  // 1. SWITCH CIPHER ENGINE
  // =========================================================================
  _buildSwitchCipher(cfg) {
    const count = cfg.count || 3;
    const decoys = cfg.decoys ?? 1;
    const labelName = cfg.switchLabel || 'Cipher Switch';

    const switchCoords = [
      [-11, 1.5, 13],
      [11, 1.5, 13],
      [0, 1.5, -16],
      [-15, 1.5, -3]
    ];
    this.switchesDone = Array(count).fill(false);

    for (let i = 0; i < count; i++) {
      const [sx, sy, sz] = switchCoords[i];
      const swGroup = new THREE.Group();
      swGroup.position.set(sx, sy, sz);
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.05, 1.1, 10),
        new THREE.MeshStandardMaterial({ color: 0x334155 })
      );
      ped.position.y = 0.55;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.58, 0),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85 })
      );
      orb.position.y = 1.65;
      swGroup.add(ped, orb);
      this.group.add(swGroup);

      this.interactables.push({
        id: `sw_${i}`,
        type: 'cipher_switch',
        pos: new THREE.Vector3(sx, sy, sz),
        radius: 3.3,
        label: `Activate ${labelName} #${i + 1}`,
        enabled: true,
        index: i,
        orb
      });
    }

    const decoyCoords = [
      [0, 1.5, 5],
      [15, 1.5, -3]
    ];
    for (let d = 0; d < decoys; d++) {
      const [dx, dy, dz] = decoyCoords[d];
      const dg = new THREE.Group();
      dg.position.set(dx, dy, dz);
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.05, 1.1, 10),
        new THREE.MeshStandardMaterial({ color: 0x450a0a })
      );
      ped.position.y = 0.55;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.6, 0),
        new THREE.MeshStandardMaterial({ color: 0xff2a3c, emissive: 0xdc2626, emissiveIntensity: 1.0 })
      );
      orb.position.y = 1.65;
      dg.add(ped, orb);
      this.group.add(dg);

      this.interactables.push({
        id: `decoy_${d}`,
        type: 'decoy_trap',
        pos: new THREE.Vector3(dx, dy, dz),
        radius: 3.0,
        label: 'Inspect Red Switch (Suspicious!)',
        enabled: true
      });
    }

    this._refreshSwitchState();
  }

  _refreshSwitchState() {
    const done = this.switchesDone.filter(Boolean).length;
    const total = this.switchesDone.length;
    this.state.chips = this.switchesDone.map((ok, i) => ({ label: `Switch #${i + 1}`, done: ok }));
    this.state.hint =
      done < total
        ? `Activate ${total} blue ${this.season.puzzleConfig?.switchLabel || 'Cipher Switches'} (${done}/${total}) — avoid red decoys!`
        : `All ${total} switches aligned! Claim the ${this.season.rewardName}!`;
  }

  // =========================================================================
  // 2. MIRROR BEAM ENGINE
  // =========================================================================
  _buildMirrorBeam(cfg) {
    const count = cfg.count || 3;
    const shrinePos = new THREE.Vector3(0, 1.5, -4);

    // Glowing Shrine Dome protecting the reward
    this.shrineDome = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.46,
        roughness: 0.15
      })
    );
    this.shrineDome.position.copy(shrinePos);
    this.group.add(this.shrineDome);

    if (cfg.mirageTrap) {
      const mPos = new THREE.Vector3(21, 1.5, 11);
      const mirageCube = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 2.4, 2.0),
        new THREE.MeshStandardMaterial({
          color: 0xa855f7,
          emissive: 0x9333ea,
          emissiveIntensity: 0.7,
          transparent: true,
          opacity: 0.7
        })
      );
      mirageCube.position.set(mPos.x, mPos.y + 1.4, mPos.z);
      this.group.add(mirageCube);
      this.interactables.push({
        id: 'mirage_trap',
        type: 'mirage_trap',
        pos: mPos,
        radius: 3.4,
        label: 'Inspect Shimmering Stone (Mirage?)',
        enabled: true
      });
    }

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b83c, metalness: 0.65, roughness: 0.28 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xfff8cc,
      emissive: 0xfacc15,
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.1
    });

    this.mirrors = [];
    const angles = [Math.PI * 0.22, Math.PI * 0.82, Math.PI * 1.42];
    for (let i = 0; i < count; i++) {
      const ang = angles[i % angles.length];
      const mx = shrinePos.x + Math.cos(ang) * 18.2;
      const mz = shrinePos.z + Math.sin(ang) * 18.2;

      const pedestal = new THREE.Group();
      pedestal.position.set(mx, 1.5, mz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 1.3, 12), brassMat);
      base.position.y = 0.65;
      pedestal.add(base);

      const turret = new THREE.Group();
      turret.position.y = 1.95;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.25, 16), brassMat);
      disc.rotation.x = Math.PI / 2;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.86, 16), glassMat);
      face.position.z = 0.14;

      const beamGeo = new THREE.CylinderGeometry(0.12, 0.22, 18.2, 8);
      beamGeo.rotateX(Math.PI / 2);
      beamGeo.translate(0, 0, 9.1);
      const beamMesh = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.65 })
      );
      turret.add(disc, face, beamMesh);
      pedestal.add(turret);
      this.group.add(pedestal);

      const targetYaw = Math.atan2(shrinePos.x - mx, shrinePos.z - mz);
      const offsetSteps = i === 1 ? 2 : 3;
      turret.rotation.y = targetYaw + offsetSteps * (Math.PI / 4);

      const mState = { index: i, turret, beamMesh, targetYaw, offsetSteps, locked: false };
      this.mirrors.push(mState);
      this.interactables.push({
        id: `mirror_${i}`,
        type: 'brass_mirror',
        pos: new THREE.Vector3(mx, 1.5, mz),
        radius: 3.4,
        label: `Rotate Brass Mirror #${i + 1}`,
        enabled: true,
        mirrorState: mState
      });
    }

    this._refreshMirrorState();
  }

  _refreshMirrorState() {
    const locked = this.mirrors.filter((m) => m.locked).length;
    this.state.chips = this.mirrors.map((m, i) => ({ label: `Mirror #${i + 1}`, done: m.locked }));
    this.state.hint =
      locked < this.mirrors.length
        ? `Rotate all ${this.mirrors.length} Brass Sun Mirrors toward the ${this.season.puzzleConfig?.shrineLabel || 'Shrine Dome'} (${locked}/${this.mirrors.length})`
        : `Shrine Dome shattered! Claim the ${this.season.rewardName}!`;
  }

  // =========================================================================
  // 3. TIMED VALVE ENGINE
  // =========================================================================
  _buildTimedValve(cfg) {
    const count = cfg.count || 3;
    this.valveLimit = cfg.timeLimitSec || 45;
    this.state.timerRemaining = this.valveLimit;
    this.state.timerRunning = false;
    this._spawnGuards(cfg.guards || 0, 3.6);

    const coords = [
      [-15, 1.5, 11],
      [15, 1.5, 11],
      [-13, 1.5, -16],
      [13, 1.5, -16]
    ];
    this.valves = [];
    const label = cfg.valveLabel || 'Pressure Valve';

    for (let i = 0; i < count; i++) {
      const [vx, vy, vz] = coords[i];
      const vg = new THREE.Group();
      vg.position.set(vx, vy, vz);
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.65, 1.35, 10),
        new THREE.MeshStandardMaterial({ color: 0x334155 })
      );
      post.position.y = 0.67;
      const wheelMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.55
      });
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.14, 8, 16), wheelMat);
      wheel.position.y = 1.55;
      vg.add(post, wheel);
      this.group.add(vg);

      const vObj = { index: i, wheel, wheelMat, active: false };
      this.valves.push(vObj);

      this.interactables.push({
        id: `valve_${i}`,
        type: 'timed_valve',
        pos: new THREE.Vector3(vx, vy, vz),
        radius: 3.3,
        label: `Turn ${label} #${i + 1}`,
        enabled: true,
        valveData: vObj
      });
    }

    this._refreshValveState();
  }

  _resetValves() {
    this.state.timerRunning = false;
    this.state.timerRemaining = this.valveLimit;
    this.valves.forEach((v) => {
      v.active = false;
      v.wheelMat.color.setHex(0xf59e0b);
      v.wheelMat.emissive.setHex(0xd97706);
    });
    this.interactables.forEach((it) => {
      if (it.type === 'timed_valve') it.enabled = true;
    });
    this._refreshValveState();
  }

  _refreshValveState() {
    const done = this.valves.filter((v) => v.active).length;
    this.state.chips = this.valves.map((v, i) => ({ label: `Valve #${i + 1}`, done: v.active }));
    const tStr = this.state.timerRunning ? `${Math.ceil(this.state.timerRemaining)}s` : `${this.valveLimit}s`;
    this.state.hint =
      done < this.valves.length
        ? `Turn all ${this.valves.length} valves (${done}/${this.valves.length}) within ${tStr}!`
        : `Valves sealed in time! Claim the ${this.season.rewardName}!`;
  }

  // =========================================================================
  // 4. STEALTH TOTEM ENGINE
  // =========================================================================
  _buildStealthTotem(cfg) {
    this.totemOrder = cfg.sequence || ['SUN', 'WAVE', 'CROWN'];
    this.totemStep = 0;
    this._spawnGuards(cfg.guardCount ?? 3, cfg.guardSpeed ?? 3.4);

    const specs = this.bio.isSamuraiTerrace
      ? [
          { key: this.totemOrder[0], x: -16, y: 1.5, z: 12, bg: '#78350f', fg: '#fde047' },
          { key: this.totemOrder[1], x: 16, y: 4.78, z: -8, bg: '#0c4a6e', fg: '#38bdf8' },
          { key: this.totemOrder[2], x: -14, y: 4.78, z: -22, bg: '#581c87', fg: '#f472b6' }
        ]
      : [
          { key: this.totemOrder[0], x: -16, y: 1.5, z: 12, bg: '#78350f', fg: '#fde047' },
          { key: this.totemOrder[1], x: 16, y: 1.5, z: -4, bg: '#0c4a6e', fg: '#38bdf8' },
          { key: this.totemOrder[2], x: -14, y: 1.5, z: -17, bg: '#581c87', fg: '#f472b6' }
        ];

    this.totems = [];
    specs.forEach((sp) => {
      const tg = new THREE.Group();
      tg.position.set(sp.x, sp.y, sp.z);
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 2.8, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x475569 })
      );
      pillar.position.y = 1.4;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.46, 1.1, 1.46),
        new THREE.MeshStandardMaterial({
          map: makeRuneBadgeTexture(sp.key, sp.bg, sp.fg),
          emissive: new THREE.Color(sp.fg),
          emissiveIntensity: 0.2
        })
      );
      sign.position.y = 1.9;
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
      );
      gem.position.y = 3.25;
      tg.add(pillar, sign, gem);
      this.group.add(tg);

      const obj = { key: sp.key, gem, activated: false };
      this.totems.push(obj);
      this.interactables.push({
        id: `totem_${sp.key}`,
        type: 'stealth_totem',
        pos: new THREE.Vector3(sp.x, sp.y, sp.z),
        radius: 3.5,
        label: `Activate ${sp.key} Totem`,
        enabled: true,
        totemData: obj
      });
    });

    this._refreshTotemState();
  }

  resetTotems() {
    if (!this.totems) return;
    this.totemStep = 0;
    this.totems.forEach((t) => {
      t.activated = false;
      t.gem.material.color.setHex(0x94a3b8);
      t.gem.material.emissive.setHex(0x000000);
    });
    this._refreshTotemState();
  }

  _refreshTotemState() {
    this.state.chips = this.totemOrder.map((k, idx) => ({
      label: k,
      done: idx < this.totemStep,
      target: idx === this.totemStep
    }));
    this.state.hint =
      this.totemStep < this.totemOrder.length
        ? `Dodge Marine red vision cones & activate totems: ${this.totemOrder.join(' -> ')}`
        : `Totems aligned! Claim the ${this.season.rewardName}!`;
  }

  // =========================================================================
  // 5. JUMP PAD ASCENT ENGINE (Sky Cloud / Drum Peak / Egghead Lab / Elbaph)
  // =========================================================================
  _buildJumpPadAscent(cfg) {
    this._spawnGuards(cfg.guards || 0, 3.2);
    this.knockUpPadPos = new THREE.Vector3(0, 1.55, 8);
    this.knockUpTargetPos = new THREE.Vector3(0, 26.8, -4);

    const padGroup = new THREE.Group();
    padGroup.position.copy(this.knockUpPadPos);
    const padDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.9, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.9 })
    );
    const padHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.8, 0.14, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
    );
    padHalo.rotation.x = Math.PI / 2;
    padHalo.position.y = 0.5;
    padGroup.add(padDisc, padHalo);
    this.group.add(padGroup);

    // Dotted parabolic arc preview
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const dotGeo = new THREE.SphereGeometry(0.28, 8, 8);
    for (let i = 1; i <= 16; i++) {
      const u = i / 17;
      const p = new THREE.Vector3().lerpVectors(this.knockUpPadPos, this.knockUpTargetPos, u);
      p.y += Math.sin(u * Math.PI) * 14.5;
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.copy(p);
      this.group.add(dot);
    }

    this.interactables.push({
      id: 'knockup_pad',
      type: 'knockup_pad',
      pos: this.knockUpPadPos.clone(),
      radius: 3.4,
      label: `Launch via ${cfg.padLabel || 'Knock-Up Jump Pad'}!`,
      enabled: true
    });

    // Sky Beam indicator above next required Bell / Node
    this.skyBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.4, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.group.add(this.skyBeam);

    const bellLabel = cfg.beaconLabel || 'Golden Bell';
    const specs = [
      { id: 0, label: `${bellLabel} I`, x: -12, z: -10, cursed: false },
      { id: 1, label: `${bellLabel} II`, x: 0, z: -20, cursed: false },
      { id: 2, label: `${bellLabel} III`, x: 12, z: -10, cursed: false }
    ];
    if (cfg.hasCursedBell) {
      specs.push({ id: 3, label: 'Cursed Purple Bell', x: -10, z: 3, cursed: true });
    }

    this.bells = [];
    this.bellStep = 0;
    specs.forEach((b) => {
      const bg = new THREE.Group();
      bg.position.set(b.x, 26.2, b.z);
      const postMat = new THREE.MeshStandardMaterial({ color: b.cursed ? 0x4c1d95 : 0xd97706 });
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.6, 8), postMat);
      pL.position.set(-1.1, 1.8, 0);
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.6, 8), postMat);
      pR.position.set(1.1, 1.8, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.38, 0.55), postMat);
      top.position.set(0, 3.6, 0);
      const bellMat = new THREE.MeshStandardMaterial({
        color: b.cursed ? 0xa855f7 : 0xffd166,
        emissive: b.cursed ? 0x7e22ce : 0xd97706,
        emissiveIntensity: 0.45,
        metalness: 0.68,
        roughness: 0.24
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.88, 1.25, 14), bellMat);
      body.position.y = 2.55;
      bg.add(pL, pR, top, body);
      this.group.add(bg);

      const bObj = { ...b, bellMat, worldPos: bg.position.clone(), rung: false };
      this.bells.push(bObj);

      this.interactables.push({
        id: `bell_${b.id}`,
        type: b.cursed ? 'cursed_bell' : 'golden_bell',
        pos: bg.position.clone(),
        radius: 3.5,
        label: b.cursed ? 'Ring Purple Bell (Cursed Aura!)' : `Ring ${b.label}`,
        enabled: true,
        bellData: bObj
      });
    });

    this._positionSkyBeam();
    this._refreshBellState();
  }

  _positionSkyBeam() {
    if (!this.skyBeam || !this.bells) return;
    const next = this.bells.find((b) => !b.cursed && b.id === this.bellStep);
    if (next) {
      this.skyBeam.visible = true;
      this.skyBeam.position.set(next.worldPos.x, 38.5, next.worldPos.z);
    } else {
      this.skyBeam.visible = false;
    }
  }

  resetBells() {
    if (!this.bells) return;
    this.bellStep = 0;
    this.bells.forEach((b) => {
      b.rung = false;
      if (!b.cursed) b.bellMat.emissive.setHex(0xd97706);
    });
    this._positionSkyBeam();
    this._refreshBellState();
  }

  _refreshBellState() {
    const goldenCount = this.bells.filter((b) => !b.cursed).length;
    this.state.chips = Array.from({ length: goldenCount }, (_, i) => ({
      label: `Bell ${i + 1}`,
      done: i < this.bellStep,
      target: i === this.bellStep
    }));
    this.state.hint =
      this.bellStep < goldenCount
        ? `Ride the cyan Jump Pad up & ring ${goldenCount} bells in Sky Beam order!`
        : `Sky Altar unlocked! Claim the ${this.season.rewardName}!`;
  }

  // =========================================================================
  // INTERACTION HANDLER
  // =========================================================================
  handleInteract(item) {
    if (!item || this.state.solved) return false;

    if (item.type === 'cipher_switch') {
      if (this.switchesDone[item.index]) return true;
      this.switchesDone[item.index] = true;
      item.enabled = false;
      item.orb.material.color.setHex(0x4ade80);
      item.orb.material.emissive.setHex(0x16a34a);
      this.cb.onSound?.('interact');
      this._refreshSwitchState();

      if (this.switchesDone.every(Boolean)) {
        this.state.solved = true;
        this.cb.onSolved?.();
      } else {
        const done = this.switchesDone.filter(Boolean).length;
        this.cb.onToast?.(`Cipher Switch #${item.index + 1} activated (${done}/${this.switchesDone.length})!`, false);
      }
      this.cb.onSyncHud?.();
      return true;
    }

    if (item.type === 'decoy_trap') {
      this.cb.onSound?.('error');
      this.cb.onException?.(
        'TrapTriggeredException',
        `Red Marine Decoy tripped on ${this.season.shortName}`,
        'DecoyTrapException',
        'Only blue Cipher Switches unlock the island seal'
      );
      this.cb.onToast?.('TRAP! That red switch is a decoy!', true);
      return true;
    }

    if (item.type === 'brass_mirror') {
      const m = item.mirrorState;
      if (m.locked) return true;
      m.offsetSteps = (m.offsetSteps + 1) % 8;
      m.turret.rotation.y = m.targetYaw + m.offsetSteps * (Math.PI / 4);
      this.cb.onSound?.('interact');
      if (m.offsetSteps === 0) {
        m.locked = true;
        m.beamMesh.material.color.setHex(0x4ade80);
        m.beamMesh.material.opacity = 0.92;
        item.enabled = false;
        this.cb.onSound?.('bell', m.index);
        this._refreshMirrorState();

        if (this.mirrors.every((x) => x.locked)) {
          this.state.solved = true;
          if (this.shrineDome) {
            this.cb.onShatterDome?.(this.shrineDome.getWorldPosition(new THREE.Vector3()));
            this.shrineDome.visible = false;
          }
          this.cb.onSolved?.();
        } else {
          this.cb.onToast?.(`Mirror #${m.index + 1} locked onto the Shrine Dome!`, false);
        }
      } else {
        this.cb.onToast?.(`Rotated Mirror #${m.index + 1} — aim beam at the center dome!`, false);
      }
      this.cb.onSyncHud?.();
      return true;
    }

    if (item.type === 'mirage_trap') {
      this.cb.onSound?.('error');
      this.cb.onException?.(
        'TrapTriggeredException',
        `Mirage stone touched on ${this.season.shortName}`,
        'MirageTrapException',
        'Real reward lies inside the central Shrine Dome'
      );
      this.cb.onToast?.('MIRAGE TRAP! That purple stone was an illusion!', true);
      return true;
    }

    if (item.type === 'timed_valve') {
      const v = item.valveData;
      if (v.active) return true;
      v.active = true;
      item.enabled = false;
      v.wheelMat.color.setHex(0x4ade80);
      v.wheelMat.emissive.setHex(0x16a34a);
      this.state.timerRunning = true;
      this.cb.onSound?.('interact');
      this._refreshValveState();

      if (this.valves.every((x) => x.active)) {
        this.state.solved = true;
        this.state.timerRunning = false;
        this.cb.onSolved?.();
      } else {
        const done = this.valves.filter((x) => x.active).length;
        this.cb.onToast?.(`Valve #${v.index + 1} turned (${done}/${this.valves.length})! Hurry!`, false);
      }
      this.cb.onSyncHud?.();
      return true;
    }

    if (item.type === 'stealth_totem') {
      const td = item.totemData;
      if (td.activated) return true;
      const expected = this.totemOrder[this.totemStep];
      if (td.key === expected) {
        td.activated = true;
        td.gem.material.color.setHex(0xffd166);
        td.gem.material.emissive.setHex(0xf59e0b);
        this.totemStep++;
        this.cb.onSound?.('bell', this.totemStep - 1);
        this._refreshTotemState();

        if (this.totemStep === this.totemOrder.length) {
          this.state.solved = true;
          this.cb.onSolved?.();
        } else {
          this.cb.onToast?.(`${td.key} Totem activated! Next: ${this.totemOrder[this.totemStep]}`, false);
        }
      } else {
        this.cb.onSound?.('error');
        this.resetTotems();
        this.cb.onException?.(
          'InvalidPuzzleOrderException',
          `Activated ${td.key} when ${expected} was required`,
          'InvalidSequenceException',
          `Totems reset to ${this.totemOrder.join(' -> ')}`
        );
        this.cb.onToast?.(`Wrong order! Expected ${expected}. Totems reset!`, true);
      }
      this.cb.onSyncHud?.();
      return true;
    }

    if (item.type === 'knockup_pad') {
      this.cb.onKnockUp?.(this.knockUpTargetPos);
      return true;
    }

    if (item.type === 'cursed_bell') {
      this.cb.onSound?.('error');
      this.resetBells();
      this.cb.onException?.(
        'TrapTriggeredException',
        `Rang Cursed Purple Bell on ${this.season.shortName}`,
        'CursedBellException',
        'Follow the glowing Golden Sky Beam!'
      );
      this.cb.onToast?.('CURSED BELL! Follow the golden sky beam above the right bell!', true);
      this.cb.onSyncHud?.();
      return true;
    }

    if (item.type === 'golden_bell') {
      const b = item.bellData;
      if (b.rung) return true;
      if (b.id === this.bellStep) {
        b.rung = true;
        b.bellMat.emissive.setHex(0x4ade80);
        this.bellStep++;
        this._positionSkyBeam();
        this._refreshBellState();
        this.cb.onSound?.('bell', b.id);

        const goldenTotal = this.bells.filter((x) => !x.cursed).length;
        if (this.bellStep === goldenTotal) {
          this.state.solved = true;
          this.cb.onSolved?.();
        } else {
          this.cb.onToast?.(`${b.label} synced! Follow the Sky Beam!`, false);
        }
      } else {
        this.cb.onSound?.('error');
        this.resetBells();
        this.cb.onException?.(
          'InvalidPuzzleOrderException',
          `Rang ${b.label} out of Sky Beam order`,
          'InvalidBellOrderException',
          'Follow the glowing golden Sky Beam'
        );
        this.cb.onToast?.('Wrong order! Follow the golden Sky Beam!', true);
      }
      this.cb.onSyncHud?.();
      return true;
    }

    return false;
  }

  update(dt, playerPos) {
    // 1. Timed Valve Countdown
    if (this.state.type === 'timedValve' && this.state.timerRunning && !this.state.solved) {
      this.state.timerRemaining -= dt;
      if (this.state.timerRemaining <= 0) {
        this._resetValves();
        this.cb.onSound?.('error');
        this.cb.onException?.(
          'TimeoutException',
          `Timer expired on ${this.season.shortName}`,
          'ValveCountdownExpiredException',
          'All pressure valves reset — sprint between valves faster!'
        );
        this.cb.onToast?.('TIME EXPIRED! Pressure valves reset — try again!', true);
        this.cb.onSyncHud?.();
      } else {
        this.cb.onTimerUpdate?.(Math.ceil(this.state.timerRemaining));
      }
    }

    // 2. Patrolling Marine Guards + Vision Cone Checks
    let spotted = false;
    for (const guard of this.guards) {
      const [start, end] = guard.route.points;
      const segLen = Math.max(1, start.distanceTo(end));
      guard.t += (guard.dir * guard.speed * dt) / segLen;
      if (guard.t >= 1) {
        guard.t = 1;
        guard.dir = -1;
      } else if (guard.t <= 0) {
        guard.t = 0;
        guard.dir = 1;
      }

      guard.group.position.lerpVectors(start, end, guard.t);
      const fromPt = guard.dir > 0 ? start : end;
      const toPt = guard.dir > 0 ? end : start;
      const yaw = Math.atan2(toPt.x - fromPt.x, toPt.z - fromPt.z);
      guard.group.rotation.y = yaw;

      if (playerPos) {
        const dy = Math.abs(playerPos.y - guard.group.position.y);
        if (dy < 2.2) {
          const dx = playerPos.x - guard.group.position.x;
          const dz = playerPos.z - guard.group.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < guard.coneRange - 0.55) {
            const dot = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(0.001, dist);
            const angle = Math.acos(THREE.MathUtils.clamp(dot, -1, 1));
            if (angle <= guard.coneHalfAngle) {
              spotted = true;
            }
          }
        }
      }
    }

    if (spotted) {
      this.resetTotems();
      if (this.state.type === 'timedValve') this._resetValves();
      this.cb.onGuardSpotted?.();
    }
  }
}
