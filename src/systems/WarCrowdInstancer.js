import * as THREE from 'three';
import { createToonMaterial } from '../vfx/ToonMaterial.js';

/**
 * WarCrowdInstancer — Lightweight 100-unit background army using THREE.InstancedMesh.
 * Strictly 3 draw calls for all 100 soldiers (50 Whitebeard Pirates vs 50 Marines)
 * plus a tiny pooled front-line spark/dust flash strip.
 */
export class WarCrowdInstancer {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.pirateCount = 50;
    this.marineCount = 50;
    this.totalCount = this.pirateCount + this.marineCount;
    this.dummy = new THREE.Object3D();
    this.units = [];

    // Shared geometries (3 instanced meshes = 3 draw calls!)
    this.bodyGeo = new THREE.CylinderGeometry(0.3, 0.36, 1.15, 6);
    this.capGeo = new THREE.SphereGeometry(0.28, 6, 5);
    this.weaponGeo = new THREE.BoxGeometry(0.08, 1.15, 0.12);
    this.weaponGeo.translate(0, 0.55, 0);

    this.bodyMat = createToonMaterial({ color: 0xffffff, flatShading: true });
    this.capMat = createToonMaterial({ color: 0xffffff, flatShading: true });
    this.weaponMat = createToonMaterial({ color: 0xdbeafe, flatShading: true });

    this.bodyMesh = new THREE.InstancedMesh(this.bodyGeo, this.bodyMat, this.totalCount);
    this.capMesh = new THREE.InstancedMesh(this.capGeo, this.capMat, this.totalCount);
    this.weaponMesh = new THREE.InstancedMesh(this.weaponGeo, this.weaponMat, this.totalCount);
    this.bodyMesh.frustumCulled = false;
    this.capMesh.frustumCulled = false;
    this.weaponMesh.frustumCulled = false;

    const pirateCoat = new THREE.Color(0xe0f2fe);
    const pirateCap = new THREE.Color(0x2563eb);
    const marineCoat = new THREE.Color(0xf8fafc);
    const marineCap = new THREE.Color(0x1e3a8a);

    // Arrange 2 dramatic clashing lines on Left (x < -14) & Right (x > +14) flanks of the ice bay
    for (let i = 0; i < this.totalCount; i++) {
      const isPirate = i < this.pirateCount;
      const localIdx = isPirate ? i : i - this.pirateCount;
      const onLeftFlank = localIdx % 2 === 0;
      const flankIdx = Math.floor(localIdx / 2); // 0..24
      const row = Math.floor(flankIdx / 8); // 0..3
      const col = flankIdx % 8; // 0..7

      const sideSign = onLeftFlank ? -1 : 1;
      const baseX = sideSign * (15.5 + col * 1.9 + (row % 2) * 0.7);
      const baseZ = isPirate ? 14.5 + row * 2.4 : 10.5 - row * 2.4;
      const yaw = isPirate ? Math.PI : 0;

      this.units.push({
        isPirate,
        baseX,
        baseZ,
        yaw,
        phase: Math.random() * Math.PI * 2,
        swingSpeed: 4.5 + Math.random() * 2.8,
        bobSpeed: 3.6 + Math.random() * 1.8
      });

      this.bodyMesh.setColorAt(i, isPirate ? pirateCoat : marineCoat);
      this.capMesh.setColorAt(i, isPirate ? pirateCap : marineCap);
    }

    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.capMesh.instanceColor) this.capMesh.instanceColor.needsUpdate = true;

    this.group.add(this.bodyMesh, this.capMesh, this.weaponMesh);

    // Pooled clash spark flashes along the front line
    this.sparkGeo = new THREE.OctahedronGeometry(0.42, 0);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 });
    this.sparks = [];
    for (let i = 0; i < 10; i++) {
      const sm = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      sm.visible = false;
      this.group.add(sm);
      this.sparks.push({ mesh: sm, life: 0 });
    }
    this.sparkTimer = 0;
  }

  update(dt, time) {
    for (let i = 0; i < this.totalCount; i++) {
      const u = this.units[i];
      const bob = Math.abs(Math.sin(time * u.bobSpeed + u.phase)) * 0.22;
      const lunge = Math.sin(time * 2.1 + u.phase) * 0.45 * (u.isPirate ? -1 : 1);
      const px = u.baseX;
      const py = 1.32 + bob;
      const pz = u.baseZ + lunge;

      this.dummy.position.set(px, py + 0.58, pz);
      this.dummy.rotation.set(0, u.yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.bodyMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(px, py + 1.35, pz);
      this.dummy.updateMatrix();
      this.capMesh.setMatrixAt(i, this.dummy.matrix);

      const swing = Math.sin(time * u.swingSpeed + u.phase) * 0.85;
      this.dummy.position.set(px + (u.isPirate ? -0.35 : 0.35), py + 0.88, pz);
      this.dummy.rotation.set(swing, u.yaw, 0);
      this.dummy.updateMatrix();
      this.weaponMesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.capMesh.instanceMatrix.needsUpdate = true;
    this.weaponMesh.instanceMatrix.needsUpdate = true;

    // Pooled clash spark bursts where the two lines meet (z ≈ 12.5)
    this.sparkTimer -= dt;
    if (this.sparkTimer <= 0) {
      this.sparkTimer = 0.22;
      const s = this.sparks.find((item) => item.life <= 0);
      if (s) {
        const side = Math.random() > 0.5 ? 1 : -1;
        s.mesh.position.set(side * (16 + Math.random() * 11), 2.2 + Math.random() * 0.7, 12.4 + (Math.random() - 0.5) * 2.0);
        s.mesh.scale.setScalar(0.8 + Math.random() * 0.8);
        s.mesh.visible = true;
        s.life = 0.24;
      }
    }
    for (const s of this.sparks) {
      if (s.life > 0) {
        s.life -= dt;
        s.mesh.rotation.y += dt * 10;
        s.mesh.scale.multiplyScalar(0.94);
        if (s.life <= 0) s.mesh.visible = false;
      }
    }
  }

  getDrawStats() {
    return {
      units: this.totalCount,
      drawCalls: 3
    };
  }

  dispose() {
    this.bodyGeo.dispose();
    this.capGeo.dispose();
    this.weaponGeo.dispose();
    this.sparkGeo.dispose();
    this.bodyMat.dispose();
    this.capMat.dispose();
    this.weaponMat.dispose();
    this.sparkMat.dispose();
    this.parentGroup.remove(this.group);
    this.units = [];
    this.sparks = [];
  }
}
