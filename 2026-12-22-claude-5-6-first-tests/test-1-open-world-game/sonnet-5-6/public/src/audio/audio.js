// All sound is synthesised here with WebAudio: ambience, effects and the music bus.
import { Music } from './music.js';
import { clamp, saturate } from '../core/math.js';

const NOTE = [293.66, 329.63, 369.99, 440.0, 493.88]; // the five singing stones

export class Sound {
  constructor() {
    this.ctx = null;
    this.volumes = { master: 0.8, music: 0.55, sfx: 0.85 };
    this.listener = { x: 0, z: 0, yaw: 0 };
    this.clock = { bird: 2, cricket: 1, owl: 12, fire: 0, drip: 0, lap: 0 };
    this.music = null;
  }

  // Must be called from a click or key press.
  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx = new Ctx());
    const gain = (v, to) => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    comp.connect(ctx.destination);
    this.master = gain(this.volumes.master, comp);
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 19000;
    this.muffle.connect(this.master);
    this.sfxBus = gain(this.volumes.sfx, this.muffle);
    this.ambBus = gain(this.volumes.sfx, this.muffle);
    this.musicBus = gain(this.volumes.music, this.master);

    // a synthetic hall: decaying noise, darker towards the tail
    const len = ctx.sampleRate * 3.2;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.75 - t * 0.6);
        d[i] = lp * Math.pow(1 - t, 2.8);
      }
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    this.reverb.connect(gain(0.55, this.master));
    this.send = gain(1, this.reverb);

    const make = (seconds, fn) => {
      const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      fn(b.getChannelData(0));
      return b;
    };
    this.white = make(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    this.pink = make(4, (d) => {
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.17;
      }
    });
    this.brown = make(4, (d) => {
      let v = 0;
      for (let i = 0; i < d.length; i++) {
        v = (v + (Math.random() * 2 - 1) * 0.02) / 1.02;
        d[i] = v * 3.4;
      }
    });

    const loop = (buffer, type, freq, q = 0.7) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = gain(0, this.ambBus);
      src.connect(f);
      f.connect(g);
      src.start(0, Math.random() * buffer.duration);
      return { gain: g.gain, freq: f.frequency };
    };
    this.wind = loop(this.brown, 'bandpass', 380, 0.6);
    this.rush = loop(this.pink, 'bandpass', 900, 0.9);
    this.rain = loop(this.pink, 'highpass', 900);
    this.rainLow = loop(this.brown, 'lowpass', 700);
    this.water = loop(this.pink, 'lowpass', 520);
    this.music = new Music(this);
  }

  setVolumes(v) {
    Object.assign(this.volumes, v);
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.sfxBus.gain.value = this.volumes.sfx;
    this.ambBus.gain.value = this.volumes.sfx;
    this.musicBus.gain.value = this.volumes.music;
  }

  suspend(on) {
    if (!this.ctx) return;
    if (on) this.ctx.suspend();
    else this.ctx.resume();
  }

  // Stereo position and loudness of a point in the world.
  place(pos, reach = 40) {
    if (!pos) return { pan: 0, level: 1 };
    const dx = pos.x - this.listener.x, dz = pos.z - this.listener.z;
    const d = Math.hypot(dx, dz);
    const right = -dx * Math.cos(this.listener.yaw) + dz * Math.sin(this.listener.yaw);
    return { pan: clamp(right / Math.max(4, d), -0.85, 0.85), level: 1 / (1 + d / reach) };
  }

  output(node, { bus = this.sfxBus, pan = 0, reverb = 0 } = {}) {
    let out = node;
    if (pan) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      out = p;
    }
    out.connect(bus);
    if (reverb) {
      const g = this.ctx.createGain();
      g.gain.value = reverb;
      out.connect(g);
      g.connect(this.send);
    }
  }

  tone({ freq, to, type = 'sine', at = 0, attack = 0.008, hold = 0, decay = 0.3, gain = 0.2, vibrato = 0, lowpass, ...out }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + hold + decay);
    if (vibrato) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 5.2;
      depth.gain.value = vibrato;
      lfo.connect(depth);
      depth.connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + attack + hold + decay + 0.1);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay);
    if (lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      o.connect(f);
      f.connect(g);
    } else o.connect(g);
    this.output(g, out);
    o.start(t);
    o.stop(t + attack + hold + decay + 0.05);
  }

  burst({ buffer = this.white, type = 'bandpass', freq = 1000, to, q = 1, at = 0, attack = 0.004, decay = 0.15, gain = 0.2, ...out }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f);
    f.connect(g);
    this.output(g, out);
    src.start(t, Math.random() * Math.max(0, src.buffer.duration - decay - attack - 0.1), attack + decay + 0.05);
  }

  bell(freq, { at = 0, gain = 0.16, decay = 2.2, pan = 0, reverb = 0.55 } = {}) {
    for (const [mult, amp, len] of [[1, 1, 1], [2.01, 0.42, 0.65], [3.0, 0.2, 0.4], [4.23, 0.12, 0.22]]) {
      this.tone({ freq: freq * mult, at, gain: gain * amp, attack: 0.004, decay: decay * len, pan, reverb });
    }
  }

  // ------------------------------------------------------------- effects
  step(surface, speed) {
    const g = 0.09 + Math.min(0.1, speed * 0.011);
    const v = 0.85 + Math.random() * 0.3;
    switch (surface) {
      case 'stone': this.burst({ freq: 1900 * v, q: 1.6, decay: 0.07, gain: g }); this.burst({ freq: 320 * v, q: 2, decay: 0.06, gain: g * 0.9 }); break;
      case 'wood': this.tone({ freq: 150 * v, to: 90, decay: 0.09, gain: g * 1.3 }); this.burst({ freq: 900 * v, q: 3, decay: 0.05, gain: g * 0.8 }); break;
      case 'sand': this.burst({ buffer: this.pink, type: 'highpass', freq: 1500 * v, decay: 0.13, gain: g * 0.9, attack: 0.02 }); break;
      case 'snow': this.burst({ freq: 3300 * v, q: 0.8, decay: 0.12, gain: g * 0.55, attack: 0.025 }); this.burst({ buffer: this.pink, type: 'lowpass', freq: 600, decay: 0.1, gain: g }); break;
      case 'water': this.burst({ freq: 1200 * v, to: 420, q: 0.8, decay: 0.2, gain: g * 1.1, attack: 0.015, reverb: 0.1 }); break;
      default: this.burst({ buffer: this.pink, freq: 2600 * v, q: 0.6, decay: 0.1, gain: g, attack: 0.012 }); this.burst({ buffer: this.brown, type: 'lowpass', freq: 300, decay: 0.07, gain: g * 1.2 });
    }
  }

  jump() { this.burst({ buffer: this.pink, freq: 500, to: 1500, q: 0.8, decay: 0.16, gain: 0.1, attack: 0.02 }); }

  land(speed) {
    const k = saturate((speed - 3) / 18);
    this.tone({ freq: 130, to: 50, decay: 0.16, gain: 0.12 + k * 0.4 });
    this.burst({ buffer: this.pink, type: 'lowpass', freq: 1400, decay: 0.18, gain: 0.1 + k * 0.25 });
  }

  splash(k = 1) {
    this.burst({ freq: 1800, to: 300, q: 0.5, decay: 0.45 * k + 0.15, gain: 0.22 * k + 0.04, attack: 0.01, reverb: 0.2 });
    for (let i = 0; i < 5 * k; i++) this.tone({ freq: 400 + Math.random() * 600, to: 900 + Math.random() * 900, at: 0.04 + Math.random() * 0.35, decay: 0.06, gain: 0.035 });
  }

  stroke() { this.burst({ buffer: this.pink, freq: 900, to: 350, q: 0.7, decay: 0.34, attack: 0.08, gain: 0.12 }); }
  scrape() { this.burst({ freq: 700 + Math.random() * 900, q: 1.4, decay: 0.09, gain: 0.07, attack: 0.02 }); }
  grab() { this.burst({ freq: 420, q: 1.5, decay: 0.09, gain: 0.16 }); }

  sail(open) {
    this.burst({ buffer: this.pink, type: 'lowpass', freq: open ? 2400 : 1400, to: 400, decay: open ? 0.34 : 0.2, gain: open ? 0.3 : 0.16, attack: 0.012 });
    if (open) this.burst({ freq: 300, q: 1, at: 0.09, decay: 0.12, gain: 0.14 });
  }

  chime() { [587.33, 739.99, 880, 1174.7].forEach((f, i) => this.bell(f, { at: i * 0.07, gain: 0.09, decay: 1.6 })); }
  discovery() { [392, 493.88, 587.33, 739.99].forEach((f, i) => this.tone({ freq: f, type: 'triangle', at: i * 0.13, attack: 0.02, decay: 1.5, gain: 0.09, reverb: 0.5 })); }

  vessel() {
    [293.66, 369.99, 440, 587.33, 739.99, 880].forEach((f, i) => this.bell(f, { at: i * 0.11, gain: 0.11, decay: 2.4 }));
  }

  beacon() {
    this.tone({ freq: 55, to: 36, attack: 0.05, decay: 2.8, gain: 0.5 });
    this.burst({ buffer: this.pink, type: 'lowpass', freq: 200, to: 5000, decay: 2.4, attack: 1.0, gain: 0.3, reverb: 0.4 });
    for (const [i, f] of [146.83, 220, 293.66, 369.99, 440, 587.33].entries()) {
      this.tone({ freq: f, type: 'sawtooth', lowpass: 1600, at: 0.9 + i * 0.05, attack: 1.0, hold: 1.4, decay: 3.2, gain: 0.038, reverb: 0.7, vibrato: f * 0.004 });
    }
    [1174.7, 1479.98, 1760, 2349.3].forEach((f, i) => this.bell(f, { at: 1.3 + i * 0.17, gain: 0.05, decay: 3 }));
  }

  chest() {
    this.tone({ freq: 90, to: 180, type: 'sawtooth', lowpass: 700, decay: 0.5, attack: 0.1, gain: 0.08 });
    this.burst({ freq: 500, q: 3, decay: 0.1, gain: 0.2 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.bell(f, { at: 0.35 + i * 0.1, gain: 0.08 }));
  }

  page() { this.burst({ freq: 3200, q: 0.7, decay: 0.22, gain: 0.09, attack: 0.06 }); }
  pick() { this.burst({ freq: 2400, q: 2, decay: 0.08, gain: 0.12 }); this.bell(880, { gain: 0.05, decay: 0.6, reverb: 0.2 }); }
  click() { this.tone({ freq: 660, decay: 0.07, gain: 0.07 }); }
  talk() { for (let i = 0; i < 3; i++) this.tone({ freq: 220 + Math.random() * 130, type: 'triangle', at: i * 0.09, decay: 0.08, gain: 0.06, lowpass: 1200 }); }
  tonic() { for (let i = 0; i < 6; i++) this.tone({ freq: 300 + i * 90 + Math.random() * 60, to: 700 + i * 100, at: i * 0.07, decay: 0.09, gain: 0.07 }); }
  wrong() { this.tone({ freq: 140, type: 'square', lowpass: 500, decay: 0.45, gain: 0.08 }); this.tone({ freq: 149, type: 'square', lowpass: 500, decay: 0.45, gain: 0.08 }); }
  tired() { this.burst({ buffer: this.pink, type: 'lowpass', freq: 700, decay: 0.45, attack: 0.15, gain: 0.14 }); }
  ring(i) { this.bell(587.33 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14][i % 7] / 12), { gain: 0.11, decay: 1.2 }); }
  starfall(pos) {
    const p = this.place(pos, 400);
    this.tone({ freq: 2400, to: 220, attack: 0.3, decay: 2.9, gain: 0.07, pan: p.pan, reverb: 0.8 });
    this.tone({ freq: 3600, to: 330, attack: 0.4, decay: 2.8, gain: 0.03, pan: p.pan, reverb: 0.8 });
  }
  impact(pos) {
    const p = this.place(pos, 400);
    this.tone({ freq: 80, to: 30, decay: 1.6, gain: 0.45 * p.level + 0.1, pan: p.pan, reverb: 0.6 });
    [880, 1318.5, 1760].forEach((f, i) => this.bell(f, { at: 0.2 + i * 0.2, gain: 0.07, pan: p.pan, decay: 3 }));
  }
  note(i, pos, loud = 1) {
    const p = this.place(pos, 30);
    this.bell(NOTE[i], { gain: 0.24 * loud * (0.35 + 0.65 * p.level), pan: p.pan, decay: 2.6 });
  }

  thunder(distance) {
    const near = saturate(1 - distance / 500);
    if (near > 0.45) this.burst({ type: 'highpass', freq: 1400, decay: 0.25, gain: 0.3 * near });
    for (let i = 0; i < 4; i++) {
      this.burst({ buffer: this.brown, type: 'lowpass', freq: 180 + near * 500, to: 70, at: i * 0.28 + Math.random() * 0.2, attack: 0.05, decay: 1.4 + Math.random(), gain: 0.32 + near * 0.3, reverb: 0.35 });
    }
  }

  // ------------------------------------------------------------- ambience
  bird(kind) {
    const pan = Math.random() * 1.4 - 0.7, g = 0.018 + Math.random() * 0.025;
    const base = [2600, 3400, 2100, 4100][kind];
    if (kind === 0) for (let i = 0; i < 3 + Math.random() * 3; i++) this.tone({ freq: base, to: base * 1.45, at: i * 0.12, decay: 0.07, gain: g, pan, reverb: 0.3, bus: this.ambBus });
    else if (kind === 1) for (let i = 0; i < 2; i++) this.tone({ freq: base * (i ? 0.8 : 1), to: base * (i ? 0.78 : 0.98), at: i * 0.26, attack: 0.03, decay: 0.2, gain: g, pan, reverb: 0.4, bus: this.ambBus });
    else if (kind === 2) for (let i = 0; i < 6; i++) this.tone({ freq: base * (1 + Math.random() * 0.5), to: base * (1 + Math.random() * 0.3), at: i * 0.085, decay: 0.05, gain: g * 0.9, pan, reverb: 0.3, bus: this.ambBus });
    else this.tone({ freq: base, to: base * 0.62, attack: 0.02, decay: 0.45, gain: g * 0.8, pan, reverb: 0.45, bus: this.ambBus, vibrato: 90 });
  }

  update(dt, env) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const set = (param, v, k = 0.25) => param.setTargetAtTime(v, t, k);
    const gust = 0.75 + Math.sin(t * 0.37) * 0.17 + Math.sin(t * 0.91) * 0.1;
    set(this.muffle.frequency, env.underwater ? 420 : 19000, 0.08);
    const height = saturate((env.altitude - 25) / 120);
    set(this.wind.gain, (0.035 + env.wind * 0.085 + height * 0.11) * gust);
    set(this.wind.freq, 260 + env.wind * 260 + height * 300 + Math.sin(t * 0.23) * 90, 0.6);
    set(this.rush.gain, env.gliding ? 0.05 + saturate(env.speed / 18) * 0.16 : saturate((env.fall - 8) / 30) * 0.3, 0.15);
    set(this.rush.freq, 600 + env.speed * 55, 0.3);
    set(this.rain.gain, env.rain * 0.2, 0.6);
    set(this.rainLow.gain, env.rain * 0.16, 0.6);
    set(this.water.gain, env.water * (0.09 + 0.06 * Math.sin(t * 1.3) * Math.sin(t * 0.7)) + (env.underwater ? 0.25 : 0), 0.4);

    const c = this.clock;
    const quiet = env.rain > 0.25 || env.underwater;
    c.bird -= dt;
    if (c.bird <= 0) {
      c.bird = 1.2 + Math.random() * (env.wooded > 0.3 ? 3.5 : 9);
      if (env.night < 0.3 && !quiet && env.altitude < 90) this.bird(Math.floor(Math.random() * 4));
    }
    c.cricket -= dt;
    if (c.cricket <= 0) {
      c.cricket = 0.34 + Math.random() * 0.5;
      if (env.night > 0.5 && !quiet && env.cold < 0.3) {
        const f = 4100 + Math.random() * 700, pan = Math.random() * 1.6 - 0.8;
        for (let i = 0; i < 3; i++) this.tone({ freq: f, at: i * 0.045, attack: 0.006, decay: 0.03, gain: 0.008, pan, bus: this.ambBus });
      }
    }
    c.owl -= dt;
    if (c.owl <= 0) {
      c.owl = 14 + Math.random() * 26;
      if (env.night > 0.8 && !quiet && env.wooded > 0.15) {
        const pan = Math.random() * 1.4 - 0.7;
        this.tone({ freq: 390, to: 360, attack: 0.08, decay: 0.4, gain: 0.045, pan, reverb: 0.8, bus: this.ambBus });
        this.tone({ freq: 350, to: 320, at: 0.62, attack: 0.1, decay: 0.7, gain: 0.055, pan, reverb: 0.8, bus: this.ambBus });
      }
    }
    c.fire -= dt;
    if (c.fire <= 0) {
      c.fire = 0.03 + Math.random() * 0.14;
      if (env.fire > 0.02) this.burst({ freq: 700 + Math.random() * 3600, q: 2.5, decay: 0.012 + Math.random() * 0.03, gain: env.fire * (0.03 + Math.random() * 0.11), bus: this.ambBus });
    }
    c.drip -= dt;
    if (c.drip <= 0) {
      c.drip = 0.02 + Math.random() * 0.06;
      if (env.rain > 0.1) this.burst({ freq: 2500 + Math.random() * 4000, q: 4, decay: 0.012, gain: env.rain * 0.05, pan: Math.random() * 2 - 1, bus: this.ambBus });
    }
    this.music.update(env);
  }
}
