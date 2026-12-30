import * as THREE from 'three';
import { createToonMaterial, addAnimeOutline } from './ToonMaterial.js';

/**
 * OPBR-style Haki VFX, Impact Arcs, Fire Ribbons, Shockwaves, Stone Debris,
 * Conqueror's Haki Lightning Bolts, Screen Shake & Comic "DOOM!!" Pop-ups.
 */
export class HakiVfx {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.effects = [];
    this.popups = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.hitStopTimer = 0;

    this.elPopLayer = document.getElementById('comic-pop-layer');
    this.elReticle = document.getElementById('target-reticle');
    this.elPerfectFlash = document.getElementById('perfect-dodge-flash');
  }

  triggerScreenShake(intensity = 0.55, duration = 0.25) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  triggerHitStop(seconds = 0.055) {
    this.hitStopTimer = Math.max(this.hitStopTimer, seconds);
  }

  consumeHitStop(dt) {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return true;
    }
    return false;
  }

  getShakeOffset() {
    if (this.shakeTime <= 0) return new THREE.Vector3();
    return new THREE.Vector3(
      (Math.random() - 0.5) * this.shakeIntensity,
      (Math.random() - 0.5) * this.shakeIntensity * 0.75,
      (Math.random() - 0.5) * this.shakeIntensity
    );
  }

  flashPerfectDodge() {
    if (!this.elPerfectFlash) return;
    this.elPerfectFlash.style.background = '';
    this.elPerfectFlash.classList.remove('hidden');
    this.elPerfectFlash.classList.add('flash-on');
    clearTimeout(this._pdTimer);
    this._pdTimer = setTimeout(() => {
      this.elPerfectFlash.classList.remove('flash-on');
      this.elPerfectFlash.classList.add('hidden');
    }, 380);
  }

  flashTagIn(colorCss = 'rgba(255, 255, 255, 0.45)') {
    if (!this.elPerfectFlash) return;
    this.elPerfectFlash.style.background = `radial-gradient(circle, transparent 22%, ${colorCss} 100%)`;
    this.elPerfectFlash.classList.remove('hidden');
    this.elPerfectFlash.classList.add('flash-on');
    clearTimeout(this._pdTimer);
    this._pdTimer = setTimeout(() => {
      this.elPerfectFlash.classList.remove('flash-on');
      this.elPerfectFlash.classList.add('hidden');
      this.elPerfectFlash.style.background = '';
    }, 240);
  }

  spawnXSlash(origin, yaw, colorHex = 0x22c55e) {
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.TorusGeometry(2.4, 0.16, 6, 20, Math.PI * 0.95);
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? colorHex : 0xdcfce7,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(origin.x + Math.sin(yaw) * 1.8, origin.y + 1.35, origin.z + Math.cos(yaw) * 1.8);
      mesh.rotation.set(Math.PI / 2, yaw, i === 0 ? 0.65 : -0.65);
      this.group.add(mesh);
      this.effects.push({ mesh, type: 'xslash', life: 0.42, maxLife: 0.42 });
    }
  }

  spawnElementalRing(origin, colorHex = 0xf97316, maxScale = 6.2, life = 0.55) {
    const geo = new THREE.RingGeometry(0.6, 1.4, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, origin.y + 0.35, origin.z);
    this.group.add(mesh);
    this.effects.push({ mesh, type: 'elemRing', maxScale, life, maxLife: life });
  }

  spawnSkyBolt(origin, colorHex = 0xfef08a) {
    const geo = new THREE.CylinderGeometry(0.35, 0.75, 22, 8);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(origin.x, origin.y + 11, origin.z);
    this.group.add(mesh);
    this.effects.push({ mesh, type: 'bolt', life: 0.36, maxLife: 0.36 });
  }

  spawnCrescentProjectile(origin, yaw, colorHex = 0x10b981, onHitCheck = null) {
    const geo = new THREE.TorusGeometry(2.1, 0.24, 6, 18, Math.PI * 0.9);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(origin.x + Math.sin(yaw) * 1.5, origin.y + 1.45, origin.z + Math.cos(yaw) * 1.5);
    mesh.rotation.set(0, yaw, Math.PI / 2);
    this.group.add(mesh);
    this.effects.push({
      mesh,
      type: 'projectile',
      vel: new THREE.Vector3(Math.sin(yaw) * 26, 0, Math.cos(yaw) * 26),
      onHitCheck,
      hitIds: new Set(),
      life: 0.78,
      maxLife: 0.78
    });
  }

  /**
   * Spawns a bold manga-style comic pop-up ("DOOM!!", "PERFECT DODGE!", damage numbers) anchored in 3D.
   */
  spawnComicPopup(worldPos, text, variant = 'doom') {
    if (!this.elPopLayer) return;
    const el = document.createElement('div');
    el.className = `comic-pop pop-${variant}`;
    el.textContent = text;
    this.elPopLayer.appendChild(el);
    this.popups.push({
      el,
      pos: worldPos.clone(),
      life: variant === 'doom' ? 0.95 : 0.65,
      maxLife: variant === 'doom' ? 0.95 : 0.65,
      rise: variant === 'doom' ? 2.8 : 2.1
    });
  }

  /**
   * White anime crescent slash arc for 3-hit normal punch combo.
   */
  spawnSlashArc(origin, yaw, comboIndex = 1, colorOverride = null) {
    const color = colorOverride ?? (comboIndex === 3 ? 0xff9f1c : 0xffffff);
    const arcGeo = new THREE.RingGeometry(1.1, 1.9 + comboIndex * 0.25, 18, 1, -0.95, 1.9);
    const arcMat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95
    });
    const mesh = new THREE.Mesh(arcGeo, arcMat);
    mesh.position.set(origin.x + Math.sin(yaw) * 1.4, origin.y + 1.35, origin.z + Math.cos(yaw) * 1.4);
    mesh.rotation.x = Math.PI / 2 + (comboIndex === 2 ? -0.35 : 0.28);
    mesh.rotation.z = -yaw + (comboIndex === 2 ? 0.5 : -0.3);
    this.group.add(mesh);
    this.effects.push({
      mesh,
      type: 'slash',
      life: 0.22,
      maxLife: 0.22
    });
  }

  /**
   * Swirling orange-gold fire ribbon orbiting Luffy's Armament Haki right fist.
   */
  spawnFireRibbon(pos) {
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.14, 7, 16, Math.PI * 1.45),
      new THREE.MeshBasicMaterial({
        color: Math.random() > 0.45 ? 0xff7b00 : 0xffd166,
        transparent: true,
        opacity: 0.9
      })
    );
    torus.position.copy(pos);
    torus.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    this.group.add(torus);
    this.effects.push({
      mesh: torus,
      type: 'ribbon',
      life: 0.36,
      maxLife: 0.36,
      spin: 9.0
    });
  }

  /**
   * Full GUM-GUM RED HAWK Explosion VFX:
   * - Expanding shockwave sphere & ground dust ring
   * - Jagged black-and-crimson Conqueror's Haki lightning bolts
   * - Flying low-poly cel-shaded stone debris chunks
   * - Screen shake + "DOOM!!" comic pop-up
   */
  spawnRedHawkImpact(impactPos) {
    this.triggerScreenShake(0.85, 0.34);
    this.triggerHitStop(0.065);
    this.spawnComicPopup(
      impactPos.clone().add(new THREE.Vector3(0, 2.8, 0)),
      'DOOM!!',
      'doom'
    );

    // 1. Expanding translucent shockwave sphere
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xff5a1f,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      })
    );
    dome.position.set(impactPos.x, impactPos.y + 1.1, impactPos.z);
    this.group.add(dome);
    this.effects.push({ mesh: dome, type: 'shockSphere', life: 0.45, maxLife: 0.45 });

    // 2. Ground shockwave + dust cloud ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.2, 0.34, 8, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffe6a3,
        transparent: true,
        opacity: 0.9
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(impactPos.x, impactPos.y + 0.3, impactPos.z);
    this.group.add(ring);
    this.effects.push({ mesh: ring, type: 'dustRing', life: 0.55, maxLife: 0.55 });

    // 3. Jagged Black-and-Crimson Conqueror's Haki Lightning Bolts
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const pts = [];
      let r = 0.5;
      for (let s = 0; s < 5; s++) {
        pts.push(
          new THREE.Vector3(
            impactPos.x + Math.cos(ang) * r + (Math.random() - 0.5) * 0.85,
            impactPos.y + 0.6 + s * 0.85 + Math.random() * 0.5,
            impactPos.z + Math.sin(ang) * r + (Math.random() - 0.5) * 0.85
          )
        );
        r += 1.2 + Math.random() * 0.7;
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const boltGeo = new THREE.TubeGeometry(curve, 8, 0.13, 5, false);
      const outerBolt = new THREE.Mesh(
        boltGeo,
        new THREE.MeshBasicMaterial({ color: 0x0b080e, transparent: true, opacity: 0.98 })
      );
      const redCore = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 8, 0.06, 5, false),
        new THREE.MeshBasicMaterial({ color: 0xff1e38, transparent: true, opacity: 0.98 })
      );
      this.group.add(outerBolt, redCore);
      this.effects.push({ mesh: outerBolt, type: 'bolt', life: 0.42, maxLife: 0.42 });
      this.effects.push({ mesh: redCore, type: 'bolt', life: 0.42, maxLife: 0.42 });
    }

    // 4. Flying low-poly cel-shaded stone debris chunks
    const stoneMat = createToonMaterial({ color: 0x9ca3af });
    for (let i = 0; sCheck(i, 12); i++) {
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + Math.random() * 0.25, 0), stoneMat);
      chunk.position.set(
        impactPos.x + (Math.random() - 0.5) * 1.4,
        impactPos.y + 0.5,
        impactPos.z + (Math.random() - 0.5) * 1.4
      );
      addAnimeOutline(chunk, 0.03);
      this.group.add(chunk);
      this.effects.push({
        mesh: chunk,
        type: 'debris',
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 15,
          7 + Math.random() * 8,
          (Math.random() - 0.5) * 15
        ),
        life: 0.95,
        maxLife: 0.95
      });
    }
  }

  /**
   * Rapid fire puff burst for Skill 2 (Hawk Gatling).
   */
  spawnGatlingBurst(origin, yaw) {
    const p = origin
      .clone()
      .add(new THREE.Vector3(Math.sin(yaw) * (2.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.4, 1.0 + Math.random() * 1.1, Math.cos(yaw) * (2.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.4));
    const fistPop = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      new THREE.MeshBasicMaterial({
        color: Math.random() > 0.4 ? 0xff7b00 : 0xff2233,
        transparent: true,
        opacity: 0.88
      })
    );
    fistPop.position.copy(p);
    this.group.add(fistPop);
    this.effects.push({ mesh: fistPop, type: 'gatling', life: 0.2, maxLife: 0.2 });
  }

  /**
   * Massive slow-motion KO burst when defeating the Marineford Magma Admiral Boss.
   */
  spawnDoomKoBurst(impactPos) {
    this.spawnRedHawkImpact(impactPos);
    this.triggerScreenShake(1.35, 0.58);
    this.spawnComicPopup(
      impactPos.clone().add(new THREE.Vector3(0, 4.4, 0)),
      'DOOM!!',
      'doom'
    );
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.0, 0.48, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95 })
    );
    ring2.rotation.x = Math.PI / 2;
    ring2.position.set(impactPos.x, impactPos.y + 1.2, impactPos.z);
    this.group.add(ring2);
    this.effects.push({ mesh: ring2, type: 'dustRing', life: 0.95, maxLife: 0.95 });
  }

  /**
   * Clears and disposes all transient VFX meshes & comic popups (called on level unload).
   */
  clearEffects() {
    for (const fx of this.effects) {
      this.group.remove(fx.mesh);
      fx.mesh.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
    }
    this.effects = [];
    for (const p of this.popups) {
      p.el.remove();
    }
    this.popups = [];
  }

  updateReticle(lockedEnemyPos) {
    if (!this.elReticle) return;
    if (!lockedEnemyPos) {
      this.elReticle.classList.add('hidden');
      return;
    }
    const proj = lockedEnemyPos.clone().add(new THREE.Vector3(0, 1.45, 0)).project(this.camera);
    if (proj.z > 1) {
      this.elReticle.classList.add('hidden');
      return;
    }
    const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    this.elReticle.classList.remove('hidden');
    this.elReticle.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%)`;
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime <= 0) this.shakeIntensity = 0;
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      const ratio = Math.max(0, fx.life / fx.maxLife);

      if (fx.type === 'shockSphere') {
        fx.mesh.scale.setScalar(1 + (1 - ratio) * 6.2);
        fx.mesh.material.opacity = ratio * 0.72;
      } else if (fx.type === 'dustRing') {
        fx.mesh.scale.setScalar(1 + (1 - ratio) * 6.8);
        fx.mesh.material.opacity = ratio * 0.85;
      } else if (fx.type === 'slash') {
        fx.mesh.scale.setScalar(1 + (1 - ratio) * 0.65);
        fx.mesh.material.opacity = ratio;
      } else if (fx.type === 'ribbon') {
        fx.mesh.rotation.z += fx.spin * dt;
        fx.mesh.rotation.y += fx.spin * 0.7 * dt;
        fx.mesh.scale.setScalar(0.85 + (1 - ratio) * 1.15);
        fx.mesh.material.opacity = ratio * 0.9;
      } else if (fx.type === 'bolt') {
        fx.mesh.material.opacity = ratio;
      } else if (fx.type === 'xslash') {
        fx.mesh.scale.setScalar(1 + (1 - ratio) * 2.2);
        fx.mesh.material.opacity = ratio;
      } else if (fx.type === 'elemRing') {
        fx.mesh.scale.setScalar(1 + (1 - ratio) * (fx.maxScale || 5.5));
        fx.mesh.material.opacity = ratio;
      } else if (fx.type === 'projectile') {
        fx.mesh.position.addScaledVector(fx.vel, dt);
        fx.mesh.rotation.x += dt * 14;
        fx.mesh.material.opacity = Math.min(1, ratio * 1.4);
        fx.onHitCheck?.(fx.mesh.position, fx.hitIds);
      } else if (fx.type === 'gatling') {
        fx.mesh.scale.setScalar(1 + (1 - ratio) * 1.5);
        fx.mesh.material.opacity = ratio;
      } else if (fx.type === 'debris') {
        fx.vel.y -= 26 * dt;
        fx.mesh.position.addScaledVector(fx.vel, dt);
        fx.mesh.rotation.x += dt * 7;
        fx.mesh.rotation.y += dt * 5;
        if (fx.mesh.position.y < 1.2) {
          fx.mesh.position.y = 1.2;
          fx.vel.y *= -0.35;
        }
      }

      if (fx.life <= 0) {
        this.group.remove(fx.mesh);
        fx.mesh.traverse((child) => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) child.material.dispose();
        });
        this.effects.splice(i, 1);
      }
    }

    // Update 3D-projected comic pop-ups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.pos.y += p.rise * dt;
      const proj = p.pos.clone().project(this.camera);
      const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.el.style.left = `${sx}px`;
      p.el.style.top = `${sy}px`;
      p.el.style.opacity = `${Math.min(1, ratio * 2.2)}`;
      if (p.life <= 0) {
        p.el.remove();
        this.popups.splice(i, 1);
      }
    }
  }
}

function sCheck(i, limit) {
  return i < limit;
}
