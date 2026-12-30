import * as THREE from 'three';

/**
 * Controls & GTA-style Third-Person Orbit Camera System
 * Supports WASD/Arrows, Mobile Virtual Joystick, Drag Sky or Q/C Orbit, and Front Cam Showcase.
 */
export class ControlsSystem {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.camera = camera;

    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.dragPointerId = null;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragMovedDist = 0;
    this.lastDragX = 0;
    this.lastDragY = 0;

    this.camYaw = 0;
    this.camPitch = 0.32;
    this.camDist = 9.4;
    this.sensitivity = 1.0;
    this.currentCamPos = new THREE.Vector3(0, 6, 36);
    this.currentLookAt = new THREE.Vector3(0, 2, 22);

    this.frontCam = false;
    this.runBtnHeld = false;
    this.interactQueued = false;
    this.onQuickClick = null;

    this.elJoyZone = document.getElementById('joystick-zone');
    this.elJoyKnob = document.getElementById('joystick-knob');
    this.elRunBtn = document.getElementById('btn-run');
    this.elInteractBtn = document.getElementById('btn-interact');
    this.elInteractLabel = document.getElementById('interact-label');
    this.elSpeedLines = document.getElementById('speed-lines-overlay');
    this.elFrontCamBtn = document.getElementById('btn-front-cam');

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyE' || e.code === 'KeyF') this.interactQueued = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.dragPointerId !== null) return;
      this.dragPointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.dragMovedDist = 0;
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.dragPointerId) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.dragMovedDist += Math.hypot(dx, dy);
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.camYaw -= dx * 0.0065 * this.sensitivity;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0055 * this.sensitivity, 0.08, 1.12);
      }
      if (e.pointerId === this.joyPointerId) {
        this._updateJoystick(e.clientX, e.clientY);
      }
    });

    const release = (e) => {
      if (e.pointerId === this.dragPointerId) {
        // Quick left-click on canvas triggers Normal Attack Combo!
        if (this.dragMovedDist < 8 && e.button === 0 && e.target === this.canvas) {
          this.onQuickClick?.();
        }
        this.dragPointerId = null;
      }
      if (e.pointerId === this.joyPointerId) {
        this.joyPointerId = null;
        this.joyVec.x = 0;
        this.joyVec.y = 0;
        if (this.elJoyKnob) this.elJoyKnob.style.transform = 'translate(0px, 0px)';
      }
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.006, 4.5, 19);
      },
      { passive: true }
    );

    this.elJoyZone?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this._updateJoystick(e.clientX, e.clientY);
    });

    this.elRunBtn?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.runBtnHeld = true;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => {
      this.elRunBtn?.addEventListener(ev, () => {
        this.runBtnHeld = false;
      });
    });

    this.elInteractBtn?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.interactQueued = true;
    });

    this.elFrontCamBtn?.addEventListener('click', () => {
      this.setFrontCam(!this.frontCam);
    });
  }

  _updateJoystick(cx, cy) {
    if (!this.elJoyZone || !this.elJoyKnob) return;
    const rect = this.elJoyZone.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = cx - centerX;
    let dy = cy - centerY;
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    this.elJoyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.joyVec.x = dx / maxR;
    this.joyVec.y = dy / maxR;
  }

  setSensitivity(mult) {
    this.sensitivity = THREE.MathUtils.clamp(mult, 0.4, 2.5);
  }

  setFrontCam(enabled) {
    this.frontCam = Boolean(enabled);
    this.elFrontCamBtn?.classList.toggle('pill-active', this.frontCam);
  }

  consumeInteract() {
    const i = this.interactQueued;
    this.interactQueued = false;
    return i;
  }

  setContextualPrompt(labelOrNull) {
    if (!this.elInteractBtn || !this.elInteractLabel) return;
    if (labelOrNull) {
      this.elInteractLabel.textContent = labelOrNull;
      this.elInteractBtn.classList.remove('hidden');
    } else {
      this.elInteractBtn.classList.add('hidden');
    }
  }

  getMoveAxes() {
    let x = this.joyVec.x;
    let y = this.joyVec.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
    }
    return { x, y, moving: mag > 0.08 };
  }

  isRunning() {
    return this.runBtnHeld || this.keys.has('KeyR');
  }

  updateCamera(dt, targetPos, targetYaw, mode = 'ISLAND', shakeOffset = null) {
    if (this.keys.has('KeyQ')) this.camYaw += dt * 1.9 * this.sensitivity;
    if (this.keys.has('KeyC')) this.camYaw -= dt * 1.9 * this.sensitivity;

    const running = this.isRunning() && this.getMoveAxes().moving && !this.frontCam;
    this.elSpeedLines?.classList.toggle('hidden', !running);
    const targetFov = running ? 68 : 58;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
    this.camera.updateProjectionMatrix();

    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (this.frontCam && mode === 'ISLAND') {
      desiredPos.set(
        targetPos.x + Math.sin(targetYaw) * 3.4,
        targetPos.y + 1.55,
        targetPos.z + Math.cos(targetYaw) * 3.4
      );
      desiredLook.set(targetPos.x, targetPos.y + 1.25, targetPos.z);
    } else if (mode === 'MANUAL_SAIL') {
      const dist = 21;
      const horiz = Math.cos(this.camPitch) * dist;
      const vert = Math.sin(this.camPitch) * dist + 5.0;
      const yaw = targetYaw + Math.PI + this.camYaw * 0.45;
      desiredPos.set(
        targetPos.x + Math.sin(yaw) * horiz,
        targetPos.y + vert,
        targetPos.z + Math.cos(yaw) * horiz
      );
      desiredLook.set(targetPos.x, targetPos.y + 3.0, targetPos.z);
    } else {
      const horiz = Math.cos(this.camPitch) * this.camDist;
      const vert = Math.sin(this.camPitch) * this.camDist + 1.9;
      desiredPos.set(
        targetPos.x + Math.sin(this.camYaw) * horiz,
        targetPos.y + vert,
        targetPos.z + Math.cos(this.camYaw) * horiz
      );
      desiredLook.set(targetPos.x, targetPos.y + 1.45, targetPos.z);
    }

    const s = Math.min(1, dt * 9);
    this.currentCamPos.lerp(desiredPos, s);
    this.currentLookAt.lerp(desiredLook, s);
    this.camera.position.copy(this.currentCamPos);
    if (shakeOffset) this.camera.position.add(shakeOffset);
    this.camera.lookAt(this.currentLookAt);
  }
}
