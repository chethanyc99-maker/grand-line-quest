/**
 * SoundEngine — 100% Procedural Web Audio API Synthesizer
 * Generates ocean ambiance, rock drums, distorted bassline, Haki slash whooshes,
 * thunder cracks, golden bell chimes, jump/interact SFX, and victory fanfare.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.masterVolume = 0.78;
    this.musicEnabled = true;
    this.ambientRunning = false;
    this.ambientGain = null;
    this.hypeInterval = null;
    this.hypeStep = 0;
    this.noiseBuffer = null;
    this.distortionCurve = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.55 : 0;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.masterGain);

      this.noiseBuffer = this._createNoiseBuffer(2.0);
      this.distortionCurve = this._makeDistortionCurve(85);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(mute) {
    this.muted = Boolean(mute);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  setMasterVolume(vol01) {
    this.masterVolume = Math.max(0, Math.min(1, vol01));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.04);
    }
    return this.masterVolume;
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.55 : 0, this.ctx.currentTime, 0.04);
    }
    return this.musicEnabled;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.8;
    }
    return buf;
  }

  _makeDistortionCurve(amount) {
    const n = 256;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  startOceanAmbience() {
    const ctx = this.ensureContext();
    if (!ctx || this.ambientRunning) return;
    this.ambientRunning = true;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0.16;

    src.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);

    src.start();
    lfo.start();
  }

  setAmbientLevel(val) {
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.12);
    }
  }

  /**
   * Starts upbeat anime rock drums + distorted bassline loop.
   * mode: 'trailer' (142 BPM high energy) or 'sail' (124 BPM heroic)
   */
  startHypeTrack(mode = 'trailer') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopHypeTrack();

    const stepMs = mode === 'trailer' ? 105 : 122; // 16th note feel
    const bassPattern = [
      82.41, 0, 82.41, 82.41, 98.0, 0, 110.0, 0,
      82.41, 0, 82.41, 98.0, 123.47, 0, 110.0, 98.0
    ];
    const leadPattern = [
      329.63, 0, 392.0, 440.0, 493.88, 0, 587.33, 0,
      659.25, 0, 587.33, 493.88, 440.0, 392.0, 493.88, 0
    ];

    this.hypeStep = 0;
    this.hypeInterval = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const step = this.hypeStep % 16;
      const now = this.ctx.currentTime;

      // Kick on 0, 4, 8, 10, 12
      if (step === 0 || step === 4 || step === 8 || step === 10 || step === 12) {
        this._playKick(now);
      }
      // Snare on 4, 12
      if (step === 4 || step === 12) {
        this._playSnare(now);
      }
      // Crisp hi-hat on every even step
      if (step % 2 === 0) {
        this._playHiHat(now, step % 4 === 0 ? 0.1 : 0.05);
      }

      const bassFreq = bassPattern[step];
      if (bassFreq > 0) {
        this._playDistortedBass(now, bassFreq, 0.16);
      }

      const leadFreq = leadPattern[step];
      if (leadFreq > 0 && (mode === 'trailer' || step % 2 === 0)) {
        this._playBrassLead(now, leadFreq, 0.14);
      }

      this.hypeStep++;
    }, stepMs);
  }

  stopHypeTrack() {
    if (this.hypeInterval !== null) {
      clearInterval(this.hypeInterval);
      this.hypeInterval = null;
    }
  }

  _playKick(t) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  _playSnare(t) {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1100;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    noise.start(t);
    noise.stop(t + 0.14);
  }

  _playHiHat(t, amp) {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    noise.start(t);
    noise.stop(t + 0.055);
  }

  _playDistortedBass(t, freq, dur) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distortionCurve;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(shaper);
    shaper.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _playBrassLead(t, freq, dur) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playLowDrumRumble(duration = 2.8) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.linearRampToValueAtTime(42, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  playThunderCrack() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 1.1);
    filter.Q.value = 0.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.9, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 1.3);

    this._playKick(now);
  }

  playHakiSlash(pitchBoost = 1.0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320 * pitchBoost, now);
    filter.frequency.exponentialRampToValueAtTime(2800 * pitchBoost, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.42);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0.68, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.48);

    // Impact sub thud
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180 * pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.42, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playGoldenBell(bellIndex = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const baseFreqs = [523.25, 659.25, 783.99, 1046.5];
    const base = baseFreqs[bellIndex % baseFreqs.length];
    const partials = [1, 2, 2.76, 4.07];

    partials.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratio, now);
      const gain = ctx.createGain();
      const amp = 0.28 / (idx + 1);
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + (1.35 - idx * 0.22));
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.4);
    });
  }

  playJump(isKnockUp = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = isKnockUp ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isKnockUp ? 190 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(isKnockUp ? 980 : 560, now + (isKnockUp ? 0.52 : 0.16));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isKnockUp ? 0.34 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isKnockUp ? 0.56 : 0.19));

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isKnockUp ? 0.58 : 0.2));
  }

  playInteract() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.18);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.2);
    });
  }

  playUnlockFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.11;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playAlertError() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 165].forEach((f, i) => {
      const t = now + i * 0.12;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  playPunch(combo = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160 + combo * 35, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
    this._playSnare(now);
  }

  playRedHawkBlast() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playThunderCrack();
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playVictoryFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [
      { f: 523.25, t: 0, d: 0.18 },
      { f: 659.25, t: 0.18, d: 0.18 },
      { f: 783.99, t: 0.36, d: 0.18 },
      { f: 1046.5, t: 0.56, d: 0.65 },
      { f: 880.0, t: 1.0, d: 0.2 },
      { f: 1046.5, t: 1.22, d: 0.9 }
    ];
    melody.forEach((n) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.05);
    });
  }

  playCannonBoom(distant = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = distant ? 0.26 : 0.62;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(distant ? 92 : 125, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.5);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(distant ? 420 : 980, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.55);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.85, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.6);
  }

  playBossWarningHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Two-stage low dread siren horn
    [0, 0.72].forEach((offset, idx) => {
      const t = now + offset;
      const base = idx === 0 ? 110 : 87.31;
      [1, 1.5, 2].forEach((mult, mIdx) => {
        const osc = ctx.createOscillator();
        osc.type = mIdx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(base * mult, t);
        osc.frequency.linearRampToValueAtTime(base * mult * 0.94, t + 0.62);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(720, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.01, t);
        g.gain.linearRampToValueAtTime(0.24 / (mIdx + 1), t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.66);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.7);
      });
    });
  }

  playMagmaImpact() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Heavy molten rumble + hiss
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.65);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 320;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.55, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(lpf);
    lpf.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.72);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1900, now);
    bpf.frequency.exponentialRampToValueAtTime(520, now + 0.48);
    bpf.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    noise.connect(bpf);
    bpf.connect(ng);
    ng.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.52);
  }

  playClashHit() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920 + Math.random() * 280, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playQuakeRumble() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Glass-crack air shatter burst
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.setValueAtTime(2200, now);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.55, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    crack.connect(hpf);
    hpf.connect(cg);
    cg.connect(this.sfxGain);
    crack.start(now);
    crack.stop(now + 0.24);
    // Deep tremor sub wave
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.9);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.75, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.98);
  }

  playLaserCharge() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1920, now + 0.55);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.04, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.64);
  }

  playMagmaRoar() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playMagmaImpact();
    const now = ctx.currentTime;
    const roar = ctx.createOscillator();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(160, now);
    roar.frequency.linearRampToValueAtTime(52, now + 0.8);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(480, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    roar.connect(lpf);
    lpf.connect(g);
    g.connect(this.sfxGain);
    roar.start(now);
    roar.stop(now + 0.88);
  }

  startWarDrums() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopWarDrums();
    this._drumStep = 0;
    this._warDrumTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.musicEnabled) return;
      const now = this.ctx.currentTime;
      const hit = this._drumStep % 4;
      if (hit === 0 || hit === 2 || hit === 3) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hit === 0 ? 115 : 88, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(hit === 0 ? 0.36 : 0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.3);
      }
      this._drumStep++;
    }, 340);
  }

  stopWarDrums() {
    if (this._warDrumTimer) {
      clearInterval(this._warDrumTimer);
      this._warDrumTimer = null;
    }
  }
}
