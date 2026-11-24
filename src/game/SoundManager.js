/**
 * SoundManager.js — Dark Fantasy Procedural Web Audio Engine
 * DUNGEON RUNNER sound effects:
 *  - jump: Resonant upward wind sweep & athletic liftoff
 *  - sword: Razor-sharp metallic blade slice & whoosh with randomized pitch
 *  - magic: Sub-bass surge & arcane crystal energy blast
 *  - gameOver: Tragic gothic doom toll & heavy descending impact
 *  - hit: Crunchy weapon impact against dungeon beasts
 *  - coin: Gleaming soul coin chime
 *  - hurt: Heavy blunt impact & heart thud
 */

import GameState from '../core/GameState.js';
import EventBus from '../core/EventBus.js';

class SoundManager {
  constructor() {
    this._ctx = null;
    this._initialized = false;
    this._initUserGestureListener();
  }

  get ctx() {
    if (!this._ctx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        this._ctx = new AudioContextClass();
      }
    }
    if (this._ctx && this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }
    return this._ctx;
  }

  _initUserGestureListener() {
    const unlock = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this._initialized = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', unlock);
    };

    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('click', unlock, { once: true });
  }

  get isMuted() {
    return !!(GameState.settings?.muted);
  }

  get volume() {
    if (this.isMuted) return 0;
    return Math.max(0, Math.min(1, GameState.settings?.sfxVolume ?? 0.8));
  }

  // ══════════════════════════════════════════════════════════════
  // Event Bindings
  // ══════════════════════════════════════════════════════════════

  bindEvents() {
    EventBus.on('player:jump', () => this.playJump());
    EventBus.on('player:slash', () => this.playSword());
    EventBus.on('player:shoot', () => this.playMagic());
    EventBus.on('player:death', () => this.playGameOver());
    EventBus.on('player:hurt', () => this.playHurt());
    EventBus.on('coin:collected', () => this.playCoin());
    EventBus.on('enemy:defeated', () => this.playHit());
  }

  // ══════════════════════════════════════════════════════════════
  // Sound Synthesizers
  // ══════════════════════════════════════════════════════════════

  /**
   * JUMP: Upward wind rush + athletic spring resonance
   */
  playJump() {
    try {
      const ctx = this.ctx;
      if (!ctx || this.isMuted) return;
      const t = ctx.currentTime;
      const vol = this.volume;

      // 1. Ascending pitch tone (sine/triangle)
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(380, t + 0.16);

      oscGain.gain.setValueAtTime(0.18 * vol, t);
      oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);

      osc.start(t);
      osc.stop(t + 0.22);

      // 2. Wind whoosh rush (bandpass-filtered white noise)
      const bufSize = Math.floor(ctx.sampleRate * 0.20);
      const noiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.0;
      filter.frequency.setValueAtTime(260, t);
      filter.frequency.exponentialRampToValueAtTime(800, t + 0.18);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.12 * vol, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.20);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);

      whiteNoise.start(t);
      whiteNoise.stop(t + 0.20);
    } catch (_) {}
  }

  /**
   * SWORD ATTACK: Sharp high-frequency steel slash + whip whoosh
   */
  playSword() {
    try {
      const ctx = this.ctx;
      if (!ctx || this.isMuted) return;
      const t = ctx.currentTime;
      const vol = this.volume;

      // Subtle random pitch variation (+- 6%)
      const pitchMod = 1 + (Math.random() - 0.5) * 0.12;

      // 1. Blade air slice (downward bandpass noise sweep)
      const bufSize = Math.floor(ctx.sampleRate * 0.22);
      const noiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 3.5;
      filter.frequency.setValueAtTime(3200 * pitchMod, t);
      filter.frequency.exponentialRampToValueAtTime(450 * pitchMod, t + 0.16);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.24 * vol, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.20);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);

      whiteNoise.start(t);
      whiteNoise.stop(t + 0.20);

      // 2. High metallic steel 'clink / sheen'
      const sheen = ctx.createOscillator();
      const sheenGain = ctx.createGain();
      sheen.type = 'sine';
      sheen.frequency.setValueAtTime(2400 * pitchMod, t);
      sheen.frequency.exponentialRampToValueAtTime(900 * pitchMod, t + 0.12);

      sheenGain.gain.setValueAtTime(0.09 * vol, t);
      sheenGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      sheen.connect(sheenGain);
      sheenGain.connect(ctx.destination);

      sheen.start(t);
      sheen.stop(t + 0.14);
    } catch (_) {}
  }

  /**
   * MAGIC ATTACK: Deep arcane pulse + crystalline frequency-modulated blast
   */
  playMagic() {
    try {
      const ctx = this.ctx;
      if (!ctx || this.isMuted) return;
      const t = ctx.currentTime;
      const vol = this.volume;

      // 1. Sub-bass abyss surge (85Hz -> 40Hz)
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(85, t);
      sub.frequency.exponentialRampToValueAtTime(38, t + 0.28);

      subGain.gain.setValueAtTime(0.26 * vol, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      sub.connect(subGain);
      subGain.connect(ctx.destination);

      sub.start(t);
      sub.stop(t + 0.32);

      // 2. Arcane FM synthesis carrier + modulator (ethereal violet energy)
      const carrier = ctx.createOscillator();
      const modulator = ctx.createOscillator();
      const modGain = ctx.createGain();
      const mainGain = ctx.createGain();

      carrier.type = 'sawtooth';
      carrier.frequency.setValueAtTime(460, t);
      carrier.frequency.exponentialRampToValueAtTime(140, t + 0.25);

      modulator.type = 'sine';
      modulator.frequency.setValueAtTime(42, t);
      modulator.frequency.linearRampToValueAtTime(15, t + 0.25);

      modGain.gain.setValueAtTime(120, t);
      modGain.gain.exponentialRampToValueAtTime(10, t + 0.25);

      modulator.connect(modGain);
      modGain.connect(carrier.frequency);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, t);
      filter.frequency.exponentialRampToValueAtTime(300, t + 0.30);

      mainGain.gain.setValueAtTime(0.18 * vol, t);
      mainGain.gain.exponentialRampToValueAtTime(0.001, t + 0.30);

      carrier.connect(filter);
      filter.connect(mainGain);
      mainGain.connect(ctx.destination);

      carrier.start(t);
      modulator.start(t);
      carrier.stop(t + 0.30);
      modulator.stop(t + 0.30);
    } catch (_) {}
  }

  /**
   * LOST / GAME OVER: Tragic gothic doom toll + deep subterranean impact
   */
  playGameOver() {
    try {
      const ctx = this.ctx;
      if (!ctx || this.isMuted) return;
      const t = ctx.currentTime;
      const vol = this.volume;

      // 1. Heavy subterranean impact (120Hz -> 28Hz)
      const impact = ctx.createOscillator();
      const impactGain = ctx.createGain();
      impact.type = 'sawtooth';
      impact.frequency.setValueAtTime(120, t);
      impact.frequency.exponentialRampToValueAtTime(28, t + 0.65);

      impactGain.gain.setValueAtTime(0.35 * vol, t);
      impactGain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, t);
      filter.frequency.exponentialRampToValueAtTime(80, t + 0.85);

      impact.connect(filter);
      filter.connect(impactGain);
      impactGain.connect(ctx.destination);

      impact.start(t);
      impact.stop(t + 0.85);

      // 2. Gothic Bell of Doom (Diminished tritone chord tones: 110Hz, 155.5Hz)
      const freqs = [110, 155.5, 220]; // A2, Eb3 (tritone/diabolus in musica), A3
      freqs.forEach((freq, idx) => {
        const bell = ctx.createOscillator();
        const bellGain = ctx.createGain();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(freq, t + 0.08);

        // Slow haunting ring-out (1.5s decay)
        const initVol = (idx === 1 ? 0.14 : 0.18) * vol;
        bellGain.gain.setValueAtTime(0, t);
        bellGain.gain.linearRampToValueAtTime(initVol, t + 0.10);
        bellGain.gain.exponentialRampToValueAtTime(0.0008, t + 1.6);

        bell.connect(bellGain);
        bellGain.connect(ctx.destination);

        bell.start(t + 0.08);
        bell.stop(t + 1.65);
      });
    } catch (_) {}
  }

  /**
   * HIT: Crunchy sword/magic impact spark
   */
  playHit() {
    try {
      const ctx = this.ctx;
      if (!ctx || this.isMuted) return;
      const t = ctx.currentTime;
      const vol = this.volume;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(60, t + 0.09);

      gain.gain.setValueAtTime(0.16 * vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.10);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      osc.stop(t + 0.10);
    } catch (_) {}
  }

  /**
   * COIN: Gleaming soul coin chime
   */
  playCoin() {
    try {
      const ctx = this.ctx;
      if (!ctx || this.isMuted) return;
      const t = ctx.currentTime;
      const vol = this.volume;

      // Bright crystalline arpeggio (E6 -> A6)
      const f1 = 1318.5;
      const f2 = 1760.0;

      const o1 = ctx.createOscillator();
      const g1 = ctx.createGain();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(f1, t);
      g1.gain.setValueAtTime(0.10 * vol, t);
      g1.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o1.connect(g1);
      g1.connect(ctx.destination);
      o1.start(t);
      o1.stop(t + 0.12);

      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(f2, t + 0.05);
      g2.gain.setValueAtTime(0.12 * vol, t + 0.05);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o2.connect(g2);
      g2.connect(ctx.destination);
      o2.start(t + 0.05);
      o2.stop(t + 0.22);
    } catch (_) {}
  }

  /**
   * HURT: Player takes damage thud
   */
  playHurt() {
    try {
      const ctx = this.ctx;
      if (!ctx || this.isMuted) return;
      const t = ctx.currentTime;
      const vol = this.volume;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.18);

      gain.gain.setValueAtTime(0.22 * vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.20);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      osc.stop(t + 0.20);
    } catch (_) {}
  }
}

export const sounds = new SoundManager();
export default sounds;
