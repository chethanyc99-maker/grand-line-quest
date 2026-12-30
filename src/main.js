import * as THREE from 'three';
import { SoundEngine } from './audio/SoundEngine.js';
import { OceanWorld } from './world/Ocean.js';
import { LevelManager, SeasonState } from './world/LevelManager.js';
import { LuffyCharacter } from './entities/LuffyCharacter.js';
import { ThousandSunny } from './entities/ThousandSunny.js';
import { HakiVfx } from './vfx/HakiVfx.js';
import { CombatEngine } from './systems/CombatEngine.js';
import { ControlsSystem } from './systems/Controls.js';
import { SeaMapUI } from './systems/SeaMapUI.js';
import { JavaOopHud } from './systems/JavaOopHud.js';
import { CinematicTrailer } from './trailer/CinematicTrailer.js';
import { MarinefordBattle } from './systems/MarinefordBattle.js';
import { CutscenePlayer } from './systems/CutscenePlayer.js';
import { TutorialManager } from './systems/TutorialManager.js';
import { AuthManager } from './systems/AuthManager.js';
import { SaveManager } from './systems/SaveManager.js';
import { AuthUI } from './systems/AuthUI.js';
import { CrewManager } from './systems/CrewManager.js';
import { CrewCompanionSystem, buildCrewFallbackMesh } from './entities/CrewCompanion.js';
import { CrewRosterUI } from './systems/CrewRosterUI.js';
import { PartyController } from './systems/PartyController.js';

const SAVE_KEY = 'grandline_bounty_voyage_v1';

class GrandLineBountyGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.state = 'TITLE';
    this.stateBeforeSettings = 'TITLE';
    this.worldTime = 0;
    this.matchTimer = 180; // 03:00 countdown

    this.campaign = this._loadSave();
    this.currentSeasonId = this.campaign.currentSeasonId || 'S01';
    this.seasonState = SeasonState.ACTIVE;
    this.targetSailSeasonId = null;
    this.shipDockedHere = false;
    this.bountyScore = 0;
    this.totalKOs = 0;
    this.marinefordCleared = false;
    this.bestTimes = {};
    this.seasonElapsedSec = 0;

    this.playerPos = new THREE.Vector3(0, 1.2, 22);
    this.playerYaw = Math.PI;
    this.autoVoyage = {
      t: 0,
      duration: 6.5,
      unloadedOrigin: false,
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      ctrlPos: new THREE.Vector3()
    };
    this.shipHeading = 0;
    this.shipSpeed = 0;
    this.manualDestBuoyPos = new THREE.Vector3(0, 0, 130);
    this.manualUnloadedOrigin = false;

    this.elMinimap = document.getElementById('minimap-canvas');
    this.minimapCtx = this.elMinimap ? this.elMinimap.getContext('2d') : null;
    this.elMatchTimer = document.getElementById('match-timer-pill');

    this.state = 'LOGIN';
    this._initScene();
    this._initSystems();
    this._bindEvents();

    this._loadSeasonScene('S01', true);

    this.clock = new THREE.Clock();
    requestAnimationFrame(() => this._loop());
  }

  _createFreshCampaign() {
    return {
      currentSeasonId: 'S01',
      unlockedIds: new Set(['S01']),
      clearedIds: new Set(),
      poneglyphIds: new Set(),
      demoUnlockAll: false
    };
  }

  _loadSave() {
    // Do NOT pre-load another account's progress from a global key;
    // SaveManager.loadRecord(user) hydrates the signed-in account's own record!
    return this._createFreshCampaign();
  }

  _saveProgress(immediate = false) {
    // Per-account save ONLY via SaveManager (players/{uid} + per-UID localStorage backup)
    this.saveManager?.saveProgress(
      {
        currentSeasonId: this.currentSeasonId,
        unlockedSeasons: Array.from(this.campaign.unlockedIds),
        clearedSeasons: Array.from(this.campaign.clearedIds),
        poneglyphIds: Array.from(this.campaign.poneglyphIds),
        roadPoneglyphs: Math.min(4, this.campaign.poneglyphIds.size),
        demoUnlockAll: Boolean(this.campaign.demoUnlockAll),
        bountyScore: this.bountyScore,
        totalKOs: this.totalKOs,
        marinefordCleared: this.marinefordCleared,
        bestTimes: { ...this.bestTimes },
        preferredStarterId: this.party?.preferredStarterId || 'luffy',
        ...(this.crew ? this.crew.getPersistenceData() : { recruitedCrew: [], activeParty: [] })
      },
      immediate
    );
  }

  _hydrateFromRecord(rec) {
    if (!rec) return;
    const nextSeason = rec.currentSeasonId || 'S01';
    this.campaign = {
      currentSeasonId: nextSeason,
      unlockedIds: new Set(rec.unlockedSeasons?.length ? rec.unlockedSeasons : ['S01']),
      clearedIds: new Set(rec.clearedSeasons || []),
      poneglyphIds: new Set(rec.poneglyphIds || []),
      demoUnlockAll: Boolean(rec.demoUnlockAll)
    };
    this.currentSeasonId = nextSeason;
    this.bountyScore = Number(rec.bountyScore) || 0;
    this.totalKOs = Number(rec.totalKOs) || 0;
    this.marinefordCleared = Boolean(rec.marinefordCleared);
    this.bestTimes = rec.bestTimes && typeof rec.bestTimes === 'object' ? { ...rec.bestTimes } : {};
    if (this.combat) this.combat.koCount = this.totalKOs;
    if (this.crew) {
      this.crew.hydrate({
        recruitedCrew: rec.recruitedCrew || [],
        activeParty: rec.activeParty || [],
        demoUnlockAll: this.campaign.demoUnlockAll,
        clearedSeasons: rec.clearedSeasons || []
      });
      this.crewUI?.renderAssistOrbs();
    }
    if (this.party) {
      this.party.preferredStarterId = rec.preferredStarterId || 'luffy';
    }
    if (this.seaMap) {
      this.seaMap.campaign = this.campaign;
      this.seaMap.selectedSeasonId = nextSeason;
    }
    this._loadSeasonScene(nextSeason, true);
    const elSeasonShort = document.getElementById('hud-season-short');
    if (elSeasonShort && this.levels.currentSeason) {
      elSeasonShort.textContent = `${this.levels.currentSeason.id} ${this.levels.currentSeason.shortName}`;
    }
  }

  _resetInMemoryState() {
    this.campaign = this._createFreshCampaign();
    this.currentSeasonId = 'S01';
    this.bountyScore = 0;
    this.totalKOs = 0;
    this.marinefordCleared = false;
    this.bestTimes = {};
    this.seasonElapsedSec = 0;
    if (this.combat) this.combat.koCount = 0;
    this.crewCompanions?.clearUnits();
    if (this.crew) {
      this.crew.hydrate({ recruitedCrew: [], activeParty: [], demoUnlockAll: false, clearedSeasons: [] });
      this.crewUI?.renderAssistOrbs();
    }
    this._applyPlayableVisual('luffy');
    if (this.seaMap) {
      this.seaMap.campaign = this.campaign;
      this.seaMap.selectedSeasonId = 'S01';
      this.seaMap.close();
    }
    this._loadSeasonScene('S01', true);
    this._syncHudSummary();
  }

  _resetSave() {
    this.campaign = {
      currentSeasonId: 'S01',
      unlockedIds: new Set(['S01']),
      clearedIds: new Set(),
      poneglyphIds: new Set(),
      demoUnlockAll: false
    };
    this._saveProgress();
    this.seaMap.campaign = this.campaign;
    this.seaMap.selectedSeasonId = 'S01';
    this.seaMap.close();
    this._loadSeasonScene('S01');
    this.state = 'ISLAND';
    this._showToast('Campaign reset to S01 — East Blue!', false);
  }

  _initScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // Crisp cel-shaded anime colors!

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9bdaf5, 0.0014);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.3, 1400);
    this.camera.position.set(0, 10, 44);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x88aacc, 1.4));
    this.sunLight = new THREE.DirectionalLight(0xfff8e6, 1.4);
    this.sunLight.position.set(48, 76, 40);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight, this.sunLight.target);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _initSystems() {
    this.sound = new SoundEngine();
    this.auth = new AuthManager();
    this.saveManager = new SaveManager();
    this.cutscene = new CutscenePlayer(this.sound);
    this.tutorial = new TutorialManager({
      onComplete: () => {
        this._showToast('Tutorial complete! Replay anytime from Settings.', false);
      }
    });
    this.ocean = new OceanWorld(this.scene);
    this.oopHud = new JavaOopHud();
    this.controls = new ControlsSystem(this.canvas, this.camera);
    this.vfx = new HakiVfx(this.scene, this.camera);

    this.luffy = new LuffyCharacter();
    this.scene.add(this.luffy.group);

    this.ship = new ThousandSunny();
    this.scene.add(this.ship.group, this.ship.getWakeGroup());

    this.logPoseArrow = new THREE.Group();
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 8), arrowMat);
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 8), arrowMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.65;
    this.logPoseArrow.add(shaft, tip);
    this.logPoseArrow.visible = false;
    this.scene.add(this.logPoseArrow);

    this.levels = new LevelManager(this.scene, this.ocean, {
      onUnloadLevel: () => {
        this.vfx.clearEffects();
        this.crewCompanions?.clearUnits();
        this.party?.clearForUnload();
      }
    });
    this.combat = new CombatEngine({
      luffy: this.luffy,
      vfx: this.vfx,
      enemySquad: this.levels.enemySquad,
      sound: this.sound,
      oopHud: this.oopHud,
      onToast: (msg, danger) => this._showToast(msg, danger)
    });
    this.combat.onEnemyKo = (enemy) => {
      this.totalKOs++;
      this.bountyScore += enemy?.isBoss ? 300000000 : enemy?.archetype === 'captain' ? 50000000 : 10000000;
      this._saveProgress(false); // Debounced 1.5s save
    };

    // Straw Hat Crew Recruitment + Unified 3-Fighter Live Tag-Team PartyController
    this.playableSwapMesh = null;
    this.playableSwapId = 'luffy';
    this.crew = new CrewManager({
      onChanged: () => {
        this._saveProgress(false);
      },
      onJoinToast: (msg) => {
        this.sound.playUnlockFanfare();
        this._showToast(msg, false);
      }
    });
    this.crewCompanions = new CrewCompanionSystem({
      scene: this.scene,
      vfx: this.vfx,
      enemySquad: this.levels.enemySquad,
      sound: this.sound,
      combat: this.combat,
      oopHud: this.oopHud,
      onToast: (msg, danger) => this._showToast(msg, danger)
    });
    this.party = new PartyController({
      scene: this.scene,
      luffy: this.luffy,
      crewManager: this.crew,
      enemySquad: this.levels.enemySquad,
      vfx: this.vfx,
      sound: this.sound,
      oopHud: this.oopHud,
      onToast: (msg, danger) => this._showToast(msg, danger),
      onSwitch: (activeF) => {
        if (activeF) {
          this.playerPos.copy(activeF.pos);
          this.playerYaw = activeF.yaw;
          this.combat.activeAction = null;
          this.combat.activeSkillSpec = null;
        }
        this._syncActiveFighterHud();
        this._renderPartyTagStrip();
        this._saveProgress(false);
      }
    });
    this.combat.party = this.party;

    // Route CrewRosterUI .glb upload/rotate controls directly to PartyController's live fighters!
    this.crewUI = new CrewRosterUI(this.crew, {
      swapMemberFile: (id, file) => this.party.swapMemberFile(id, file),
      rotateMember90: (id) => this.party.rotateMember90(id)
    }, {
      onAssist: (slotIdx) => {
        if (this.state !== 'ISLAND') return;
        this.sound.ensureContext();
        this.party.switchToSlot(slotIdx + 1);
      },
      onPlayableChange: (id) => {
        const idx = this.party.fighters.findIndex((f) => f.id === id);
        if (idx >= 0) this.party.switchToSlot(idx);
      },
      onPartyChange: () => {
        this._syncActiveCrewOnIsland();
      },
      onToast: (msg, danger) => this._showToast(msg, danger)
    });
    this.party.onStatusChange = (crewId, info) => {
      this.crewUI?.updateModelStatus(crewId, info);
    };

    this.seaMap = new SeaMapUI(this.levels, this.campaign, {
      onAutoVoyage: (id) => this.startAutoVoyage(id),
      onManualSail: (id) => this.startManualSail(id),
      onLockedAttempt: (season) => this._onLockedSeason(season),
      onDemoToggle: () => {
        this.campaign.demoUnlockAll = !this.campaign.demoUnlockAll;
        this.crew?.setDemoUnlockAll(this.campaign.demoUnlockAll);
        this._syncActiveCrewOnIsland();
        this._saveProgress();
        this.seaMap.render(this.currentSeasonId);
        this._showToast(
          this.campaign.demoUnlockAll ? 'DEMO MODE ON: All 21 Seasons & 9 Crew unlocked!' : 'DEMO MODE OFF',
          false
        );
      },
      onResetSave: () => this._resetSave(),
      onClose: () => {
        this.ocean.setAerialMode(false);
        if (this.state === 'MAP') this.state = this.targetSailSeasonId ? 'MANUAL_SAIL' : 'ISLAND';
      }
    });

    this.trailer = new CinematicTrailer({
      camera: this.camera,
      luffy: this.luffy,
      ship: this.ship,
      levelManager: this.levels,
      sound: this.sound,
      onFinish: () => {},
      onSkipToPlay: () => this.enterGameplay()
    });
  }

  _bindEvents() {
    this.elTitle = document.getElementById('title-overlay');
    this.elHud = document.getElementById('gameplay-hud');
    this.elToast = document.getElementById('hud-toast');
    this.elVoyageBar = document.getElementById('voyage-bar');
    this.elManualBar = document.getElementById('manual-sail-bar');
    this.elSettingsModal = document.getElementById('settings-modal');
    this.elVictoryModal = document.getElementById('victory-modal');
    this.elModelStatus = document.getElementById('model-status-text');
    this.elReturnTitle = document.getElementById('btn-return-title');

    const syncSfx = () => {
      const txt = this.sound.muted ? 'SFX: OFF' : 'SFX: ON';
      ['btn-title-sfx', 'btn-trailer-sfx', 'btn-hud-sfx', 'setting-sfx-toggle'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = txt;
      });
    };
    const toggleSfx = () => {
      this.sound.ensureContext();
      this.sound.toggleMute();
      syncSfx();
    };
    ['btn-title-sfx', 'btn-trailer-sfx', 'btn-hud-sfx', 'setting-sfx-toggle'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', toggleSfx);
    });

    const openSettings = () => {
      if (this.state === 'SETTINGS') return;
      this.stateBeforeSettings = this.state;
      this.state = 'SETTINGS';
      this.elModelStatus.textContent = this.luffy.modelStatusLabel;
      this.elReturnTitle.classList.toggle('hidden', this.stateBeforeSettings === 'TITLE');
      this.elSettingsModal.classList.remove('hidden');
    };
    const closeSettings = () => {
      if (this.state !== 'SETTINGS') return;
      this.elSettingsModal.classList.add('hidden');
      this.state = this.stateBeforeSettings || 'ISLAND';
    };

    document.getElementById('btn-title-settings')?.addEventListener('click', openSettings);
    document.getElementById('btn-hud-settings')?.addEventListener('click', openSettings);
    document.getElementById('btn-close-settings')?.addEventListener('click', closeSettings);
    document.getElementById('btn-settings-done')?.addEventListener('click', closeSettings);

    document.getElementById('setting-replay-tutorial')?.addEventListener('click', () => {
      this.elSettingsModal.classList.add('hidden');
      if (this.stateBeforeSettings === 'TITLE') {
        this.enterGameplay();
      } else {
        this.elTitle.classList.add('hidden');
        this.elHud.classList.remove('hidden');
        this.state = 'ISLAND';
      }
      this.tutorial.replay();
    });

    // Custom .glb Upload & Drag-and-Drop
    const handleGlbFile = async (file) => {
      if (!file) return;
      this.elModelStatus.textContent = `Loading ${file.name}...`;
      try {
        const label = await this.luffy.loadCustomGlbFile(file);
        this.elModelStatus.textContent = label;
        this._showToast(`Loaded custom 3D model: ${file.name}!`, false);
      } catch {
        this.elModelStatus.textContent = 'Failed to parse .glb — keeping fallback Luffy.';
        this._showToast('Could not load .glb file.', true);
      }
    };
    document.getElementById('glb-file-input')?.addEventListener('change', (e) => {
      handleGlbFile(e.target.files?.[0]);
    });
    const dropZone = document.getElementById('glb-drop-zone');
    dropZone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });
    dropZone?.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
    dropZone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      handleGlbFile(e.dataTransfer?.files?.[0]);
    });

    // Music, Volume, Sensitivity, Shadows
    const musicBtn = document.getElementById('setting-music-toggle');
    musicBtn?.addEventListener('click', () => {
      this.sound.ensureContext();
      const on = this.sound.setMusicEnabled(!this.sound.musicEnabled);
      musicBtn.textContent = on ? 'MUSIC: ON' : 'MUSIC: OFF';
    });
    document.getElementById('setting-volume')?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      document.getElementById('setting-volume-val').textContent = `${pct}%`;
      this.sound.setMasterVolume(pct / 100);
    });
    document.getElementById('setting-cam-sens')?.addEventListener('input', (e) => {
      const mult = Number(e.target.value) / 100;
      document.getElementById('setting-cam-sens-val').textContent = `${mult.toFixed(1)}x`;
      this.controls.setSensitivity(mult);
    });
    const shadowBtn = document.getElementById('setting-shadows-toggle');
    shadowBtn?.addEventListener('click', () => {
      this.renderer.shadowMap.enabled = !this.renderer.shadowMap.enabled;
      shadowBtn.textContent = this.renderer.shadowMap.enabled ? 'SHADOWS: ON' : 'SHADOWS: OFF';
    });

    this.elReturnTitle?.addEventListener('click', () => {
      this.elSettingsModal.classList.add('hidden');
      this.elHud.classList.add('hidden');
      this.elVoyageBar.classList.add('hidden');
      this.elManualBar.classList.add('hidden');
      this.ocean.setDestinationBuoy(false);
      this.sound.stopHypeTrack();
      this.elTitle.classList.remove('hidden');
      this.state = 'TITLE';
    });

    // Trailer / Play
    document.getElementById('btn-watch-trailer')?.addEventListener('click', () => {
      this.sound.ensureContext();
      this.sound.setMuted(false);
      syncSfx();
      this.state = 'TRAILER';
      this.elTitle.classList.add('hidden');
      this.elHud.classList.add('hidden');
      this.trailer.start();
    });
    document.getElementById('btn-play-now')?.addEventListener('click', () => {
      this.sound.ensureContext();
      this.enterGameplay();
    });

    // ---- Auth Login / Guest / Upgrade / Logout Wiring ----
    const elLoginScreen = document.getElementById('login-screen');
    const elAuthButtons = document.getElementById('auth-buttons-row');
    const elAuthPill = document.getElementById('auth-user-pill');
    const elAuthName = document.getElementById('auth-user-name');
    const elAuthProvider = document.getElementById('auth-user-provider');
    const elAuthAvatar = document.getElementById('auth-user-avatar');
    const elAuthError = document.getElementById('auth-error-msg');
    const elSetAuthStatus = document.getElementById('setting-auth-status');
    const elSetLinkGoogle = document.getElementById('setting-link-google');
    const elSetLinkFb = document.getElementById('setting-link-facebook');
    const elSetLogout = document.getElementById('setting-logout-btn');
    const elAuthLinkBtn = document.getElementById('btn-auth-link');

    const showAuthError = (msg) => {
      if (!elAuthError) return;
      if (!msg) {
        elAuthError.classList.add('hidden');
        elAuthError.textContent = '';
      } else {
        elAuthError.textContent = msg;
        elAuthError.classList.remove('hidden');
      }
    };

    const syncAuthUI = (user) => {
      const signedIn = Boolean(user);
      elLoginScreen?.classList.toggle('hidden', signedIn);
      elAuthButtons?.classList.toggle('hidden', signedIn);
      elAuthPill?.classList.toggle('hidden', !signedIn);
      if (signedIn) {
        showAuthError(null);
        if (elAuthName) elAuthName.textContent = user.displayName || 'Pirate';
        if (elAuthProvider) {
          elAuthProvider.textContent = user.isLocalMode ? `${user.provider} (local)` : user.provider || 'guest';
        }
        if (elAuthAvatar) {
          if (user.photoURL) {
            elAuthAvatar.src = user.photoURL;
            elAuthAvatar.classList.remove('hidden');
          } else {
            elAuthAvatar.classList.add('hidden');
          }
        }
        if (elSetAuthStatus) {
          elSetAuthStatus.textContent = `${user.displayName} (${user.email || user.provider})`;
        }
        const isGuest = user.provider === 'guest';
        elAuthLinkBtn?.classList.toggle('hidden', !isGuest);
        elSetLinkGoogle?.classList.toggle('hidden', !isGuest);
        elSetLinkFb?.classList.toggle('hidden', !isGuest);
        elSetLogout?.classList.remove('hidden');
      } else {
        this.elTitle.classList.add('hidden');
        this.elHud.classList.add('hidden');
        this.state = 'LOGIN';
        elAuthLinkBtn?.classList.add('hidden');
        if (elSetAuthStatus) elSetAuthStatus.textContent = 'Not signed in';
        elSetLinkGoogle?.classList.add('hidden');
        elSetLinkFb?.classList.add('hidden');
        elSetLogout?.classList.add('hidden');
      }
    };

    this.authUI = new AuthUI(this.auth, {
      onSignedIn: (res) => {
        showAuthError(null);
        this._showToast(`Welcome aboard, ${res.user.displayName}!`, false);
      },
      onUpgraded: async (res) => {
        if (res.migratedFromUid) {
          const rec = this.saveManager.transferRecord(res.migratedFromUid, res.user);
          this._hydrateFromRecord(rec);
          this._syncHudSummary();
        } else {
          await this._saveProgress(true);
        }
        this._showToast(`Account linked to ${res.user.displayName}! All progress transferred.`, false);
      },
      onError: (msg) => {
        showAuthError(msg);
        this._showToast(msg, true);
      }
    });

    this._hydratedUid = null;
    this._activeTrailerUid = null;

    this.auth.onAuthStateChanged(async (user) => {
      syncAuthUI(user);
      if (user) {
        // Avoid duplicate re-hydration if auth emits again for the same active user
        if (this._hydratedUid === user.uid) return;
        this._hydratedUid = user.uid;
        try {
          const rec = await this.saveManager.loadRecord(user);
          if (this.auth.currentUser?.uid !== user.uid) return;
          this._hydrateFromRecord(rec);
          this._syncHudSummary();
          if (!rec.hasSeenIntroTrailer) {
            this._maybePlayNewUserTrailer(user, rec);
          } else if (this.state === 'LOGIN') {
            this.elTitle?.classList.remove('hidden');
            this.state = 'TITLE';
          }
        } catch (err) {
          console.error('[Auth] Failed to restore player record:', err);
          if (this.state === 'LOGIN') {
            this.elTitle?.classList.remove('hidden');
            this.state = 'TITLE';
          }
        }
      } else {
        this._hydratedUid = null;
        this._activeTrailerUid = null;
      }
    });

    document.getElementById('btn-auth-google')?.addEventListener('click', () => {
      this.authUI.handleProviderClick('google');
    });
    document.getElementById('btn-auth-facebook')?.addEventListener('click', () => {
      this.authUI.handleProviderClick('facebook');
    });
    document.getElementById('btn-auth-guest')?.addEventListener('click', async () => {
      const res = await this.auth.loginAsGuest();
      if (res.ok) {
        showAuthError(null);
        this._showToast(`Welcome aboard, ${res.user.displayName}!`, false);
      }
    });
    elAuthLinkBtn?.addEventListener('click', () => {
      this.authUI.handleUpgradeClick('google');
    });
    elSetLinkGoogle?.addEventListener('click', () => {
      this.authUI.handleUpgradeClick('google');
    });
    elSetLinkFb?.addEventListener('click', () => {
      this.authUI.handleUpgradeClick('facebook');
    });

    const doLogout = async () => {
      this.cutscene?.stop();
      this._hydratedUid = null;
      this._activeTrailerUid = null;
      await this.saveManager.flush(true);
      await this.auth.logout();
      this._resetInMemoryState(); // Clear previous account completely so next login starts clean!
      this.elSettingsModal.classList.add('hidden');
      this.elHud.classList.add('hidden');
      this.elVoyageBar.classList.add('hidden');
      this.elManualBar.classList.add('hidden');
      this.sound.stopHypeTrack();
      this.elTitle.classList.add('hidden');
      elLoginScreen?.classList.remove('hidden');
      this.state = 'LOGIN';
      this._showToast('Signed out.', false);
    };
    document.getElementById('btn-auth-logout')?.addEventListener('click', doLogout);
    elSetLogout?.addEventListener('click', doLogout);
    window.addEventListener('beforeunload', () => {
      this.saveManager.flush(false);
    });

    // Sea Map & Sailing
    document.getElementById('btn-open-map')?.addEventListener('click', () => this.openSeaMap());
    document.getElementById('btn-manual-map')?.addEventListener('click', () => this.openSeaMap());
    document.getElementById('btn-skip-voyage')?.addEventListener('click', () => {
      if (this.state === 'AUTO_SAIL' && this.targetSailSeasonId) {
        this._arriveAtSeason(this.targetSailSeasonId);
      }
    });

    // OPBR Action Combat Buttons & Keyboard Shortcuts
    const canAct = () => this.state === 'ISLAND' && this.tutorial?.mode !== 'welcome';
    const doAttack = () => {
      if (!canAct()) return;
      this.sound.ensureContext();
      this.playerYaw = this.combat.triggerNormalAttack(this.playerPos, this.playerYaw);
      this.tutorial?.reportAction('attack');
    };
    const doSkill1 = () => {
      if (!canAct()) return;
      this.sound.ensureContext();
      this.playerYaw = this.combat.triggerRedHawkSkill1(this.playerPos, this.playerYaw);
      this.tutorial?.reportAction('skill1');
    };
    const doSkill2 = () => {
      if (!canAct()) return;
      this.sound.ensureContext();
      this.playerYaw = this.combat.triggerGatlingSkill2(this.playerPos, this.playerYaw);
      this.tutorial?.reportAction('skill2');
    };
    const doDodge = () => {
      if (!canAct()) return;
      this.sound.ensureContext();
      const axes = this.controls.getMoveAxes();
      const moveVec = new THREE.Vector3();
      if (axes.moving) {
        const s = Math.sin(this.controls.camYaw);
        const c = Math.cos(this.controls.camYaw);
        moveVec.set(axes.x * c + axes.y * s, 0, -axes.x * s + axes.y * c);
      }
      this.playerYaw = this.combat.triggerDodge(this.playerPos, moveVec, this.playerYaw);
      this.tutorial?.reportAction('dodge');
    };

    this.controls.onQuickClick = doAttack;
    document.getElementById('btn-attack')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      doAttack();
    });
    document.getElementById('btn-skill1')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      doSkill1();
    });
    document.getElementById('btn-skill2')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      doSkill2();
    });
    document.getElementById('btn-dodge')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      doDodge();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.state === 'SETTINGS') closeSettings();
        else if (this.state === 'ISLAND' || this.state === 'TITLE') openSettings();
      } else if (e.code === 'KeyJ') doAttack();
      else if (e.code === 'KeyK') doSkill1();
      else if (e.code === 'KeyL') doSkill2();
      else if (e.code === 'Digit1' && canAct()) {
        this.sound.ensureContext();
        this.party.switchToSlot(0);
      } else if (e.code === 'Digit2' && canAct()) {
        this.sound.ensureContext();
        this.party.switchToSlot(1);
      } else if (e.code === 'Digit3' && canAct()) {
        this.sound.ensureContext();
        this.party.switchToSlot(2);
      } else if (e.code === 'Tab' && canAct()) {
        e.preventDefault();
        this.sound.ensureContext();
        this.party.cycleNext();
      } else if (e.code === 'KeyO') {
        const deg = this.luffy.rotateModelPivot90();
        this._showToast(`modelPivot.rotation.y = ${deg}° (check console for rad)`, false);
      }
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') doDodge();
    });

    document.getElementById('btn-free-roam')?.addEventListener('click', () => {
      this.elVictoryModal.classList.add('hidden');
      this.state = 'ISLAND';
    });
    document.getElementById('btn-play-again')?.addEventListener('click', () => {
      this._resetSave();
      this.elVictoryModal.classList.add('hidden');
    });
  }

  _maybePlayNewUserTrailer(user, rec) {
    if (!user || !rec || rec.hasSeenIntroTrailer) return;
    if (this._activeTrailerUid === user.uid || this.cutscene?.active) return;

    this._activeTrailerUid = user.uid;
    this.state = 'CUTSCENE';
    this.elTitle?.classList.add('hidden');
    this.elHud?.classList.add('hidden');
    this.sound.stopHypeTrack();

    this.cutscene.play(
      '/videos/new_user_trailer.mp4',
      () => {
        this._activeTrailerUid = null;
        // Persist immediately so this user never sees the onboarding trailer again
        if (this.auth.currentUser?.uid === user.uid) {
          this.saveManager.saveProgress({ hasSeenIntroTrailer: true }, true);
          this.elTitle?.classList.remove('hidden');
          this.state = 'TITLE';
        }
      },
      {
        id: 'new_user_trailer',
        ariaLabel: 'New Player Welcome Trailer',
        eyebrow: 'WELCOME TO THE GRAND LINE',
        title: 'GRAND LINE QUEST',
        subtitle: 'SET SAIL • CLAIM THE ONE PIECE',
        playLabel: '▶ PLAY WELCOME TRAILER',
        skipLabel: 'SKIP TRAILER »',
        requireFullPlay: false,
        showPlayPromptOnBlock: true
      }
    );
  }

  enterGameplay() {
    this.trailer.stop();
    this.sound.startOceanAmbience();
    this.elTitle.classList.add('hidden');
    this.elHud.classList.remove('hidden');
    this._loadSeasonScene(this.campaign.currentSeasonId || 'S01');
    this.controls.setFrontCam(false);
    if (this.cutscene?.active) {
      this.state = 'CUTSCENE';
      this.elHud.classList.add('hidden');
      return;
    }
    this.state = 'ISLAND';
    if (!this.tutorial?.maybeShowFirstTime()) {
      this._showToast(`Capture Flags A, B, C on ${this.levels.currentSeason.shortName}!`, false);
    }
  }

  _loadSeasonScene(seasonId, silent = false) {
    if (seasonId !== 'S14' && this.cutscene?.currentId !== 'new_user_trailer') {
      this.cutscene?.stop();
    }
    this.currentSeasonId = seasonId;
    this.campaign.currentSeasonId = seasonId;
    if (!silent) this._saveProgress();

    const cleared = this.campaign.clearedIds.has(seasonId);
    const { bioInfo, season } = this.levels.loadSeason(seasonId, cleared);
    this.seasonState = cleared ? SeasonState.CLEARED : SeasonState.ACTIVE;
    this.matchTimer = 180;
    this.seasonElapsedSec = 0;
    this.combat.resetStats();

    // Activate 4-Stage Summit War Battle when entering S14 Marineford
    if (seasonId === 'S14' && !silent && bioInfo.marinefordRefs) {
      const startWarBattle = () => {
        if (this.currentSeasonId !== 'S14' || this.levels.marinefordBattle) return;
        this.levels.marinefordBattle = new MarinefordBattle({
          parentGroup: this.levels.activeGroup,
          enemySquad: this.levels.enemySquad,
          flags: this.levels.flags,
          refs: bioInfo.marinefordRefs,
          ocean: this.ocean,
          vfx: this.vfx,
          sound: this.sound,
          combat: this.combat,
          oopHud: this.oopHud,
          alreadyCleared: cleared,
          onToast: (msg, danger) => this._showToast(msg, danger),
          onVictory: () => {
            this.seasonState = SeasonState.PUZZLE_SOLVED;
            this.marinefordCleared = true;
            this.bountyScore += 500000000;
            this.levels.allFlagsCaptured = true;
            this.levels.unlockReward();
            this.shipDockedHere = true;
            this.ship.setBeaconActive(true);
            this._saveProgress(true); // Flush immediately on Marineford victory!
            this._showToast(
              'ACE RESCUED! Claim the Log Pose Beacon or escape aboard Thousand Sunny!',
              false
            );
            this._syncHudSummary();
          }
        });
      };

      // Always require the Marineford intro video to finish before entering S14!
      this.state = 'CUTSCENE';
      this.elHud.classList.add('hidden');
      this.sound.stopHypeTrack();
      this.cutscene.play(
        '/videos/marineford_intro.mp4',
        () => {
          if (this.currentSeasonId !== 'S14') return;
          this.elHud.classList.remove('hidden');
          this.state = 'ISLAND';
          startWarBattle();
          this._showToast('Summit War begun! Charge with Whitebeard & the Straw Hat Crew!', false);
        },
        { requireFullPlay: true }
      );
    }

    this.playerPos.copy(bioInfo.spawnPos);
    this.playerYaw = Math.PI;
    this.luffy.setHatOnHead(false); // Straw hat on back during combat!
    this.luffy.group.position.copy(this.playerPos);
    this.luffy.group.rotation.y = this.playerYaw;
    this.luffy.setAnimationState('idle');

    this.shipDockedHere = cleared || this.campaign.demoUnlockAll;
    this.ship.group.position.copy(bioInfo.shipDockPos);
    this.ship.group.rotation.y = bioInfo.shipDockYaw;
    this.ship.setBeaconActive(this.shipDockedHere);
    this.ship.setDeckCrew([], false);
    this.ocean.setDestinationBuoy(false);

    // Load Luffy + up to 2 active equipped crewmates via unified PartyController (memory-safe!)
    if (this.party && !silent) {
      this.party.resetForIsland(
        bioInfo.spawnPos,
        (x, z) => this.levels.bioInfo?.getGroundHeight(x, z) ?? 1.25
      );
      const elTabWar = document.getElementById('wm-tab-war');
      if (elTabWar) elTabWar.classList.toggle('hidden', seasonId !== 'S14');
      if (seasonId !== 'S14') this.crewUI?.setModelTab('crew');
      else this.crewUI?.setModelTab('war');
    }

    if (!silent) {
      document.getElementById('hud-season-short').textContent = `${season.id} ${season.shortName}`;
      this._syncHudSummary();
    }
  }

  _syncHudSummary() {
    const cap = this.levels.flags.filter((f) => f.captured).length;
    const tot = this.levels.flags.length;
    const elFlags = document.getElementById('hud-flags-count');
    if (elFlags) {
      if (this.levels.marinefordBattle) {
        const ph = this.levels.marinefordBattle.phase;
        elFlags.textContent =
          ph === 'STAGE_1_ICE_BAY'
            ? 'STAGE 1'
            : ph === 'STAGE_2_ADMIRALS'
            ? 'STAGE 2'
            : ph === 'STAGE_3_AKAINU'
            ? 'AKAINU'
            : ph === 'STAGE_4_SCAFFOLD_RESCUE'
            ? 'FREE ACE'
            : 'CLEARED';
      } else {
        elFlags.textContent = tot > 0 ? `FLAGS: ${cap}/${tot}` : 'FINAL STAGE';
      }
    }
    const elRp = document.getElementById('hud-poneglyph-count');
    if (elRp) elRp.textContent = `RP: ${this.campaign.poneglyphIds.size}/4`;
  }

  openSeaMap() {
    if (this.state === 'TITLE' || this.state === 'TRAILER') return;
    this.tutorial?.reportAction('open_map');
    this.state = 'MAP';
    this.seaMap.open(this.currentSeasonId);
  }

  _onLockedSeason(season) {
    this.sound.playAlertError();
    this.oopHud.logException(
      'SeasonLockedException',
      `${season.id} is LOCKED`,
      season.isFinal ? 'MissingPoneglyphException' : 'PreviousSeasonIncompleteException',
      season.isFinal ? 'Collect 4 Road Poneglyphs first' : 'Clear previous season or enable Demo Unlock All'
    );
    this._showToast(`${season.shortName} is LOCKED! Enable Demo Unlock All to preview.`, true);
  }

  _showToast(msg, danger = false) {
    this.elToast.textContent = msg;
    this.elToast.classList.toggle('toast-danger', danger);
    this.elToast.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.elToast.classList.add('hidden'), 3400);
  }

  _computeBuoy(destId) {
    const cur = this.levels.currentSeason;
    const dest = this.levels.getSeason(destId);
    const dx = dest.mapPos.x - cur.mapPos.x;
    const dy = dest.mapPos.y - cur.mapPos.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    return new THREE.Vector3((dx / len) * 110, 0, 58 + Math.min(82, Math.abs(dy) * 0.55 + 65));
  }

  startAutoVoyage(destId) {
    const dest = this.levels.getSeason(destId);
    this.targetSailSeasonId = destId;
    this.state = 'AUTO_SAIL';
    this.shipDockedHere = false;
    this.ship.setBeaconActive(false);
    this.luffy.setHatOnHead(true); // Straw hat on head while sailing!
    this.logPoseArrow.visible = false;
    this.controls.setFrontCam(false);
    this.controls.setContextualPrompt(null);

    const buoy = this._computeBuoy(destId);
    this.ocean.setDestinationBuoy(true, buoy);
    this.autoVoyage.t = 0;
    this.autoVoyage.unloadedOrigin = false;
    this.autoVoyage.startPos.copy(this.ship.group.position);
    this.autoVoyage.endPos.copy(buoy);
    this.autoVoyage.ctrlPos.addVectors(this.autoVoyage.startPos, buoy).multiplyScalar(0.5);
    this.autoVoyage.ctrlPos.x += 28;

    document.getElementById('voyage-dest-text').textContent = `Sailing to ${dest.name}...`;
    this.elVoyageBar.classList.remove('hidden');
    this.elManualBar.classList.add('hidden');
    this.sound.startHypeTrack('sail');
  }

  startManualSail(destId) {
    const dest = this.levels.getSeason(destId);
    this.targetSailSeasonId = destId;
    this.state = 'MANUAL_SAIL';
    this.shipDockedHere = false;
    this.ship.setBeaconActive(false);
    this.luffy.setHatOnHead(true);
    this.logPoseArrow.visible = true;
    this.controls.setFrontCam(false);
    this.controls.setContextualPrompt(null);

    this.manualDestBuoyPos.copy(this._computeBuoy(destId));
    this.manualUnloadedOrigin = false;
    this.ocean.setDestinationBuoy(true, this.manualDestBuoyPos);
    this.ship.group.position.set(7.0, 0, 50);
    const dir = new THREE.Vector3().subVectors(this.manualDestBuoyPos, this.ship.group.position).setY(0).normalize();
    this.shipHeading = Math.atan2(dir.x, dir.z);
    this.shipSpeed = 12;

    document.getElementById('manual-dest-text').textContent = `Steer to ${dest.shortName}!`;
    this.elManualBar.classList.remove('hidden');
    this.elVoyageBar.classList.add('hidden');
    this.sound.startHypeTrack('sail');
  }

  _arriveAtSeason(destId) {
    this.targetSailSeasonId = null;
    this.sound.stopHypeTrack();
    this.sound.playUnlockFanfare();
    this.elVoyageBar.classList.add('hidden');
    this.elManualBar.classList.add('hidden');
    this.logPoseArrow.visible = false;
    this.ocean.setDestinationBuoy(false);
    this.ocean.setAerialMode(false);
    this._loadSeasonScene(destId);
    if (this.cutscene?.active) {
      this.state = 'CUTSCENE';
      this.elHud.classList.add('hidden');
      return;
    }
    this.state = 'ISLAND';
    this.elTitle?.classList.add('hidden');
    this.elHud?.classList.remove('hidden');
    this._showToast(`Landed at ${this.levels.currentSeason.name}!`, false);
  }

  _drawMinimap() {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const w = 110;
    const r = w / 2;
    ctx.clearRect(0, 0, w, w);

    // Arena disc
    ctx.fillStyle = '#d9c29c';
    ctx.beginPath();
    ctx.arc(r, r, r - 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b4c30';
    ctx.lineWidth = 3;
    ctx.stroke();

    const scale = (r - 12) / 34;

    // Flags A, B, C
    for (const f of this.levels.flags) {
      const fx = r + f.pos.x * scale;
      const fy = r + f.pos.z * scale;
      ctx.fillStyle = f.captured ? '#2563eb' : '#ffd166';
      ctx.beginPath();
      ctx.arc(fx, fy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.id, fx, fy + 0.5);
    }

    // Allied Whitebeard Pirates (blue dots during S14 Marineford)
    if (this.levels.marinefordBattle) {
      ctx.fillStyle = '#38bdf8';
      for (const a of this.levels.marinefordBattle.allies) {
        if (!a.alive) continue;
        ctx.beginPath();
        ctx.arc(r + a.pos.x * scale, r + a.pos.z * scale, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Red enemy dots (larger orange-red marker for Admiral Boss!)
    for (const e of this.levels.enemySquad.enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = e.isBoss ? '#ff5a1f' : '#ef4444';
      ctx.beginPath();
      ctx.arc(r + e.pos.x * scale, r + e.pos.z * scale, e.isBoss ? 5.2 : 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Luffy blue directional arrow
    const px = r + this.playerPos.x * scale;
    const py = r + this.playerPos.z * scale;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(this.playerYaw);
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4.5, -5);
    ctx.lineTo(4.5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _loop() {
    // Call clock.getDelta() ONLY ONCE per frame, clamped to <= 0.05s
    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    this.worldTime += rawDt;

    if (this.vfx.consumeHitStop(rawDt)) {
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(() => this._loop());
      return;
    }

    const dt = rawDt * this.combat.getTimeScale();
    const focus =
      this.state === 'AUTO_SAIL' || this.state === 'MANUAL_SAIL' ? this.ship.group.position : this.playerPos;
    this.sunLight.position.set(focus.x + 48, focus.y + 76, focus.z + 40);
    this.sunLight.target.position.copy(focus);
    this.ocean.update(this.worldTime, focus);

    if (this.state === 'TITLE') {
      this.ocean.setAerialMode(false);
      // Ensure Start Screen stays visible in TITLE state (never a bare canvas with no UI)
      if (this.elTitle?.classList.contains('hidden')) {
        this.elTitle.classList.remove('hidden');
      }
      const ang = this.worldTime * 0.16;
      this.camera.position.set(Math.sin(ang) * 34, 13, 28 + Math.cos(ang) * 26);
      this.camera.lookAt(0, 3, 6);
      this.luffy.setAnimationState('bow_pose');
      this.luffy.update(dt);
      this.ship.update(dt, this.worldTime, false);
      this.levels.animators?.forEach((an) => an.update?.(dt, this.worldTime));
    } else if (this.state === 'TRAILER') {
      this.ocean.setAerialMode(false);
      this.trailer.update(dt, this.worldTime);
      this.levels.animators?.forEach((an) => an.update?.(dt, this.worldTime));
    } else if (this.state === 'CUTSCENE') {
      // Recovery guard: if cutscene stopped unexpectedly, return cleanly to Title or Island
      if (!this.cutscene?.active) {
        if (this.currentSeasonId === 'S14' && this.levels.marinefordBattle) {
          this.elHud?.classList.remove('hidden');
          this.state = 'ISLAND';
        } else {
          this.elTitle?.classList.remove('hidden');
          this.state = 'TITLE';
        }
      }
    } else if (this.state === 'ISLAND') {
      this.ocean.setAerialMode(false);
      // Safety guard: never leave gameplay without HUD controls/buttons/settings
      if (this.elHud?.classList.contains('hidden')) {
        this.elHud.classList.remove('hidden');
      }
      this._updateIsland(dt, rawDt);
    } else if (this.state === 'AUTO_SAIL') {
      this._updateAutoSail(rawDt);
    } else if (this.state === 'MANUAL_SAIL') {
      this._updateManualSail(rawDt);
    } else if (this.state === 'MAP') {
      // Panoramic High-Altitude Aerial 3D Archipelago Camera!
      this.ocean.setAerialMode(true);
      const a = this.worldTime * 0.14;
      this.camera.position.lerp(
        new THREE.Vector3(Math.sin(a) * 145, 92 + Math.sin(this.worldTime * 0.5) * 6, Math.cos(a) * 145),
        Math.min(1, rawDt * 2.4)
      );
      this.camera.lookAt(0, 6, -20);
      this.levels.animators?.forEach((an) => an.update?.(rawDt, this.worldTime));
      this.ship.update(rawDt, this.worldTime, false);
      this.luffy.update(rawDt);
    } else {
      this.ocean.setAerialMode(false);
      this.ship.update(rawDt, this.worldTime, false);
      this.luffy.update(rawDt);
    }

    this.vfx.update(rawDt);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this._loop());
  }

  _updateIsland(dt, rawDt) {
    const tutorialActive = Boolean(this.tutorial?.isActive());
    // Match timer countdown (paused while welcome screen or tutorial is active)
    if (!tutorialActive) {
      this.matchTimer = Math.max(0, this.matchTimer - rawDt);
      this.seasonElapsedSec += rawDt;
    }
    if (this.elMatchTimer) {
      const m = String(Math.floor(this.matchTimer / 60)).padStart(2, '0');
      const s = String(Math.floor(this.matchTimer % 60)).padStart(2, '0');
      this.elMatchTimer.textContent = `${m}:${s}`;
    }

    const axes = this.controls.getMoveAxes();
    const isMoving = axes.moving;
    const isRunning = this.controls.isRunning();
    this.tutorial?.update(rawDt, { isMoving, isRunning });

    const activeF = this.party?.activeFighter;
    const speedMult = activeF?.kit?.speedMult || 1.0;

    if (!this.combat.activeAction && isMoving) {
      const sinY = Math.sin(this.controls.camYaw);
      const cosY = Math.cos(this.controls.camYaw);
      const moveX = axes.x * cosY + axes.y * sinY;
      const moveZ = -axes.x * sinY + axes.y * cosY;
      const baseSpd = (this.controls.isRunning() ? 14.5 : 9.2) * speedMult;
      const slowMult = this.levels.marinefordBattle?.getPlayerSpeedMultiplier?.() || 1.0;
      const spd = baseSpd * slowMult;
      this.playerPos.x += moveX * spd * dt;
      this.playerPos.z += moveZ * spd * dt;
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 16);
      if (!activeF || activeF.isLuffy) {
        this.luffy.setAnimationState(this.controls.isRunning() ? 'sprint' : 'walk');
      } else if (activeF.loader) {
        activeF.loader.setState('run');
      }
    } else if (!this.combat.activeAction) {
      if (!activeF || activeF.isLuffy) {
        this.luffy.setAnimationState('idle');
      } else if (activeF.loader) {
        activeF.loader.setState('idle');
      }
    }

    this.levels.clampToArenaBounds(this.playerPos);
    this.playerPos.y = this.levels.bioInfo.getGroundHeight(this.playerPos.x, this.playerPos.z);

    if (activeF) {
      activeF.pos.copy(this.playerPos);
      activeF.yaw = this.playerYaw;
      activeF.object3D.position.copy(this.playerPos);
      activeF.object3D.rotation.y = this.playerYaw;
    } else {
      this.luffy.group.position.copy(this.playerPos);
      this.luffy.group.rotation.y = this.playerYaw;
      this.luffy.update(dt);
    }

    this.combat.update(dt, this.playerPos, this.playerYaw);

    this.levels.update(
      dt,
      this.worldTime,
      this.playerPos,
      this.camera,
      (flag) => {
        this.sound.playGoldenBell(2);
        this.vfx.spawnComicPopup(flag.pos.clone().add(new THREE.Vector3(0, 4.5, 0)), `FLAG ${flag.id}!`, 'perfect');
        this.oopHud.triggerMethod(`Capturable.captureFlag('${flag.id}')`);
        this._syncHudSummary();
      },
      () => {
        this.seasonState = SeasonState.PUZZLE_SOLVED;
        this.sound.playUnlockFanfare();
        this.shipDockedHere = true;
        this.ship.setBeaconActive(true);
        this._showToast(`All Treasure Flags captured! Claim the ${this.levels.currentSeason.rewardName} or board Sunny!`, false);
        this._syncHudSummary();
      },
      (delta, kind) => {
        if (kind !== 'heal' && this.tutorial?.isActive()) return;
        this.combat.applyPlayerDelta(delta, kind);
      }
    );

    // Contextual Interact: Ace Rescue / Reward / One Piece / Docked Thousand Sunny
    let prompt = null;
    let action = null;
    if (this.levels.marinefordBattle?.isAceRescueReady?.(this.playerPos)) {
      prompt = "FREE PORTGAS D. ACE!";
      action = 'free_ace';
    }
    const reward = this.levels.rewardObj;
    if (!prompt && reward && reward.unlocked && !reward.claimed) {
      const d = this.playerPos.distanceTo(this.levels.bioInfo.rewardPos);
      if (d < 4.8) {
        prompt = reward.isOnePiece ? 'CLAIM THE ONE PIECE!' : `CLAIM ${this.levels.currentSeason.rewardName.toUpperCase()}`;
        action = 'claim_reward';
      }
    }
    if (!prompt && this.shipDockedHere) {
      const dDock = this.playerPos.distanceTo(new THREE.Vector3(0, 1.25, 39.5));
      if (dDock < 6.0 || this.playerPos.distanceTo(this.ship.group.position) < 9.5) {
        prompt = 'BOARD THOUSAND SUNNY';
        action = 'board_ship';
      }
    }

    this.controls.setContextualPrompt(prompt);
    if (this.controls.consumeInteract() && action) {
      if (action === 'free_ace') {
        this.levels.marinefordBattle?.interactAceRescue();
      } else if (action === 'board_ship') {
        this.sound.playInteract();
        this.openSeaMap();
      } else if (action === 'claim_reward') {
        this._handleClaimReward();
      }
    }

    this.party?.updateAll(
      dt,
      (x, z) => this.levels.bioInfo?.getGroundHeight(x, z) ?? 1.25
    );
    this._updatePartyMiniHpBars();

    this.controls.updateCamera(rawDt, this.playerPos, this.playerYaw, 'ISLAND', this.vfx.getShakeOffset());
    this.ship.update(rawDt, this.worldTime, false);
    this._drawMinimap();

    this.oopHud.update(rawDt, {
      isMoving,
      seasonId: this.currentSeasonId,
      seasonState: this.seasonState,
      poneglyphCount: this.campaign.poneglyphIds.size,
      koCount: this.combat.koCount,
      clearedSeasons: this.campaign.clearedIds.size,
      marineford: this.levels.marinefordBattle?.getTelemetry() || null,
      crew: this.crew?.getSnapshot() || null
    });
  }

  _handleClaimReward() {
    const cur = this.levels.currentSeason;
    if (!this.levels.claimReward()) return;
    this.seasonState = SeasonState.CLEARED;
    this.campaign.clearedIds.add(cur.id);
    if (cur.rewardType === 'ROAD_PONEGLYPH') this.campaign.poneglyphIds.add(cur.id);

    const all = this.levels.getAllSeasons();
    const idx = all.findIndex((s) => s.id === cur.id);
    if (idx >= 0 && idx + 1 < all.length && !all[idx + 1].isFinal) {
      this.campaign.unlockedIds.add(all[idx + 1].id);
    }
    if (this.campaign.poneglyphIds.size >= 4) this.campaign.unlockedIds.add('LAUGH_TALE');
    const clearSec = Math.max(1, Math.round(this.seasonElapsedSec));
    if (!this.bestTimes[cur.id] || clearSec < this.bestTimes[cur.id]) {
      this.bestTimes[cur.id] = clearSec;
    }
    this.bountyScore += cur.rewardType === 'ROAD_PONEGLYPH' ? 250000000 : 100000000;
    this.crew?.unlockForSeason(cur.id);
    this._syncActiveCrewOnIsland();
    this._saveProgress(true); // Immediate flush on season clear / Poneglyph claim!
    this._syncHudSummary();

    if (cur.isFinal) {
      this.sound.playVictoryFanfare();
      document.getElementById('vic-poneglyphs').textContent = `${this.campaign.poneglyphIds.size} / 4`;
      document.getElementById('vic-kos').textContent = `${this.combat.koCount}`;
      document.getElementById('vic-cleared').textContent = `${this.campaign.clearedIds.size} / 22`;
      this.elVictoryModal.classList.remove('hidden');
      this.state = 'VICTORY';
    } else {
      this.sound.playUnlockFanfare();
      this.shipDockedHere = true;
      this.ship.setBeaconActive(true);
      this._showToast(`${cur.rewardName} claimed! Board Thousand Sunny at the Harbor Dock!`, false);
    }
  }

  _syncActiveCrewOnIsland() {
    if (!this.party || !this.levels.bioInfo) return;
    this.party.syncParty(
      this.playerPos,
      (x, z) => this.levels.bioInfo?.getGroundHeight(x, z) ?? 1.25
    );
    this._syncActiveFighterHud();
    this._renderPartyTagStrip();
  }

  _syncActiveFighterHud() {
    const f = this.party?.activeFighter;
    if (!f) return;
    const { kit } = f;

    // Top-left active character name & class tags
    const elSeason = document.getElementById('hud-season-short');
    if (elSeason && this.levels.currentSeason) {
      elSeason.textContent = `${kit.shortName} • ${this.levels.currentSeason.shortName}`;
    }
    const elBadges = document.querySelectorAll('.stat-header .class-badge');
    if (elBadges[0] && kit.classTags?.[0]) elBadges[0].textContent = kit.classTags[0];
    if (elBadges[1] && kit.classTags?.[1]) elBadges[1].textContent = kit.classTags[1];

    const elPortrait = document.querySelector('.diamond-portrait');
    if (elPortrait) {
      elPortrait.style.borderColor = kit.borderColor || '#ffd166';
      elPortrait.style.boxShadow = `0 0 14px ${kit.accentColor || '#ffd166'}66`;
    }

    // Dynamic bottom-right Skill 1 & Skill 2 icons, labels, borders
    const s1Btn = document.getElementById('btn-skill1');
    const s2Btn = document.getElementById('btn-skill2');
    const s1Icon = document.getElementById('skill-icon-s1');
    const s2Icon = document.getElementById('skill-icon-s2');
    const s1Tag = document.getElementById('skill-tag-s1');
    const s2Tag = document.getElementById('skill-tag-s2');

    if (s1Btn) {
      s1Btn.style.borderColor = kit.skill1.color;
      s1Btn.title = `Skill 1: ${kit.skill1.name} (K)`;
    }
    if (s2Btn) {
      s2Btn.style.borderColor = kit.skill2.color;
      s2Btn.title = `Skill 2: ${kit.skill2.name} (L)`;
    }
    if (s1Icon) s1Icon.textContent = kit.skill1.icon;
    if (s2Icon) s2Icon.textContent = kit.skill2.icon;
    if (s1Tag) s1Tag.textContent = kit.skill1.shortLabel;
    if (s2Tag) s2Tag.textContent = kit.skill2.shortLabel;

    this.combat._syncBars();
  }

  _renderPartyTagStrip() {
    const strip = document.getElementById('party-tag-strip');
    if (!strip || !this.party) return;
    strip.innerHTML = '';
    this.partyMiniHpEls = [];

    this.party.fighters.forEach((f, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `party-tag-btn ${idx === this.party.activeSlot ? 'active' : ''} ${f.alive ? '' : 'ko'}`;
      btn.title = `Switch to ${f.kit.name} (Key ${idx + 1})`;
      btn.innerHTML = `
        <span class="party-tag-avatar" style="background:${f.kit.accentColor}">${f.kit.initial}</span>
        <span class="party-tag-meta">
          <span class="party-tag-name">${f.kit.shortName}</span>
          <span class="party-tag-hp"><span class="party-tag-hp-fill" style="width:${Math.round((f.hp / f.maxHp) * 100)}%"></span></span>
        </span>
        <span class="party-tag-key">${idx + 1}</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (this.state === 'ISLAND') {
          this.sound.ensureContext();
          this.party.switchToSlot(idx);
        }
      });
      strip.appendChild(btn);
      this.partyMiniHpEls.push({
        fighter: f,
        btn,
        fill: btn.querySelector('.party-tag-hp-fill')
      });
    });
  }

  _updatePartyMiniHpBars() {
    if (!this.partyMiniHpEls) return;
    for (const item of this.partyMiniHpEls) {
      const f = item.fighter;
      item.fill.style.width = `${Math.round((f.hp / Math.max(1, f.maxHp)) * 100)}%`;
      item.btn.classList.toggle('active', item.fighter === this.party?.activeFighter);
      item.btn.classList.toggle('ko', !f.alive);
    }
  }

  _applyPlayableVisual(playableId) {
    if (this.playableSwapId === playableId) return;
    this.playableSwapId = playableId;

    if (this.playableSwapMesh) {
      this.luffy.group.remove(this.playableSwapMesh);
      this.playableSwapMesh.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          const list = Array.isArray(o.material) ? o.material : [o.material];
          list.forEach((m) => m.dispose?.());
        }
      });
      this.playableSwapMesh = null;
    }

    const showLuffy = playableId === 'luffy';
    this.luffy.modelPivot.visible = showLuffy;
    this.luffy.fallbackGroup.visible = showLuffy && this.luffy.mode !== 'GLTF';

    if (!showLuffy) {
      const m = this.crew?.getMember(playableId);
      if (m) {
        this.playableSwapMesh = buildCrewFallbackMesh(m, 1.0);
        this.luffy.group.add(this.playableSwapMesh);
      }
      if (!this.luffyAiAlly) {
        this.luffyAiAlly = buildCrewFallbackMesh({
          id: 'luffy_ai',
          targetHeight: 1.8,
          outfitHex: 0xf8fafc,
          hairHex: 0xf1f5f9,
          colorHex: 0x7c3aed
        }, 1.0);
        this.luffyAiAlly.position.set(this.playerPos.x + 3.0, this.playerPos.y, this.playerPos.z + 1.5);
        this.scene.add(this.luffyAiAlly);
      }
    } else if (this.luffyAiAlly) {
      this.scene.remove(this.luffyAiAlly);
      this.luffyAiAlly.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          const list = Array.isArray(o.material) ? o.material : [o.material];
          list.forEach((m) => m.dispose?.());
        }
      });
      this.luffyAiAlly = null;
    }
  }

  _updateAutoSail(dt) {
    this.autoVoyage.t += dt;
    const u = Math.min(1, this.autoVoyage.t / this.autoVoyage.duration);
    if (u > 0.35 && !this.autoVoyage.unloadedOrigin) {
      this.autoVoyage.unloadedOrigin = true;
      this.levels.unloadCurrent();
    }
    this.ship.setDeckCrew(this.crew ? this.crew.getAll().filter((m) => this.crew.isRecruited(m.id)) : [], true);
    const { startPos: p0, ctrlPos: p1, endPos: p2 } = this.autoVoyage;
    const om = 1 - u;
    const pos = new THREE.Vector3(
      om * om * p0.x + 2 * om * u * p1.x + u * u * p2.x,
      0,
      om * om * p0.z + 2 * om * u * p1.z + u * u * p2.z
    );
    const nu = Math.min(1, u + 0.02);
    const nom = 1 - nu;
    const nextPos = new THREE.Vector3(
      nom * nom * p0.x + 2 * nom * nu * p1.x + nu * nu * p2.x,
      0,
      nom * nom * p0.z + 2 * nom * nu * p1.z + nu * nu * p2.z
    );
    this.ship.group.position.copy(pos);
    const yaw = Math.atan2(nextPos.x - pos.x, nextPos.z - pos.z);
    this.ship.group.rotation.y = yaw;
    this.ship.update(dt, this.worldTime, true);
    this.ship.getBowWorldPosition(this.playerPos);
    this.luffy.group.position.copy(this.playerPos);
    this.luffy.group.rotation.y = yaw;
    this.luffy.setAnimationState('bow_pose');
    this.luffy.update(dt);
    this.camera.position.lerp(pos.clone().add(new THREE.Vector3(Math.sin(yaw + 0.65) * 20, 8.5, Math.cos(yaw + 0.65) * 20)), Math.min(1, dt * 5));
    this.camera.lookAt(pos.x, pos.y + 3.5, pos.z);
    if (u >= 1) this._arriveAtSeason(this.targetSailSeasonId);
  }

  _updateManualSail(dt) {
    this.ship.setDeckCrew(this.crew ? this.crew.getAll().filter((m) => this.crew.isRecruited(m.id)) : [], true);
    const axes = this.controls.getMoveAxes();
    this.shipHeading += -axes.x * 1.45 * dt;
    this.shipSpeed = THREE.MathUtils.lerp(this.shipSpeed, Math.abs(axes.y) > 0.08 ? -axes.y * 28 : 9.5, dt * 2.0);
    this.ship.group.position.x += Math.sin(this.shipHeading) * this.shipSpeed * dt;
    this.ship.group.position.z += Math.cos(this.shipHeading) * this.shipSpeed * dt;
    const dOrigin = Math.hypot(this.ship.group.position.x, this.ship.group.position.z);
    if (!this.manualUnloadedOrigin && dOrigin > 52) {
      this.manualUnloadedOrigin = true;
      this.levels.unloadCurrent();
    }
    this.ship.group.rotation.y = this.shipHeading;
    this.ship.update(dt, this.worldTime, Math.abs(this.shipSpeed) > 1.5);
    this.ship.getBowWorldPosition(this.playerPos);
    this.luffy.group.position.copy(this.playerPos);
    this.luffy.group.rotation.y = this.shipHeading;
    this.luffy.setAnimationState('bow_pose');
    this.luffy.update(dt);

    const sp = this.ship.group.position;
    this.logPoseArrow.position.set(sp.x, 7.6 + Math.sin(this.worldTime * 3) * 0.35, sp.z);
    this.logPoseArrow.lookAt(this.manualDestBuoyPos.x, 7.6, this.manualDestBuoyPos.z);
    const dist = Math.hypot(this.manualDestBuoyPos.x - sp.x, this.manualDestBuoyPos.z - sp.z);
    document.getElementById('manual-dist-text').textContent = `${Math.round(dist)}m`;
    this.controls.updateCamera(dt, sp, this.shipHeading, 'MANUAL_SAIL');
    if (dist < 18) this._arriveAtSeason(this.targetSailSeasonId);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__grandLineGame = new GrandLineBountyGame();
});
