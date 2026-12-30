import * as THREE from 'three';

/**
 * 32-Second Live-3D Anime Start-Screen Trailer Controller
 * Uses LevelManager dynamic loading to showcase East Blue (S01), Dressrosa (S17),
 * Wano (S20), Egghead/Skypiea (S21), and Laugh Tale with only 1 island in memory at once.
 */
export class CinematicTrailer {
  constructor({ camera, luffy, ship, levelManager, sound, onFinish, onSkipToPlay }) {
    this.camera = camera;
    this.luffy = luffy;
    this.ship = ship;
    this.levels = levelManager;
    this.sound = sound;
    this.onFinish = onFinish;
    this.onSkipToPlay = onSkipToPlay;

    this.active = false;
    this.elapsed = 0;
    this.duration = 32.0;
    this.triggeredEvents = new Set();

    this.elOverlay = document.getElementById('trailer-overlay');
    this.elLogoCrest = document.getElementById('trailer-logo-crest');
    this.elSilhouettes = document.getElementById('trailer-silhouettes');
    this.elPanels = document.getElementById('trailer-panels');
    this.elQuoteWrap = document.getElementById('trailer-quote-wrap');
    this.elQuote = document.getElementById('trailer-quote');
    this.elEnergyFrame = document.getElementById('trailer-energy-frame');
    this.elSlashLayer = document.getElementById('trailer-slash-layer');
    this.elFlash = document.getElementById('trailer-flash');
    this.elEndCta = document.getElementById('trailer-end-cta');
    this.elProgress = document.getElementById('trailer-progress-fill');
    this.elBeatLabel = document.getElementById('trailer-beat-label');
    this.elSpeedLines = document.getElementById('speed-lines-overlay');

    document.getElementById('btn-skip-trailer').addEventListener('click', () => {
      this.stop();
      this.onSkipToPlay?.();
    });
    document.getElementById('btn-trailer-play').addEventListener('click', () => {
      this.stop();
      this.onSkipToPlay?.();
    });
    document.getElementById('btn-trailer-replay').addEventListener('click', () => {
      this.start();
    });
  }

  start() {
    this.active = true;
    this.elapsed = 0;
    this.triggeredEvents.clear();
    this._resetDom();
    this.elOverlay.classList.remove('hidden');

    this.levels.loadSeason('S01', false);
    this.ship.group.position.set(6.5, 0, 39);
    this.ship.group.rotation.y = -Math.PI * 0.5;
    this.ship.setBeaconActive(true);

    this.sound.ensureContext();
    this.sound.startOceanAmbience();
    this.sound.setAmbientLevel(0.2);
    this.sound.stopHypeTrack();
  }

  stop() {
    this.active = false;
    this._resetDom();
    this.elOverlay.classList.add('hidden');
    this.elSpeedLines.classList.add('hidden');
    this.sound.stopHypeTrack();
    this.sound.setAmbientLevel(0.14);
  }

  _resetDom() {
    this.elLogoCrest.classList.add('hidden');
    this.elSilhouettes.classList.add('hidden');
    this.elPanels.classList.add('hidden');
    this.elQuoteWrap.classList.add('hidden');
    this.elEnergyFrame.classList.add('hidden');
    this.elEndCta.classList.add('hidden');
    this.elSpeedLines.classList.add('hidden');
    this.elFlash.className = '';
    this.elSlashLayer.className = '';
    this.elEnergyFrame.className = 'hidden';
    this.elProgress.style.width = '0%';
  }

  _triggerSlash(colorClass, pitch = 1.0) {
    this.elSlashLayer.className = '';
    void this.elSlashLayer.offsetWidth;
    this.elSlashLayer.className = `slash-active ${colorClass}`;
    this.sound.playHakiSlash(pitch);
  }

  _triggerFlash(gold = false) {
    this.elFlash.className = gold ? 'flash-gold' : 'flash-on';
    setTimeout(() => {
      if (this.active) this.elFlash.className = '';
    }, 220);
  }

  _setQuote(html) {
    if (!html) {
      this.elQuoteWrap.classList.add('hidden');
    } else {
      this.elQuote.innerHTML = html;
      this.elQuoteWrap.classList.remove('hidden');
    }
  }

  _once(tag, fn) {
    if (!this.triggeredEvents.has(tag)) {
      this.triggeredEvents.add(tag);
      fn();
    }
  }

  update(dt, worldTime) {
    if (!this.active) return;

    this.elapsed += dt;
    const t = Math.min(this.elapsed, this.duration);
    this.elProgress.style.width = `${(t / this.duration) * 100}%`;
    const secStr = String(Math.floor(t)).padStart(2, '0');
    this.elBeatLabel.textContent = `00:${secStr} / 00:32`;

    // BEAT 1 (0:00–0:04): Logo Flash
    if (t < 4.0) {
      this._once('b1', () => {
        this.elLogoCrest.classList.remove('hidden');
        this._triggerFlash(true);
        this.sound.playGoldenBell(2);
      });
      const ang = t * 0.45;
      this.camera.position.set(Math.sin(ang) * 42, 16 - t * 1.4, Math.cos(ang) * 42);
      this.camera.lookAt(0, 2, 0);
      return;
    }

    // BEAT 2 (0:04–0:09): Global Stakes Hook + 0.5s Dead Silence + Thunder Crack
    if (t < 9.0) {
      this._once('b2_start', () => {
        this.elLogoCrest.classList.add('hidden');
        this.elSilhouettes.classList.remove('hidden');
        this._setQuote(
          `21 Seasons. 4 <span class="hl-crimson">Road Poneglyphs</span>. One Final Voyage — Who will claim the <span class="hl-gold">One Piece</span>?`
        );
        this.sound.playLowDrumRumble(3.8);
      });
      if (t >= 8.0 && t < 8.5) {
        this._once('b2_silence', () => this.sound.setAmbientLevel(0.0));
      }
      if (t >= 8.5) {
        this._once('b2_thunder', () => {
          this.sound.setAmbientLevel(0.18);
          this.sound.playThunderCrack();
          this._triggerFlash(false);
        });
      }
      const u = (t - 4.0) / 5.0;
      this.camera.position.set(-45 + u * 90, 34 - u * 10, 48 - u * 25);
      this.camera.lookAt(0, 2, 0);
      return;
    }

    // BEAT 3 (0:09–0:14): Electric Blue Slash — S01 East Blue
    if (t < 14.0) {
      this._once('b3', () => {
        this.elSilhouettes.classList.add('hidden');
        this.elEnergyFrame.className = 'theme-blue';
        this.elSpeedLines.classList.remove('hidden');
        this._triggerSlash('slash-blue', 1.15);
        this._setQuote(`Every legend <span class="hl-gold">begins</span> at <span class="hl-cyan">sea</span>.`);
        this.sound.startHypeTrack('trailer');
      });
      const u = (t - 9.0) / 5.0;
      this.luffy.group.position.set(-10 + u * 12, 1.52, 8 + u * 16);
      this.luffy.group.rotation.y = Math.atan2(12, 16);
      this.luffy.setAnimationState('sprint');
      this.luffy.update(dt);
      this.ship.update(dt, worldTime, false);
      this.camera.position.set(-2 + u * 14, 5.2, 19 + u * 16);
      this.camera.lookAt(this.luffy.group.position.x + 2, 2.2, this.luffy.group.position.z + 2);
      return;
    }

    // BEAT 4 (0:14–0:19): Crimson Haki Slash — S17 Dressrosa
    if (t < 19.0) {
      this._once('b4', () => {
        this.levels.loadSeason('S17', false);
        this.elEnergyFrame.className = 'theme-crimson';
        this._triggerSlash('slash-crimson', 0.95);
        this._setQuote(`Break the <span class="hl-crimson">arena</span>. Claim the <span class="hl-gold">stone</span>.`);
      });
      const u = (t - 14.0) / 5.0;
      const ang = -0.7 + u * 1.45;
      this.camera.position.set(Math.sin(ang) * 28, 14.5 - u * 4.5, -4 + Math.cos(ang) * 28);
      this.camera.lookAt(0, 3.6, -4);
      return;
    }

    // BEAT 5 (0:19–0:24): Purple Storm Burst — S20 Wano Country
    if (t < 24.0) {
      this._once('b5', () => {
        this.levels.loadSeason('S20', false);
        this.elEnergyFrame.className = 'theme-purple';
        this._triggerSlash('slash-purple', 0.85);
        this._setQuote(`Outsmart the <span class="hl-crimson">guards</span>. Cross the <span class="hl-gold">high ground</span>.`);
      });
      const u = (t - 19.0) / 5.0;
      this.camera.position.set(-26 + u * 48, 17.0 - u * 3.5, 18 - u * 14);
      this.camera.lookAt(0, 6.2, -14);
      return;
    }

    // BEAT 6 (0:24–0:29): Golden Lightning — S21 Egghead / Skypiea Jump Pad Climax
    if (t < 29.0) {
      this._once('b6', () => {
        this.levels.loadSeason('S21', false);
        this.elEnergyFrame.className = 'theme-gold';
        this._triggerFlash(true);
        this.sound.playThunderCrack();
        this._triggerSlash('slash-gold', 1.3);
        this._setQuote(
          `I am <span class="hl-crimson">Monkey D. Luffy!!</span> And I'm gonna be <span class="hl-gold">King of the Pirates!!!</span>`
        );
      });

      const pad = new THREE.Vector3(0, 1.55, 8);
      const target = new THREE.Vector3(0, 26.8, -4);
      const u = (t - 24.0) / 5.0;
      if (u < 0.58) {
        const ju = u / 0.58;
        const pos = new THREE.Vector3().lerpVectors(pad, target, ju);
        pos.y += Math.sin(ju * Math.PI) * 14.5;
        this.luffy.group.position.copy(pos);
        this.luffy.group.rotation.y = Math.PI;
        this.luffy.setAnimationState('jump');
        this.luffy.update(dt);
        this.camera.position.set(pos.x + 11, pos.y + 3, pos.z + 14);
        this.camera.lookAt(pos.x, pos.y + 1.2, pos.z);
      } else {
        this._once('b6_pose', () => {
          this.sound.playGoldenBell(3);
          this._triggerFlash(true);
        });
        this.luffy.group.position.copy(target);
        this.luffy.group.rotation.y = 0;
        this.luffy.setAnimationState('bow_pose');
        this.luffy.update(dt);
        this.camera.position.set(target.x + 0.6, target.y + 1.65, target.z + 3.4);
        this.camera.lookAt(target.x, target.y + 1.35, target.z);
      }
      return;
    }

    // BEAT 7 (0:29–0:32): 4-Panel Lockup -> Laugh Tale Crimson Beams -> CTA
    if (t < 32.0) {
      if (t < 30.35) {
        this._once('b7_panels', () => {
          this.elSpeedLines.classList.add('hidden');
          this.elEnergyFrame.classList.add('hidden');
          this._setQuote('');
          this.elPanels.classList.remove('hidden');
          this.sound.playHakiSlash(1.4);
        });
      } else {
        this._once('b7_laughtale', () => {
          this.elPanels.classList.add('hidden');
          this.levels.loadSeason('LAUGH_TALE', false);
          this.sound.playUnlockFanfare();
        });
        const u = (t - 30.35) / 1.65;
        this.camera.position.set(0, 32 - u * 12, 46 - u * 22);
        this.camera.lookAt(0, 6, -15);
      }
      return;
    }

    this._once('b7_done', () => {
      this.active = false;
      this.sound.stopHypeTrack();
      this.elEndCta.classList.remove('hidden');
      this.onFinish?.();
    });
  }
}
