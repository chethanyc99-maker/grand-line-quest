import * as THREE from 'three';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';

/**
 * Cel-Shaded Enemy AI Squad (Marine / Pirate Defenders)
 * - Patrols around Treasure Flags A, B, C
 * - Telegraphs sword slashes with bright red flash before striking (enables Perfect Dodge!)
 * - Takes knockback / upward launch / ragdoll tumble impulses
 * - Drops glowing HP orbs on defeat & respawns while flag remains uncaptured
 */
export class EnemySquad {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.enemies = [];
    this.hpOrbs = [];

    this.skinMat = createToonMaterial({ color: 0xf1c29b });
    this.coatMat = createToonMaterial({ color: 0xf8fafc });
    this.pirateCoatMat = createToonMaterial({ color: 0x3b1d5e });
    this.heavyCoatMat = createToonMaterial({ color: 0x1e3a5f });
    this.captainCoatMat = createToonMaterial({ color: 0x991b1b });
    this.admiralCoatMat = createToonMaterial({ color: 0xdc2626 });
    this.admiralSuitMat = createToonMaterial({ color: 0x450a0a });
    this.aokijiCoatMat = createToonMaterial({ color: 0x1e40af });
    this.kizaruCoatMat = createToonMaterial({ color: 0xeab308 });
    this.pacifistaMat = createToonMaterial({ color: 0x334155 });
    this.laserGlowMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    this.iceGlowMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    this.magmaMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
    this.capMat = createToonMaterial({ color: 0x1d4ed8 });
    this.redCapMat = createToonMaterial({ color: 0xb91c1c });
    this.goldMat = createToonMaterial({ color: 0xfacc15 });
    this.swordMat = createToonMaterial({ color: 0xdbeafe });
    this.darkMat = createToonMaterial({ color: 0x1e293b });
    this.flashMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });

    // Shared reusable geometries (keeps 4GB mobile memory low!)
    this.bodyGeo = new THREE.CylinderGeometry(0.36, 0.44, 1.32, 10);
    this.headGeo = new THREE.SphereGeometry(0.28, 10, 10);
    this.capGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.17, 10);
    this.swordGeo = new THREE.BoxGeometry(0.09, 1.35, 0.16);
    this.bazookaGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.35, 8);
    this.axeHeadGeo = new THREE.BoxGeometry(0.12, 0.62, 0.56);
    this.ringGeo = new THREE.RingGeometry(0.75, 1.35, 18);
    this.hpBgGeo = new THREE.PlaneGeometry(1.5, 0.18);
    this.hpFillGeo = new THREE.PlaneGeometry(1.4, 0.11);
    this.hpBgMat = new THREE.MeshBasicMaterial({ color: 0x111118, side: THREE.DoubleSide });
    this.hpFillMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide });
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xff1e38,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });
    this.orbGeo = new THREE.SphereGeometry(0.38, 10, 10);
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

    this.respawnEnabled = true;
    this.onBazookaFire = null;
    this.onEnemyDefeated = null;
    this.onEnemyDamaged = null;
    this.getAllyTargets = null;
    this.onClashHit = null;
    this.onBossTelegraph = null;
  }

  clear() {
    for (const e of this.enemies) {
      this.parentGroup.remove(e.group);
    }
    for (const o of this.hpOrbs) {
      this.parentGroup.remove(o.mesh);
    }
    this.enemies = [];
    this.hpOrbs = [];
    this.respawnEnabled = true;
    this.onBazookaFire = null;
    this.onEnemyDefeated = null;
    this.onEnemyDamaged = null;
    this.getAllyTargets = null;
    this.onClashHit = null;
    this.onBossTelegraph = null;
  }

  spawnForFlags(flags, isPirateTheme = false, hpScale = 1.0) {
    this.clear();
    flags.forEach((flag, idx) => {
      const count = idx === 1 ? 2 : 1; // Extra defender at center flag B
      for (let k = 0; k < count; k++) {
        const ang = k * Math.PI + idx * 0.8;
        const homePos = flag.pos.clone().add(new THREE.Vector3(Math.cos(ang) * 4.5, 0, Math.sin(ang) * 4.5));
        this._createEnemy(homePos, flag.id, isPirateTheme || k % 2 === 1, Math.round(100 * hpScale), 'soldier');
      }
    });
  }

  /**
   * Spawns a Marineford battle archetype ('soldier' | 'bazooka' | 'heavy' | 'captain' | 'pacifista' | 'aokiji' | 'kizaru' | 'admiral')
   */
  spawnMarinefordEnemy({ homePos, flagId = 'A', archetype = 'soldier', maxHp = 120, scale = 1.0 }) {
    return this._createEnemy(homePos, flagId, false, maxHp, archetype, scale);
  }

  _createEnemy(homePos, flagId, isPirate, maxHp, archetype = 'soldier', scale = 1.0) {
    const group = new THREE.Group();
    group.position.copy(homePos);

    const isAdmiral = archetype === 'admiral';
    const isAokiji = archetype === 'aokiji';
    const isKizaru = archetype === 'kizaru';
    const isAnyAdmiral = isAdmiral || isAokiji || isKizaru;
    const isPacifista = archetype === 'pacifista';
    const isCaptain = archetype === 'captain';
    const isHeavy = archetype === 'heavy';
    const isBazooka = archetype === 'bazooka';

    const bodyScale = isAdmiral ? 1.76 : isAokiji || isKizaru ? 1.56 : isPacifista ? 1.48 : isCaptain ? 1.32 : isHeavy ? 1.15 : scale;
    const bodyPivot = new THREE.Group();
    bodyPivot.scale.setScalar(bodyScale);
    group.add(bodyPivot);

    const origCoat = isAdmiral
      ? this.admiralSuitMat
      : isAokiji
      ? this.aokijiCoatMat
      : isKizaru
      ? this.kizaruCoatMat
      : isPacifista
      ? this.pacifistaMat
      : isCaptain
      ? this.captainCoatMat
      : isHeavy
      ? this.heavyCoatMat
      : isPirate
      ? this.pirateCoatMat
      : this.coatMat;

    const body = new THREE.Mesh(this.bodyGeo, origCoat);
    body.position.y = 0.86;
    body.castShadow = true;
    addAnimeOutline(body, 0.025);

    const head = new THREE.Mesh(this.headGeo, this.skinMat);
    head.position.y = 1.72;
    addAnimeOutline(head, 0.022);

    const cap = new THREE.Mesh(
      this.capGeo,
      isAdmiral ? this.admiralCoatMat : isCaptain ? this.goldMat : isPirate ? this.redCapMat : this.capMat
    );
    cap.position.y = 1.98;
    addAnimeOutline(cap, 0.02);

    // Distinct silhouette attachments per archetype
    const swordPivot = new THREE.Group();
    swordPivot.position.set(0.45, 1.2, 0.1);
    let magmaFist = null;

    if (isBazooka) {
      const tube = new THREE.Mesh(this.bazookaGeo, this.darkMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0.05, 0.35, 0.28);
      swordPivot.add(tube);
    } else if (isCaptain) {
      const shaft = new THREE.Mesh(this.swordGeo, this.darkMat);
      shaft.position.set(0, 0.45, 0.25);
      shaft.rotation.x = 0.45;
      const axeBlade = new THREE.Mesh(this.axeHeadGeo, this.swordMat);
      axeBlade.position.set(0, 0.98, 0.55);
      swordPivot.add(shaft, axeBlade);
      // Armored gold shoulder pauldrons
      [-0.48, 0.48].forEach((sx) => {
        const p = new THREE.Mesh(this.headGeo, this.goldMat);
        p.scale.set(0.85, 0.7, 0.95);
        p.position.set(sx, 1.42, 0);
        bodyPivot.add(p);
      });
    } else if (isPacifista) {
      // Glowing golden chest laser core
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), this.laserGlowMat);
      core.position.set(0, 1.05, 0.36);
      bodyPivot.add(core);
    } else if (isAokiji || isKizaru) {
      // Admiral flowing cape + elemental aura orb on right hand
      const cape = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.4, 0.2), this.coatMat);
      cape.position.set(0, 1.0, -0.44);
      cape.rotation.x = 0.16;
      bodyPivot.add(cape);
      const aura = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 8),
        isAokiji ? this.iceGlowMat : this.laserGlowMat
      );
      aura.position.set(0.05, 0.1, 0.5);
      swordPivot.add(aura);
    } else if (isAdmiral) {
      // Towering crimson Admiral justice coat & flowing cape silhouette
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 1.45, 0.22),
        this.admiralCoatMat
      );
      cape.position.set(0, 1.0, -0.44);
      cape.rotation.x = 0.16;
      addAnimeOutline(cape, 0.02);
      bodyPivot.add(cape);
      [-0.54, 0.54].forEach((sx) => {
        const epaulette = new THREE.Mesh(this.capGeo, this.goldMat);
        epaulette.scale.set(0.7, 0.7, 0.7);
        epaulette.position.set(sx, 1.54, 0);
        bodyPivot.add(epaulette);
      });
      // Glowing Magma Right Fist!
      magmaFist = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        this.magmaMat.clone()
      );
      magmaFist.position.set(0.05, 0.1, 0.55);
      swordPivot.add(magmaFist);
    } else {
      const sword = new THREE.Mesh(this.swordGeo, this.swordMat);
      sword.position.set(0, 0.45, 0.25);
      sword.rotation.x = 0.5;
      swordPivot.add(sword);
    }

    // Telegraph red alert ring (larger for Captain axe slam & Admiral)
    const telegraphRing = new THREE.Mesh(this.ringGeo, this.telegraphMat);
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.16;
    telegraphRing.scale.setScalar(isAdmiral ? 2.4 : isCaptain ? 1.85 : 1.0);
    telegraphRing.visible = false;

    // Floating HP bar (hidden for Admiral because Admiral uses dedicated Top-Center Boss Bar!)
    const hpBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBg.position.y = 2.55 * bodyScale;
    const hpFill = new THREE.Mesh(this.hpFillGeo, this.hpFillMat);
    hpFill.position.set(0, 2.55 * bodyScale, 0.01);
    if (isAdmiral) {
      hpBg.visible = false;
      hpFill.visible = false;
    }

    bodyPivot.add(body, head, cap, swordPivot);
    group.add(telegraphRing, hpBg, hpFill);
    this.parentGroup.add(group);

    const enemy = {
      id: `${flagId}_${archetype}_${this.enemies.length}`,
      flagId,
      archetype,
      isBoss: isAdmiral,
      managedByBattle: isAnyAdmiral || isPacifista,
      group,
      bodyPivot,
      swordPivot,
      bodyMesh: body,
      magmaFist,
      origCoat,
      telegraphRing,
      hpBg,
      hpFill,
      homePos: homePos.clone(),
      pos: homePos.clone(),
      vel: new THREE.Vector3(),
      yaw: 0,
      hp: maxHp,
      maxHp,
      alive: true,
      respawnTimer: 0,
      tumbleTimer: 0,
      aiState: 'patrol', // patrol | chase | telegraph | recover
      stateTimer: 0,
      attackCooldown: isBazooka ? 2.4 : isCaptain ? 1.6 : 1.1,
      patrolPhase: Math.random() * Math.PI * 2,
      damage: isAdmiral ? 22 : isCaptain ? 20 : isHeavy ? 16 : isBazooka ? 15 : 12,
      moveSpeed: isCaptain ? 3.8 : isHeavy ? 3.5 : isBazooka ? 3.1 : 4.5,
      attackRange: isBazooka ? 15.0 : isCaptain ? 3.4 : 2.6,
      hitRange: isCaptain ? 4.8 : 3.6,
      hitFlashTimer: 0
    };
    this.enemies.push(enemy);
    return enemy;
  }

  applyDamage(enemy, dmg, knockDir, upward = 6.5, knockForce = 14) {
    if (!enemy.alive) return false;
    enemy.hp = Math.max(0, enemy.hp - dmg);
    const ratio = enemy.hp / enemy.maxHp;
    enemy.hpFill.scale.x = Math.max(0.01, ratio);
    enemy.hpFill.position.x = -(1 - ratio) * 0.7;

    // Boss has poise — takes reduced knockback and doesn't ragdoll flip
    const knockMult = enemy.isBoss ? 0.14 : enemy.archetype === 'captain' ? 0.42 : 1.0;
    enemy.vel.set(knockDir.x * knockForce * knockMult, upward * knockMult, knockDir.z * knockForce * knockMult);
    if (!enemy.isBoss && enemy.archetype !== 'captain') {
      enemy.tumbleTimer = 0.55;
      enemy.aiState = 'recover';
      enemy.stateTimer = 0.55;
      enemy.telegraphRing.visible = false;
    }

    enemy.bodyMesh.material = this.flashMat;
    enemy.hitFlashTimer = 0.09;
    this.onEnemyDamaged?.(enemy, dmg);

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.respawnTimer = 14.0;
      enemy.group.visible = false;
      enemy.telegraphRing.visible = false;
      this._spawnHpOrb(enemy.pos.clone().add(new THREE.Vector3(0, 0.8, 0)));
      this.onEnemyDefeated?.(enemy);
      return true; // defeated!
    }
    return false;
  }

  _spawnHpOrb(pos) {
    const orb = new THREE.Mesh(this.orbGeo, this.orbMat);
    orb.position.copy(pos);
    addAnimeOutline(orb, 0.03);
    this.parentGroup.add(orb);
    this.hpOrbs.push({ mesh: orb, pos: pos.clone(), life: 16 });
  }

  getClosestAlive(origin, maxRange = 16) {
    let best = null;
    let bestD = maxRange;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(origin);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  isAnyEnemyTelegraphingNear(origin, range = 5.5) {
    return this.enemies.some(
      (e) => e.alive && e.aiState === 'telegraph' && e.pos.distanceTo(origin) < range
    );
  }

  update(dt, time, playerPos, camera, flags, getGroundHeight, onHitPlayer) {
    const flagMap = new Map(flags.map((f) => [f.id, f]));

    // 1. Update HP Orbs
    for (let i = this.hpOrbs.length - 1; i >= 0; i--) {
      const orb = this.hpOrbs[i];
      orb.life -= dt;
      orb.mesh.position.y = orb.pos.y + Math.sin(time * 4 + i) * 0.25;
      orb.mesh.rotation.y += dt * 3;
      const dist = orb.mesh.position.distanceTo(playerPos);
      if (dist < 2.2) {
        this.parentGroup.remove(orb.mesh);
        this.hpOrbs.splice(i, 1);
        onHitPlayer?.(-22, 'heal');
        continue;
      }
      if (orb.life <= 0) {
        this.parentGroup.remove(orb.mesh);
        this.hpOrbs.splice(i, 1);
      }
    }

    // 2. Update Enemies
    for (const e of this.enemies) {
      // Flash reset timer (avoids setTimeout leaks on rapid unload)
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0 && e.alive) {
          e.bodyMesh.material = e.origCoat;
        }
      }

      if (!e.alive) {
        if (!this.respawnEnabled) continue;
        const flag = flagMap.get(e.flagId);
        if (flag && !flag.captured) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) {
            e.alive = true;
            e.hp = e.maxHp;
            e.hpFill.scale.x = 1;
            e.hpFill.position.x = 0;
            e.pos.copy(e.homePos);
            e.vel.set(0, 0, 0);
            e.bodyPivot.rotation.set(0, 0, 0);
            e.bodyMesh.material = e.origCoat;
            e.group.visible = true;
          }
        }
        continue;
      }

      // Apply knockback & gravity
      const gY = getGroundHeight(e.pos.x, e.pos.z, e.pos.y);
      e.pos.addScaledVector(e.vel, dt);
      e.vel.x *= Math.max(0, 1 - dt * 5.2);
      e.vel.z *= Math.max(0, 1 - dt * 5.2);
      e.vel.y -= 24 * dt;
      if (e.pos.y <= gY) {
        e.pos.y = gY;
        e.vel.y = 0;
      }

      // Ragdoll tumble animation
      if (e.tumbleTimer > 0) {
        e.tumbleTimer -= dt;
        e.bodyPivot.rotation.x += dt * 11.5;
        if (e.tumbleTimer <= 0) {
          e.bodyPivot.rotation.x = 0;
        }
      } else {
        e.bodyPivot.rotation.x = THREE.MathUtils.lerp(e.bodyPivot.rotation.x, 0, dt * 10);
      }

      // Stun support (Nami Thunderbolt, Brook Freeze, Robin Root)
      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.telegraphRing.visible = false;
        e.aiState = 'recover';
        e.stateTimer = Math.max(e.stateTimer, 0.25);
        e.group.position.copy(e.pos);
        e.group.rotation.y = e.yaw;
        continue;
      }

      // Keep inside arena radius
      const distCenter = Math.hypot(e.pos.x, e.pos.z);
      if (distCenter > 30) {
        e.pos.x *= 30 / distCenter;
        e.pos.z *= 30 / distCenter;
      }

      // Admiral Boss has its own bespoke attack pattern controller in MarinefordBattle
      if (e.managedByBattle) {
        e.group.position.copy(e.pos);
        e.group.rotation.y = e.yaw;
        continue;
      }

      // AI State Machine (targets Luffy, or nearest Allied Pirate when Luffy is farther)
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const distPlayer = Math.hypot(playerPos.x - e.pos.x, playerPos.z - e.pos.z);
      let targetPos = playerPos;
      let targetIsPlayer = true;
      let distTarget = distPlayer;

      if (this.getAllyTargets && distPlayer > 8.5) {
        const allies = this.getAllyTargets();
        for (const a of allies) {
          if (!a.alive) continue;
          const da = Math.hypot(a.pos.x - e.pos.x, a.pos.z - e.pos.z);
          if (da < distTarget) {
            distTarget = da;
            targetPos = a.pos;
            targetIsPlayer = false;
            e._targetAlly = a;
          }
        }
      }

      const aggroRange = e.archetype === 'bazooka' ? 22.0 : 14.5;
      if (e.aiState === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.aiState = 'chase';
      } else if (e.aiState === 'telegraph') {
        e.stateTimer -= dt;
        e.telegraphRing.visible = true;
        e.swordPivot.rotation.x = e.archetype === 'bazooka' ? 0.0 : -1.85;
        if (e.stateTimer <= 0) {
          e.telegraphRing.visible = false;
          e.swordPivot.rotation.x = e.archetype === 'bazooka' ? -0.18 : 1.3;
          if (e.archetype === 'bazooka') {
            this.onBazookaFire?.(e, targetPos);
            e.attackCooldown = 3.2;
          } else {
            if (targetIsPlayer) {
              if (distPlayer < e.hitRange) {
                onHitPlayer?.(e.damage, 'damage');
              }
            } else if (e._targetAlly?.alive && distTarget < e.hitRange + 0.6) {
              this.onClashHit?.(e._targetAlly, e.damage);
            }
            e.attackCooldown = e.archetype === 'captain' ? 2.1 : 1.75;
          }
          e.aiState = 'recover';
          e.stateTimer = 0.55;
        }
      } else if (distTarget < aggroRange && Math.abs(targetPos.y - e.pos.y) < 3.5) {
        e.aiState = 'chase';
        const dx = targetPos.x - e.pos.x;
        const dz = targetPos.z - e.pos.z;
        e.yaw = Math.atan2(dx, dz);
        if (distTarget > e.attackRange) {
          e.pos.x += Math.sin(e.yaw) * e.moveSpeed * dt;
          e.pos.z += Math.cos(e.yaw) * e.moveSpeed * dt;
          e.swordPivot.rotation.x = Math.sin(time * 9) * 0.25;
        } else if (e.attackCooldown <= 0) {
          e.aiState = 'telegraph';
          e.stateTimer = e.archetype === 'captain' ? 0.72 : e.archetype === 'bazooka' ? 0.65 : 0.48;
          e.bodyMesh.material = this.flashMat;
          e.hitFlashTimer = 0.16;
        }
      } else {
        e.aiState = 'patrol';
        e.patrolPhase += dt * 0.85;
        const tx = e.homePos.x + Math.cos(e.patrolPhase) * 3.8;
        const tz = e.homePos.z + Math.sin(e.patrolPhase) * 3.8;
        const dx = tx - e.pos.x;
        const dz = tz - e.pos.z;
        if (Math.hypot(dx, dz) > 0.1) {
          e.yaw = Math.atan2(dx, dz);
          e.pos.x += Math.sin(e.yaw) * 2.2 * dt;
          e.pos.z += Math.cos(e.yaw) * 2.2 * dt;
        }
        e.swordPivot.rotation.x = 0.15;
      }

      e.group.position.copy(e.pos);
      e.group.rotation.y = e.yaw;
      if (camera && !e.isBoss) {
        e.hpBg.lookAt(camera.position);
        e.hpFill.lookAt(camera.position);
      }
    }
  }
}
