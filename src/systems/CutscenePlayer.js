/**
 * CutscenePlayer — Plays fullscreen MP4 cutscenes/trailers (e.g. /videos/marineford_intro.mp4
 * and /videos/new_user_trailer.mp4).
 * - requireFullPlay = true: hides SKIP button and requires video 'ended' to proceed.
 * - showPlayPromptOnBlock = true: if autoplay with sound is blocked, shows a manual PLAY
 *   button instead of falling back/skipping past the video.
 */
export class CutscenePlayer {
  constructor(sound) {
    this.sound = sound;
    this.overlay = document.getElementById('cutscene-overlay');
    this.video = document.getElementById('cutscene-video');
    this.fallbackCard = document.getElementById('cutscene-fallback');
    this.eyebrowEl = this.fallbackCard?.querySelector('.cutscene-eyebrow') || null;
    this.titleEl = this.fallbackCard?.querySelector('h2') || null;
    this.subEl = this.fallbackCard?.querySelector('.cutscene-sub') || null;
    this.skipBtn = document.getElementById('btn-skip-cutscene');
    this.playPromptBtn = document.getElementById('btn-play-cutscene');
    this.active = false;
    this.requireFullPlay = false;
    this.currentId = null;
    this._showPlayPromptOnBlock = false;
    this._onComplete = null;
    this._fallbackTimer = null;

    this.skipBtn?.addEventListener('click', () => {
      if (!this.requireFullPlay) this.finish(true);
    });
    this.playPromptBtn?.addEventListener('click', () => {
      if (!this.video || !this.active) return;
      this.playPromptBtn.classList.add('hidden');
      this.video.muted = Boolean(this.sound?.muted);
      this.video.play().catch(() => {
        // Fallback to muted playback if browser still blocks sound
        this.video.muted = true;
        this.video.play().catch(() => this._showFallback());
      });
    });
    this.video?.addEventListener('ended', () => this.finish(false));
    this.video?.addEventListener('error', () => {
      if (this.active) this._showFallback();
    });
  }

  play(src, onComplete, opts = {}) {
    this.stop();
    this.active = true;
    this.requireFullPlay = Boolean(opts.requireFullPlay);
    this.currentId = opts.id || src;
    this._showPlayPromptOnBlock = Boolean(opts.showPlayPromptOnBlock || this.requireFullPlay);
    this._onComplete = onComplete || null;

    if (!this.overlay) {
      this.finish(false);
      return;
    }

    this.overlay.setAttribute('aria-label', opts.ariaLabel || 'Marineford Intro Cutscene');
    if (this.eyebrowEl) {
      this.eyebrowEl.textContent = opts.eyebrow || 'SEASON 14 • GRAND LINE SUMMIT WAR';
    }
    if (this.titleEl) {
      this.titleEl.textContent = opts.title || 'MARINEFORD';
    }
    if (this.subEl) {
      this.subEl.textContent = opts.subtitle || 'FREE PORTGAS D. ACE • CLAIM ROAD PONEGLYPH #1';
    }
    if (this.playPromptBtn) {
      this.playPromptBtn.textContent = opts.playLabel || '▶ PLAY MARINEFORD INTRO';
    }
    if (this.skipBtn) {
      this.skipBtn.textContent = opts.skipLabel || 'SKIP INTRO »';
    }

    this.overlay.classList.remove('hidden');
    if (this.fallbackCard) this.fallbackCard.classList.add('hidden');
    if (this.playPromptBtn) this.playPromptBtn.classList.add('hidden');
    if (this.skipBtn) {
      this.skipBtn.classList.toggle('hidden', this.requireFullPlay);
    }

    if (this.video) {
      this.video.controls = false;
      this.video.loop = false;
      this.video.muted = Boolean(this.sound?.muted);
      this.video.currentTime = 0;
      this.video.src = src;
      this.video.classList.remove('hidden');

      const playPromise = this.video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (!this.active) return;
          if (this._showPlayPromptOnBlock) {
            // Do NOT auto-skip past the video — prompt user to tap PLAY!
            this.playPromptBtn?.classList.remove('hidden');
          } else {
            this._showFallback();
          }
        });
      }
    } else {
      this._showFallback();
    }
  }

  _showFallback() {
    if (!this.active) return;
    if (this.video) this.video.classList.add('hidden');
    if (this.playPromptBtn) this.playPromptBtn.classList.add('hidden');
    if (this.fallbackCard) this.fallbackCard.classList.remove('hidden');
    clearTimeout(this._fallbackTimer);
    this._fallbackTimer = setTimeout(() => this.finish(false), 2200);
  }

  finish(skipped = false) {
    if (!this.active) return;
    const cb = this._onComplete;
    this.stop();
    cb?.({ skipped });
  }

  stop() {
    this.active = false;
    this.requireFullPlay = false;
    this.currentId = null;
    this._showPlayPromptOnBlock = false;
    this._onComplete = null;
    clearTimeout(this._fallbackTimer);
    if (this.video) {
      try {
        this.video.pause();
        this.video.removeAttribute('src');
        this.video.load();
      } catch {
        // ignore
      }
      this.video.classList.add('hidden');
    }
    this.playPromptBtn?.classList.add('hidden');
    this.fallbackCard?.classList.add('hidden');
    this.overlay?.classList.add('hidden');
  }
}
