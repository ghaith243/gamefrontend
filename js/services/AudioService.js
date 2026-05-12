export const AudioService = {
  _ctx: null,
  _enabled: true,
  // Volume de base doux : on garde les sons audibles sans qu'ils prennent toute la place.
  _volume: 0.045,
  _musicEnabled: false,
  _musicRunning: false,
  _musicGain: null,
  _musicOscillators: [],

  get enabled()      { return this._enabled; },
  get musicEnabled() { return this._musicEnabled; },

  async unlock() {
    const context = this._getContext();
    if (context?.state === 'suspended') {
      await context.resume();
      if (this._musicEnabled && !this._musicRunning) this._startMusic();
    }
  },

  toggle() {
    this._enabled = !this._enabled;
    return this._enabled;
  },

  setEnabled(enabled) {
    this._enabled = Boolean(enabled);
  },

  toggleMusic() {
    this._musicEnabled = !this._musicEnabled;
    this._musicEnabled ? this._startMusic() : this._stopMusic();
    return this._musicEnabled;
  },

  setMusicEnabled(enabled) {
    this._musicEnabled = Boolean(enabled);
    if (this._musicEnabled && !this._musicRunning) this._startMusic();
    else if (!this._musicEnabled && this._musicRunning) this._stopMusic();
  },

  // La musique reste volontairement discrète : juste un fond d'ambiance, pas une vraie bande-son.
  _startMusic() {
    const ctx = this._getContext();
    if (!ctx || ctx.state !== 'running') return;
    if (this._musicRunning) return;
    this._musicRunning = true;
    this._musicOscillators = [];

    const master = ctx.createGain();
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.028, ctx.currentTime + 4);
    master.connect(ctx.destination);
    this._musicGain = master;

    // C minor pad: drone + warm harmonic stack
    const voices = [
      { freq: 65.4,  vol: 0.50, type: 'triangle', detune: 0  },
      { freq: 130.8, vol: 0.22, type: 'sine',     detune: 3  },
      { freq: 98.0,  vol: 0.28, type: 'sine',     detune: -4 },
      { freq: 155.6, vol: 0.18, type: 'sine',     detune: 6  },
      { freq: 196.0, vol: 0.14, type: 'sine',     detune: -6 },
      { freq: 233.1, vol: 0.10, type: 'sine',     detune: 4  },
    ];

    voices.forEach(({ freq, vol, type, detune }) => {
      const osc    = ctx.createOscillator();
      const gain   = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type          = type;
      osc.frequency.value = freq;
      osc.detune.value  = detune;
      filter.type       = 'lowpass';
      filter.frequency.value = 520;
      filter.Q.value    = 0.8;
      gain.gain.value   = vol;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start();
      this._musicOscillators.push(osc);
    });

    // Slow tremolo LFO (0.11 Hz) for a breathing effect
    const lfo     = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.11;
    lfoGain.gain.value  = 0.014;
    lfo.connect(lfoGain);
    lfoGain.connect(master.gain);
    lfo.start();
    this._musicOscillators.push(lfo);
  },

  _stopMusic() {
    if (!this._musicRunning) return;
    this._musicRunning = false;
    const ctx = this._getContext();
    if (ctx && this._musicGain) {
      const now = ctx.currentTime;
      this._musicGain.gain.cancelScheduledValues(now);
      this._musicGain.gain.linearRampToValueAtTime(0, now + 1.8);
      const toStop = [...this._musicOscillators];
      setTimeout(() => toStop.forEach(o => { try { o.stop(); } catch (_) {} }), 1900);
    }
    this._musicOscillators = [];
    this._musicGain = null;
  },

  playSelect() {
    this._playTone(420, 0.05, 'sine', 0.65);
  },

  playMove() {
    this._playTone(290, 0.06, 'triangle', 0.7);
    setTimeout(() => this._playTone(380, 0.07, 'sine', 0.75), 52);
  },

  playInvalid() {
    this._playTone(170, 0.06, 'triangle', 0.55);
    setTimeout(() => this._playTone(130, 0.07, 'sine', 0.5), 38);
  },

  playAttack() {
    this._playTone(180, 0.07, 'triangle', 0.78);
    setTimeout(() => this._playTone(120, 0.08, 'sine', 0.72), 64);
  },

  playVictory() {
    [440, 554, 659].forEach((frequency, index) => {
      setTimeout(() => this._playTone(frequency, 0.11, 'sine', 0.85), index * 110);
    });
  },

  playClick() {
    this._playTone(500, 0.026, 'sine', 0.45);
  },

  playBonus() {
    this._playTone(520, 0.05, 'sine', 0.72);
    setTimeout(() => this._playTone(700, 0.07, 'triangle', 0.78), 70);
  },

  playTrap() {
    this._playTone(180, 0.06, 'triangle', 0.62);
    setTimeout(() => this._playTone(125, 0.08, 'sine', 0.58), 60);
  },

  playAbility() {
    this._playTone(480, 0.05, 'triangle', 0.72);
    setTimeout(() => this._playTone(620, 0.06, 'sine', 0.72), 58);
    setTimeout(() => this._playTone(760, 0.06, 'sine', 0.66), 116);
  },

  playObjective() {
    [523, 659, 784].forEach((frequency, index) => {
      setTimeout(() => this._playTone(frequency, 0.08, 'sine', 0.74), index * 90);
    });
  },

  playTimerWarning() {
    this._playTone(320, 0.05, 'sine', 0.55);
    setTimeout(() => this._playTone(260, 0.06, 'triangle', 0.48), 100);
  },

  playTimerTick() {
    this._playTone(520, 0.02, 'sine', 0.3);
  },

  /** @param {number} _level - entre 0 et 1 */
  setVolume(level) {
    this._volume = Math.max(0, Math.min(1, level));
  },

  mute() {
    this._enabled = false;
  },

  _getContext() {
    if (!this._ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      this._ctx = new AudioContext();
    }
    return this._ctx;
  },

  // Enveloppe courte et douce pour éviter les clics secs et les pics trop agressifs.
  _playTone(frequency, duration, type, level = 1) {
    if (!this._enabled) return;

    const context = this._getContext();
    if (!context || context.state !== 'running') return;

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(this._volume * level, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  },
};
