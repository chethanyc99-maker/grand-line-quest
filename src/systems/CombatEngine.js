import * as THREE from 'three';

/**
 * OPBR-Style Action Combat Engine
 * - 3-Hit Normal Attack Combo (J / Fist button / Click)
 * - Skill 1: Gum-Gum Red Hawk (K / Skill 1 button, 3s CD)
 * - Skill 2: Gum-Gum Hawk Gatling (L / Skill 2 button, 3s CD)
 * - Dodge / Dash with i-frames (Shift / Space / Dodge button) & PERFECT DODGE slow-mo!
 * - Lock-On Target Reticle (closest enemy within 16m)
 */
export class CombatEngine {
  constructor({ luffy, vfx, enemySquad, sound, oopHud, onToast }) {
    this.luffy = luffy;
    this.vfx = vfx;
    this.enemies = enemySquad;
    this.sound = sound;
    this.oopHud = oopHud;
    this.onToast = onToast;

    this.hp = 100;
    this.maxHp = 100;
    this.hakiCharge = 95; // Starts at 95% matching OPBR HUD layout!

    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.actionTimer = 0;
    this.activeAction = null; // null | 'attack' | 'skill1_windup' | 'skill1_punch' | 'skill2' | 'dodge'

    this.skill1Cd = 0;
    this.skill2Cd = 0;
    this.dodgeCd = 0;
    this.iFrames = 0;
    this.slowMoTimer = 0;
    this.gatlingHitsLeft = 0;
    this.gatlingTick = 0;
    this.ribbonTick = 0;

    this.dodgeDir = new THREE.Vector3();
    this.lockedEnemy = null;
    this.koCount = 0;
    this.party = null; // Wired to PartyController for Live OPBR Tag-Team Switching!
    this.onPlayerKo = null;
    this.activeSkillSpec = null;
    this.extraTelegraphCheck = null; // Hook for Marineford cannon/magma danger rings!
    this.onSkillHitEnemy = null; // Hook for Conqueror's Clash during Akainu wind-up!
    this.onEnemyKo = null; // Hook for bountyScore / totalKOs SaveManager persistence!

    // Cooldown HUD refs
    this.elS1Overlay = document.getElementById('cd-overlay-s1');
    this.elS1Text = document.getElementById('cd-text-s1');
    this.elS2Overlay = document.getElementById('cd-overlay-s2');
    this.elS2Text = document.getElementById('cd-text-s2');
    this.elHpFill = document.getElementById('hud-hp-fill');
    this.elHakiFill = document.getElementById('hud-haki-fill');
    this.elHakiPct = document.getElementById('hud-haki-pct');
  }

  resetStats() {
    this.hp = this.maxHp;
    this.hakiCharge = 95;
    this.skill1Cd = 0;
    this.skill2Cd = 0;
    this.dodgeCd = 0;
    this.iFrames = 0;
    this.slowMoTimer = 0;
    this.activeAction = null;
    this.luffy.setRightArmHaki(false);
    this._syncBars();
  }

  triggerSlowMo(duration = 1.1) {
    this.slowMoTimer = Math.max(this.slowMoTimer, duration);
  }

  getTimeScale() {
    return this.slowMoTimer > 0 ? 0.35 : 1.0;
  }

  _getActiveFighter() {
    return this.party?.activeFighter || null;
  }

  _getHp() {
    const f = this._getActiveFighter();
    return f ? f.hp : this.hp;
  }

  _getMaxHp() {
    const f = this._getActiveFighter();
    return f ? f.maxHp : this.maxHp;
  }

  _setHp(val) {
    const f = this._getActiveFighter();
    if (f) {
      f.hp = Math.max(0, Math.min(f.maxHp, val));
      this.hp = f.hp;
      this.maxHp = f.maxHp;
    } else {
      this.hp = Math.max(0, Math.min(this.maxHp, val));
    }
  }

  _getHaki() {
    const f = this._getActiveFighter();
    return f ? f.hakiCharge : this.hakiCharge;
  }

  _setHaki(val) {
    const clamped = Math.max(0, Math.min(100, val));
    const f = this._getActiveFighter();
    if (f) f.hakiCharge = clamped;
    this.hakiCharge = clamped;
  }

  _setActiveAnim(stateName) {
    const f = this._getActiveFighter();
    if (!f || f.isLuffy) {
      this.luffy.setAnimationState(stateName);
    } else if (f.loader) {
      const mapped =
        stateName.startsWith('skill') ? 'skill'
        : stateName.startsWith('attack') ? 'attack'
        : stateName === 'dodge' ? 'run'
        : stateName === 'sprint' || stateName === 'walk' ? 'run'
        : 'idle';
      f.loader.setState(mapped);
    }
  }

  applyPlayerDelta(amount, kind) {
    if (kind === 'heal') {
      this._setHp(this._getHp() + Math.abs(amount));
      this._syncBars();
      return;
    }
    if (this.iFrames > 0) return;
    const nextHp = this._getHp() - Math.abs(amount);
    this._setHp(nextHp);
    this.vfx.triggerScreenShake(0.35, 0.16);
    this.sound.playAlertError();
    if (nextHp <= 0) {
      if (this.party) {
        this.party.handleActiveKo();
      } else {
        this._setHp(this._getMaxHp());
        this.onToast?.('KO! Second Wind — HP restored to 100%!', true);
      }
    }
    this._syncBars();
  }

  _faceTargetOrYaw(playerPos, currentYaw) {
    if (this.lockedEnemy && this.lockedEnemy.alive) {
      const dx = this.lockedEnemy.pos.x - playerPos.x;
      const dz = this.lockedEnemy.pos.z - playerPos.z;
      return Math.atan2(dx, dz);
    }
    return currentYaw;
  }

  triggerNormalAttack(playerPos, playerYaw) {
    if (this.activeAction && this.activeAction !== 'attack') return playerYaw;
    if (this.activeAction === 'attack' && this.actionTimer > 0.12) return playerYaw;

    this.comboStep = (this.comboStep % 3) + 1;
    this.comboResetTimer = 0.85;
    this.activeAction = 'attack';
    this.actionTimer = this.comboStep === 3 ? 0.34 : 0.24;

    const f = this._getActiveFighter();
    const kit = f?.kit;
    const yaw = this._faceTargetOrYaw(playerPos, playerYaw);
    // Step-in lunge
    playerPos.x += Math.sin(yaw) * 0.85;
    playerPos.z += Math.cos(yaw) * 0.85;

    this._setActiveAnim(`attack${this.comboStep}`);
    this.vfx.spawnSlashArc(playerPos, yaw, this.comboStep, kit?.meleeColor ?? null);
    this.sound.playPunch?.(this.comboStep);
    this.oopHud?.triggerMethod?.(`Attackable.attackCombo(${this.comboStep})`);

    // Hit detection cone scaled by active fighter reach & combo damage
    const reach = kit?.meleeRange ?? 4.4;
    const dmg = kit?.comboDmg ? kit.comboDmg[this.comboStep - 1] : this.comboStep === 3 ? 34 : 20;
    let landed = false;
    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - playerPos.x;
      const dz = e.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= reach) {
        const dot = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(0.01, dist);
        if (dot > 0.18 || dist < 1.8) {
          const knockDir = new THREE.Vector3(dx, 0, dz).normalize();
          const defeated = this.enemies.applyDamage(
            e,
            dmg,
            knockDir,
            this.comboStep === 3 ? 8.5 : 3.2,
            this.comboStep === 3 ? 16 : 7.5
          );
          if (defeated) {
            this.koCount++;
            this.onEnemyKo?.(e);
          }
          this.vfx.spawnComicPopup(
            e.pos.clone().add(new THREE.Vector3(0, 2.3, 0)),
            `${dmg}`,
            'dmg'
          );
          landed = true;
        }
      }
    }

    if (landed) {
      this.vfx.triggerHitStop(0.055);
      this._setHaki(this._getHaki() + 6);
      this._syncBars();
    }
    return yaw;
  }

  _dealAoE(center, radius, dmg, fallbackYaw, knock = 18, upward = 8, stunSec = 0) {
    const fwd = new THREE.Vector3(Math.sin(fallbackYaw), 0, Math.cos(fallbackYaw));
    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.pos.x - center.x, e.pos.z - center.z);
      if (dist <= radius) {
        const knockDir = new THREE.Vector3(e.pos.x - center.x, 0, e.pos.z - center.z);
        if (knockDir.lengthSq() < 0.001) knockDir.copy(fwd);
        knockDir.normalize();
        this.onSkillHitEnemy?.(e, 1);
        const defeated = this.enemies.applyDamage(e, dmg, knockDir, upward, knock);
        if (stunSec > 0) e.stunTimer = Math.max(e.stunTimer || 0, stunSec);
        if (defeated) {
          this.koCount++;
          this.onEnemyKo?.(e);
        }
        this.vfx.spawnComicPopup(e.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), `${dmg}!`, 'dmg-big');
      }
    }
  }

  triggerRedHawkSkill1(playerPos, playerYaw) {
    const f = this._getActiveFighter();
    const spec = f?.kit?.skill1;
    const cd = f ? f.skill1Cd : this.skill1Cd;
    if (cd > 0) {
      this.sound.playAlertError();
      this.oopHud?.logException?.(
        'SkillCooldownException',
        `${spec?.name || 'Skill 1'} is recharging (${cd.toFixed(1)}s remaining)`,
        'HakiNotReadyException',
        'Wait for Skill 1 radial cooldown to complete'
      );
      this.onToast?.(`${spec?.shortLabel || 'Skill 1'} recharging (${Math.ceil(cd)}s)!`, true);
      return playerYaw;
    }

    const maxCd = spec?.cooldown ?? 3.0;
    if (f) f.skill1Cd = maxCd;
    else this.skill1Cd = maxCd;
    const yaw = this._faceTargetOrYaw(playerPos, playerYaw);

    // Non-Luffy signature Skill 1 kits!
    if (spec && spec.kind !== 'redHawk') {
      this._executeFighterSkill(spec, f, playerPos, yaw);
      return yaw;
    }

    this.activeAction = 'skill1_windup';
    this.actionTimer = 0.24;
    this.ribbonTick = 0;

    this.luffy.setRightArmHaki(true);
    this._setActiveAnim('skill1_windup');
    this.sound.playHakiSlash(1.1);
    this.oopHud?.triggerMethod?.('HakiUser.useRedHawk()');
    return yaw;
  }

  _executeFighterSkill(spec, fighter, playerPos, yaw) {
    this.activeAction = 'attack';
    this.actionTimer = 0.34;
    this._setActiveAnim('skill1_punch');
    const colorHex = new THREE.Color(spec.color || '#ffd166').getHex();
    const targetPos = this.lockedEnemy?.alive ? this.lockedEnemy.pos.clone() : playerPos.clone().add(new THREE.Vector3(Math.sin(yaw) * 3.0, 0, Math.cos(yaw) * 3.0));

    this.vfx.spawnComicPopup(playerPos.clone().add(new THREE.Vector3(0, 3.2, 0)), spec.callout || spec.shortLabel, spec.kind === 'healRing' ? 'perfect' : 'doom');
    this.oopHud?.triggerMethod?.(`PartySwitchManager.activeFighter.useSkill('${spec.name}')`);

    if (spec.kind === 'oniGiri') {
      // Zoro: High-speed forward dash + twin X-shaped emerald slashes!
      playerPos.x += Math.sin(yaw) * 4.2;
      playerPos.z += Math.cos(yaw) * 4.2;
      this.vfx.spawnXSlash(playerPos, yaw, colorHex);
      this.vfx.triggerScreenShake(0.45, 0.2);
      this.sound.playHakiSlash(1.25);
      this._dealAoE(playerPos, spec.range || 8.6, spec.dmg || 86, yaw, 22, 9, 0.5);
    } else if (spec.kind === 'phoenixWave') {
      // Zoro 1080 Pound Phoenix / Franky Radical Beam / Usopp Fire Bird / Jinbe Shark Wave
      this.sound.playHakiSlash(0.95);
      this.vfx.triggerScreenShake(0.38, 0.18);
      this.vfx.spawnCrescentProjectile(playerPos, yaw, colorHex, (projPos, hitIds) => {
        for (const e of this.enemies.enemies) {
          if (!e.alive || hitIds.has(e.id)) continue;
          if (Math.hypot(e.pos.x - projPos.x, e.pos.z - projPos.z) < 4.4) {
            hitIds.add(e.id);
            const kDir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
            this.onSkillHitEnemy?.(e, 2);
            const defeated = this.enemies.applyDamage(e, spec.dmg || 78, kDir, 7, 17);
            if (defeated) {
              this.koCount++;
              this.onEnemyKo?.(e);
            }
            this.vfx.spawnComicPopup(e.pos.clone().add(new THREE.Vector3(0, 2.3, 0)), `${spec.dmg || 78}!`, 'dmg-big');
          }
        }
      });
    } else if (spec.kind === 'concasse') {
      // Sanji: Short leap + fiery slam shockwave
      playerPos.x += Math.sin(yaw) * 3.2;
      playerPos.z += Math.cos(yaw) * 3.2;
      this.vfx.spawnElementalRing(playerPos, colorHex, 6.2, 0.52);
      this.vfx.triggerScreenShake(0.42, 0.18);
      this.sound.playRedHawkBlast?.();
      this._dealAoE(playerPos, spec.range || 8.0, spec.dmg || 78, yaw, 20, 9.5, 0.4);
    } else if (spec.kind === 'ifritBurst') {
      // Sanji: Blue-white fire kick multi-hit rush!
      this.activeAction = 'skill2';
      this.actionTimer = 0.56;
      this.gatlingHitsLeft = spec.hits || 5;
      this.gatlingTick = 0;
      this.activeSkillSpec = spec;
      this.sound.playHakiSlash(1.45);
      this.vfx.spawnElementalRing(playerPos, colorHex, 5.4, 0.55);
      playerPos.x += Math.sin(yaw) * 3.5;
      playerPos.z += Math.cos(yaw) * 3.5;
    } else if (spec.kind === 'healRing') {
      // Chopper: Glowing green healing circle restoring 35% HP across entire party!
      this.sound.playGoldenBell(2);
      if (this.party) {
        this.party.fighters.forEach((pf) => {
          if (pf.alive) pf.hp = Math.min(pf.maxHp, pf.hp + Math.round(pf.maxHp * 0.35));
        });
      } else {
        this._setHp(this._getHp() + Math.round(this._getMaxHp() * 0.35));
      }
      this.vfx.spawnElementalRing(playerPos, 0x4ade80, 5.2, 0.85);
      this.onToast?.('Party healed +35% HP!', false);
    } else if (spec.kind === 'thunderStun' || spec.kind === 'freezeStun' || spec.kind === 'rootStun') {
      if (spec.kind === 'thunderStun') {
        this.sound.playThunderCrack?.();
        this.vfx.spawnSkyBolt(targetPos, colorHex);
      } else {
        this.sound.playGoldenBell(3);
      }
      this.vfx.spawnElementalRing(targetPos, colorHex, 7.2, 0.68);
      this._dealAoE(targetPos, spec.range || 9.8, spec.dmg || 68, yaw, 6, 4, 2.5);
    } else {
      this.sound.playPunch?.(3);
      this.vfx.spawnElementalRing(playerPos, colorHex, 5.5, 0.5);
      this._dealAoE(playerPos, spec.range || 7.6, spec.dmg || 60, yaw, 16, 7.5, 0.5);
    }
    this._syncBars();
  }

  _executeRedHawkPunch(playerPos, yaw) {
    this.activeAction = 'skill1_punch';
    this.actionTimer = 0.36;
    this.luffy.setAnimationState('skill1_punch');

    // Lunge forward into impact point
    const lunge = 2.4;
    playerPos.x += Math.sin(yaw) * lunge;
    playerPos.z += Math.cos(yaw) * lunge;

    const impactPos = new THREE.Vector3(
      playerPos.x + Math.sin(yaw) * 2.1,
      playerPos.y,
      playerPos.z + Math.cos(yaw) * 2.1
    );

    this.vfx.spawnRedHawkImpact(impactPos);
    this.sound.playRedHawkBlast?.();

    const bonusMult = 1 + (this.hakiCharge / 100) * 0.35;
    const dmg = Math.round(72 * bonusMult);
    this.hakiCharge = Math.max(20, this.hakiCharge - 18);

    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.pos.x - impactPos.x, e.pos.z - impactPos.z);
      if (dist <= 8.2) {
        const knockDir = new THREE.Vector3(e.pos.x - impactPos.x, 0, e.pos.z - impactPos.z).normalize();
        this.onSkillHitEnemy?.(e, 1);
        const defeated = this.enemies.applyDamage(e, dmg, knockDir, 11.5, 22);
        if (defeated) {
          this.koCount++;
          this.onEnemyKo?.(e);
        }
        this.vfx.spawnComicPopup(
          e.pos.clone().add(new THREE.Vector3(0, 2.2, 0)),
          `${dmg}!`,
          'dmg-big'
        );
      }
    }
    this._syncBars();
  }

  triggerGatlingSkill2(playerPos, playerYaw) {
    const f = this._getActiveFighter();
    const spec = f?.kit?.skill2;
    const cd = f ? f.skill2Cd : this.skill2Cd;
    if (cd > 0) {
      this.sound.playAlertError();
      this.oopHud?.logException?.(
        'SkillCooldownException',
        `${spec?.name || 'Skill 2'} is recharging (${cd.toFixed(1)}s remaining)`,
        'HakiNotReadyException',
        'Wait for Skill 2 radial cooldown to complete'
      );
      this.onToast?.(`${spec?.shortLabel || 'Skill 2'} recharging (${Math.ceil(cd)}s)!`, true);
      return playerYaw;
    }

    const maxCd = spec?.cooldown ?? 3.0;
    if (f) f.skill2Cd = maxCd;
    else this.skill2Cd = maxCd;
    const yaw = this._faceTargetOrYaw(playerPos, playerYaw);

    if (spec && spec.kind !== 'gatling') {
      this._executeFighterSkill(spec, f, playerPos, yaw);
      return yaw;
    }

    this.activeAction = 'skill2';
    this.actionTimer = 0.68;
    this.gatlingHitsLeft = 6;
    this.gatlingTick = 0;
    this.activeSkillSpec = spec || null;

    this.luffy.setRightArmHaki(true);
    this._setActiveAnim('skill2_gatling');
    this.sound.playHakiSlash(1.4);
    this.oopHud?.triggerMethod?.('HakiUser.useHawkGatling()');
    return yaw;
  }

  triggerDodge(playerPos, moveVec, fallbackYaw) {
    if (this.dodgeCd > 0) return fallbackYaw;
    this.dodgeCd = 0.85;
    this.iFrames = 0.4;
    this.activeAction = 'dodge';
    this.actionTimer = 0.28;

    if (moveVec.lengthSq() > 0.01) {
      this.dodgeDir.copy(moveVec).normalize();
    } else {
      this.dodgeDir.set(Math.sin(fallbackYaw), 0, Math.cos(fallbackYaw));
    }

    this._setActiveAnim('dodge');
    this.sound.playJump(false);

    // Check PERFECT DODGE against nearby telegraphing enemy OR Marineford artillery/boss ring!
    if (
      this.enemies.isAnyEnemyTelegraphingNear(playerPos, 6.2) ||
      this.extraTelegraphCheck?.(playerPos)
    ) {
      this.slowMoTimer = 0.65;
      this.hakiCharge = Math.min(100, this.hakiCharge + 25);
      this.vfx.flashPerfectDodge();
      this.vfx.spawnComicPopup(
        playerPos.clone().add(new THREE.Vector3(0, 2.7, 0)),
        'PERFECT DODGE!',
        'perfect'
      );
      this.sound.playGoldenBell(3);
      this.oopHud?.triggerMethod?.('HakiUser.onPerfectDodge()');
      this._syncBars();
    }
    return Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
  }

  _syncBars() {
    const hp = this._getHp();
    const maxHp = Math.max(1, this._getMaxHp());
    const haki = this._getHaki();
    if (this.elHpFill) this.elHpFill.style.width = `${Math.round((hp / maxHp) * 100)}%`;
    if (this.elHakiFill) this.elHakiFill.style.width = `${Math.round(haki)}%`;
    if (this.elHakiPct) this.elHakiPct.textContent = `${Math.round(haki)}%`;
  }

  _syncCooldownOverlay(elOverlay, elText, cd, maxCd = 3.0) {
    if (!elOverlay || !elText) return;
    if (cd > 0) {
      const pct = Math.min(100, (cd / maxCd) * 100);
      elOverlay.classList.remove('hidden');
      elOverlay.style.background = `conic-gradient(rgba(8,12,24,0.82) ${pct}%, transparent ${pct}%)`;
      elText.textContent = `${Math.ceil(cd)}s`;
    } else {
      elOverlay.classList.add('hidden');
      elText.textContent = '';
    }
  }

  update(dt, playerPos, playerYaw) {
    if (this.skill1Cd > 0) this.skill1Cd = Math.max(0, this.skill1Cd - dt);
    if (this.skill2Cd > 0) this.skill2Cd = Math.max(0, this.skill2Cd - dt);
    if (this.dodgeCd > 0) this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    if (this.iFrames > 0) this.iFrames = Math.max(0, this.iFrames - dt);
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    // Auto Lock-On closest enemy within 16m
    this.lockedEnemy = this.enemies.getClosestAlive(playerPos, 16);
    this.vfx.updateReticle(this.lockedEnemy ? this.lockedEnemy.pos : null);

    // Update active combat action
    if (this.activeAction) {
      this.actionTimer -= dt;

      if (this.activeAction === 'skill1_windup') {
        this.ribbonTick += dt;
        if (this.ribbonTick >= 0.045) {
          this.ribbonTick = 0;
          this.vfx.spawnFireRibbon(this.luffy.getRightFistWorldPosition());
        }
        if (this.actionTimer <= 0) {
          this._executeRedHawkPunch(playerPos, playerYaw);
        }
      } else if (this.activeAction === 'skill2') {
        this.gatlingTick += dt;
        if (this.gatlingTick >= 0.1 && this.gatlingHitsLeft > 0) {
          this.gatlingTick = 0;
          this.gatlingHitsLeft--;
          this.vfx.spawnGatlingBurst(playerPos, playerYaw);
          if (this.activeSkillSpec?.kind === 'ifritBurst') {
            this.vfx.spawnElementalRing(playerPos, 0x38bdf8, 4.8, 0.25);
          }
          this.sound.playPunch?.(1 + (this.gatlingHitsLeft % 2));
          const hitDmg = this.activeSkillSpec?.dmg || 14;
          const hitRange = this.activeSkillSpec?.range || 6.2;
          for (const e of this.enemies.enemies) {
            if (!e.alive) continue;
            const dx = e.pos.x - playerPos.x;
            const dz = e.pos.z - playerPos.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= hitRange) {
              const dot = (dx * Math.sin(playerYaw) + dz * Math.cos(playerYaw)) / Math.max(0.01, dist);
              if (dot > 0.05 || dist < 2.5) {
                const knockDir = new THREE.Vector3(dx, 0, dz).normalize();
                const isLast = this.gatlingHitsLeft === 0;
                this.onSkillHitEnemy?.(e, 2);
                const defeated = this.enemies.applyDamage(e, hitDmg, knockDir, isLast ? 8 : 2, isLast ? 18 : 6);
                if (defeated) {
            this.koCount++;
            this.onEnemyKo?.(e);
          }
              }
            }
          }
          this.vfx.triggerScreenShake(0.22, 0.08);
        }
        if (this.actionTimer <= 0) {
          this.activeAction = null;
          this.luffy.setRightArmHaki(false);
        }
      } else if (this.activeAction === 'dodge') {
        playerPos.addScaledVector(this.dodgeDir, 22 * dt);
        if (this.actionTimer <= 0) {
          this.activeAction = null;
        }
      } else if (this.activeAction === 'skill1_punch' || this.activeAction === 'attack') {
        if (this.actionTimer <= 0) {
          this.activeAction = null;
          this.luffy.setRightArmHaki(false);
        }
      }
    }

    const activeF = this._getActiveFighter();
    const s1Cd = activeF ? activeF.skill1Cd : this.skill1Cd;
    const s2Cd = activeF ? activeF.skill2Cd : this.skill2Cd;
    const s1Max = activeF?.kit?.skill1?.cooldown ?? 3.0;
    const s2Max = activeF?.kit?.skill2?.cooldown ?? 3.0;
    this._syncCooldownOverlay(this.elS1Overlay, this.elS1Text, s1Cd, s1Max);
    this._syncCooldownOverlay(this.elS2Overlay, this.elS2Text, s2Cd, s2Max);
    this._syncBars();
  }
}
