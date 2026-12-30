import * as THREE from 'three';
import { createToonMaterial, addAnimeOutline } from '../vfx/ToonMaterial.js';
import { loadRiggedCharacter } from './CharacterModelLoader.js';

/**
 * Builds a compact, bright cel-shaded fallback mesh for any Straw Hat crew member
 * (used immediately when /models/<id>.glb is missing or on 4GB mobile).
 */
export function buildCrewFallbackMesh(member, scaleMult = 1.0) {
  const g = new THREE.Group();
  const h = (member.targetHeight || 1.85) * scaleMult;
  const s = h / 1.85;

  const skinMat = createToonMaterial({ color: member.id === 'jinbe' ? 0x60a5fa : member.id === 'brook' ? 0xf1f5f9 : member.id === 'chopper' ? 0xc28a5c : 0xf1c29b });
  const outfitMat = createToonMaterial({ color: member.outfitHex || 0x1e293b });
  const hairMat = createToonMaterial({ color: member.hairHex || 0x111827 });
  const accentMat = createToonMaterial({ color: member.colorHex || 0xffd166 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.36 * s, 1.05 * s, 10), outfitMat);
  body.position.y = 0.85 * s;
  body.castShadow = true;
  addAnimeOutline(body, 0.022 * s);

  const legGeo = new THREE.CylinderGeometry(0.11 * s, 0.1 * s, 0.56 * s, 8);
  const legL = new THREE.Mesh(legGeo, outfitMat);
  legL.position.set(-0.15 * s, 0.28 * s, 0);
  const legR = new THREE.Mesh(legGeo, outfitMat);
  legR.position.set(0.15 * s, 0.28 * s, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27 * s, 10, 10), skinMat);
  head.position.y = 1.56 * s;
  head.castShadow = true;
  addAnimeOutline(head, 0.02 * s);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(member.id === 'brook' ? 0.34 * s : 0.285 * s, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hair.position.set(0, member.id === 'brook' ? 1.66 * s : 1.6 * s, -0.02 * s);

  // Signature prop per crewmate
  if (member.id === 'zoro') {
    const hiltMat = createToonMaterial({ color: 0xe2e8f0 });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05 * s, 1.15 * s, 0.08 * s), hiltMat);
      blade.position.set(-0.34 * s, 0.85 * s + i * 0.1 * s, -0.22 * s);
      blade.rotation.z = 0.55 + i * 0.14;
      g.add(blade);
    }
  } else if (member.id === 'chopper') {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.38 * s, 0.28 * s, 10), accentMat);
    hat.position.y = 1.82 * s;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * s, 0.5 * s, 0.06 * s, 12), accentMat);
    brim.position.y = 1.71 * s;
    g.add(hat, brim);
  } else if (member.id === 'nami') {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.04 * s, 1.65 * s, 6), createToonMaterial({ color: 0x38bdf8 }));
    staff.position.set(0.42 * s, 1.0 * s, 0.18 * s);
    staff.rotation.x = 0.22;
    g.add(staff);
  } else if (member.id === 'sanji') {
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff6b2b }));
    flame.position.set(0.18 * s, 0.22 * s, 0.16 * s);
    g.add(flame);
  } else if (member.id === 'franky') {
    [-0.45, 0.45].forEach((sx) => {
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.35 * s, 0.32 * s, 0.32 * s), accentMat);
      shoulder.position.set(sx * s, 1.25 * s, 0);
      g.add(shoulder);
    });
  } else if (member.id === 'brook') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.32 * s, 8), createToonMaterial({ color: 0x111118 }));
    crown.position.y = 1.98 * s;
    g.add(crown);
  }

  g.add(body, legL, legR, head, hair);
  return g;
}

/**
 * CrewCompanionSystem — Manages the 1-2 active Straw Hat companions on the island:
 * - Loads ONLY the 2 equipped active crewmates via CharacterModelLoader.js (memory-safe!)
 * - Smart Follow & Fight AI (3.2m flanking offsets, basic attacks, gentle teleport if >18m)
 * - Signature Assist Skills (Keys 1 & 2 / portrait orbs) with cel-shaded VFX
 * - Full GPU disposal when swapping party members or sailing to another island
 */
export class CrewCompanionSystem {
  constructor({ scene, vfx, enemySquad, sound, combat, oopHud, onToast }) {
    this.scene = scene;
    this.vfx = vfx;
    this.enemySquad = enemySquad;
    this.sound = sound;
    this.combat = combat;
    this.oopHud = oopHud;
    this.onToast = onToast;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.activeUnits = []; // [{ member, loader, group, pos, yaw, atkCd, attackTimer, slotIndex }]
    this.pendingFiles = {}; // { [crewId]: File }
    this.modelStatuses = {}; // { [crewId]: { loaded, animCount, status } }
    this.onStatusChange = null;
    this.fxList = []; // Active temporary assist VFX meshes
    this._fxGeoRing = new THREE.RingGeometry(0.6, 1.4, 24);
    this._fxGeoSphere = new THREE.SphereGeometry(1, 12, 10);
    this._fxGeoBeam = new THREE.CylinderGeometry(0.28, 0.42, 1, 10);
    this._fxGeoSlash = new THREE.TorusGeometry(2.2, 0.16, 6, 20, Math.PI * 0.9);
  }

  syncParty(members, anchorPos, getGroundHeight = () => 1.25) {
    const nextIds = members.map((m) => m.id).join(',');
    const curIds = this.activeUnits.map((u) => u.member.id).join(',');
    if (nextIds === curIds) return;

    this.clearUnits();

    members.slice(0, 2).forEach((member, idx) => {
      const side = idx === 0 ? -1 : 1;
      const startPos = new THREE.Vector3(
        anchorPos.x + side * 3.2,
        getGroundHeight(anchorPos.x + side * 3.2, anchorPos.z + 1.2),
        anchorPos.z + 1.2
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

      this.activeUnits.push({
        member,
        loader,
        pos: startPos,
        yaw: Math.PI,
        slotIndex: idx,
        atkCd: 0.6 + idx * 0.4,
        attackTimer: 0
      });
    });
  }

  swapMemberFile(crewId, file) {
    if (!file) return;
    this.pendingFiles[crewId] = file;
    const unit = this.activeUnits.find((u) => u.member.id === crewId);
    if (unit) {
      unit.loader.swapFile(file);
    } else {
      this.modelStatuses[crewId] = { loaded: false, animCount: 0, status: 'QUEUED' };
      this.onStatusChange?.(crewId, this.modelStatuses[crewId]);
    }
  }

  rotateMember90(crewId) {
    const unit = this.activeUnits.find((u) => u.member.id === crewId);
    if (!unit) return null;
    return unit.loader.rotate90();
  }

  getUnit(crewId) {
    return this.activeUnits.find((u) => u.member.id === crewId) || null;
  }

  getStatus(crewId) {
    return this.modelStatuses[crewId] || { loaded: false, animCount: 0, status: 'PROCEDURAL' };
  }

  _spawnFx(mesh, life, updateFn) {
    this.group.add(mesh);
    this.fxList.push({ mesh, life, maxLife: life, updateFn });
  }

  /**
   * Triggers a crew member's signature assist skill around Luffy or the locked-on enemy.
   */
  triggerAssist(slotIndex, playerPos, playerYaw, lockedEnemy, crewManager) {
    const unit = this.activeUnits.find((u) => u.slotIndex === slotIndex);
    if (!unit) return false;
    const { member, loader } = unit;

    const rem = crewManager.getCooldown(slotIndex);
    if (rem > 0) {
      this.onToast?.(`${member.shortName} ready in ${rem.toFixed(1)}s`, true);
      return false;
    }

    crewManager.startCooldown(slotIndex, member.cooldownSeconds);
    loader.setState('skill');
    unit.attackTimer = 0.55;

    const origin = lockedEnemy && lockedEnemy.alive ? lockedEnemy.pos.clone() : playerPos.clone();
    const fwd = new THREE.Vector3(Math.sin(playerYaw), 0, Math.cos(playerYaw));
    if (!lockedEnemy || !lockedEnemy.alive) {
      origin.addScaledVector(fwd, 3.8);
    }

    this.oopHud?.triggerMethod?.(`Assistable.triggerAssist('${member.shortName}:${member.assistSkillName}')`);
    this.vfx.spawnComicPopup(
      playerPos.clone().add(new THREE.Vector3(0, 3.6, 0)),
      member.callout || member.assistSkillName.toUpperCase(),
      member.effectType === 'heal' ? 'perfect' : 'doom'
    );

    const dealAoE = (center, radius, dmg, knock = 15, upward = 7, stunSec = 0) => {
      for (const e of this.enemySquad.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - center.x, e.pos.z - center.z);
        if (d <= radius) {
          const dir = new THREE.Vector3(e.pos.x - center.x, 0, e.pos.z - center.z);
          if (dir.lengthSq() < 0.001) dir.copy(fwd);
          dir.normalize();
          this.enemySquad.applyDamage(e, dmg, dir, upward, knock);
          if (stunSec > 0) e.stunTimer = Math.max(e.stunTimer || 0, stunSec);
        }
      }
    };

    switch (member.effectType) {
      case 'slash': {
        // Zoro: Green 3-blade Oni Giri slash wave + heavy knockback
        this.sound.playHakiSlash?.('crimson');
        this.vfx.triggerScreenShake(0.45, 0.22);
        for (let i = 0; i < 3; i++) {
          const m = new THREE.Mesh(
            this._fxGeoSlash,
            new THREE.MeshBasicMaterial({ color: i === 1 ? 0x86efac : 0x22c55e, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
          );
          m.position.copy(origin).add(new THREE.Vector3(0, 1.3 + (i - 1) * 0.45, 0));
          m.rotation.set(Math.PI / 2, playerYaw, (i - 1) * 0.35);
          this._spawnFx(m, 0.45, (fx, r) => {
            fx.mesh.scale.setScalar(1 + (1 - r) * 2.4);
            fx.mesh.material.opacity = r;
          });
        }
        dealAoE(origin, 9.0, 95, 22, 9, 0.6);
        break;
      }
      case 'lightning': {
        // Nami: Sky thunderbolt strike + 2.5s stun
        this.sound.playThunderCrack?.();
        this.vfx.triggerScreenShake(0.38, 0.2);
        const bolt = new THREE.Mesh(
          this._fxGeoBeam,
          new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 })
        );
        bolt.position.set(origin.x, origin.y + 11, origin.z);
        bolt.scale.set(2.2, 22, 2.2);
        this._spawnFx(bolt, 0.38, (fx, r) => {
          fx.mesh.scale.set(2.2 * r, 22, 2.2 * r);
          fx.mesh.material.opacity = r;
        });
        const ring = new THREE.Mesh(
          this._fxGeoRing,
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(origin.x, origin.y + 0.3, origin.z);
        this._spawnFx(ring, 0.55, (fx, r) => {
          fx.mesh.scale.setScalar(1 + (1 - r) * 6.5);
          fx.mesh.material.opacity = r;
        });
        dealAoE(origin, 10.5, 65, 6, 4, 2.5);
        break;
      }
      case 'fireKick': {
        // Sanji: Flaming spinning kick dash + orange fire ring
        this.sound.playPunch?.(3);
        this.vfx.triggerScreenShake(0.4, 0.18);
        unit.pos.copy(origin).addScaledVector(fwd, -1.2);
        const fire = new THREE.Mesh(
          this._fxGeoRing,
          new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
        );
        fire.rotation.x = -Math.PI / 2;
        fire.position.set(origin.x, origin.y + 0.6, origin.z);
        this._spawnFx(fire, 0.52, (fx, r) => {
          fx.mesh.scale.setScalar(1.2 + (1 - r) * 5.2);
          fx.mesh.rotation.z += 0.25;
          fx.mesh.material.opacity = r;
        });
        dealAoE(origin, 8.2, 85, 19, 8.5, 0.4);
        break;
      }
      case 'heal': {
        // Chopper: Glowing green healing circle restoring 35% of Luffy's HP
        this.sound.playGoldenBell?.(2);
        const healAmt = Math.round(this.combat.maxHp * 0.35);
        this.combat.applyPlayerDelta(healAmt, 'heal');
        this.onToast?.(`Chopper healed +${healAmt} HP!`, false);
        const ring = new THREE.Mesh(
          this._fxGeoRing,
          new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(playerPos.x, playerPos.y + 0.28, playerPos.z);
        this._spawnFx(ring, 0.9, (fx, r) => {
          fx.mesh.position.set(playerPos.x, playerPos.y + 0.28 + (1 - r) * 2.2, playerPos.z);
          fx.mesh.scale.setScalar(2.6 + (1 - r) * 1.4);
          fx.mesh.material.opacity = r * 0.9;
        });
        break;
      }
      case 'snipe': {
        // Usopp: Flaming projectile star
        this.sound.playPunch?.(2);
        const ball = new THREE.Mesh(
          this._fxGeoSphere,
          new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.95 })
        );
        ball.position.copy(origin).add(new THREE.Vector3(0, 1.2, 0));
        this._spawnFx(ball, 0.45, (fx, r) => {
          fx.mesh.scale.setScalar(0.8 + (1 - r) * 4.5);
          fx.mesh.material.opacity = r;
        });
        dealAoE(origin, 7.5, 78, 16, 7.5, 0.8);
        break;
      }
      case 'root': {
        // Robin: Purple blooming root ring immobilizing enemies
        this.sound.playUnlockFanfare?.();
        const ring = new THREE.Mesh(
          this._fxGeoRing,
          new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(origin.x, origin.y + 0.25, origin.z);
        this._spawnFx(ring, 0.75, (fx, r) => {
          fx.mesh.scale.setScalar(1.5 + (1 - r) * 6.0);
          fx.mesh.material.opacity = r;
        });
        dealAoE(origin, 9.5, 58, 3, 2, 2.6);
        break;
      }
      case 'laser': {
        // Franky: Cyan Radical Beam
        this.sound.playLaser?.();
        this.vfx.triggerScreenShake(0.45, 0.2);
        const beam = new THREE.Mesh(
          this._fxGeoBeam,
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 })
        );
        beam.position.copy(playerPos).addScaledVector(fwd, 7.5).add(new THREE.Vector3(0, 1.35, 0));
        beam.rotation.set(Math.PI / 2, 0, -playerYaw);
        beam.scale.set(1.3, 15, 1.3);
        this._spawnFx(beam, 0.42, (fx, r) => {
          fx.mesh.scale.set(1.3 * r, 15, 1.3 * r);
          fx.mesh.material.opacity = r;
        });
        dealAoE(origin, 8.8, 92, 18, 6, 0.6);
        break;
      }
      case 'freeze': {
        // Brook: Ice freeze ring
        this.sound.playGoldenBell?.(3);
        const ring = new THREE.Mesh(
          this._fxGeoRing,
          new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(origin.x, origin.y + 0.28, origin.z);
        this._spawnFx(ring, 0.7, (fx, r) => {
          fx.mesh.scale.setScalar(1.6 + (1 - r) * 6.4);
          fx.mesh.material.opacity = r;
        });
        dealAoE(origin, 10.0, 62, 5, 3, 2.6);
        break;
      }
      case 'waterWave': {
        // Jinbe: Shark water wave knockback
        this.sound.playThunderCrack?.();
        this.vfx.triggerScreenShake(0.42, 0.22);
        const wave = new THREE.Mesh(
          this._fxGeoRing,
          new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
        );
        wave.rotation.x = -Math.PI / 2;
        wave.position.set(origin.x, origin.y + 0.45, origin.z);
        this._spawnFx(wave, 0.6, (fx, r) => {
          fx.mesh.scale.setScalar(1.8 + (1 - r) * 7.2);
          fx.mesh.material.opacity = r;
        });
        dealAoE(origin, 11.0, 88, 24, 9, 1.0);
        break;
      }
      default:
        break;
    }
    return true;
  }

  update(dt, playerPos, playerYaw, getGroundHeight = () => 1.25) {
    // Update temporary assist VFX meshes & dispose on end
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.group.remove(fx.mesh);
        fx.mesh.material?.dispose?.();
        this.fxList.splice(i, 1);
      } else {
        fx.updateFn?.(fx, Math.max(0, fx.life / fx.maxLife));
      }
    }

    for (const u of this.activeUnits) {
      const side = u.slotIndex === 0 ? -1 : 1;
      const flankX = playerPos.x + Math.cos(playerYaw) * (side * 3.2) - Math.sin(playerYaw) * 1.4;
      const flankZ = playerPos.z - Math.sin(playerYaw) * (side * 3.2) - Math.cos(playerYaw) * 1.4;

      // Teleport gently beside Luffy if stuck far behind terrain (>18m)
      const distPlayer = Math.hypot(playerPos.x - u.pos.x, playerPos.z - u.pos.z);
      if (distPlayer > 18) {
        u.pos.set(flankX, getGroundHeight(flankX, flankZ), flankZ);
      }

      // Find nearest living enemy within 11m for smart companion combat
      let nearest = null;
      let bestD = 11.0;
      for (const e of this.enemySquad.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - u.pos.x, e.pos.z - u.pos.z);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }

      u.atkCd = Math.max(0, u.atkCd - dt);
      u.attackTimer = Math.max(0, u.attackTimer - dt);

      let moving = false;
      if (nearest && distPlayer < 14) {
        const dx = nearest.pos.x - u.pos.x;
        const dz = nearest.pos.z - u.pos.z;
        u.yaw = Math.atan2(dx, dz);
        if (bestD > 2.4) {
          const spd = 8.4;
          u.pos.x += (dx / bestD) * spd * dt;
          u.pos.z += (dz / bestD) * spd * dt;
          moving = true;
        } else if (u.atkCd <= 0) {
          u.atkCd = 1.4;
          u.attackTimer = 0.32;
          const kDir = new THREE.Vector3(dx, 0, dz).normalize();
          this.enemySquad.applyDamage(nearest, 14, kDir, 2.5, 5);
        }
      } else {
        const dx = flankX - u.pos.x;
        const dz = flankZ - u.pos.z;
        const df = Math.hypot(dx, dz);
        if (df > 0.7) {
          const spd = Math.min(13.5, df * 3.8 + 4.5);
          u.pos.x += (dx / df) * spd * dt;
          u.pos.z += (dz / df) * spd * dt;
          u.yaw = Math.atan2(dx, dz);
          moving = true;
        } else {
          u.yaw = THREE.MathUtils.lerp(u.yaw, playerYaw, Math.min(1, dt * 6));
        }
      }

      u.pos.y = getGroundHeight(u.pos.x, u.pos.z);
      u.loader.root.position.copy(u.pos);
      u.loader.root.rotation.y = u.yaw;
      u.loader.setState(u.attackTimer > 0 ? 'attack' : moving ? 'run' : 'idle');
      u.loader.update(dt);
    }
  }

  clearUnits() {
    for (const u of this.activeUnits) {
      this.group.remove(u.loader.root);
      u.loader.dispose();
    }
    this.activeUnits = [];
    for (const fx of this.fxList) {
      this.group.remove(fx.mesh);
      fx.mesh.material?.dispose?.();
    }
    this.fxList = [];
  }

  dispose() {
    this.clearUnits();
    this._fxGeoRing.dispose();
    this._fxGeoSphere.dispose();
    this._fxGeoBeam.dispose();
    this._fxGeoSlash.dispose();
    this.scene.remove(this.group);
  }
}
