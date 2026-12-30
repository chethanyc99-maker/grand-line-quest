import * as THREE from 'three';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';
import { WarCrowdInstancer } from './WarCrowdInstancer.js';
import { loadRiggedCharacter } from '../entities/CharacterModelLoader.js';

export const WarStage = {
  STAGE_1_ICE_BAY: 'STAGE_1_ICE_BAY',
  STAGE_2_ADMIRALS: 'STAGE_2_ADMIRALS',
  STAGE_3_AKAINU: 'STAGE_3_AKAINU',
  STAGE_4_SCAFFOLD_RESCUE: 'STAGE_4_SCAFFOLD_RESCUE',
  VICTORY: 'VICTORY'
};

/**
 * Season 14 — Marineford 4-Stage Summit War Battle Controller
 * - Stage 1 (ICE BAY): Whitebeard Ally Quake Shockwaves + 6 Marines + 1 Pacifista + 4 Allies + 100-unit Instanced Crowd -> Flag A (Siege Wall Gate)
 * - Stage 2 (ORIS PLAZA): Ice Admiral (Aokiji — Ice Age frost slow) & Light Admiral (Kizaru — Yasakani laser rain)
 * - Stage 3 (AKAINU): Crimson sky tint + Boss HP bar + Great Eruption + Meteor Volcano (6 rings <50% HP) + Conqueror's Clash!
 * - Stage 4 (SCAFFOLD): Barrier drops -> INTERACT with Portgas D. Ace to shatter chains -> Victory & Thousand Sunny escape!
 */
export class MarinefordBattle {
  constructor({ parentGroup, enemySquad, flags, refs, ocean, vfx, sound, combat, oopHud, onToast, onVictory, alreadyCleared = false }) {
    this.parentGroup = parentGroup;
    this.enemySquad = enemySquad;
    this.flags = flags;
    this.refs = refs;
    this.ocean = ocean;
    this.vfx = vfx;
    this.sound = sound;
    this.combat = combat;
    this.oopHud = oopHud;
    this.onToast = onToast;
    this.onVictory = onVictory;

    this.battleGroup = new THREE.Group();
    this.parentGroup.add(this.battleGroup);

    this.phase = alreadyCleared ? WarStage.VICTORY : WarStage.STAGE_1_ICE_BAY;
    this.directorTicks = 0;
    this.tickTimer = 0;
    this.barrageTimer = 3.0;
    this.clashSfxTimer = 0;
    this.rumbleTimer = 7.5;
    this.allies = [];
    this.boss = null;
    this.aokiji = null;
    this.kizaru = null;
    this.pacifista = null;
    this.whitebeard = null;
    this.wbQuakeTimer = 3.2;

    this.bossState = 'idle'; // idle | lunge_telegraph | lunge_dash | eruption_windup | meteor_windup | recover
    this.bossTimer = 1.4;
    this.bossCooldown = 2.0;
    this.bossLungeDir = new THREE.Vector3(0, 0, 1);
    this.bossLungeStreakTick = 0;
    this.bossMeteorCooldown = 0;
    this.clashCooldown = 0;
    this.playerSlowTimer = 0;
    this.gateBroken = alreadyCleared;
    this.aceFreed = alreadyCleared;
    this.disposed = false;

    // Reusable scratch vectors & DOM diff cache (zero GC stutter in hot loop!)
    this._tmpVec = new THREE.Vector3();
    this._tmpPos = new THREE.Vector3();
    this._lastTrackerIdx = -1;
    this._lastClashStr = '';
    this._lastBossHp = -1;
    this._aliveEnemiesBuf = [];
    this._uiSyncTimer = 0;

    // War HUD refs
    this.elBossBar = document.getElementById('mf-boss-bar');
    this.elBossFill = document.getElementById('mf-boss-fill');
    this.elBossHpTxt = document.getElementById('mf-boss-hp-text');
    this.elWaveBanner = document.getElementById('mf-wave-banner');
    this.elWaveText = document.getElementById('mf-wave-banner-text');
    this.elWarTracker = document.getElementById('mf-war-tracker');
    this.elClashCounter = document.getElementById('mf-clash-count');
    this.stageNodes = [
      document.getElementById('war-node-1'),
      document.getElementById('war-node-2'),
      document.getElementById('war-node-3'),
      document.getElementById('war-node-4')
    ];

    // War Models (.glb) Swapper Registry (Whitebeard=3.6, Admirals=2.7, Ace=1.85)
    this.modelSpecs = [
      { key: 'whitebeard', label: 'Whitebeard', url: '/models/whitebeard.glb', height: 3.6 },
      { key: 'akainu', label: 'Akainu', url: '/models/akainu.glb', height: 2.7 },
      { key: 'aokiji', label: 'Aokiji', url: '/models/aokiji.glb', height: 2.7 },
      { key: 'kizaru', label: 'Kizaru', url: '/models/kizaru.glb', height: 2.7 },
      { key: 'ace', label: 'Ace', url: '/models/ace.glb', height: 1.85 }
    ];
    this.modelLoaders = {};
    this.pendingFiles = {};
    this.modelStatusEls = {};
    this._initWarModelsUI();

    this.crowd = new WarCrowdInstancer(this.battleGroup);
    this._initSharedPools();
    this._setupHooks();

    if (alreadyCleared) {
      if (this.refs?.gateBarrier) this.refs.gateBarrier.visible = false;
      if (this.refs?.aceChains) this.refs.aceChains.visible = false;
      this.flags.forEach((f) => {
        if (f.group) f.group.visible = true;
        f.captured = true;
        f.progress = 100;
      });
      this._hideBossBar();
      this._hideWarTracker();
      return;
    }

    if (this.flags[1]?.group) this.flags[1].group.visible = false;
    this.enemySquad.clear();
    this.enemySquad.respawnEnabled = false;

    this.sound.startWarDrums?.();
    this._spawnAllies();
    this._spawnWhitebeardAlly();
    this._startStage1();
  }

  _initSharedPools() {
    this.sharedGeos = [];
    this.sharedMats = [];
    const tG = (g) => { this.sharedGeos.push(g); return g; };
    const tM = (m) => { this.sharedMats.push(m); return m; };

    // Shared ally toon materials
    this.allyCoatMat = tM(createToonMaterial({ color: 0xf8fafc }));
    this.allyBandanaMat = tM(createToonMaterial({ color: 0x2563eb }));
    this.allySkinMat = tM(createToonMaterial({ color: 0xeab992 }));
    this.allyBladeMat = tM(createToonMaterial({ color: 0x93c5fd }));
    this.allyHpBgMat = tM(new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }));
    this.allyHpFillMat = tM(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));

    this.allyBodyGeo = tG(new THREE.CylinderGeometry(0.36, 0.44, 1.32, 8));
    this.allyHeadGeo = tG(new THREE.SphereGeometry(0.28, 8, 8));
    this.allyCapGeo = tG(new THREE.TorusGeometry(0.27, 0.07, 6, 10));
    this.allySwordGeo = tG(new THREE.BoxGeometry(0.09, 1.35, 0.16));
    this.allyHpBgGeo = tG(new THREE.PlaneGeometry(1.4, 0.16));
    this.allyHpFillGeo = tG(new THREE.PlaneGeometry(1.3, 0.1));

    // Shared projectile/telegraph geometries & materials (pooled — zero GC stutter!)
    const warnRingGeo = tG(new THREE.RingGeometry(0.4, 3.3, 22));
    const ballGeo = tG(new THREE.SphereGeometry(0.68, 8, 6));
    const magmaFistGeo = tG(new THREE.DodecahedronGeometry(1.18, 0));
    const blastRingGeo = tG(new THREE.TorusGeometry(1.2, 0.28, 6, 18));
    const smokeGeo = tG(new THREE.DodecahedronGeometry(0.95, 0));
    const streakGeo = tG(new THREE.CircleGeometry(1.35, 10));
    const beamGeo = tG(new THREE.PlaneGeometry(1.5, 18.0));

    const cannonMat = tM(createToonMaterial({ color: 0x1e293b }));
    const magmaMat = tM(new THREE.MeshBasicMaterial({ color: 0xff5a1f }));
    const warnMat = tM(new THREE.MeshBasicMaterial({ color: 0xff2238, transparent: true, opacity: 0.72, side: THREE.DoubleSide }));
    const streakMat = tM(new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    const blastMat = tM(new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.85 }));
    const smokeMat = tM(new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.72 }));

    // 1. Cannonball Pool (5 slots)
    this.cannonPool = [];
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(warnRingGeo, warnMat.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      const ball = new THREE.Mesh(ballGeo, cannonMat);
      ball.visible = false;
      this.battleGroup.add(ring, ball);
      this.cannonPool.push({ active: false, ring, ball, pos: new THREE.Vector3(), timer: 0, telegraph: 1.4, radius: 3.4, kind: 'cannon' });
    }

    // 2. Magma / Laser Rain Pool (6 slots — Akainu Meteor Volcano & Kizaru Yasakani!)
    this.magmaPool = [];
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(warnRingGeo, warnMat.clone());
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      const fist = new THREE.Mesh(magmaFistGeo, magmaMat.clone());
      fist.visible = false;
      this.battleGroup.add(ring, fist);
      this.magmaPool.push({ active: false, ring, fist, pos: new THREE.Vector3(), timer: 0, telegraph: 1.2, radius: 3.5, kind: 'magma' });
    }

    // 3. Whitebeard Quake Shockwave Ring & Ice Age Frost Ring
    this.quakeRing = new THREE.Mesh(
      tG(new THREE.TorusGeometry(1.5, 0.35, 6, 26)),
      tM(new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.9 }))
    );
    this.quakeRing.rotation.x = Math.PI / 2;
    this.quakeRing.visible = false;
    this.quakeLife = 0;

    this.frostRing = new THREE.Mesh(
      tG(new THREE.RingGeometry(0.6, 8.2, 26)),
      tM(new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.55, side: THREE.DoubleSide }))
    );
    this.frostRing.rotation.x = -Math.PI / 2;
    this.frostRing.visible = false;
    this.frostLife = 0;

    // 4. Golden Laser Telegraph Line (Pacifista) & Boss Lunge Guide
    this.laserGuide = new THREE.Mesh(
      beamGeo,
      tM(new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65, side: THREE.DoubleSide }))
    );
    this.laserGuide.rotation.x = -Math.PI / 2;
    this.laserGuide.visible = false;

    this.lungeGuide = new THREE.Mesh(
      tG(new THREE.PlaneGeometry(2.6, 12.0)),
      tM(new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.55, side: THREE.DoubleSide }))
    );
    this.lungeGuide.rotation.x = -Math.PI / 2;
    this.lungeGuide.visible = false;

    this.battleGroup.add(this.quakeRing, this.frostRing, this.laserGuide, this.lungeGuide);

    // 5. Burning ground streaks, blast rings, smoke puffs
    this.streakPool = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(streakGeo, streakMat.clone());
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.battleGroup.add(m);
      this.streakPool.push({ active: false, mesh: m, life: 0, maxLife: 2.2 });
    }
    this.blastPool = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(blastRingGeo, blastMat.clone());
      m.rotation.x = Math.PI / 2;
      m.visible = false;
      this.battleGroup.add(m);
      this.blastPool.push({ active: false, mesh: m, life: 0, maxLife: 0.45 });
    }
    this.smokePool = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat.clone());
      m.visible = false;
      this.battleGroup.add(m);
      this.smokePool.push({ active: false, mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.9 });
    }
  }

  _setupHooks() {
    this.enemySquad.getAllyTargets = () => this.allies;
    this.enemySquad.onClashHit = (ally, dmg) => {
      if (!ally?.alive) return;
      ally.hp = Math.max(22, ally.hp - Math.round(dmg * 0.4));
      const r = ally.hp / ally.maxHp;
      ally.hpFill.scale.x = Math.max(0.05, r);
      ally.hpFill.position.x = -(1 - r) * 0.65;
      if (this.clashSfxTimer <= 0) {
        this.sound.playClashHit?.();
        this.clashSfxTimer = 0.45;
      }
    };
    this.enemySquad.onEnemyDamaged = (enemy) => {
      if (enemy.isBoss) this._syncBossBar();
    };
    this.enemySquad.onEnemyDefeated = (enemy) => {
      if (enemy.isBoss && this.phase === WarStage.STAGE_3_AKAINU) {
        this._enterStage4Rescue(enemy);
      }
    };

    // Conqueror's Clash when Luffy lands Skill 1 or Skill 2 during Akainu's wind-up!
    this.combat.onSkillHitEnemy = (enemy) => {
      if (
        enemy.isBoss &&
        this.clashCooldown <= 0 &&
        (this.bossState === 'lunge_telegraph' || this.bossState === 'meteor_windup' || this.bossState === 'eruption_windup')
      ) {
        this.clashCooldown = 3.2;
        this.bossState = 'recover';
        this.bossTimer = 1.1;
        this.lungeGuide.visible = false;
        enemy.telegraphRing.visible = false;
        this.combat.triggerSlowMo?.(0.75);
        this.enemySquad.applyDamage(enemy, 80, this._tmpVec.set(0, 0, -1), 1.0, 2.0);
        this.vfx.spawnRedHawkImpact(enemy.pos.clone());
        this.vfx.spawnComicPopup(enemy.pos.clone().add(new THREE.Vector3(0, 4.6, 0)), 'DOOM!!', 'doom');
        this.sound.playThunderCrack?.();
      }
    };

    // Zero-allocation telegraph check (no array spread!)
    this.combat.extraTelegraphCheck = (playerPos) => {
      if (this.boss?.alive && (this.bossState === 'lunge_telegraph' || this.bossState === 'eruption_windup')) {
        if (Math.hypot(playerPos.x - this.boss.pos.x, playerPos.z - this.boss.pos.z) < 11) return true;
      }
      for (let i = 0; i < this.cannonPool.length; i++) {
        const p = this.cannonPool[i];
        if (p.active && p.timer < 0.7 && Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z) < p.radius + 1.2) return true;
      }
      for (let i = 0; i < this.magmaPool.length; i++) {
        const p = this.magmaPool[i];
        if (p.active && p.timer < 0.7 && Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z) < p.radius + 1.2) return true;
      }
      return false;
    };
  }

  _initWarModelsUI() {
    this.elModelsBtn = document.getElementById('btn-war-models');
    this.elModelsDrawer = document.getElementById('war-models-drawer');
    this.elModelsList = document.getElementById('war-models-list');

    if (this.elModelsBtn) {
      this.elModelsBtn.classList.remove('hidden');
      this._onModelsBtnClick = () => {
        this.elModelsDrawer?.classList.toggle('hidden');
      };
      this.elModelsBtn.addEventListener('click', this._onModelsBtnClick);
    }

    if (this.elModelsList) {
      this.elModelsList.innerHTML = '';
      for (const spec of this.modelSpecs) {
        const row = document.createElement('div');
        row.className = 'wm-row';
        row.innerHTML = `
          <div class="wm-info">
            <span class="wm-name">${spec.label}</span>
            <span class="wm-pill procedural" id="wm-status-${spec.key}">PROCEDURAL</span>
          </div>
          <div class="wm-actions">
            <label class="wm-btn">Upload<input type="file" accept=".glb,.gltf" hidden /></label>
            <button type="button" class="wm-btn wm-btn-rot" title="Rotate 90°">90°</button>
          </div>
        `;
        const statusEl = row.querySelector(`#wm-status-${spec.key}`);
        this.modelStatusEls[spec.key] = statusEl;

        const input = row.querySelector('input[type="file"]');
        input?.addEventListener('change', (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          this.pendingFiles[spec.key] = file;
          const loader = this.modelLoaders[spec.key];
          if (loader) {
            loader.swapFile(file);
          } else {
            this._updateModelStatusUI(spec.key, false, 0, 'QUEUED');
          }
          this.onToast?.(`Loading ${file.name} for ${spec.label}...`, false);
        });

        const rotBtn = row.querySelector('.wm-btn-rot');
        rotBtn?.addEventListener('click', () => {
          const loader = this.modelLoaders[spec.key];
          if (loader) {
            const deg = loader.rotate90();
            this.onToast?.(`${spec.label} rotated to ${deg}°`, false);
          }
        });

        this.elModelsList.appendChild(row);
      }
    }
  }

  _updateModelStatusUI(key, loaded, animCount, customLabel = null) {
    const el = this.modelStatusEls[key];
    if (!el) return;
    if (customLabel) {
      el.textContent = customLabel;
      el.className = 'wm-pill procedural';
      return;
    }
    el.textContent = loaded ? `GLB LOADED (${animCount} anim${animCount === 1 ? '' : 's'})` : 'PROCEDURAL';
    el.className = `wm-pill ${loaded ? 'loaded' : 'procedural'}`;
  }

  _attachCharacterModel(key, hostGroup, fallbackMesh, targetHeight, url, facingOffset = 0) {
    if (this.modelLoaders[key]) {
      this.modelLoaders[key].dispose();
      delete this.modelLoaders[key];
    }
    const pending = this.pendingFiles[key];
    const ctrl = loadRiggedCharacter({
      url: pending ? null : url,
      targetHeight,
      facingOffset,
      fallbackMesh,
      onStatusChange: ({ loaded, animCount }) => {
        this._updateModelStatusUI(key, loaded, animCount);
      }
    });
    hostGroup.add(ctrl.root);
    this.modelLoaders[key] = ctrl;
    if (pending) {
      ctrl.swapFile(pending);
    }
    return ctrl;
  }

  _disposeModelSlot(key) {
    if (this.modelLoaders[key]) {
      this.modelLoaders[key].dispose();
      delete this.modelLoaders[key];
      this._updateModelStatusUI(key, false, 0);
    }
  }

  _spawnWhitebeardAlly() {
    const g = new THREE.Group();
    const start = new THREE.Vector3(0, 1.32, 16.5);
    g.position.copy(start);

    // Procedural fallback inside its own group so CharacterModelLoader toggles it seamlessly
    const fallback = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 2.55, 8),
      createToonMaterial({ color: 0xf8fafc, flatShading: true })
    );
    body.position.y = 1.55;
    addAnimeOutline(body, 0.03);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), this.allySkinMat);
    head.position.y = 3.1;
    // Iconic White Crescent Mustache!
    const stache = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.11, 6, 10, Math.PI),
      createToonMaterial({ color: 0xffffff })
    );
    stache.position.set(0, 2.95, 0.34);
    stache.rotation.z = Math.PI;
    // Bisento halberd weapon
    const polePivot = new THREE.Group();
    polePivot.position.set(0.85, 2.1, 0.1);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6), createToonMaterial({ color: 0x1e293b }));
    pole.position.y = 1.0;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.55), this.allyBladeMat);
    blade.position.y = 3.1;
    polePivot.add(pole, blade);
    fallback.add(body, head, stache, polePivot);

    this.battleGroup.add(g);
    this._attachCharacterModel('whitebeard', g, fallback, 3.6, '/models/whitebeard.glb', 0);
    this.whitebeard = { group: g, polePivot, pos: start, yaw: Math.PI };

    // Lazily attach Portgas D. Ace on the Execution Scaffold (1.85m)
    if (this.refs?.aceGroup && !this.modelLoaders.ace) {
      const aceFallback = new THREE.Group();
      while (this.refs.aceGroup.children.length > 0) {
        const ch = this.refs.aceGroup.children[0];
        if (ch === this.refs.aceChains || ch === this.refs.aceBeam) break;
        this.refs.aceGroup.remove(ch);
        aceFallback.add(ch);
      }
      this._attachCharacterModel('ace', this.refs.aceGroup, aceFallback, 1.85, '/models/ace.glb', 0);
    }
  }

  /**
   * Spawns Luffy's Straw Hat Crew (Zoro, Sanji, Nami, Usopp, Chopper) fighting alongside Luffy & Whitebeard!
   */
  _spawnAllies() {
    const crewSpecs = [
      { id: 'zoro', label: 'Zoro', pos: new THREE.Vector3(-4.8, 1.32, 18.2), coat: 0x166534, hair: 0x22c55e, hpBar: 0x4ade80, ranged: false, dmg: 18, atkCd: 0.72, scale: 1.02 },
      { id: 'sanji', label: 'Sanji', pos: new THREE.Vector3(4.8, 1.32, 18.2), coat: 0x1e293b, hair: 0xfacc15, hpBar: 0xfbbf24, ranged: false, dmg: 17, atkCd: 0.7, scale: 1.0 },
      { id: 'nami', label: 'Nami', pos: new THREE.Vector3(-8.2, 1.32, 19.6), coat: 0x0ea5e9, hair: 0xf97316, hpBar: 0x38bdf8, ranged: true, range: 13.5, dmg: 14, atkCd: 1.45, scale: 0.94 },
      { id: 'usopp', label: 'Usopp', pos: new THREE.Vector3(8.2, 1.32, 19.6), coat: 0x854d0e, hair: 0x1e1b18, hpBar: 0xa3e635, ranged: true, range: 15.0, dmg: 11, atkCd: 1.35, scale: 0.96 },
      { id: 'chopper', label: 'Chopper', pos: new THREE.Vector3(0, 1.32, 20.0), coat: 0x92400e, hair: 0xec4899, hpBar: 0xf472b6, ranged: false, dmg: 10, atkCd: 0.85, scale: 0.7 }
    ];

    for (const spec of crewSpecs) {
      const g = new THREE.Group();
      g.position.copy(spec.pos);
      const bodyPivot = new THREE.Group();
      bodyPivot.scale.setScalar(spec.scale);
      g.add(bodyPivot);

      const coatMat = createToonMaterial({ color: spec.coat });
      const hairMat = createToonMaterial({ color: spec.hair });
      this.sharedMats.push(coatMat, hairMat);

      const body = new THREE.Mesh(this.allyBodyGeo, coatMat);
      body.position.y = 0.86;
      addAnimeOutline(body, 0.02);
      const head = new THREE.Mesh(this.allyHeadGeo, this.allySkinMat);
      head.position.y = 1.72;
      const hair = new THREE.Mesh(this.allyCapGeo, hairMat);
      hair.rotation.x = Math.PI / 2;
      hair.position.y = spec.id === 'chopper' ? 1.98 : 1.88;
      bodyPivot.add(body, head, hair);

      const swordPivot = new THREE.Group();
      swordPivot.position.set(0.42, 1.2, 0.12);
      if (spec.id === 'zoro') {
        const s1 = new THREE.Mesh(this.allySwordGeo, this.allyBladeMat);
        s1.position.set(0, 0.45, 0.22);
        s1.rotation.x = 0.5;
        const s2 = new THREE.Mesh(this.allySwordGeo, this.allyBladeMat);
        s2.position.set(-0.84, 0.45, 0.22);
        s2.rotation.x = 0.5;
        swordPivot.add(s1, s2);
      } else if (spec.id === 'sanji') {
        const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7b00 });
        this.sharedMats.push(flameMat);
        const fire = new THREE.Mesh(this.allyHeadGeo, flameMat);
        fire.scale.setScalar(0.55);
        fire.position.set(-0.22, -0.82, 0.28);
        swordPivot.add(fire);
      } else if (spec.id === 'nami') {
        const staffMat = createToonMaterial({ color: 0x38bdf8 });
        this.sharedMats.push(staffMat);
        const staff = new THREE.Mesh(this.allySwordGeo, staffMat);
        staff.scale.set(0.75, 1.25, 0.75);
        staff.position.set(0, 0.55, 0.25);
        swordPivot.add(staff);
      } else if (spec.id === 'chopper') {
        const hat = new THREE.Mesh(this.allyHeadGeo, hairMat);
        hat.scale.set(1.25, 0.7, 1.25);
        hat.position.set(0, 2.02, 0);
        bodyPivot.add(hat);
      } else {
        const sling = new THREE.Mesh(this.allySwordGeo, hairMat);
        sling.scale.set(0.65, 0.85, 0.65);
        sling.position.set(0, 0.42, 0.25);
        swordPivot.add(sling);
      }
      bodyPivot.add(swordPivot);

      const hpBg = new THREE.Mesh(this.allyHpBgGeo, this.allyHpBgMat);
      hpBg.position.y = 2.48 * spec.scale;
      const hpFillMat = new THREE.MeshBasicMaterial({ color: spec.hpBar, side: THREE.DoubleSide });
      this.sharedMats.push(hpFillMat);
      const hpFill = new THREE.Mesh(this.allyHpFillGeo, hpFillMat);
      hpFill.position.set(0, 2.48 * spec.scale, 0.01);

      g.add(hpBg, hpFill);
      this.battleGroup.add(g);
      this.allies.push({
        id: spec.id,
        label: spec.label,
        group: g,
        swordPivot,
        hpBg,
        hpFill,
        pos: spec.pos.clone(),
        yaw: Math.PI,
        hp: 180,
        maxHp: 180,
        alive: true,
        ranged: Boolean(spec.ranged),
        range: spec.range || 2.5,
        dmg: spec.dmg,
        atkCd: spec.atkCd,
        atkTimer: 0.25 + Math.random() * 0.4
      });
    }
  }

  _showWaveBanner(text, variant = 'phase') {
    if (!this.elWaveBanner || !this.elWaveText) return;
    this.elWaveText.textContent = text;
    this.elWaveBanner.className = `mf-wave-banner banner-${variant} show`;
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => {
      if (this.elWaveBanner) this.elWaveBanner.classList.remove('show');
    }, 2800);
  }

  _syncWarTracker(activeIndex) {
    if (!this.elWarTracker) return;
    if (this.elWarTracker.classList.contains('hidden')) {
      this.elWarTracker.classList.remove('hidden');
    }
    if (this._lastTrackerIdx !== activeIndex) {
      this._lastTrackerIdx = activeIndex;
      this.stageNodes.forEach((n, idx) => {
        if (!n) return;
        n.classList.toggle('done', idx < activeIndex);
        n.classList.toggle('active', idx === activeIndex);
      });
    }
    if (this.elClashCounter) {
      let aliveMarines = 0;
      for (let i = 0; i < this.enemySquad.enemies.length; i++) {
        if (this.enemySquad.enemies[i].alive) aliveMarines++;
      }
      let aliveAllies = this.whitebeard ? 1 : 0;
      for (let i = 0; i < this.allies.length; i++) {
        if (this.allies[i].alive) aliveAllies++;
      }
      const nextStr = `STRAW HATS + ALLIES ${aliveAllies + 50} vs MARINES ${aliveMarines + 50}`;
      if (this._lastClashStr !== nextStr) {
        this._lastClashStr = nextStr;
        this.elClashCounter.textContent = nextStr;
      }
    }
  }

  _hideWarTracker() {
    this.elWarTracker?.classList.add('hidden');
  }

  _syncBossBar() {
    if (!this.elBossBar || !this.boss) return;
    if (this.elBossBar.classList.contains('hidden')) {
      this.elBossBar.classList.remove('hidden');
    }
    const curHp = Math.round(this.boss.hp);
    if (curHp === this._lastBossHp) return;
    this._lastBossHp = curHp;
    const ratio = Math.max(0, this.boss.hp / this.boss.maxHp);
    if (this.elBossFill) this.elBossFill.style.width = `${Math.round(ratio * 100)}%`;
    if (this.elBossHpTxt) this.elBossHpTxt.textContent = `${curHp} / ${this.boss.maxHp}`;
  }

  _hideBossBar() {
    this.elBossBar?.classList.add('hidden');
  }

  _startStage1() {
    this.phase = WarStage.STAGE_1_ICE_BAY;
    this._syncWarTracker(0);
    this._showWaveBanner('STAGE 1: BREAKTHROUGH ON THE ICE!', 'phase');
    this.onToast?.('Fight alongside Whitebeard & capture Siege Wall Flag A!', false);
    this.sound.playCannonBoom?.(true);

    // 6 active Marines + 1 Pacifista (7 enemies + 4 allies + 1 Whitebeard = 12 full-AI units max!)
    const specs = [
      { pos: new THREE.Vector3(-9, 1.32, 9), arch: 'soldier', hp: 90 },
      { pos: new THREE.Vector3(-3.5, 1.32, 7.5), arch: 'soldier', hp: 90 },
      { pos: new THREE.Vector3(3.5, 1.32, 7.5), arch: 'soldier', hp: 90 },
      { pos: new THREE.Vector3(9, 1.32, 9), arch: 'soldier', hp: 90 },
      { pos: new THREE.Vector3(-11, 1.32, 4), arch: 'bazooka', hp: 85 },
      { pos: new THREE.Vector3(11, 1.32, 4), arch: 'bazooka', hp: 85 },
      { pos: new THREE.Vector3(0, 1.32, 3.5), arch: 'pacifista', hp: 230 }
    ];
    for (const s of specs) {
      const e = this.enemySquad.spawnMarinefordEnemy({ homePos: s.pos, flagId: 'A', archetype: s.arch, maxHp: s.hp });
      if (s.arch === 'pacifista') this.pacifista = e;
    }
    this.pacifistaTimer = 2.8;
    this.oopHud?.triggerMethod?.('WarDirector.start(STAGE_1_ICE_BAY)');
  }

  _startStage2Admirals() {
    this.phase = WarStage.STAGE_2_ADMIRALS;
    this.gateBroken = true;
    if (this.refs?.gateBarrier) this.refs.gateBarrier.visible = false;
    this._syncWarTracker(2);
    this._showWaveBanner('THE THREE ADMIRALS BLOCK YOUR PATH!', 'boss');
    this.onToast?.('Defeat Ice Admiral (Aokiji) & Light Admiral (Kizaru)!', true);
    this.sound.playBossWarningHorn?.();

    this.enemySquad.enemies.forEach((e) => this.enemySquad.parentGroup.remove(e.group));
    this.enemySquad.enemies = [];
    this.pacifista = null;

    this.aokiji = this.enemySquad.spawnMarinefordEnemy({
      homePos: new THREE.Vector3(-7.5, 1.32, -2.0),
      flagId: 'B',
      archetype: 'aokiji',
      maxHp: 380
    });
    this.kizaru = this.enemySquad.spawnMarinefordEnemy({
      homePos: new THREE.Vector3(7.5, 1.32, -2.0),
      flagId: 'B',
      archetype: 'kizaru',
      maxHp: 380
    });
    // Lazily load Aokiji & Kizaru GLB models (2.7m) right as Stage 2 begins
    this._attachCharacterModel('aokiji', this.aokiji.group, this.aokiji.bodyPivot, 2.7, '/models/aokiji.glb', 0);
    this._attachCharacterModel('kizaru', this.kizaru.group, this.kizaru.bodyPivot, 2.7, '/models/kizaru.glb', 0);
    this.aokijiTimer = 2.6;
    this.kizaruTimer = 3.4;
    this.oopHud?.triggerMethod?.('WarDirector.start(STAGE_2_ADMIRALS)');
  }

  _startStage3Akainu() {
    this.phase = WarStage.STAGE_3_AKAINU;
    this._syncWarTracker(2);
    this.sound.playBossWarningHorn?.();
    this.sound.playMagmaRoar?.();
    this.vfx.triggerScreenShake(1.0, 0.45);
    this._showWaveBanner('FLEET THREAT — MAGMA ADMIRAL!', 'boss');
    this.onToast?.('Hit Akainu with Skills during wind-up for a CONQUEROR\'S CLASH!', true);

    // Dispose Stage 2 Admirals (Aokiji/Kizaru) BEFORE spawning Stage 3 Akainu!
    this._disposeModelSlot('aokiji');
    this._disposeModelSlot('kizaru');

    // Dramatic crimson sky tint for Stage 3!
    this.ocean?.setAtmosphere?.({
      skyTop: '#5c141c',
      skyHorizon: '#f97316',
      fogColor: '#7c2d12',
      fogDensity: 0.0024,
      shallowColor: '#fb923c',
      deepColor: '#450a0a'
    });

    this.enemySquad.enemies.forEach((e) => this.enemySquad.parentGroup.remove(e.group));
    this.enemySquad.enemies = [];
    this.aokiji = null;
    this.kizaru = null;

    const spawnPos = this.refs?.bossSpawnPos?.clone() || new THREE.Vector3(0, 1.32, -10.8);
    this.boss = this.enemySquad.spawnMarinefordEnemy({
      homePos: spawnPos,
      flagId: 'B',
      archetype: 'admiral',
      maxHp: 1100
    });
    // Lazily load Akainu GLB model (2.7m) right as Stage 3 begins
    this._attachCharacterModel('akainu', this.boss.group, this.boss.bodyPivot, 2.7, '/models/akainu.glb', 0);
    this.bossState = 'idle';
    this.bossCooldown = 1.6;
    this._syncBossBar();
    this.oopHud?.triggerMethod?.('WarDirector.deployBoss(MagmaAdmiral)');
  }

  _enterStage4Rescue(boss) {
    this.phase = WarStage.STAGE_4_SCAFFOLD_RESCUE;
    this._syncWarTracker(3);
    this._hideBossBar();
    this.lungeGuide.visible = false;
    this.combat.triggerSlowMo?.(1.3);
    this.vfx.spawnDoomKoBurst(boss.pos.clone());
    this.sound.playRedHawkBlast?.();
    this._showWaveBanner('RUSH THE SCAFFOLD — FREE ACE!', 'victory');
    this.onToast?.('Run up the Execution Scaffold stairs & press E to shatter Ace\'s chains!', false);
    if (this.refs?.aceBeam) this.refs.aceBeam.material.color.setHex(0xffe066);
    this.oopHud?.triggerMethod?.('WarDirector.start(STAGE_4_SCAFFOLD_RESCUE)');
  }

  interactAceRescue() {
    if (this.phase !== WarStage.STAGE_4_SCAFFOLD_RESCUE || this.aceFreed) return false;
    this.aceFreed = true;
    this.phase = WarStage.VICTORY;
    this._syncWarTracker(4);
    if (this.refs?.aceChains) this.refs.aceChains.visible = false;
    if (this.refs?.aceBeam) this.refs.aceBeam.visible = false;
    this._spawnExplosionAt(this.refs?.scaffoldPos || new THREE.Vector3(0, 3.0, -15.2), false);
    this.sound.playVictoryFanfare?.();
    this.sound.stopWarDrums?.();
    this._showWaveBanner('ACE RESCUED — ROAD PONEGLYPH #1 UNLOCKED!', 'victory');
    this.oopHud?.triggerMethod?.('WarDirector.onVictory(ACE_RESCUED)');
    this.onVictory?.();
    return true;
  }

  isAceRescueReady(playerPos) {
    if (this.phase !== WarStage.STAGE_4_SCAFFOLD_RESCUE || this.aceFreed) return false;
    const sp = this.refs?.scaffoldPos || new THREE.Vector3(0, 2.95, -15.2);
    return Math.hypot(playerPos.x - sp.x, playerPos.z - sp.z) < 5.5;
  }

  getPlayerSpeedMultiplier() {
    return this.playerSlowTimer > 0 ? 0.55 : 1.0;
  }

  _spawnBarrageAt(pos, pool, telegraphDur, kind = 'cannon') {
    const slot = pool.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.pos.set(pos.x, 1.36, pos.z);
    slot.timer = telegraphDur;
    slot.telegraph = telegraphDur;
    slot.kind = kind;

    slot.ring.position.set(pos.x, 1.38, pos.z);
    slot.ring.scale.setScalar(0.25);
    slot.ring.material.color.setHex(kind === 'laser' ? 0xfde047 : kind === 'magma' ? 0xff4500 : 0xff1e38);
    slot.ring.material.opacity = 0.85;
    slot.ring.visible = true;

    const proj = slot.fist || slot.ball;
    proj.position.set(pos.x, 28, pos.z);
    if (slot.fist && proj.material?.color) {
      proj.material.color.setHex(kind === 'laser' ? 0xfde047 : 0xff5a1f);
    }
    proj.visible = true;
  }

  _spawnExplosionAt(pos, isMagma) {
    if (isMagma) this.sound.playMagmaImpact?.();
    else this.sound.playCannonBoom?.(false);

    const bSlot = this.blastPool.find((b) => !b.active);
    if (bSlot) {
      bSlot.active = true;
      bSlot.life = 0.45;
      bSlot.maxLife = 0.45;
      bSlot.mesh.visible = true;
      bSlot.mesh.position.set(pos.x, pos.y + 0.35, pos.z);
      bSlot.mesh.scale.setScalar(0.8);
      bSlot.mesh.material.color.setHex(isMagma ? 0xff5a1f : 0xffd166);
      bSlot.mesh.material.opacity = 0.9;
    }

    for (let i = 0; i < 3; i++) {
      const sSlot = this.smokePool.find((s) => !s.active);
      if (!sSlot) break;
      sSlot.active = true;
      sSlot.life = 0.85;
      sSlot.maxLife = 0.85;
      sSlot.mesh.visible = true;
      sSlot.mesh.position.set(pos.x + (Math.random() - 0.5) * 1.4, pos.y + 0.6, pos.z + (Math.random() - 0.5) * 1.4);
      sSlot.mesh.scale.setScalar(0.65);
      sSlot.mesh.material.color.setHex(isMagma ? 0xea580c : 0x64748b);
      sSlot.vel.set((Math.random() - 0.5) * 4.5, 4.0 + Math.random() * 4.5, (Math.random() - 0.5) * 4.5);
    }
  }

  _spawnBurningStreak(pos) {
    const slot = this.streakPool.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.life = 2.4;
    slot.maxLife = 2.4;
    slot.mesh.visible = true;
    slot.mesh.position.set(pos.x, 1.39, pos.z);
    slot.mesh.scale.setScalar(0.9);
  }

  _updateWhitebeard(dt, time) {
    if (!this.whitebeard) return;
    this.wbQuakeTimer -= dt;
    this.whitebeard.polePivot.rotation.x = Math.sin(time * 2.4) * 0.25;
    if (this.wbQuakeTimer <= 0 && this.phase === WarStage.STAGE_1_ICE_BAY) {
      this.wbQuakeTimer = 4.2;
      this.quakeLife = 0.85;
      this.quakeRing.visible = true;
      this.quakeRing.position.set(this.whitebeard.pos.x, 2.2, this.whitebeard.pos.z - 2.0);
      this.quakeRing.scale.setScalar(0.5);
      this.sound.playQuakeRumble?.();
      this.vfx.triggerScreenShake(0.65, 0.32);
      this.vfx.spawnComicPopup(this.whitebeard.pos.clone().add(new THREE.Vector3(0, 4.6, 0)), 'QUAKE!!', 'perfect');
      for (let i = 0; i < this.enemySquad.enemies.length; i++) {
        const e = this.enemySquad.enemies[i];
        if (!e.alive || e.isBoss) continue;
        if (Math.hypot(e.pos.x - this.whitebeard.pos.x, e.pos.z - this.whitebeard.pos.z) < 16) {
          this._tmpVec.set(e.pos.x - this.whitebeard.pos.x, 0, e.pos.z - this.whitebeard.pos.z).normalize();
          this.enemySquad.applyDamage(e, 22, this._tmpVec, 4.5, 11);
        }
      }
    }
    if (this.quakeLife > 0) {
      this.quakeLife -= dt;
      this.quakeRing.scale.setScalar(1.0 + (0.85 - this.quakeLife) * 14.0);
      this.quakeRing.material.opacity = Math.max(0, this.quakeLife / 0.85);
      if (this.quakeLife <= 0) this.quakeRing.visible = false;
    }
  }

  _updatePacifista(dt, playerPos, onHitPlayer) {
    const p = this.pacifista;
    if (!p || !p.alive) {
      this.laserGuide.visible = false;
      return;
    }
    const dx = playerPos.x - p.pos.x;
    const dz = playerPos.z - p.pos.z;
    p.yaw = Math.atan2(dx, dz);
    this.pacifistaTimer -= dt;
    if (this.pacifistaTimer <= 0.8 && this.pacifistaTimer > 0) {
      if (!this.laserGuide.visible) this.sound.playLaserCharge?.();
      this.laserGuide.visible = true;
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      this.laserGuide.position.set(p.pos.x + dir.x * 9, 1.48, p.pos.z + dir.z * 9);
      this.laserGuide.rotation.set(-Math.PI / 2, 0, Math.atan2(dir.x, dir.z));
    } else if (this.pacifistaTimer <= 0) {
      this.laserGuide.visible = false;
      this.pacifistaTimer = 4.6;
      this.sound.playMagmaImpact?.();
      if (Math.hypot(dx, dz) < 16) onHitPlayer?.(14, 'damage');
    }
  }

  _updateStage2Admirals(dt, playerPos, onHitPlayer) {
    // Ice Admiral (Aokiji): Ice Age frost circle slow
    if (this.aokiji?.alive) {
      const dx = playerPos.x - this.aokiji.pos.x;
      const dz = playerPos.z - this.aokiji.pos.z;
      this.aokiji.yaw = Math.atan2(dx, dz);
      this.aokijiTimer -= dt;
      if (this.aokijiTimer <= 0) {
        this.aokijiTimer = 4.8;
        this.frostLife = 1.1;
        this.frostRing.visible = true;
        this.frostRing.position.set(this.aokiji.pos.x, 1.4, this.aokiji.pos.z);
        this.frostRing.scale.setScalar(0.35);
        this.sound.playQuakeRumble?.();
        if (Math.hypot(dx, dz) < 8.4) {
          this.playerSlowTimer = 2.6;
          onHitPlayer?.(12, 'damage');
          this.onToast?.('Frozen by ICE AGE! Speed slowed!', true);
        }
      }
    }
    if (this.frostLife > 0) {
      this.frostLife -= dt;
      this.frostRing.scale.setScalar(0.4 + (1.1 - this.frostLife) * 0.85);
      this.frostRing.material.opacity = Math.max(0, this.frostLife * 0.55);
      if (this.frostLife <= 0) this.frostRing.visible = false;
    }

    // Light Admiral (Kizaru): Rapid golden laser rain markers (Yasakani no Magatama!)
    if (this.kizaru?.alive) {
      const dx = playerPos.x - this.kizaru.pos.x;
      const dz = playerPos.z - this.kizaru.pos.z;
      this.kizaru.yaw = Math.atan2(dx, dz);
      this.kizaruTimer -= dt;
      if (this.kizaruTimer <= 0) {
        this.kizaruTimer = 4.4;
        this.sound.playLaserCharge?.();
        for (let i = 0; i < 4; i++) {
          const tx = i === 0 ? playerPos.x : playerPos.x + (Math.random() - 0.5) * 12;
          const tz = i === 0 ? playerPos.z : playerPos.z + (Math.random() - 0.5) * 12;
          this._spawnBarrageAt(new THREE.Vector3(tx, 1.32, tz), this.magmaPool, 0.95 + i * 0.22, 'laser');
        }
      }
    }

    if (!this.aokiji?.alive && !this.kizaru?.alive) {
      this._startStage3Akainu();
    }
  }

  _updateBossAkainu(dt, time, playerPos, onHitPlayer) {
    const b = this.boss;
    if (!b || !b.alive) return;
    this._syncBossBar();
    this.bossCooldown = Math.max(0, this.bossCooldown - dt);
    this.bossMeteorCooldown = Math.max(0, this.bossMeteorCooldown - dt);

    const dx = playerPos.x - b.pos.x;
    const dz = playerPos.z - b.pos.z;
    const dist = Math.hypot(dx, dz);

    if (this.bossState === 'idle') {
      b.yaw = Math.atan2(dx, dz);
      if (dist > 3.6) {
        b.pos.x += Math.sin(b.yaw) * 4.2 * dt;
        b.pos.z += Math.cos(b.yaw) * 4.2 * dt;
      }
      b.swordPivot.rotation.x = Math.sin(time * 5) * 0.18;
      if (b.magmaFist) b.magmaFist.scale.setScalar(1.0 + Math.sin(time * 6) * 0.12);

      if (b.hp <= b.maxHp * 0.5 && this.bossMeteorCooldown <= 0) {
        this.bossState = 'meteor_windup';
        this.bossTimer = 0.7;
        this.bossMeteorCooldown = 9.0;
        this.vfx.spawnComicPopup(b.pos.clone().add(new THREE.Vector3(0, 4.4, 0)), 'METEOR VOLCANO!!', 'dmg-big');
        this.sound.playMagmaRoar?.();
      } else if (this.bossCooldown <= 0) {
        this.bossState = 'lunge_telegraph';
        this.bossTimer = 0.78;
        this.bossLungeDir.set(dx, 0, dz).normalize();
        b.yaw = Math.atan2(this.bossLungeDir.x, this.bossLungeDir.z);
        this.lungeGuide.position.set(b.pos.x + this.bossLungeDir.x * 6.0, 1.4, b.pos.z + this.bossLungeDir.z * 6.0);
        this.lungeGuide.rotation.set(-Math.PI / 2, 0, b.yaw);
        this.lungeGuide.visible = true;
        b.telegraphRing.visible = true;
      }
    } else if (this.bossState === 'lunge_telegraph') {
      this.bossTimer -= dt;
      b.swordPivot.rotation.x = -1.75;
      if (b.magmaFist) b.magmaFist.scale.setScalar(1.6 + Math.sin(time * 24) * 0.25);
      if (this.bossTimer <= 0) {
        this.bossState = 'lunge_dash';
        this.bossTimer = 0.45;
        this.bossLungeStreakTick = 0;
        this.lungeGuide.visible = false;
        b.telegraphRing.visible = false;
        this.sound.playMagmaRoar?.();
      }
    } else if (this.bossState === 'lunge_dash') {
      this.bossTimer -= dt;
      b.swordPivot.rotation.x = 1.45;
      b.pos.addScaledVector(this.bossLungeDir, 24.0 * dt);
      this.bossLungeStreakTick += dt;
      if (this.bossLungeStreakTick >= 0.075) {
        this.bossLungeStreakTick = 0;
        this._spawnBurningStreak(b.pos);
      }
      if (Math.hypot(playerPos.x - b.pos.x, playerPos.z - b.pos.z) < 3.4) {
        onHitPlayer?.(24, 'damage');
      }
      if (this.bossTimer <= 0) {
        this.bossState = 'recover';
        this.bossTimer = 0.85;
        this.bossCooldown = 2.6;
        if (b.magmaFist) b.magmaFist.scale.setScalar(1.0);
      }
    } else if (this.bossState === 'meteor_windup') {
      this.bossTimer -= dt;
      b.swordPivot.rotation.x = -2.2;
      if (this.bossTimer <= 0) {
        // 6 staggered red danger rings (1.2s dodge window each)
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.35;
          const r = i === 0 ? 0.4 : 5.5 + Math.random() * 6.5;
          const tx = i === 0 ? playerPos.x : Math.cos(ang) * r;
          const tz = i === 0 ? playerPos.z : Math.sin(ang) * r - 2.0;
          this._spawnBarrageAt(new THREE.Vector3(tx, 1.32, tz), this.magmaPool, 1.2 + i * 0.25, 'magma');
        }
        this.bossState = 'recover';
        this.bossTimer = 1.2;
        this.bossCooldown = 3.2;
      }
    } else if (this.bossState === 'recover') {
      this.bossTimer -= dt;
      b.swordPivot.rotation.x = THREE.MathUtils.lerp(b.swordPivot.rotation.x, 0.2, dt * 6);
      if (this.bossTimer <= 0) this.bossState = 'idle';
    }
  }

  _updateProjectiles(dt, playerPos, onHitPlayer) {
    const stepPool = (pool) => {
      for (const item of pool) {
        if (!item.active) continue;
        item.timer -= dt;
        const p = 1 - Math.max(0, item.timer / item.telegraph);
        item.ring.scale.setScalar(0.35 + p * 0.78);
        item.ring.material.opacity = 0.35 + Math.sin(p * Math.PI * 6) * 0.25 + p * 0.3;
        const proj = item.fist || item.ball;
        proj.position.y = Math.max(1.5, 28 * (1 - p * p));
        proj.rotation.x += dt * 5;
        if (item.timer <= 0) {
          item.active = false;
          item.ring.visible = false;
          proj.visible = false;
          this._spawnExplosionAt(item.pos, item.kind === 'magma');
          this.vfx.triggerScreenShake(item.kind === 'magma' ? 0.65 : 0.42, 0.22);
          if (Math.hypot(playerPos.x - item.pos.x, playerPos.z - item.pos.z) <= item.radius) {
            onHitPlayer?.(item.kind === 'magma' ? 22 : item.kind === 'laser' ? 15 : 16, 'damage');
          }
        }
      }
    };
    stepPool(this.cannonPool);
    stepPool(this.magmaPool);

    for (const b of this.blastPool) {
      if (!b.active) continue;
      b.life -= dt;
      const r = Math.max(0, b.life / b.maxLife);
      b.mesh.scale.setScalar(1 + (1 - r) * 3.6);
      b.mesh.material.opacity = r * 0.9;
      if (b.life <= 0) { b.active = false; b.mesh.visible = false; }
    }
    for (const sm of this.smokePool) {
      if (!sm.active) continue;
      sm.life -= dt;
      const r = Math.max(0, sm.life / sm.maxLife);
      sm.mesh.position.addScaledVector(sm.vel, dt);
      sm.mesh.scale.setScalar(0.65 + (1 - r) * 1.9);
      sm.mesh.material.opacity = r * 0.72;
      if (sm.life <= 0) { sm.active = false; sm.mesh.visible = false; }
    }
    for (const st of this.streakPool) {
      if (!st.active) continue;
      st.life -= dt;
      st.mesh.material.opacity = Math.max(0, st.life / st.maxLife) * 0.75;
      if (Math.hypot(playerPos.x - st.mesh.position.x, playerPos.z - st.mesh.position.z) < 1.35 && Math.random() < dt * 2.0) {
        onHitPlayer?.(5, 'damage');
      }
      if (st.life <= 0) { st.active = false; st.mesh.visible = false; }
    }
  }

  _updateAllies(dt, time, camera) {
    // Reuse buffer array to avoid per-frame filter() garbage collection
    const aliveEnemies = this._aliveEnemiesBuf;
    aliveEnemies.length = 0;
    for (let i = 0; i < this.enemySquad.enemies.length; i++) {
      const e = this.enemySquad.enemies[i];
      if (e.alive) aliveEnemies.push(e);
    }

    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i];
      if (!a.alive) continue;
      if (camera) {
        a.hpBg.lookAt(camera.position);
        a.hpFill.lookAt(camera.position);
      }
      if (aliveEnemies.length === 0) continue;

      let nearest = aliveEnemies[0];
      let bestD = Math.hypot(nearest.pos.x - a.pos.x, nearest.pos.z - a.pos.z);
      for (let j = 1; j < aliveEnemies.length; j++) {
        const e = aliveEnemies[j];
        const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z);
        if (d < bestD) { bestD = d; nearest = e; }
      }

      const dx = nearest.pos.x - a.pos.x;
      const dz = nearest.pos.z - a.pos.z;
      a.yaw = Math.atan2(dx, dz);
      a.group.rotation.y = a.yaw;
      const reach = a.ranged ? a.range : (nearest.isBoss ? 3.5 : 2.35);

      if (bestD > reach) {
        a.pos.x += Math.sin(a.yaw) * 5.2 * dt;
        a.pos.z += Math.cos(a.yaw) * 5.2 * dt;
        a.swordPivot.rotation.x = Math.sin(time * 9 + a.pos.x) * 0.38;
      } else {
        a.atkTimer -= dt;
        if (a.atkTimer <= 0) {
          a.atkTimer = a.atkCd || 0.85;
          a.swordPivot.rotation.x = 1.3;
          this._tmpVec.set(dx, 0, dz).normalize();
          const hitDmg = nearest.isBoss ? Math.max(4, Math.round(a.dmg * 0.45)) : a.dmg;
          this.enemySquad.applyDamage(nearest, hitDmg, this._tmpVec, a.ranged ? 1.5 : 2.2, a.ranged ? 3.5 : 5.0);
          if (a.id === 'nami') {
            this._tmpPos.copy(nearest.pos);
            this._spawnExplosionAt(this._tmpPos, false);
          }
          if (this.clashSfxTimer <= 0) {
            this.sound.playClashHit?.();
            this.clashSfxTimer = 0.45;
          }
        }
      }
      a.group.position.copy(a.pos);
    }
  }

  update(dt, time, playerPos, camera, onHitPlayer) {
    if (this.disposed) return;
    this.tickTimer += dt;
    if (this.tickTimer >= 0.1) {
      this.tickTimer = 0;
      this.directorTicks++;
    }
    this.clashSfxTimer = Math.max(0, this.clashSfxTimer - dt);
    this.clashCooldown = Math.max(0, this.clashCooldown - dt);
    if (this.playerSlowTimer > 0) this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);

    // Background 100-unit instanced army (3 draw calls!)
    this.crowd.update(dt, time);

    // Drive every active boss/ally AnimationMixer using the single shared dt
    for (const [key, loader] of Object.entries(this.modelLoaders)) {
      if (key === 'akainu' && this.boss?.alive) {
        const st =
          this.bossState === 'lunge_telegraph' || this.bossState === 'meteor_windup'
            ? 'skill'
            : this.bossState === 'lunge_dash'
            ? 'attack'
            : 'idle';
        loader.setState(st);
      } else if (key === 'whitebeard') {
        loader.setState(this.quakeLife > 0.2 ? 'skill' : 'idle');
      }
      loader.update(dt);
    }

    // Periodic camera-shaking sky rumble
    this.rumbleTimer -= dt;
    if (this.rumbleTimer <= 0 && this.phase !== WarStage.VICTORY) {
      this.rumbleTimer = 9.0 + Math.random() * 5.0;
      this.vfx.triggerScreenShake(0.28, 0.25);
      this.sound.playCannonBoom?.(true);
    }

    this._updateProjectiles(dt, playerPos, onHitPlayer);
    this._updateAllies(dt, time, camera);
    this._updateWhitebeard(dt, time);

    if (this.phase === WarStage.STAGE_1_ICE_BAY) {
      this._syncWarTracker(0);
      this._updatePacifista(dt, playerPos, onHitPlayer);
      this.barrageTimer -= dt;
      if (this.barrageTimer <= 0) {
        this.barrageTimer = 4.6;
        for (let i = 0; i < 2; i++) {
          const ox = i === 0 ? playerPos.x : (Math.random() - 0.5) * 18;
          const oz = i === 0 ? playerPos.z : 5 + Math.random() * 12;
          this._spawnBarrageAt(new THREE.Vector3(ox, 1.32, oz), this.cannonPool, 1.4, 'cannon');
        }
        this.sound.playCannonBoom?.(true);
      }
      if (this.flags[0]?.captured) {
        this._startStage2Admirals();
      }
    } else if (this.phase === WarStage.STAGE_2_ADMIRALS) {
      this._syncWarTracker(2);
      this._updateStage2Admirals(dt, playerPos, onHitPlayer);
    } else if (this.phase === WarStage.STAGE_3_AKAINU) {
      this._syncWarTracker(2);
      this._updateBossAkainu(dt, time, playerPos, onHitPlayer);
    } else if (this.phase === WarStage.STAGE_4_SCAFFOLD_RESCUE) {
      this._syncWarTracker(3);
    }
  }

  getTelemetry() {
    const aliveAllies = this.allies.filter((a) => a.alive).length + (this.whitebeard ? 1 : 0);
    const aliveMarines = this.enemySquad.enemies.filter((e) => e.alive).length;
    const stats = this.crowd.getDrawStats();
    return {
      phase: this.phase,
      ticks: this.directorTicks,
      allies: aliveAllies,
      marines: aliveMarines,
      bossHp: this.boss?.alive ? Math.round(this.boss.hp) : 0,
      bossMaxHp: this.boss?.maxHp || 0,
      crowdUnits: stats.units,
      crowdDraws: stats.drawCalls
    };
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this._bannerTimer);
    this.sound.stopWarDrums?.();
    this._hideBossBar();
    this._hideWarTracker();
    this.elWaveBanner?.classList.remove('show');
    if (this.elModelsBtn) {
      if (this._onModelsBtnClick) this.elModelsBtn.removeEventListener('click', this._onModelsBtnClick);
      this.elModelsBtn.classList.add('hidden');
    }
    this.elModelsDrawer?.classList.add('hidden');
    if (this.elModelsList) this.elModelsList.innerHTML = '';

    // Dispose all 5 rigged character model loaders, mixers, Blob URLs, geometries & textures
    for (const key of Object.keys(this.modelLoaders)) {
      this.modelLoaders[key]?.dispose();
    }
    this.modelLoaders = {};
    this.pendingFiles = {};
    this.modelStatusEls = {};

    if (this.combat) {
      this.combat.extraTelegraphCheck = null;
      this.combat.onSkillHitEnemy = null;
    }
    this.crowd?.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    this.sharedGeos = [];
    this.sharedMats = [];
    this.battleGroup.traverse((obj) => {
      if (obj.material && !Array.isArray(obj.material)) obj.material.dispose?.();
    });
    this.parentGroup.remove(this.battleGroup);
    this.allies = [];
    this.boss = null;
    this.aokiji = null;
    this.kizaru = null;
    this.pacifista = null;
    this.whitebeard = null;
  }
}
