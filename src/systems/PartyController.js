import * as THREE from 'three';
import { getFighterKit } from '../data/fighterKits.js';
import { buildCrewFallbackMesh } from '../entities/CrewCompanion.js';
import { loadRiggedCharacter } from '../entities/CharacterModelLoader.js';

/**
 * PartyController — Unified OPBR-style 3-Fighter Tag-Team Controller
 * - Slot 0: Gear 5 Luffy (uses existing LuffyCharacter instance & GLB loader)
 * - Slot 1 & 2: Up to 2 equipped Straw Hat crewmates from CrewManager
 * - Seamless Tag-In / Tag-Out (Tab, 1/2/3, or clicking portraits)
 * - Previous fighter becomes AI_COMPANION automatically; target becomes PLAYER
 * - Per-fighter independent HP, Special/Haki gauge, Skill 1 & Skill 2 cooldowns
 * - KO Auto-Swap to next living party member before Second Wind
 * - Single shared dt drives every active AnimationMixer every frame (zero freezes!)
 * - Strict GPU disposal when swapping crew members or unloading an island
 */
export class PartyController {
  constructor({ scene, luffy, crewManager, enemySquad, vfx, sound, oopHud, onToast, onSwitch }) {
    this.scene = scene;
    this.luffy = luffy;
    this.crew = crewManager;
    this.enemies = enemySquad;
    this.vfx = vfx;
    this.sound = sound;
    this.oopHud = oopHud;
    this.onToast = onToast;
    this.onSwitch = onSwitch;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.fighters = []; // Max 3: [{ slot, id, kit, mode, pos, yaw, hp, maxHp, hakiCharge, skill1Cd, skill2Cd, dodgeCd, alive, loader, object3D, isLuffy, atkCd, attackTimer }]
    this.activeSlot = 0;
    this.activeFighter = null;
    this.pendingFiles = {};
    this.modelStatuses = {};
    this.onStatusChange = null;
    this.preferredStarterId = 'luffy';
    this._syncKey = '';
  }

  _makeFighterState(slot, id, member, startPos, loader = null, isLuffy = false) {
    const kit = getFighterKit(id);
    return {
      slot,
      id,
      member,
      kit,
      isLuffy,
      loader,
      object3D: isLuffy ? this.luffy.group : loader.root,
      mode: slot === 0 ? 'PLAYER' : 'AI_COMPANION',
      pos: startPos.clone(),
      yaw: Math.PI,
      hp: kit.maxHp,
      maxHp: kit.maxHp,
      hakiCharge: isLuffy ? 95 : 80,
      skill1Cd: 0,
      skill2Cd: 0,
      dodgeCd: 0,
      alive: true,
      atkCd: 0.5 + slot * 0.35,
      attackTimer: 0
    };
  }

  /**
   * Builds or refreshes the active 3-fighter party (Luffy + 2 equipped crewmates).
   */
  syncParty(anchorPos, getGroundHeight = () => 1.25, forceRebuild = false) {
    const equipped = this.crew.getActivePartyMembers().slice(0, 2);
    const nextKey = ['luffy', ...equipped.map((m) => m.id)].join(',');
    if (!forceRebuild && nextKey === this._syncKey && this.fighters.length > 0) {
      return;
    }

    const prevActiveId = this.activeFighter?.id || this.preferredStarterId || 'luffy';
    const prevStates = new Map(this.fighters.map((f) => [f.id, f]));
    this._disposeCompanionsOnly();
    this._syncKey = nextKey;

    const nextList = [];

    // Slot 0: Gear 5 Luffy (persistent hero instance!)
    const prevLuffy = prevStates.get('luffy');
    const luffyStart = prevLuffy ? prevLuffy.pos.clone() : anchorPos.clone();
    const luffyF = this._makeFighterState(0, 'luffy', null, luffyStart, null, true);
    if (prevLuffy) {
      luffyF.hp = prevLuffy.hp;
      luffyF.hakiCharge = prevLuffy.hakiCharge;
      luffyF.skill1Cd = prevLuffy.skill1Cd;
      luffyF.skill2Cd = prevLuffy.skill2Cd;
      luffyF.alive = prevLuffy.alive;
    }
    this.luffy.group.visible = true;
    nextList.push(luffyF);

    // Slots 1 & 2: Equipped Straw Hat Crewmates
    equipped.forEach((member, i) => {
      const slot = i + 1;
      const side = i === 0 ? -1 : 1;
      const prev = prevStates.get(member.id);
      const startPos = prev
        ? prev.pos.clone()
        : new THREE.Vector3(
            anchorPos.x + side * 3.2,
            getGroundHeight(anchorPos.x + side * 3.2, anchorPos.z + 1.4),
            anchorPos.z + 1.4
          );

      const fallback = buildCrewFallbackMesh(member, 1.0);
      const loader = loadRiggedCharacter({
        url: member.modelPath,
        targetHeight: member.targetHeight || 1.85,
        facingOffset: 0,
        fallbackMesh: fallback,
        onStatusChange: (info) => {
          this.modelStatuses[member.id] = info;
          this.onStatusChange?.(member.id, info);
        }
      });
      if (this.pendingFiles[member.id]) {
        loader.swapFile(this.pendingFiles[member.id]);
      }
      loader.root.position.copy(startPos);
      this.group.add(loader.root);

      const f = this._makeFighterState(slot, member.id, member, startPos, loader, false);
      if (prev) {
        f.hp = prev.hp;
        f.hakiCharge = prev.hakiCharge;
        f.skill1Cd = prev.skill1Cd;
        f.skill2Cd = prev.skill2Cd;
        f.alive = prev.alive;
      }
      nextList.push(f);
    });

    this.fighters = nextList;
    const foundSlot = this.fighters.findIndex((f) => f.id === prevActiveId && f.alive);
    this.activeSlot = foundSlot >= 0 ? foundSlot : 0;
    this.fighters.forEach((f, idx) => {
      f.mode = idx === this.activeSlot ? 'PLAYER' : 'AI_COMPANION';
    });
    this.activeFighter = this.fighters[this.activeSlot];
    this.onSwitch?.(this.activeFighter, this.fighters);
  }

  resetForIsland(spawnPos, getGroundHeight = () => 1.25) {
    this.syncParty(spawnPos, getGroundHeight, this.fighters.length === 0);
    this.fighters.forEach((f, idx) => {
      const side = idx === 1 ? -1 : idx === 2 ? 1 : 0;
      const offsetX = idx === 0 ? 0 : side * 3.2;
      const offsetZ = idx === 0 ? 0 : 1.4;
      f.pos.set(spawnPos.x + offsetX, getGroundHeight(spawnPos.x + offsetX, spawnPos.z + offsetZ), spawnPos.z + offsetZ);
      f.yaw = Math.PI;
      f.hp = f.maxHp;
      f.alive = true;
      f.skill1Cd = 0;
      f.skill2Cd = 0;
      f.dodgeCd = 0;
      f.object3D.position.copy(f.pos);
      f.object3D.rotation.y = f.yaw;
      f.object3D.visible = true;
    });
    // Start with preferredStarterId if present in active party
    const startIdx = this.fighters.findIndex((f) => f.id === this.preferredStarterId);
    this.activeSlot = startIdx >= 0 ? startIdx : 0;
    this.fighters.forEach((f, idx) => {
      f.mode = idx === this.activeSlot ? 'PLAYER' : 'AI_COMPANION';
    });
    this.activeFighter = this.fighters[this.activeSlot];
    this.onSwitch?.(this.activeFighter, this.fighters);
  }

  switchToSlot(slotIdx, silent = false) {
    if (slotIdx < 0 || slotIdx >= this.fighters.length) return false;
    if (slotIdx === this.activeSlot) return false;
    const next = this.fighters[slotIdx];
    if (!next || !next.alive) {
      if (!silent) this.onToast?.(`${next?.kit?.shortName || 'Fighter'} is KO'd!`, true);
      return false;
    }

    const prev = this.activeFighter;
    if (prev) {
      prev.mode = 'AI_COMPANION';
      this.oopHud?.triggerMethod?.(`Switchable.onTagOut('${prev.kit.shortName}')`);
    }

    this.activeSlot = slotIdx;
    this.activeFighter = next;
    this.activeFighter.mode = 'PLAYER';
    this.preferredStarterId = next.id;
    this.crew.playableId = next.id;

    if (!silent) {
      this.vfx.triggerHitStop(0.04);
      this.vfx.flashTagIn?.(next.kit.flashColor);
      this.vfx.spawnComicPopup(
        next.pos.clone().add(new THREE.Vector3(0, 3.2, 0)),
        'SWITCH!',
        'perfect'
      );
      this.sound.playHakiSlash?.(1.3);
      this.onToast?.(`Switched to ${next.kit.name}!`, false);
    }

    this.oopHud?.triggerMethod?.(`PartySwitchManager -> activeFighter = ${next.kit.name.replace(/\s+/g, '')} [Switchable.onTagIn()]`);
    this.onSwitch?.(this.activeFighter, this.fighters);
    return true;
  }

  cycleNext() {
    if (this.fighters.length <= 1) return false;
    for (let step = 1; step < this.fighters.length; step++) {
      const idx = (this.activeSlot + step) % this.fighters.length;
      if (this.fighters[idx]?.alive) {
        return this.switchToSlot(idx);
      }
    }
    return false;
  }

  /**
   * Handles KO auto-swap to the next living party member before triggering Second Wind.
   */
  handleActiveKo() {
    const cur = this.activeFighter;
    if (!cur) return;
    cur.alive = false;
    cur.hp = 0;

    const nextIdx = this.fighters.findIndex((f, i) => i !== this.activeSlot && f.alive);
    if (nextIdx >= 0) {
      this.onToast?.(`${cur.kit.shortName} KO! Auto-switching!`, true);
      this.switchToSlot(nextIdx);
    } else {
      // All party members down — Second Wind full party revive
      this.fighters.forEach((f) => {
        f.alive = true;
        f.hp = f.maxHp;
      });
      this.onToast?.('Party KO! Second Wind — All fighters revived!', true);
      this.onSwitch?.(this.activeFighter, this.fighters);
    }
  }

  swapMemberFile(crewId, file) {
    if (!file) return;
    this.pendingFiles[crewId] = file;
    const f = this.fighters.find((item) => item.id === crewId);
    if (f?.loader) {
      f.loader.swapFile(file);
    } else {
      this.modelStatuses[crewId] = { loaded: false, animCount: 0, status: 'QUEUED' };
      this.onStatusChange?.(crewId, this.modelStatuses[crewId]);
    }
  }

  rotateMember90(crewId) {
    const f = this.fighters.find((item) => item.id === crewId);
    if (!f?.loader) return null;
    return f.loader.rotate90();
  }

  /**
   * Updates cooldowns, AnimationMixers (single shared dt!), and AI_COMPANION follow/fight behavior.
   */
  updateAll(dt, getGroundHeight = () => 1.25) {
    const active = this.activeFighter;
    if (!active) return;

    for (const f of this.fighters) {
      // Cooldowns tick for ALL 3 fighters continuously (even while on standby AI!)
      if (f.skill1Cd > 0) f.skill1Cd = Math.max(0, f.skill1Cd - dt);
      if (f.skill2Cd > 0) f.skill2Cd = Math.max(0, f.skill2Cd - dt);
      if (f.dodgeCd > 0) f.dodgeCd = Math.max(0, f.dodgeCd - dt);

      if (!f.alive) {
        f.object3D.visible = false;
        continue;
      }
      f.object3D.visible = true;

      if (f.mode === 'AI_COMPANION') {
        const idxOffset = f.slot < this.activeSlot ? f.slot : f.slot - 1;
        const side = idxOffset === 0 ? -1 : 1;
        const flankX = active.pos.x + Math.cos(active.yaw) * (side * 3.2) - Math.sin(active.yaw) * 1.6;
        const flankZ = active.pos.z - Math.sin(active.yaw) * (side * 3.2) - Math.cos(active.yaw) * 1.6;

        const distActive = Math.hypot(active.pos.x - f.pos.x, active.pos.z - f.pos.z);
        if (distActive > 18) {
          f.pos.set(flankX, getGroundHeight(flankX, flankZ), flankZ);
        }

        let nearest = null;
        let bestD = 11.5;
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z);
          if (d < bestD) {
            bestD = d;
            nearest = e;
          }
        }

        f.atkCd = Math.max(0, f.atkCd - dt);
        f.attackTimer = Math.max(0, f.attackTimer - dt);
        let moving = false;

        if (nearest && distActive < 14.5) {
          const dx = nearest.pos.x - f.pos.x;
          const dz = nearest.pos.z - f.pos.z;
          f.yaw = Math.atan2(dx, dz);
          if (bestD > 2.6) {
            const spd = 8.8 * f.kit.speedMult;
            f.pos.x += (dx / bestD) * spd * dt;
            f.pos.z += (dz / bestD) * spd * dt;
            moving = true;
          } else if (f.atkCd <= 0) {
            f.atkCd = 1.35;
            f.attackTimer = 0.3;
            const kDir = new THREE.Vector3(dx, 0, dz).normalize();
            this.enemies.applyDamage(nearest, 15, kDir, 2.5, 6);
          }
        } else {
          const dx = flankX - f.pos.x;
          const dz = flankZ - f.pos.z;
          const df = Math.hypot(dx, dz);
          if (df > 0.7) {
            const spd = Math.min(13.5, df * 3.8 + 4.5);
            f.pos.x += (dx / df) * spd * dt;
            f.pos.z += (dz / df) * spd * dt;
            f.yaw = Math.atan2(dx, dz);
            moving = true;
          } else {
            let diff = active.yaw - f.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            f.yaw += diff * Math.min(1, dt * 6);
          }
        }

        f.pos.y = getGroundHeight(f.pos.x, f.pos.z);
        f.object3D.position.copy(f.pos);
        f.object3D.rotation.y = f.yaw;
        if (f.isLuffy) {
          this.luffy.setAnimationState(f.attackTimer > 0 ? 'attack1' : moving ? 'walk' : 'idle');
        } else if (f.loader) {
          f.loader.setState(f.attackTimer > 0 ? 'attack' : moving ? 'run' : 'idle');
        }
      }

      // Single shared dt passed to EVERY active fighter's AnimationMixer every frame!
      if (f.isLuffy) {
        this.luffy.update(dt);
      } else if (f.loader) {
        f.loader.update(dt);
      }
    }
  }

  _disposeCompanionsOnly() {
    for (const f of this.fighters) {
      if (!f.isLuffy && f.loader) {
        this.group.remove(f.loader.root);
        f.loader.dispose();
      }
    }
    this.fighters = [];
    this._syncKey = '';
  }

  clearForUnload() {
    this._disposeCompanionsOnly();
    this.activeFighter = null;
  }

  dispose() {
    this.clearForUnload();
    this.scene.remove(this.group);
  }
}
