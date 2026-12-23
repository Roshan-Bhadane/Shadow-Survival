// Dual-mode Web Audio manager with WAV preload + instant procedural horror synth fallback.

import { clamp } from '../utils/math.js';

const SFX_LIST = [
  'pistol',
  'shotgun',
  'rifle',
  'sniper',
  'hmg',
  'reload',
  'empty',
  'zombie_growl',
  'zombie_hit',
  'zombie_die',
  'player_hurt',
  'pickup_health',
  'pickup_ammo',
  'pickup_generic',
  'boss_roar',
  'boss_die',
  'wave_clear',
  'gameover',
  'click',
  'buy'
];

const SFX_ALIASES = {
  button_click: 'click',
  player_hit: 'player_hurt',
  pickup: 'pickup_generic',
  victory: 'wave_clear',
  wave_start: 'wave_clear',
  coin: 'buy'
};

const SFX_THROTTLE_MS = {
  zombie_hit: 45,
  zombie_die: 55,
  pistol: 35,
  rifle: 35,
  hmg: 32,
  shotgun: 45,
  sniper: 60,
  empty: 120,
  player_hurt: 90,
  pickup_health: 50,
  pickup_ammo: 50,
  pickup_generic: 50,
  buy: 45,
  zombie_growl: 450
};

export function resolveSfxKey(name) {
  if (typeof name !== 'string' || !name) return '';
  return SFX_ALIASES[name] || name;
}

export function getThrottleMs(name) {
  const canonicalKey = resolveSfxKey(name);
  return SFX_THROTTLE_MS[canonicalKey] || 0;
}

export class AudioManager {
  constructor(saveManager = null) {
    this.saveManager = saveManager;
    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;
    this.buffers = new Map();
    this.preloadingStarted = false;

    this.currentTrack = null;
    this.desiredTrack = null;
    this.musicTimers = [];
    this.musicNodes = [];
    this.musicStep = 0;

    this.lastPlayedAt = new Map();
    this.destroyed = false;
  }

  _getSettings() {
    const s = this.saveManager?.getSettings?.();
    return {
      musicEnabled: s ? Boolean(s.musicEnabled) : true,
      sfxEnabled: s ? Boolean(s.sfxEnabled) : true,
      musicVolume: s && Number.isFinite(s.musicVolume) ? clamp(s.musicVolume, 0, 1) : 0.45,
      sfxVolume: s && Number.isFinite(s.sfxVolume) ? clamp(s.sfxVolume, 0, 1) : 0.72
    };
  }

  _ensureContext() {
    if (this.destroyed) return null;
    if (this.ctx) return this.ctx;

    const win = typeof globalThis !== 'undefined' ? globalThis.window : null;
    if (!win) return null;
    const AudioCtx = win.AudioContext || win.webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this._createNoiseBuffer();
      this.applyVolumes();
      this._preloadWavs();
      return this.ctx;
    } catch {
      this.ctx = null;
      return null;
    }
  }

  _createNoiseBuffer() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 1.2);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  _preloadWavs() {
    if (this.preloadingStarted || !this.ctx || typeof fetch !== 'function') return;
    this.preloadingStarted = true;

    for (const name of SFX_LIST) {
      const url = `./assets/audio/${name}.wav`;
      fetch(url)
        .then((res) => {
          if (!res.ok) return null;
          return res.arrayBuffer();
        })
        .then((arr) => {
          if (!arr || !this.ctx || this.destroyed) return null;
          return this.ctx.decodeAudioData(arr.slice(0));
        })
        .then((decoded) => {
          if (decoded && !this.destroyed) {
            this.buffers.set(name, decoded);
          }
        })
        .catch(() => {
          // Instant procedural fallback handles missing/failed WAV files gracefully.
        });
    }
  }

  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx
        .resume()
        .then(() => {
          if (!this.destroyed && this.desiredTrack && this.currentTrack !== this.desiredTrack) {
            this.refreshMusicState();
          }
        })
        .catch(() => {});
    } else if (this.desiredTrack && this.currentTrack !== this.desiredTrack) {
      this.refreshMusicState();
    }
  }

  applyVolumes() {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const { musicEnabled, sfxEnabled, musicVolume, sfxVolume } = this._getSettings();
    const now = this.ctx.currentTime;
    const targetMusic = musicEnabled ? musicVolume * 0.42 : 0;
    const targetSfx = sfxEnabled ? sfxVolume * 0.85 : 0;

    try {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(targetMusic, now, 0.04);
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.02);
    } catch {
      this.musicGain.gain.value = targetMusic;
      this.sfxGain.gain.value = targetSfx;
    }
  }

  playMusic(track = 'menu') {
    if (this.destroyed) return;
    this.desiredTrack = track === 'game' ? 'game' : 'menu';
    this.refreshMusicState();
  }

  refreshMusicState() {
    if (this.destroyed) return;
    const { musicEnabled } = this._getSettings();
    this.applyVolumes();

    if (!musicEnabled || !this.desiredTrack) {
      this.stopMusic(false);
      return;
    }

    const ctx = this._ensureContext();
    if (!ctx || ctx.state !== 'running') {
      return;
    }

    if (this.currentTrack === this.desiredTrack) {
      return;
    }

    this.stopMusic(false);
    this.currentTrack = this.desiredTrack;
    this.musicStep = 0;

    if (this.currentTrack === 'menu') {
      this._startMenuMusic(ctx);
    } else {
      this._startGameMusic(ctx);
    }
  }

  stopMusic(clearDesired = true) {
    if (clearDesired) {
      this.desiredTrack = null;
    }
    this.currentTrack = null;

    for (const timer of this.musicTimers) {
      clearInterval(timer);
    }
    this.musicTimers = [];

    for (const node of this.musicNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
        if (typeof node.disconnect === 'function') node.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.musicNodes = [];
  }

  _startMenuMusic(ctx) {
    // Low tense horror drone
    const droneOsc1 = ctx.createOscillator();
    const droneOsc2 = ctx.createOscillator();
    const droneFilter = ctx.createBiquadFilter();
    const droneGain = ctx.createGain();

    droneOsc1.type = 'sawtooth';
    droneOsc1.frequency.value = 55; // A1
    droneOsc2.type = 'triangle';
    droneOsc2.frequency.value = 82.41; // E2

    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 170;
    droneFilter.Q.value = 2.5;

    droneGain.gain.value = 0.22;

    droneOsc1.connect(droneFilter);
    droneOsc2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.musicGain);

    droneOsc1.start();
    droneOsc2.start();
    this.musicNodes.push(droneOsc1, droneOsc2, droneFilter, droneGain);

    // Subtle heartbeat + eerie sparse minor piano notes
    const notes = [220, 207.65, 196, 261.63, 246.94, 164.81]; // A3, Ab3, G3, C4, B3, E3
    const timer = setInterval(() => {
      if (!this.ctx || this.currentTrack !== 'menu' || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.musicStep;
      this.musicStep += 1;

      // Heartbeat thump every 2 steps
      if (step % 2 === 0) {
        this._musicThump(now, 52, 0.28, 0.22);
        this._musicThump(now + 0.26, 46, 0.2, 0.18);
      }

      // Haunting piano pluck every 3 steps
      if (step % 3 === 1) {
        const freq = notes[Math.floor(step / 3) % notes.length];
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, now);
        filter.frequency.exponentialRampToValueAtTime(220, now + 1.8);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 2.2);
      }
    }, 950);

    this.musicTimers.push(timer);
  }

  _startGameMusic(ctx) {
    // Sub-bass pad underneath industrial pulse
    const padOsc = ctx.createOscillator();
    const padFilter = ctx.createBiquadFilter();
    const padGain = ctx.createGain();

    padOsc.type = 'sawtooth';
    padOsc.frequency.value = 41.2; // E1
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 140;
    padGain.gain.value = 0.2;

    padOsc.connect(padFilter);
    padFilter.connect(padGain);
    padGain.connect(this.musicGain);
    padOsc.start();
    this.musicNodes.push(padOsc, padFilter, padGain);

    // Driving dark survival pulse (~118 BPM 8th-note feel)
    const bassPattern = [82.41, 82.41, 98.0, 82.41, 103.83, 98.0, 73.42, 82.41];
    const timer = setInterval(() => {
      if (!this.ctx || this.currentTrack !== 'game' || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.musicStep;
      this.musicStep += 1;

      const freq = bassPattern[step % bassPattern.length];
      // Pulsing bass note
      const bass = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(95, now + 0.21);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

      bass.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      bass.start(now);
      bass.stop(now + 0.25);

      // Kick every 2nd step
      if (step % 2 === 0) {
        this._musicThump(now, 92, 0.34, 0.17);
      }

      // Metallic hi-hat pulse off-beat
      if (step % 2 === 1 && this.noiseBuffer) {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 5200;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.055, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        noise.connect(hp);
        hp.connect(nGain);
        nGain.connect(this.musicGain);
        noise.start(now);
        noise.stop(now + 0.06);
      }
    }, 255);

    this.musicTimers.push(timer);
  }

  _musicThump(startTime, freq, volume, duration) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.45, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.42, startTime + duration);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration + 0.03);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.04);
  }

  playSfx(name, opts = {}) {
    if (this.destroyed) return;
    const { sfxEnabled } = this._getSettings();
    if (!sfxEnabled) return;

    const canonicalKey = resolveSfxKey(name);
    if (!canonicalKey) return;

    const minGap = getThrottleMs(canonicalKey);
    const nowMs = Date.now();
    if (minGap > 0) {
      const last = this.lastPlayedAt.get(canonicalKey) || 0;
      if (nowMs - last < minGap) return;
      this.lastPlayedAt.set(canonicalKey, nowMs);
    }

    const ctx = this._ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const volume = clamp(Number.isFinite(opts.volume) ? opts.volume : 1, 0, 1.5);
    const pitch = clamp(Number.isFinite(opts.pitch) ? opts.pitch : 1, 0.5, 2.0);

    const decoded = this.buffers.get(canonicalKey);
    if (decoded) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.value = pitch;
        const gain = ctx.createGain();
        gain.gain.value = volume;
        src.connect(gain);
        gain.connect(this.sfxGain);
        src.start();
        return;
      } catch {
        // Fall through to procedural synth fallback.
      }
    }

    this._playSynthFallback(canonicalKey, volume, pitch);
  }

  _noiseBurst(duration, freq, q, type, volume, pitch = 1, delay = 0) {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq * pitch, now);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  _tone(type, fStart, fEnd, duration, volume, delay = 0) {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), now + duration);
    gain.gain.setValueAtTime(Math.max(0.001, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _playSynthFallback(canonicalKey, volume, pitch) {
    switch (canonicalKey) {
      case 'pistol':
        this._noiseBurst(0.11, 1450, 0.9, 'bandpass', 0.45 * volume, pitch);
        this._tone('triangle', 220 * pitch, 60 * pitch, 0.09, 0.36 * volume);
        break;
      case 'shotgun':
        this._noiseBurst(0.28, 720, 0.6, 'lowpass', 0.72 * volume, pitch);
        this._tone('sawtooth', 165 * pitch, 38 * pitch, 0.22, 0.55 * volume);
        break;
      case 'rifle':
        this._noiseBurst(0.095, 1900, 1.0, 'bandpass', 0.42 * volume, pitch);
        this._tone('square', 195 * pitch, 55 * pitch, 0.08, 0.28 * volume);
        break;
      case 'sniper':
        this._noiseBurst(0.32, 1100, 0.7, 'bandpass', 0.7 * volume, pitch);
        this._tone('sawtooth', 320 * pitch, 34 * pitch, 0.26, 0.52 * volume);
        break;
      case 'hmg':
        this._noiseBurst(0.085, 1300, 0.85, 'bandpass', 0.38 * volume, pitch);
        this._tone('sawtooth', 150 * pitch, 48 * pitch, 0.075, 0.3 * volume);
        break;
      case 'reload':
        this._tone('square', 420 * pitch, 620 * pitch, 0.06, 0.16 * volume, 0);
        this._tone('square', 520 * pitch, 310 * pitch, 0.07, 0.18 * volume, 0.13);
        break;
      case 'empty':
        this._tone('square', 780 * pitch, 420 * pitch, 0.035, 0.15 * volume);
        break;
      case 'zombie_growl':
        this._noiseBurst(0.38, 280, 1.6, 'bandpass', 0.28 * volume, pitch);
        this._tone('sawtooth', 96 * pitch, 62 * pitch, 0.42, 0.26 * volume);
        this._tone('triangle', 124 * pitch, 78 * pitch, 0.3, 0.16 * volume, 0.08);
        break;
      case 'zombie_hit':
        this._noiseBurst(0.075, 620, 1.2, 'bandpass', 0.28 * volume, pitch);
        this._tone('triangle', 145 * pitch, 72 * pitch, 0.07, 0.2 * volume);
        break;
      case 'zombie_die':
        this._noiseBurst(0.2, 420, 1.1, 'lowpass', 0.34 * volume, pitch);
        this._tone('sawtooth', 175 * pitch, 54 * pitch, 0.24, 0.24 * volume);
        break;
      case 'player_hurt':
        this._noiseBurst(0.16, 480, 0.8, 'lowpass', 0.5 * volume, pitch);
        this._tone('sawtooth', 135 * pitch, 42 * pitch, 0.18, 0.45 * volume);
        break;
      case 'pickup_health':
        this._tone('sine', 440 * pitch, 659.25 * pitch, 0.11, 0.24 * volume, 0);
        this._tone('sine', 659.25 * pitch, 880 * pitch, 0.16, 0.26 * volume, 0.07);
        this._tone('triangle', 880 * pitch, 1046.5 * pitch, 0.18, 0.18 * volume, 0.13);
        break;
      case 'pickup_ammo':
        this._noiseBurst(0.055, 2200, 1.8, 'bandpass', 0.24 * volume, pitch, 0);
        this._tone('square', 360 * pitch, 540 * pitch, 0.055, 0.18 * volume, 0);
        this._tone('square', 640 * pitch, 480 * pitch, 0.06, 0.16 * volume, 0.065);
        break;
      case 'pickup_generic':
        this._tone('triangle', 520 * pitch, 780 * pitch, 0.1, 0.26 * volume, 0);
        this._tone('triangle', 780 * pitch, 1040 * pitch, 0.14, 0.26 * volume, 0.08);
        break;
      case 'boss_roar':
        this._noiseBurst(0.75, 310, 1.4, 'bandpass', 0.55 * volume, pitch);
        this._tone('sawtooth', 118 * pitch, 38 * pitch, 0.78, 0.52 * volume);
        break;
      case 'boss_die':
        this._noiseBurst(0.95, 260, 0.9, 'lowpass', 0.65 * volume, pitch, 0);
        this._tone('sawtooth', 132 * pitch, 28 * pitch, 0.9, 0.55 * volume, 0);
        this._tone('triangle', 82 * pitch, 30 * pitch, 0.65, 0.42 * volume, 0.22);
        this._noiseBurst(0.45, 520, 1.1, 'bandpass', 0.34 * volume, pitch, 0.3);
        break;
      case 'wave_clear':
        this._tone('triangle', 392 * pitch, 523.25 * pitch, 0.18, 0.26 * volume, 0);
        this._tone('triangle', 523.25 * pitch, 659.25 * pitch, 0.2, 0.28 * volume, 0.15);
        this._tone('triangle', 659.25 * pitch, 783.99 * pitch, 0.42, 0.3 * volume, 0.3);
        break;
      case 'gameover':
        this._tone('sawtooth', 196, 146.83, 0.32, 0.26 * volume, 0);
        this._tone('sawtooth', 146.83, 110, 0.36, 0.26 * volume, 0.26);
        this._tone('triangle', 110, 55, 0.68, 0.3 * volume, 0.52);
        break;
      case 'click':
        this._tone('triangle', 640 * pitch, 460 * pitch, 0.045, 0.16 * volume);
        break;
      case 'buy':
        this._tone('sine', 980 * pitch, 1320 * pitch, 0.08, 0.2 * volume, 0);
        this._tone('sine', 1320 * pitch, 1568 * pitch, 0.12, 0.18 * volume, 0.055);
        break;
      default:
        this._tone('triangle', 440 * pitch, 300 * pitch, 0.06, 0.14 * volume);
        break;
    }
  }

  destroy() {
    this.destroyed = true;
    this.stopMusic(true);
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.buffers.clear();
  }
}

export default AudioManager;
