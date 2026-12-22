// Playback: positional one-shots and looping beds, built from the buffers synth-worker.js makes.
const rnd = (a, b) => a + Math.random() * (b - a);

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.buffers = {};
    this.loops = {};
    this.voices = 0;
    this.recent = {};
    this.timeScale = 1;
    this.listener = { x: 0, y: 50, z: 100, rx: 1, rz: 0 };
    this.pending = [];  // synthesised before the first user gesture
    this.synth = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
    this.synth.onmessage = (e) => (this.ctx ? this.addSound(e.data) : this.pending.push(e.data));
  }

  addSound({ name, data, sampleRate, loop }) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, data.length, sampleRate);
    buffer.copyToChannel(data, 0);
    if (!loop) {
      (this.buffers[name] ||= []).push(buffer);
      return;
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    gain.gain.value = 0;
    src.connect(gain).connect(this.world);
    src.start();
    this.loops[name] = { src, gain };
  }

  // Browsers only allow sound after a user gesture.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);
    this.world = ctx.createBiquadFilter();
    this.world.type = 'lowpass';
    this.world.frequency.value = 20000;
    this.world.connect(this.master);
    this.pending.forEach((s) => this.addSound(s));
    this.pending = [];
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
  }

  rate() {
    return this.timeScale < 0.6 ? 0.42 + this.timeScale * 0.5 : 1;
  }

  // name, optional world position [x,y,z], gain, pitch
  play(name, pos, gain = 1, pitch = 1, travel = false) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const list = this.buffers[name];
    if (!list || !list.length || this.voices > 40) return;
    const now = ctx.currentTime;
    const gap = { crash: 0.055, glass: 0.07, splash: 0.1, hiss: 0.2 }[name] || 0;
    if (gap && now - (this.recent[name] || 0) < gap) return;
    this.recent[name] = now;
    let pan = 0, dist = 0;
    if (pos) {
      const l = this.listener;
      const dx = pos[0] - l.x, dy = pos[1] - l.y, dz = pos[2] - l.z;
      dist = Math.hypot(dx, dy, dz);
      pan = Math.max(-0.85, Math.min(0.85, (dx * l.rx + dz * l.rz) / (dist + 20)));
    }
    const src = ctx.createBufferSource();
    src.buffer = list[(Math.random() * list.length) | 0];
    src.playbackRate.value = pitch * this.rate() * rnd(0.93, 1.07);
    const g = ctx.createGain();
    g.gain.value = gain * (pos ? 90 / (90 + dist) : 1);
    let node = src.connect(g);
    if (pos && dist > 40) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = Math.max(500, 14000 * Math.exp(-dist / 260));
      node = node.connect(f);
    }
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p).connect(name === 'blip' || name === 'rebuild' ? this.master : this.world);
    this.voices++;
    src.onended = () => {
      this.voices--;
      p.disconnect();
    };
    src.start(now + (travel ? Math.min(dist / 340, 1.2) / Math.max(this.timeScale, 0.2) : 0));
  }

  // levels: {rumble, wind, water, fire, ambient} in 0..1
  update(levels, timeScale, paused, camera) {
    this.timeScale = timeScale;
    const e = camera.matrixWorld.elements;
    Object.assign(this.listener, { x: camera.position.x, y: camera.position.y, z: camera.position.z, rx: e[0], rz: e[2] });
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.world.frequency.setTargetAtTime(timeScale < 0.6 ? 1100 + timeScale * 2000 : 20000, t, 0.12);
    const gains = { rumble: 1.0, wind: 0.85, water: 0.8, fire: 0.6, ambient: 0.35 };
    for (const [name, loop] of Object.entries(this.loops)) {
      loop.gain.gain.setTargetAtTime(paused ? 0 : Math.min(1, levels[name] || 0) * gains[name], t, 0.18);
      loop.src.playbackRate.setTargetAtTime(this.rate(), t, 0.15);
    }
  }
}
