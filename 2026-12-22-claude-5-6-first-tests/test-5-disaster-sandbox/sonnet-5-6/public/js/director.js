// Turns what the simulation reports into what you see and hear.
import { P } from './render/particles.js';
import { EV, OFF_EVENTS, OFF_BURN, GRID, CELL, WX0, WZ0, SEA, MAT } from './layout.js';
import { terrainHeight } from './city.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const CHIP = {
  [MAT.CONCRETE]: [0.68, 0.66, 0.62], [MAT.BRICK]: [0.60, 0.28, 0.18], [MAT.PLASTER]: [0.84, 0.76, 0.62],
  [MAT.SLAB]: [0.62, 0.60, 0.56], [MAT.COLUMN]: [0.55, 0.53, 0.50], [MAT.ROOFTILE]: [0.52, 0.22, 0.16],
  [MAT.METAL]: [0.50, 0.53, 0.56], [MAT.WOOD]: [0.45, 0.31, 0.18], [MAT.FOLIAGE]: [0.22, 0.36, 0.10],
  [MAT.STONE]: [0.72, 0.68, 0.56], [MAT.CAR]: [0.25, 0.26, 0.28], [MAT.CONTAINER]: [0.45, 0.2, 0.12],
  [MAT.BOAT]: [0.7, 0.62, 0.45],
};

export class Director {
  constructor(renderer, camera, audio) {
    this.r = renderer;
    this.fx = renderer.particles;
    this.camera = camera;
    this.audio = audio;
    this.clear();
  }

  clear() {
    this.emitters = [];
    this.burning = new Float32Array(0);
    this.nBurn = 0;
    this.flash = 0;
    this.flashLight = null;
    this.shocks = [];
    this.collapseNoise = 0;
    this.quake = null;
    this.cracks = [];
    this.tornadoes = [null, null, null];
    this.meteors = [null, null, null, null];
    this.water = null;
    this.waterFlow = 0;
    this.tsunami = null;
    this.fireAcc = 0;
    this.storm = 0;
    this.haze = 0;
    this.craterGlow = 0;
    for (const c of this.r.environment.craters) c.w = 0;
  }

  distanceTo(x, y, z) {
    const c = this.r.camera.position;
    return Math.hypot(x - c.x, y - c.y, z - c.z);
  }
  shakeFrom(x, y, z, amount) {
    this.camera.shake(amount * Math.min(1, 90 / (20 + this.distanceTo(x, y, z))));
  }
  emit(duration, fn) {
    if (this.emitters.length < 80) this.emitters.push({ t: 0, duration, fn, acc: 0 });
  }

  // is this point in (or just above) flood water?
  wetAt(x, y, z) {
    if (!this.water) return false;
    const i = Math.floor((x - WX0) / CELL), k = Math.floor((z - WZ0) / CELL);
    if (i < 0 || k < 0 || i >= GRID || k >= GRID) return false;
    const o = (k * GRID + i) * 4;
    return this.water[o + 1] > 0.25 && y < this.water[o] + 2.5;
  }

  dust(x, y, z, count, spread, size, life = 3.5, up = 1.5) {
    if (this.wetAt(x, y, z)) {
      // no dust under water: throw spray instead
      const o = ((Math.floor((z - WZ0) / CELL)) * GRID + Math.floor((x - WX0) / CELL)) * 4;
      const top = this.water[o];
      for (let i = 0; i < count; i++)
        this.fx.spawn(P.SPRAY, x + rnd(-1, 1), top, z + rnd(-1, 1), rnd(-spread, spread), rnd(2, 5), rnd(-spread, spread), rnd(0.6, 1.2), 0.2, rnd(0.4, 0.9));
      return;
    }
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, v = Math.random() * spread;
      this.fx.spawn(P.DUST, x + rnd(-1, 1), y + rnd(-0.5, 0.8), z + rnd(-1, 1), Math.cos(a) * v, rnd(0, up), Math.sin(a) * v,
        life * rnd(0.6, 1.4), size * 0.45, size * rnd(1.6, 2.8));
    }
  }
  chips(x, y, z, count, mat, speed, size = 0.35) {
    const ground = Math.max(terrainHeight(x, z), SEA - 0.5);
    const color = CHIP[mat] || CHIP[MAT.CONCRETE];
    for (let i = 0; i < count; i++) {
      const s = rnd(0.5, 1.3) * size, shade = rnd(0.75, 1.15);
      this.fx.chip(x + rnd(-1, 1), y + rnd(-0.6, 0.6), z + rnd(-1, 1), rnd(-1, 1) * speed, rnd(-0.2, 1) * speed, rnd(-1, 1) * speed,
        s, ground, [color[0] * shade, color[1] * shade, color[2] * shade], 0, rnd(7, 13));
    }
  }

  // ---------------------------------------------------------------- events from the simulation
  handleEvents(buf, n) {
    let dusts = 0;
    for (let i = 0; i < n; i++) {
      const o = OFF_EVENTS + i * 8;
      const type = buf[o], x = buf[o + 1], y = buf[o + 2], z = buf[o + 3], s = buf[o + 4], mat = buf[o + 5];
      const vx = buf[o + 6], vz = buf[o + 7];
      const pos = [x, y, z];
      if (type === EV.DETACH) {
        this.collapseNoise += 0.012;
        if (dusts++ < 90) {
          if (Math.random() < 0.55) this.dust(x, y, z, 1, 2.5, 0.8 + Math.min(s, 3) * 0.55, 2.4, 1);
          this.chips(x, y, z, 2, mat, 5, 0.3);
        }
        if (Math.random() < 0.3) this.audio.play('crash', pos, 0.35 + Math.min(s, 3) * 0.12, rnd(0.8, 1.3));
      } else if (type === EV.IMPACT) {
        this.collapseNoise += 0.008;
        const k = Math.min(s, 6);
        this.dust(x, y, z, Math.ceil(k * 0.4), 2 + k, 0.8 + k * 0.38, 2.8, 1.2);
        this.chips(x, y, z, Math.ceil(k), mat, 3 + k, 0.32);
        if (k > 2) this.shakeFrom(x, y, z, k * 0.012);
        this.audio.play('crash', pos, Math.min(1, 0.25 + k * 0.14), rnd(0.65, 1.15) - k * 0.02);
      } else if (type === EV.GLASS) {
        const count = Math.min(16, Math.ceil(s * 3));
        const ground = Math.max(terrainHeight(x, z), SEA - 0.5);
        for (let k = 0; k < count; k++)
          this.fx.chip(x + rnd(-1.4, 1.4), y + rnd(-1.4, 1.4), z + rnd(-1.4, 1.4), vx * 0.6 + rnd(-4, 4), rnd(-2, 4), vz * 0.6 + rnd(-4, 4),
            rnd(0.18, 0.55), ground, [0.55, 0.75, 0.82], 1, rnd(5, 9));
        this.audio.play('glass', pos, 0.55, rnd(0.85, 1.2));
      } else if (type === EV.IGNITE) {
        for (let k = 0; k < 3; k++) this.fx.spawn(P.FIRE, x, y, z, rnd(-1, 1), rnd(0.5, 3), rnd(-1, 1), rnd(0.5, 0.9), 0.6, 1.8);
      } else if (type === EV.SPLASH) {
        const k = Math.min(s, 6);
        for (let j = 0; j < 3 + k * 2; j++)
          this.fx.spawn(P.SPRAY, x + rnd(-1, 1), y, z + rnd(-1, 1), vx * 0.3 + rnd(-3, 3), rnd(2, 4 + k * 2), vz * 0.3 + rnd(-3, 3), rnd(0.7, 1.4), 0.2, rnd(0.35, 0.8));
        this.fx.spawn(P.MIST, x, y + 0.5, z, 0, 1.5, 0, 1.8, 1, 3 + k);
        this.audio.play('splash', pos, Math.min(0.9, 0.2 + k * 0.15), rnd(0.8, 1.2));
      } else if (type === EV.STEAM) {
        for (let k = 0; k < 4; k++) this.fx.spawn(P.STEAM, x + rnd(-1, 1), y, z + rnd(-1, 1), rnd(-0.5, 0.5), rnd(1, 3), rnd(-0.5, 0.5), rnd(1.5, 3), 0.8, 3.5);
        this.audio.play('hiss', pos, 0.45);
      } else if (type === EV.METEOR) this.meteorImpact(x, y, z, s, mat > 0.5);
      else if (type === EV.TANK) this.fireball(x, y, z, 1);
      else if (type === EV.COLLAPSE) this.collapse(x, y, z, s, vx);
    }
  }

  fireball(x, y, z, k) {
    this.flash = Math.max(this.flash, 0.25 * k);
    this.flashLight = { x, y: y + 4, z, r: 55 * k, i: 9 * k };
    this.fx.spawn(P.FLASH, x, y + 2, z, 0, 0, 0, 0.3, 4 * k, 17 * k);
    for (let i = 0; i < 55; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 1.5, v = rnd(4, 17) * k;
      this.fx.spawn(P.FIRE, x, y + 1, z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, rnd(0.6, 1.4), 1.2 * k, rnd(3, 5.5) * k);
    }
    for (let i = 0; i < 40; i++)
      this.fx.spawn(P.SMOKE, x + rnd(-3, 3), y + rnd(0, 4), z + rnd(-3, 3), rnd(-5, 5), rnd(1, 9), rnd(-5, 5), rnd(3.5, 7), 2 * k, rnd(5, 9) * k);
    for (let i = 0; i < 70; i++)
      this.fx.spawn(P.SPARK, x, y + 2, z, rnd(-22, 22) * k, rnd(4, 32) * k, rnd(-22, 22) * k, rnd(0.8, 2.4), 0.2, 0.08);
    this.audio.play('boom', [x, y, z], 0.9, 1.25, true);
    this.shakeFrom(x, y, z, 0.45);
    this.r.environment.scorch(x, z, 9, 0.85);
  }

  meteorImpact(x, y, z, power, sea) {
    const fx = this.fx, env = this.r.environment;
    const R = 5 + 7 * power;
    this.flash = Math.min(0.55, this.flash + 0.45);
    this.haze = 1;
    this.flashLight = { x, y: y + 9, z, r: 170 * power, i: 16 * power };
    this.shocks.push({ x, y: y + 2, z, t: 0, k: power });
    this.r.effects.shockwave(x, z, 24 + 34 * power, 0.85);
    this.camera.shake(Math.min(1, 0.45 + (90 * power) / (40 + this.distanceTo(x, y, z))));
    this.audio.play('boom', [x, y, z], 1.3, 0.85 / Math.sqrt(power), true);
    this.audio.play('crash', [x, y, z], 1, 0.6, true);
    for (let i = 0; i < 3; i++) fx.spawn(P.FLASH, x, y + 3 + i * 2, z, 0, 0, 0, 0.25 + i * 0.12, 5 * power, (16 + i * 7) * power);

    if (sea) {
      for (let i = 0; i < 700; i++) {
        const a = Math.random() * 6.283, v = rnd(2, 20) * power, up = rnd(8, 46) * power;
        fx.spawn(P.SPRAY, x + Math.cos(a) * rnd(0, R * 0.5), SEA, z + Math.sin(a) * rnd(0, R * 0.5), Math.cos(a) * v, up, Math.sin(a) * v, rnd(1.4, 3.6), 0.3, rnd(0.6, 1.7));
      }
      for (let i = 0; i < 46; i++)
        fx.spawn(P.STEAM, x + rnd(-R, R) * 0.6, SEA + rnd(0, 4), z + rnd(-R, R) * 0.6, rnd(-6, 6), rnd(5, 18), rnd(-6, 6), rnd(2.5, 5), 2.5, rnd(6, 11));
      this.audio.play('splash', [x, y, z], 1.2, 0.5, true);
      return;
    }

    env.scorch(x, z, R * 1.55, 0.95);
    const slot = env.craters.reduce((a, b) => (b.w < a.w ? b : a));
    slot.set(x, z, R * 0.9, 1);

    // fireball
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 1.4, v = rnd(5, 34) * power;
      fx.spawn(P.FIRE, x + rnd(-2, 2), y + rnd(0, 3), z + rnd(-2, 2), Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, rnd(0.5, 1.6), 2 * power, rnd(4, 8) * power);
    }
    // ejecta
    for (let i = 0; i < 160; i++) fx.spawn(P.SPARK, x, y + 1, z, rnd(-38, 38) * power, rnd(6, 50) * power, rnd(-38, 38) * power, rnd(1, 3.2), 0.28, 0.1);
    this.chips(x, y + 2, z, 260, MAT.CONCRETE, 30 * power, 0.75);
    this.chips(x, y + 2, z, 120, MAT.WOOD, 24 * power, 0.55);
    for (let i = 0; i < 40; i++) fx.spawn(P.EMBER, x + rnd(-R, R), y + rnd(1, 9), z + rnd(-R, R), rnd(-7, 7), rnd(3, 14), rnd(-7, 7), rnd(2, 5), 0.16, 0.1);
    // ground-hugging dust ring
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * 6.283 + rnd(-0.05, 0.05), v = rnd(30, 62) * power;
      fx.spawn(P.DUST, x + Math.cos(a) * R * 0.6, y + rnd(0.4, 2.5), z + Math.sin(a) * R * 0.6, Math.cos(a) * v, rnd(0, 3), Math.sin(a) * v, rnd(2.6, 5), 2, rnd(6, 10) * power);
    }
    // rising column and cap
    this.emit(3.2, (dt, t) => {
      const k = 1 - t / 3.2;
      for (let i = 0; i < 70 * dt; i++)
        fx.spawn(P.SMOKE, x + rnd(-3, 3), y + rnd(0, 4), z + rnd(-3, 3), rnd(-2.5, 2.5), rnd(10, 30) * k * power + 3, rnd(-2.5, 2.5), rnd(4, 7.5), 2.5 * power, rnd(5, 9) * power);
      if (t < 1.4)
        for (let i = 0; i < 45 * dt; i++) {
          const a = Math.random() * 6.283;
          fx.spawn(P.SMOKE, x, y + 24 * power + t * 8, z, Math.cos(a) * rnd(6, 13) * power, rnd(2, 8), Math.sin(a) * rnd(6, 13) * power, rnd(4, 7), 3.5 * power, 10 * power);
          fx.spawn(P.FIRE, x, y + 8 + t * 12, z, Math.cos(a) * rnd(2, 8), rnd(4, 14), Math.sin(a) * rnd(2, 8), rnd(0.6, 1.3), 2.5 * power, 5 * power);
        }
    });
    // the crater keeps burning
    this.emit(16, (dt) => {
      for (let i = 0; i < 9 * dt; i++) {
        fx.spawn(P.SMOKE, x + rnd(-R, R) * 0.5, y - 2, z + rnd(-R, R) * 0.5, rnd(-0.6, 0.6), rnd(1, 3), rnd(-0.6, 0.6), rnd(4, 8), 1.5, 6);
        fx.spawn(P.FIRE, x + rnd(-R, R) * 0.45, y - 2, z + rnd(-R, R) * 0.45, 0, rnd(0.5, 2), 0, rnd(0.4, 0.9), 0.9, 1.8);
      }
    });
  }

  collapse(x, y, z, radius, height) {
    this.collapseNoise += 0.5;
    this.shakeFrom(x, y, z, 0.18);
    this.audio.play('crash', [x, y, z], 1, 0.55);
    this.audio.play('crash', [x, y, z], 0.8, 0.8);
    const ground = terrainHeight(x, z);
    const big = Math.min(2, (height || 10) / 25);
    this.emit(2.4, (dt, t) => {
      for (let i = 0; i < 30 * dt * (0.5 + big); i++) {
        const a = Math.random() * 6.283, v = rnd(5, 15) * (0.6 + big * 0.5);
        this.fx.spawn(P.DUST, x + Math.cos(a) * radius, ground + rnd(0.3, 2), z + Math.sin(a) * radius, Math.cos(a) * v, rnd(0, 2.5), Math.sin(a) * v,
          rnd(3.5, 7), 2.2, rnd(5, 9) * (0.6 + big * 0.4));
      }
      if (t < 0.5) this.dust(x, y, z, Math.ceil(30 * dt), 5, 3, 4, 2);
    });
  }

  // ---------------------------------------------------------------- continuous state
  setState(buf, waterActive) {
    this.nBurn = buf[4];
    if (this.burning.length < this.nBurn * 4) this.burning = new Float32Array(4096);
    this.burning.set(buf.subarray(OFF_BURN, OFF_BURN + this.nBurn * 4));
    for (let i = 0; i < 4; i++) {
      const o = 16 + i * 7;
      const was = this.meteors[i];
      this.meteors[i] = buf[o] ? { x: buf[o + 1], y: buf[o + 2], z: buf[o + 3], power: buf[o + 4], px: was?.x ?? buf[o + 1], py: was?.y ?? buf[o + 2], pz: was?.z ?? buf[o + 3] } : null;
    }
    for (let i = 0; i < 3; i++) {
      const o = 48 + i * 7;
      this.tornadoes[i] = buf[o] ? { x: buf[o + 1], z: buf[o + 2], power: buf[o + 3], t: buf[o + 4], dur: buf[o + 5], g: buf[o + 6] } : null;
    }
    this.quake = buf[72] ? { x: buf[73], z: buf[74], t: buf[75], dur: buf[76], power: buf[77] } : null;
    this.tsunami = buf[80] ? { t: buf[81], cx: buf[82], width: buf[83], amp: buf[84] } : null;
    // the frame buffer goes back to the worker, so read water from the renderer's copy
    this.water = waterActive ? this.r.environment.waterData : null;
  }

  // Called every rendered frame with simulated (possibly slowed) time.
  update(dt, realDt, time, buf) {
    const fx = this.fx, u = this.r.uniforms, env = this.r.environment;

    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      e.t += dt;
      if (e.t >= e.duration) this.emitters.splice(i, 1);
      else if (dt > 0) e.fn(this.stochastic(dt), e.t);
    }

    // fire: flames and smoke on burning pieces, within a budget
    const nb = this.nBurn, B = this.burning;
    this.fireAcc += dt * Math.min(nb, 260) * 11;
    let count = Math.min(120, Math.floor(this.fireAcc));
    this.fireAcc -= Math.floor(this.fireAcc);
    while (count-- > 0 && nb > 0) {
      const o = ((Math.random() * nb) | 0) * 4;
      const k = B[o + 3];
      const x = B[o] + rnd(-1.1, 1.1), y = B[o + 1] + rnd(-0.6, 1.1), z = B[o + 2] + rnd(-1.1, 1.1);
      fx.spawn(P.FIRE, x, y, z, rnd(-0.6, 0.6), rnd(0.8, 3.5), rnd(-0.6, 0.6), rnd(0.3, 0.85), 0.55 * k + 0.2, rnd(0.7, 1.5) * k);
      if (Math.random() < 0.24) fx.spawn(P.SMOKE, x, y + 1.5, z, rnd(-0.7, 0.7), rnd(1.5, 3.5), rnd(-0.7, 0.7), rnd(4, 8), 1.2, rnd(4, 8));
      if (Math.random() < 0.05) fx.spawn(P.EMBER, x, y + 1, z, rnd(-1.5, 1.5), rnd(2, 6), rnd(-1.5, 1.5), rnd(1.5, 3.5), 0.11, 0.07);
    }

    // meteors in flight
    let meteorLight = null;
    for (let i = 0; i < 4; i++) {
      const m = this.meteors[i], mesh = this.r.effects.meteors[i];
      mesh.visible = !!m;
      if (!m) continue;
      mesh.position.set(m.x, m.y, m.z);
      mesh.scale.setScalar(1.3 + 1.7 * m.power);
      mesh.rotation.set(time * 3, time * 2.2, 0);
      meteorLight = m;
      const steps = Math.min(30, Math.ceil(Math.hypot(m.x - m.px, m.y - m.py, m.z - m.pz) / 1.2));
      for (let s = 0; s < steps; s++) {
        const k = s / steps;
        const x = m.px + (m.x - m.px) * k, y = m.py + (m.y - m.py) * k, z = m.pz + (m.z - m.pz) * k;
        fx.spawn(P.FIRE, x + rnd(-1, 1), y + rnd(-1, 1), z + rnd(-1, 1), rnd(-2, 2), rnd(-2, 2), rnd(-2, 2), rnd(0.2, 0.55), 2.8 * m.power, 1.2);
        if (s % 2 === 0) fx.spawn(P.SMOKE, x + rnd(-1, 1), y + rnd(-1, 1), z + rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(1.6, 3.4), 1.6, rnd(3.5, 6) * m.power);
        if (s % 3 === 0) fx.spawn(P.SPARK, x, y, z, rnd(-9, 9), rnd(-4, 10), rnd(-9, 9), rnd(0.4, 1), 0.2, 0.08);
      }
      fx.spawn(P.FLASH, m.x, m.y, m.z, 0, 0, 0, 0.07, 6 * m.power, 6 * m.power);
      m.px = m.x;
      m.py = m.y;
      m.pz = m.z;
    }

    // tornadoes
    let storm = 0, windNear = 0;
    let sway = null;
    for (let i = 0; i < 3; i++) {
      const t = this.tornadoes[i];
      if (!t) {
        fx.setTornado(i, false, 0, 0, 0, 0, 1);
        continue;
      }
      const s = Math.min(1, t.t / 2.5) * Math.min(1, Math.max(0, t.dur - t.t) / 4);
      fx.setTornado(i, true, t.x, t.g, t.z, s, t.power);
      storm = Math.max(storm, s);
      sway = [t.x, t.z, s, 30 * t.power];
      windNear = Math.max(windNear, s * Math.min(1, 120 / (40 + this.distanceTo(t.x, 15, t.z))));
      if (dt > 0) {
        for (let k = this.stochastic(26 * dt); k >= 1; k--) {
          const a = Math.random() * 6.283, r = rnd(5, 14) * t.power;
          fx.spawn(P.DUST, t.x + Math.cos(a) * r, t.g + rnd(0.2, 3), t.z + Math.sin(a) * r, -Math.sin(a) * 16 + rnd(-3, 3), rnd(1, 9), Math.cos(a) * 16 + rnd(-3, 3), rnd(1.5, 3.0), 1.2, rnd(2.4, 4.6));
        }
      }
      this.shakeFrom(t.x, 8, t.z, dt * 0.55 * s);
    }
    u.uTornado.value.set(...(sway || [0, 0, 0, 30]));
    this.storm += (storm * 0.8 - this.storm) * Math.min(1, realDt * 0.9);
    u.uStorm.value = this.storm;

    // earthquake
    let rumble = 0;
    const q = this.quake;
    if (q) {
      const s = (a, b, x) => {
        const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
      };
      const e = s(0, 1.4, q.t) * (1 - s(q.dur - 3.5, q.dur, q.t));
      u.uQuake.value.set(q.x, q.z, q.t, q.power * e);
      const c = this.r.camera.position;
      const local = (e * q.power) / (1 + Math.pow(Math.hypot(c.x - q.x, c.z - q.z) / 200, 2));
      if (dt > 0) this.camera.trauma = Math.max(this.camera.trauma, Math.min(0.62, local * 0.62));
      rumble = e;
      if (this.cracks.length === 0 || this.cracks.key !== `${q.x},${q.z}`) {
        this.cracks = env.makeCracks(q.x, q.z, q.power);
        this.cracks.key = `${q.x},${q.z}`;
      }
      env.growCracks(this.cracks, q.t);
      for (let k = this.stochastic(26 * e * dt); k >= 1; k--) {
        const b = this.cracks[(Math.random() * this.cracks.length) | 0];
        if (!b.done) continue;
        const [x, z] = b.pts[(Math.random() * b.done) | 0];
        this.dust(x, terrainHeight(x, z) + 0.5, z, 1, 2, 1.6, 2.6, 3);
      }
    } else {
      u.uQuake.value.w = 0;
      this.cracks = [];
    }

    // tsunami: spray along the breaking front
    let flow = 0;
    if (this.water && dt > 0) {
      const w = this.water;
      let spawned = 0;
      for (let tries = 0; tries < 700 && spawned < 9; tries++) {
        const c = (Math.random() * GRID * GRID) | 0;
        const o = c * 4, foam = w[o + 2], speed = w[o + 3], depth = w[o + 1];
        if (depth < 0.2) continue;
        flow += speed;
        if (foam < 0.55 || speed < 6 || w[o] < SEA + 0.8 || Math.random() > foam) continue;
        const x = WX0 + ((c % GRID) + 0.5) * CELL, z = WZ0 + (((c / GRID) | 0) + 0.5) * CELL, y = w[o];
        fx.spawn(P.SPRAY, x, y, z, rnd(-2, 2), rnd(2, 2 + speed * 0.4), -rnd(0, speed * 0.6), rnd(0.5, 1.1), 0.18, rnd(0.45, 1.0));
        if (spawned % 5 === 0) fx.spawn(P.MIST, x, y + 1, z, rnd(-1, 1), rnd(0.5, 2), -rnd(1, 5), rnd(1.2, 2.4), 1.5, rnd(3, 6));
        spawned++;
      }
    }
    this.waterFlow += (Math.min(1, flow / 1500) - this.waterFlow) * Math.min(1, realDt * 2);

    // lights: flash, meteor, then the biggest fires
    const lp = u.uLightPos.value, lc = u.uLightColor.value;
    for (let i = 0; i < 8; i++) lp[i].w = 0;
    if (this.flashLight) {
      const f = this.flashLight;
      lp[0].set(f.x, f.y, f.z, f.r);
      lc[0].set(f.i, f.i * 0.6, f.i * 0.28);
      f.i *= Math.exp(-dt * 3.2);
      if (f.i < 0.05) this.flashLight = null;
    }
    if (meteorLight) {
      lp[1].set(meteorLight.x, meteorLight.y, meteorLight.z, 90);
      lc[1].set(3.5, 1.5, 0.4);
    }
    if (nb > 0) {
      const clusters = new Map();
      for (let i = 0; i < nb; i++) {
        const x = B[i * 4], y = B[i * 4 + 1], z = B[i * 4 + 2];
        const key = Math.floor(x / 16) * 1000 + Math.floor(z / 16);
        let c = clusters.get(key);
        if (!c) clusters.set(key, (c = { x: 0, y: 0, z: 0, n: 0 }));
        c.x += x;
        c.y += y;
        c.z += z;
        c.n++;
      }
      [...clusters.values()].sort((a, b) => b.n - a.n).slice(0, 6).forEach((c, i) => {
        const flicker = 0.85 + 0.15 * Math.sin(time * 13 + i * 2.1) * Math.sin(time * 7.7 + i);
        const k = Math.min(3.2, 0.5 + c.n * 0.22) * flicker;
        lp[2 + i].set(c.x / c.n, c.y / c.n + 2.5, c.z / c.n, 20 + Math.min(c.n, 14) * 1.3);
        lc[2 + i].set(2.4 * k, 0.9 * k, 0.2 * k);
      });
    }

    for (const c of env.craters) if (c.w > 0) c.w = Math.max(0, c.w - dt * 0.055);
    this.flash *= Math.exp(-realDt * 6);
    this.haze *= Math.exp(-dt * 0.25);
    u.uFogDensity.value = 0.0009 + this.haze * 0.0009 + this.storm * 0.0016;
    this.collapseNoise *= Math.exp(-realDt * 1.6);

    let fireNear = 0;
    for (let i = 0; i < nb; i += 3) {
      if (this.distanceTo(B[i * 4], B[i * 4 + 1], B[i * 4 + 2]) < 140) fireNear += 3;
    }
    this.levels = {
      rumble: Math.min(1, rumble + Math.min(0.55, this.collapseNoise * 0.6)),
      wind: windNear * 1.15,
      water: Math.max(this.waterFlow * 1.3, this.tsunami ? Math.min(1, this.tsunami.t / 4) : 0),
      fire: Math.min(1, fireNear / 45),
      ambient: 1 - Math.min(0.8, storm + rumble),
    };
  }

  stochastic(x) {
    const n = Math.floor(x);
    return n + (Math.random() < x - n ? 1 : 0);
  }

  // Screen-space shock rings for the composite pass.
  updateShocks(dt, camera, uniforms, v) {
    let n = 0;
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i];
      s.t += dt;
      if (s.t > 0.8 || n >= 3) {
        this.shocks.splice(i, 1);
        continue;
      }
      v.set(s.x, s.y, s.z).project(camera);
      const dist = camera.position.distanceTo({ x: s.x, y: s.y, z: s.z });
      const radius = ((s.t * 120) / Math.max(dist, 30)) * 1.1;
      if (v.z < 1) uniforms[n++].set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, radius, (1 - s.t / 0.8) * s.k);
    }
    for (; n < 3; n++) uniforms[n].w = 0;
  }
}
