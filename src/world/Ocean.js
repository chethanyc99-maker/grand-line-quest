import * as THREE from 'three';
import { createToonMaterial } from '../vfx/ToonMaterial.js';

/**
 * Shared wave height formula for ship physics & vertex animation.
 */
export function getWaveHeight(x, z, time) {
  return (
    Math.sin(x * 0.045 + time * 1.45) * 0.34 +
    Math.cos(z * 0.052 + time * 1.18) * 0.28 +
    Math.sin((x + z) * 0.028 - time * 0.95) * 0.2
  );
}

/**
 * OceanWorld — Vibrant Ghibli/One Piece Turquoise-to-Azure Ocean,
 * Puffy Horizon Anime Cloud Ring, Drifting Seagulls, Dynamic Sky Presets,
 * Distant Lightning Flash (Thriller Bark), and Aerial Archipelago Mini-Silhouettes.
 */
export class OceanWorld {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#22d3ee') },
      uDeepColor: { value: new THREE.Color('#0c5aa6') }
    };
    this.stormMode = false;
    this.lightningTimer = 4.0;
    this.skyGroup = new THREE.Group();
    this.cloudsGroup = new THREE.Group();
    this.seagullsGroup = new THREE.Group();
    this.archipelagoGroup = new THREE.Group();

    this._buildSkyAndSun();
    this._buildOcean();
    this._buildHorizonClouds();
    this._buildSeagulls();
    this._buildAerialArchipelago();
    this._buildDestBuoy();
  }

  _drawSkyCanvas(topHex = '#10498c', horizonHex = '#bfefff') {
    const ctx = this.skyCtx;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, topHex);
    grad.addColorStop(0.45, topHex);
    grad.addColorStop(0.76, horizonHex);
    grad.addColorStop(1.0, horizonHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Stylized anime cloud bands along lower horizon
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    for (let i = 0; i < 16; i++) {
      const cx = (i * 34 + 12) % 512;
      const cy = 158 + (i % 3) * 14;
      const r = 18 + (i % 4) * 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.78, cy + 4, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.skyTex) this.skyTex.needsUpdate = true;
  }

  _buildSkyAndSun() {
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 512;
    this.skyCanvas.height = 256;
    this.skyCtx = this.skyCanvas.getContext('2d');
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyTex.userData = { shared: true };
    this._drawSkyCanvas('#1565c0', '#c8f5ff');

    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTex,
      side: THREE.BackSide,
      fog: false
    });
    this.skyGroup.add(new THREE.Mesh(new THREE.SphereGeometry(980, 24, 16), this.skyMat));

    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(28, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff5be, fog: false })
    );
    this.sunDisc.position.set(280, 255, -480);
    this.skyGroup.add(this.sunDisc);

    this.scene.add(this.skyGroup);
  }

  _buildOcean() {
    const geo = new THREE.PlaneGeometry(1600, 1600, 72, 72);
    geo.rotateX(-Math.PI / 2);

    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.uTime,
        uShallowColor: this.uniforms.uShallowColor,
        uDeepColor: this.uniforms.uDeepColor
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vWorldXZ;
        varying float vWave;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float waveY = sin(wp.x * 0.045 + uTime * 1.45) * 0.34
                      + cos(wp.z * 0.052 + uTime * 1.18) * 0.28
                      + sin((wp.x + wp.z) * 0.028 - uTime * 0.95) * 0.20;
          wp.y += waveY;
          vWave = waveY;
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        varying vec2 vWorldXZ;
        varying float vWave;
        void main() {
          float dist = length(vWorldXZ);
          float shallowMix = 1.0 - smoothstep(32.0, 145.0, dist);
          vec3 baseCol = mix(uDeepColor, uShallowColor, shallowMix);
          // Crisp anime wave highlight bands
          float ripple = sin(vWorldXZ.x * 0.22 + uTime * 1.8) * cos(vWorldXZ.y * 0.18 - uTime * 1.4);
          float glint = smoothstep(0.62, 0.78, ripple + vWave * 0.35);
          vec3 col = mix(baseCol, vec3(0.95, 0.99, 1.0), glint * 0.34);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    this.oceanMesh = new THREE.Mesh(geo, this.oceanMat);
    this.scene.add(this.oceanMesh);
  }

  /**
   * Instanced multi-sphere puffy anime horizon cloud ring (1 single draw call!).
   */
  _buildHorizonClouds() {
    const cloudGeo = new THREE.IcosahedronGeometry(14, 1);
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      fog: false
    });
    const puffCount = 54;
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, this.cloudMat, puffCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const dist = 240 + (i % 3) * 45;
      const cx = Math.cos(a) * dist;
      const cz = Math.sin(a) * dist;
      const cy = 22 + (i % 4) * 14;
      for (let k = 0; k < 3; k++) {
        dummy.position.set(cx + (k - 1) * 14, cy + (k === 1 ? 5 : 0), cz + (k - 1) * 5);
        dummy.scale.set(1.5 - Math.abs(k - 1) * 0.35, 0.75 + (k === 1 ? 0.3 : 0), 1.0);
        dummy.updateMatrix();
        this.cloudMesh.setMatrixAt(i * 3 + k, dummy.matrix);
      }
    }
    this.cloudsGroup.add(this.cloudMesh);
    this.scene.add(this.cloudsGroup);
  }

  _buildSeagulls() {
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.seagulls = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.28), wingMat);
      l.position.x = -0.5;
      const r = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.28), wingMat);
      r.position.x = 0.5;
      g.add(l, r);
      this.seagullsGroup.add(g);
      this.seagulls.push({
        group: g,
        l,
        r,
        radius: 32 + i * 7,
        height: 22 + (i % 3) * 6,
        speed: 0.22 + i * 0.03,
        phase: (i / 6) * Math.PI * 2
      });
    }
    this.scene.add(this.seagullsGroup);
  }

  /**
   * Distant mini-island silhouettes shown during Panoramic Aerial Sea Map view!
   */
  _buildAerialArchipelago() {
    const mat = createToonMaterial({ color: 0x3b8f5c, flatShading: true });
    const rockMat = createToonMaterial({ color: 0x8b6240, flatShading: true });
    const coords = [
      [-115, -90, 18],
      [125, -80, 16],
      [-135, 65, 14],
      [130, 75, 20],
      [0, -155, 22],
      [-75, -165, 12],
      [85, -155, 15]
    ];
    coords.forEach(([x, z, r]) => {
      const ig = new THREE.Group();
      ig.position.set(x, 0, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, 5, 10), rockMat);
      base.position.y = 1.5;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, r * 0.9, 8), mat);
      peak.position.y = 4 + r * 0.35;
      ig.add(base, peak);
      this.archipelagoGroup.add(ig);
    });
    this.archipelagoGroup.visible = false;
    this.scene.add(this.archipelagoGroup);
  }

  setAerialMode(enabled) {
    this.archipelagoGroup.visible = Boolean(enabled);
  }

  _buildDestBuoy() {
    this.destBuoy = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.2, 1.4, 14),
      createToonMaterial({ color: 0xc91c22 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.2, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.2;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 2.0, 42, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    beam.position.y = 21;
    this.destBuoy.add(base, ring, beam);
    this.destBuoy.visible = false;
    this.scene.add(this.destBuoy);
  }

  setDestinationBuoy(visible, pos = null) {
    this.destBuoy.visible = Boolean(visible);
    if (visible && pos) this.destBuoy.position.set(pos.x, 0, pos.z);
  }

  setAtmosphere(atmo) {
    if (!atmo) return;
    this._drawSkyCanvas(atmo.skyTop || '#1565c0', atmo.skyHorizon || '#c8f5ff');

    const shallow = atmo.shallowColor || atmo.oceanColor || '#22d3ee';
    const deep = atmo.deepColor || '#0c5aa6';
    this.uniforms.uShallowColor.value.set(shallow);
    this.uniforms.uDeepColor.value.set(deep);

    this.stormMode = Boolean(atmo.stormLightning);
    this.cloudMat.color.set(atmo.cloudColor || (this.stormMode ? '#475569' : '#ffffff'));
    this.sunDisc.visible = !this.stormMode;

    if (this.scene.fog && atmo.fogColor) {
      this.scene.fog.color.set(atmo.fogColor);
      if (typeof atmo.fogDensity === 'number') this.scene.fog.density = atmo.fogDensity;
    }
  }

  update(time, focusPos) {
    this.uniforms.uTime.value = time;
    this.cloudsGroup.rotation.y = time * 0.008;

    // Stormy Gothic lightning flash (Thriller Bark / Impel Down)
    if (this.stormMode) {
      this.lightningTimer -= 0.016;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 4.5 + Math.random() * 5;
        this.skyMat.color.setHex(0xffffff);
        setTimeout(() => this.skyMat.color.setHex(0xcccccc), 80);
        setTimeout(() => this.skyMat.color.setHex(0xffffff), 150);
        setTimeout(() => this.skyMat.color.setHex(0xffffff), 220);
      } else {
        this.skyMat.color.lerp(new THREE.Color(0x9ca3af), 0.08);
      }
    } else {
      this.skyMat.color.setHex(0xffffff);
    }

    // Drifting seagulls
    for (const s of this.seagulls) {
      const a = time * s.speed + s.phase;
      s.group.position.set(Math.cos(a) * s.radius, s.height + Math.sin(time * 2 + s.phase) * 0.8, Math.sin(a) * s.radius);
      s.group.rotation.y = -a;
      const flap = Math.sin(time * 8 + s.phase) * 0.45;
      s.l.rotation.z = flap;
      s.r.rotation.z = -flap;
    }

    if (focusPos) {
      this.skyGroup.position.set(focusPos.x, 0, focusPos.z);
    }
    if (this.destBuoy.visible) {
      this.destBuoy.position.y = Math.sin(time * 1.45) * 0.35;
      this.destBuoy.rotation.y = time * 1.1;
    }
  }
}
