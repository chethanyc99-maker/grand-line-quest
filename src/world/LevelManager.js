import * as THREE from 'three';
import seasonsData from '../data/seasons.json';
import { buildSignatureIsland } from './biomes/SignatureIslands.js';
import { EnemySquad } from '../entities/EnemyAI.js';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';

export const SeasonState = {
  LOCKED: 'LOCKED',
  ACTIVE: 'ACTIVE',
  PUZZLE_SOLVED: 'PUZZLE_SOLVED',
  CLEARED: 'CLEARED'
};

/**
 * Dynamic Level Manager
 * Only 1 cel-shaded arena island loaded in memory at a time;
 * disposes geometries, materials, and non-shared textures between voyages.
 */
export class LevelManager {
  constructor(scene, ocean, callbacks) {
    this.scene = scene;
    this.ocean = ocean;
    this.cb = callbacks;
    this.seasons = seasonsData;

    this.activeGroup = new THREE.Group();
    this.scene.add(this.activeGroup);

    this.enemySquad = new EnemySquad(this.activeGroup);
    this.currentSeason = null;
    this.bioInfo = null;
    this.flags = [];
    this.rewardObj = null;
    this.allFlagsCaptured = false;
    this.marinefordBattle = null;
    this.disposedMeshesCount = 0;

    // Shared Poneglyph Rune Texture
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#801018';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ff6b78';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 228, 228);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 20px monospace';
    for (let r = 0; r < 5; r++) ctx.fillText('◈ ⌘ ⟁ ☉ ❖ ◈', 26, 56 + r * 40);
    this.poneglyphTex = new THREE.CanvasTexture(c);
    this.poneglyphTex.colorSpace = THREE.SRGBColorSpace;
    this.poneglyphTex.userData = { shared: true };

    this.flagMarkerLayer = document.getElementById('flag-markers-layer');
    this.flagMarkerEls = [];
  }

  getAllSeasons() {
    return this.seasons;
  }

  getSeason(id) {
    return this.seasons.find((s) => s.id === id) || this.seasons[0];
  }

  _clearFlagMarkers() {
    if (this.flagMarkerLayer) this.flagMarkerLayer.innerHTML = '';
    this.flagMarkerEls = [];
  }

  unloadCurrent() {
    if (this.marinefordBattle) {
      this.marinefordBattle.dispose();
      this.marinefordBattle = null;
    }
    this.cb?.onUnloadLevel?.();
    this.enemySquad.clear();
    this._clearFlagMarkers();

    this.activeGroup.traverse((obj) => {
      if (obj.geometry) {
        obj.geometry.dispose();
        this.disposedMeshesCount++;
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map && !m.map.userData?.shared) m.map.dispose();
          if (m.uniforms) {
            Object.values(m.uniforms).forEach((u) => {
              if (u?.value?.isTexture && !u.value.userData?.shared) u.value.dispose();
            });
          }
          m.dispose();
        });
      }
    });

    while (this.activeGroup.children.length > 0) {
      this.activeGroup.remove(this.activeGroup.children[0]);
    }
    this.flags = [];
    this.rewardObj = null;
    this.allFlagsCaptured = false;
    this.animators = [];
  }

  unloadCurrentIsland() {
    this.unloadCurrent();
  }

  loadSeason(seasonId, alreadyCleared = false) {
    this.unloadCurrent();
    const season = this.getSeason(seasonId);
    this.currentSeason = season;
    this.ocean.setAtmosphere(season.atmosphere);

    this.bioInfo = buildSignatureIsland(this.activeGroup, season);
    this.animators = this.bioInfo.animators || [];
    this.flags = this.bioInfo.flags;
    this.allFlagsCaptured = alreadyCleared;

    // Create floating 3D-projected flag badges (A, B, C)
    this.flags.forEach((f) => {
      if (alreadyCleared) {
        f.captured = true;
        f.progress = 100;
        f.bannerMat.color.setHex(0x2563eb);
        f.ring.material.color.setHex(0x38bdf8);
        f.beam.visible = false;
      }
      if (this.flagMarkerLayer) {
        const el = document.createElement('div');
        el.className = `flag-marker ${f.captured ? 'captured' : ''}`;
        el.innerHTML = `<span>${f.id}</span><div class="flag-bar"><div class="flag-bar-fill"></div></div>`;
        this.flagMarkerLayer.appendChild(el);
        this.flagMarkerEls.push({ flag: f, el, fill: el.querySelector('.flag-bar-fill') });
      }
    });

    // Spawn Marine/Pirate Defender Squad around Flags (S14 Marineford uses MarinefordBattle waves!)
    if (season.id !== 'S14') {
      const hpScale = 0.85 + Math.min(1.4, season.index * 0.05);
      this.enemySquad.spawnForFlags(this.flags, season.index % 2 === 0, hpScale);
    }

    // Build Reward Artifact (Log Pose / Road Poneglyph #1-4 / One Piece Chest)
    this._buildReward(season, alreadyCleared);

    return { season, bioInfo: this.bioInfo };
  }

  _buildReward(season, alreadyCleared) {
    if (season.isFinal) {
      const chest = new THREE.Group();
      chest.position.copy(this.bioInfo.rewardPos);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.6, 1.8),
        createToonMaterial({ color: 0x8b4513 })
      );
      body.position.y = 0.8;
      addAnimeOutline(body, 0.03);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(2.74, 0.35, 1.92),
        createToonMaterial({ color: 0xffd166 })
      );
      trim.position.y = 1.5;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.75, 1),
        new THREE.MeshBasicMaterial({ color: 0xfff3a1 })
      );
      orb.position.y = 2.65;
      chest.add(body, trim, orb);
      this.activeGroup.add(chest);
      this.rewardObj = { group: chest, orb, isOnePiece: true, unlocked: true, claimed: alreadyCleared };
      return;
    }

    const isPoneglyph = season.rewardType === 'ROAD_PONEGLYPH';
    const artifact = isPoneglyph
      ? new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 2.5, 2.1),
          createToonMaterial({ map: this.poneglyphTex })
        )
      : new THREE.Mesh(
          new THREE.OctahedronGeometry(1.05, 0),
          createToonMaterial({ color: 0xffd166 })
        );
    addAnimeOutline(artifact, 0.03);
    artifact.position.copy(this.bioInfo.rewardPos).add(new THREE.Vector3(0, 2.2, 0));
    artifact.visible = false;
    this.activeGroup.add(artifact);

    this.rewardObj = {
      group: artifact,
      isPoneglyph,
      isOnePiece: false,
      unlocked: alreadyCleared,
      claimed: alreadyCleared
    };
  }

  unlockReward() {
    if (!this.rewardObj || this.rewardObj.claimed) return;
    this.rewardObj.unlocked = true;
    this.rewardObj.group.visible = true;
  }

  claimReward() {
    if (!this.rewardObj || this.rewardObj.claimed) return false;
    this.rewardObj.claimed = true;
    this.rewardObj.group.visible = false;
    return true;
  }

  clampToArenaBounds(pos) {
    if (!this.bioInfo) return;
    const onBridge = Math.abs(pos.x) <= 3.3 && pos.z >= 25.0 && pos.z <= 41.2;
    if (!onBridge) {
      const dist = Math.hypot(pos.x, pos.z);
      const maxR = this.bioInfo.radius - 3.0;
      if (dist > maxR) {
        pos.x *= maxR / dist;
        pos.z *= maxR / dist;
      }
    }
    for (const obs of this.bioInfo.obstacles) {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const d = Math.hypot(dx, dz);
      const minD = obs.r + 0.55;
      if (d < minD && d > 0.001) {
        pos.x = obs.x + (dx / d) * minD;
        pos.z = obs.z + (dz / d) * minD;
      }
    }
    // Block passage through S14 Marineford Fortress Gate Barrier until Flag B is captured
    if (this.marinefordBattle && !this.marinefordBattle.gateBroken && pos.z < -5.8) {
      pos.z = -5.8;
    }
  }

  update(dt, time, playerPos, camera, onFlagCaptured, onAllCaptured, onHitPlayer) {
    // 0. Animate waterfalls, windmill blades, rising soap bubbles, floating islets, shoreline foam
    if (this.animators) {
      for (const a of this.animators) {
        a.update?.(dt, time);
      }
    }

    // 1. Update Enemy Squad
    this.enemySquad.update(
      dt,
      time,
      playerPos,
      camera,
      this.flags,
      (x, z, y) => (this.bioInfo ? this.bioInfo.getGroundHeight(x, z, y) : 1.2),
      onHitPlayer
    );

    // 1b. Update S14 Marineford Paramount War battle controller (waves, allies, barrage, boss)
    if (this.marinefordBattle) {
      this.marinefordBattle.update(dt, time, playerPos, camera, onHitPlayer);
    }

    // 2. Treasure Flag Capture Logic
    let capturedCount = 0;
    for (const f of this.flags) {
      f.banner.rotation.y = Math.sin(time * 3.8 + f.pos.x) * 0.14;
      if (f.group && !f.group.visible) continue;
      if (f.captured) {
        capturedCount++;
        continue;
      }
      const playerDist = Math.hypot(playerPos.x - f.pos.x, playerPos.z - f.pos.z);
      if (playerDist <= f.radius) {
        const enemyContesting = this.enemySquad.enemies.some(
          (e) => e.alive && Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z) <= f.radius
        );
        const rate = enemyContesting ? 16 : 48; // Fast capture once defenders knocked back / defeated!
        f.progress = Math.min(100, f.progress + rate * dt);
        f.ring.material.color.setHex(0xffd166);
        if (f.progress >= 100) {
          f.captured = true;
          f.bannerMat.color.setHex(0x2563eb);
          f.ring.material.color.setHex(0x38bdf8);
          f.beam.visible = false;
          capturedCount++;
          onFlagCaptured?.(f);
        }
      } else {
        f.ring.material.color.setHex(0xff3b5c);
      }
    }

    if (
      !this.marinefordBattle &&
      this.flags.length > 0 &&
      capturedCount === this.flags.length &&
      !this.allFlagsCaptured
    ) {
      this.allFlagsCaptured = true;
      this.unlockReward();
      onAllCaptured?.();
    }

    // 3. Update 3D-projected floating Flag Badges (A, B, C)
    if (camera) {
      for (const m of this.flagMarkerEls) {
        if (m.flag.group && !m.flag.group.visible) {
          m.el.style.display = 'none';
          continue;
        }
        const p = m.flag.pos.clone().add(new THREE.Vector3(0, 7.1, 0)).project(camera);
        if (p.z > 1) {
          m.el.style.display = 'none';
          continue;
        }
        m.el.style.display = 'flex';
        const sx = (p.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-p.y * 0.5 + 0.5) * window.innerHeight;
        m.el.style.left = `${sx}px`;
        m.el.style.top = `${sy}px`;
        m.el.classList.toggle('captured', m.flag.captured);
        m.fill.style.width = `${Math.round(m.flag.progress)}%`;
      }
    }

    // 4. Animate Reward
    if (this.rewardObj?.orb && !this.rewardObj.claimed) {
      this.rewardObj.orb.rotation.y += dt * 1.6;
      this.rewardObj.orb.position.y = 2.65 + Math.sin(time * 3) * 0.22;
    } else if (this.rewardObj?.group && this.rewardObj.unlocked && !this.rewardObj.claimed) {
      this.rewardObj.group.rotation.y += dt * 1.1;
      this.rewardObj.group.position.y = this.bioInfo.rewardPos.y + 2.2 + Math.sin(time * 2.6) * 0.22;
    }
  }
}
