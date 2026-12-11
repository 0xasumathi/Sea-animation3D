/* Web Audio API: procedural ambience per level + gameplay SFX. No audio files. */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambGain = null;
    this.ambNodes = [];
    this.ambTimer = null;
    this.ambKind = null;
    this.volume = 0.7;
    this.muted = false;
    this.started = false;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    this.started = true;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }

  _osc(type, freq, t0, dur, gainVal, dest) {
    if (!this.ctx) return null;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }

  _noiseBuffer(seconds = 2) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _noiseBurst(dur, filterFreq, gainVal, type = 'bandpass') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this._noiseBuffer(dur);
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur);
  }

  /* -------- SFX -------- */
  play(name) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'coin': this._osc('sine', 1320, t, 0.18, 0.18); this._osc('sine', 1760, t + 0.07, 0.28, 0.15); break;
      case 'key': [880, 1174, 1568].forEach((f, i) => this._osc('triangle', f, t + i * 0.09, 0.3, 0.16)); break;
      case 'crystal': [1046, 1318, 1568, 2093].forEach((f, i) => this._osc('sine', f, t + i * 0.08, 0.45, 0.12)); break;
      case 'fruit': this._osc('sine', 523, t, 0.15, 0.15); this._osc('sine', 784, t + 0.1, 0.25, 0.15); break;
      case 'jump': this._osc('sine', 380, t, 0.22, 0.12); break;
      case 'land': this._noiseBurst(0.12, 300, 0.16, 'lowpass'); break;
      case 'footstep': this._noiseBurst(0.07, 500, 0.07, 'lowpass'); break;
      case 'door': this._noiseBurst(1.1, 180, 0.3, 'lowpass'); this._osc('sawtooth', 65, t, 1.0, 0.08); break;
      case 'locked': this._osc('square', 160, t, 0.16, 0.12); this._osc('square', 140, t + 0.18, 0.2, 0.12); break;
      case 'puzzleOk': [523, 659, 784, 1046].forEach((f, i) => this._osc('triangle', f, t + i * 0.11, 0.5, 0.16)); break;
      case 'puzzleBad': this._osc('sawtooth', 220, t, 0.3, 0.12); this._osc('sawtooth', 185, t + 0.15, 0.35, 0.1); break;
      case 'symbol': this._osc('sine', 990, t, 0.18, 0.14); break;
      case 'mission': [659, 880, 1318].forEach((f, i) => this._osc('triangle', f, t + i * 0.1, 0.4, 0.15)); break;
      case 'hurt': this._osc('sawtooth', 300, t, 0.2, 0.15); break;
      case 'victory': [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => this._osc('triangle', f, t + i * 0.16, 0.7, 0.18)); break;
      case 'chest': this._noiseBurst(0.8, 400, 0.2, 'lowpass'); [392, 523, 659, 1046].forEach((f, i) => this._osc('sine', f, t + 0.25 + i * 0.14, 0.8, 0.14)); break;
      case 'click': this._osc('sine', 700, t, 0.08, 0.1); break;
      default: break;
    }
  }

  /* -------- Ambience loops per level -------- */
  startAmbience(kind) {
    if (!this.ctx) return;
    if (this.ambKind === kind && this.ambNodes.length) return;
    this.stopAmbience();
    this.ambKind = kind;
    const ctx = this.ctx;
    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = kind === 'cave' ? 0.10 : 0.16;
    this.ambGain.connect(this.master);

    // Looped filtered noise bed (wind / water / cave air)
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer(4); src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = kind === 'forest' ? 900 : kind === 'cave' ? 320 : kind === 'temple' ? 240 : 500;
    const ng = ctx.createGain(); ng.gain.value = 0.5;
    src.connect(f); f.connect(ng); ng.connect(this.ambGain);
    src.start();
    this.ambNodes.push(src);

    if (kind === 'temple' || kind === 'treasure') {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = kind === 'temple' ? 98 : 130.8;
      const og = ctx.createGain(); og.gain.value = 0.35;
      o.connect(og); og.connect(this.ambGain); o.start();
      this.ambNodes.push(o);
    }

    // Periodic character sounds: birds (forest), drips (cave), chimes (treasure)
    const tick = () => {
      if (!this.ctx || this.ambKind !== kind) return;
      const t = this.ctx.currentTime;
      if (kind === 'forest' && Math.random() < 0.75) {
        const base = 2200 + Math.random() * 1600;
        for (let i = 0; i < 3; i++) this._osc('sine', base + i * 180, t + i * 0.12, 0.09, 0.05, this.ambGain);
      } else if (kind === 'cave') {
        this._osc('sine', 1400 + Math.random() * 500, t, 0.12, 0.05, this.ambGain);
        this._osc('sine', 900, t + 0.35, 0.2, 0.03, this.ambGain);
      } else if (kind === 'treasure') {
        this._osc('sine', 1568 + Math.random() * 800, t, 0.5, 0.035, this.ambGain);
      }
    };
    this.ambTimer = setInterval(tick, kind === 'forest' ? 2600 : 3400);
  }

  stopAmbience() {
    for (const n of this.ambNodes) { try { n.stop(); } catch { /* already stopped */ } }
    this.ambNodes = [];
    if (this.ambGain) { try { this.ambGain.disconnect(); } catch { /* ok */ } this.ambGain = null; }
    if (this.ambTimer) { clearInterval(this.ambTimer); this.ambTimer = null; }
    this.ambKind = null;
  }
}
