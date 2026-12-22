// The traveller: movement states, stamina, body animation and the third-person camera.
import * as THREE from '../../vendor/three.module.js';
import { U, mat } from '../render/glsl.js';
import { clamp, lerp, sat, smooth, damp, angDiff, TAU } from '../core/rand.js';
import { Rig, peopleMat, palette, hex, pose, blendPose, CH } from '../entities/humanoid.js';
import * as Pz from './poses.js';
import { Cape, makeGlider, bars } from './cloth.js';

const V = () => new THREE.Vector3(), n0 = V(), n1 = V(), a0 = V(), a1 = V(), a2 = V(), m0 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const WALK = 1.9, RUN = 6.3, SPRINT = 9.6;

export class Player {
  constructor(game) {
    const { scene, tex, shadows } = game; this.g = game; this.p = { x: 0, y: 0, z: 0 }; this.v = V(); this.state = 'ground'; this.yaw = 0; this.phase = 0; this.t = 0; this.air = 0; this.stam = 100; this.stamMax = 100; this.rest = 0; this.tired = false; this.land = 0; this.gl = 0; this.bank = 0; this.pitch = 0; this.cn = V(); this.cph = 0; this.lift = 0; this.events = []; this.wet = 0; this.spd = 0; this.mantle = 0; this.sit = 0; this.lean = 0; this.ease = { climb: 1, sprint: 1, glide: 1, sink: 1, regen: 1 }; this.dive = 0;
    this.pal = palette({ cloak: 0x9c4432, trim: 0xe0ad4a, tunic: 0x6d7f86, trousers: 0x4d4238, white: 0xece2cb }); this.mat = peopleMat(tex, this.pal, 'traveller');
    this.rig = new Rig(game.bodies.traveller, this.mat, shadows); this.group = this.rig.group; scene.add(this.group);
    this.cape = new Cape(tex, this.pal, shadows); scene.add(this.cape.mesh); this.glider = makeGlider(tex, this.pal, shadows); this.group.add(this.glider);
    const bm = mat({ name: 'bars', uniforms: { uPal: { value: this.pal } }, vert: 'varying vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }', frag: 'uniform vec3 uPal[11]; varying vec3 vP,vN; void main(){ vec3 N=normalize(vN); gl_FragColor=vec4(fogged(shade(uPal[6]*.8,N,normalize(uCam-vP),vP,.6,1.,shadowAt(vP,N),0.),vP),1.); }' });
    const arc = []; let pv = null; for (let i = 0; i <= 12; i++) { const x = i / 6 - 1, p = [x * 1.9, 2.50 - x * x * 0.50, 0.12 - x * x * 0.40]; if (pv) arc.push([pv, p, 0.018]); pv = p; }
    this.frame = bars([...arc, [[-0.42, 1.955, 0.16], [0.42, 1.955, 0.16], 0.017], [[-0.4, 1.955, 0.16], [-0.62, 2.45, 0.08], 0.010], [[0.4, 1.955, 0.16], [0.62, 2.45, 0.08], 0.010], [[-0.4, 1.955, 0.16], [0, 2.5, 0.12], 0.007], [[0.4, 1.955, 0.16], [0, 2.5, 0.12], 0.007]], 6, bm, shadows); this.glider.add(this.frame); this.glider.visible = false;
    this.P = {}; for (const k of ['idle', 'move', 'air', 'swim', 'climb', 'glide', 'sit']) this.P[k] = pose(); this.W = { idle: 1, move: 0, air: 0, swim: 0, climb: 0, glide: 0, sit: 0 }; this.out = pose(); this.up = V().set(0, 1, 0);
    this.cam = { yaw: 0, pitch: 0.16, dist: 4.8, d: 4.8, fov: 58, x: 0, y: 0, z: 0, shake: 0, idle: 0 };
  }
  emit(n, d) { this.events.push([n, d]); }
  place(x, z, yaw = this.yaw) { const p = this.p; p.x = x; p.z = z; this.g.col.gx = 1e9; p.y = Math.max(this.g.col.floor(x, z, 1e9), this.g.gen.waterLevel(x, z) - 1.2); this.v.set(0, 0, 0); this.yaw = yaw; this.cam.yaw = yaw; this.state = 'ground'; this.gl = 0; this.mantle = this.mt = this.grab = this.hop = this.push = this.stall = 0; this.cape.reset(); this.cam.x = p.x; this.cam.y = p.y + 1.5; this.cam.z = p.z; }
  use(k) { if (this.stam <= 0 && this.tired) return false; this.stam -= k; this.rest = 0.7; if (this.stam <= 0) { this.stam = 0; this.tired = true; this.emit('tired'); } return true; }

  update(dt, inp) {
    this.t += dt; const g = this.g, p = this.p, col = g.col; this.events.length = 0; this.inp = inp;
    // camera look
    const c = this.cam; c.yaw -= inp.lx; c.pitch = clamp(c.pitch + inp.ly, -0.95, 1.35); c.dist = clamp(c.dist * (1 + inp.zoom * 0.1), 2.2, 11); if (inp.lx || inp.ly) c.idle = 0; else c.idle += dt;
    // wish direction in world space
    let wx = 0, wz = 0, wm = Math.min(1, Math.hypot(inp.mx, inp.mz)); if (wm > 0.05 && !inp.locked) { const a = c.yaw + Math.atan2(-inp.mx, inp.mz); wx = Math.sin(a) * wm; wz = Math.cos(a) * wm; } else wm = 0;
    this.wx = wx; this.wz = wz; this.wm = wm; if (this.sit && (wm || inp.jump)) this.sit = 0;
    const n = Math.max(1, Math.ceil(dt * 90)); for (let i = 0; i < n; i++) { this.step(dt / n, inp); inp.jump = false; inp.drop = false; }
    // stamina
    this.rest -= dt; if (this.rest <= 0 && this.state !== 'climb' && this.state !== 'glide') { this.stam = Math.min(this.stamMax, this.stam + (this.state === 'swim' ? 12 : 34) * this.ease.regen * dt); if (this.tired && this.stam > this.stamMax * 0.3) this.tired = false; }
    this.animate(dt); this.camera(dt);
  }

  step(dt, inp) {
    const p = this.p, v = this.v, col = this.g.col, wl = this.g.gen.waterLevel(p.x, p.z); this.wl = wl; this.jumpBuf = inp.jump ? 0.14 : (this.jumpBuf || 0) - dt;
    if (this.mantle > 0) { this.mantle -= dt / 0.42; this.mt ||= this.mantle + dt / 0.42; const k = 1 - Math.max(0, this.mantle) / this.mt; p.x = lerp(this.m0.x, this.m1.x, smooth(0.35, 1, k)); p.z = lerp(this.m0.z, this.m1.z, smooth(0.35, 1, k)); p.y = lerp(this.m0.y, this.m1.y, smooth(0, 0.75, k)); if (this.m1.ox) { const b = Math.sin(Math.min(1, k * 1.15) * Math.PI); p.x += this.m1.ox * b; p.z += this.m1.oz * b; } if (this.mantle <= 0) { this.mt = 0; this.state = 'ground'; v.set(this.wx * 2, 0, this.wz * 2); this.land = 0.5; } return; }
    this['s_' + this.state](dt, inp);
  }
  s_ground(dt, inp) {
    const p = this.p, v = this.v, col = this.g.col, wl = this.wl, depth = Math.max(0, wl - p.y), run = !inp.walk, sprint = inp.sprint && this.wm > 0.3 && !this.tired && depth < 0.6; this.sprint = sprint; if (sprint) this.use(8 * this.ease.sprint * dt);
    let sp = this.wm * (sprint ? SPRINT : run ? RUN : WALK); if (this.wm < 0.7 && run) sp = this.wm * RUN; sp *= 1 - 0.55 * smooth(0.25, 1.1, depth); if (this.tired) sp *= 0.72; if (this.land > 0.75) sp *= 0.35;
    const nrm = this.g.terrain.normal(p.x, p.z, n0, 0.5), onT = !this.floorC; if (onT) { const up = -(nrm.x * this.wx + nrm.z * this.wz) / Math.max(nrm.y, 0.2); sp *= clamp(1 - up * 0.42, 0.5, 1.15); }
    const tx = this.wm ? this.wx / this.wm * sp : 0, tz = this.wm ? this.wz / this.wm * sp : 0, k = this.wm ? (sprint ? 7 : 9.5) : 12; v.x = damp(v.x, tx, k, dt); v.z = damp(v.z, tz, k, dt); this.turn(dt, 11);
    const x0 = p.x, z0 = p.z; p.x += v.x * dt; p.z += v.z * dt; let wall = null, low = null; const hit = (n, c) => { if (Math.abs(n[1]) < 0.6) { const d = v.x * n[0] + v.z * n[2]; if (d < 0) { v.x -= n[0] * d; v.z -= n[2] * d; } if (!c.noClimb) { if (c.low) low = [n[0], n[1], n[2]]; else wall = [n[0], n[1], n[2]]; } } }; col.push(p, 0.78, 0.31, hit); col.push(p, 1.4, 0.29, hit);
    let f = col.floor(p.x, p.z, p.y + 0.5); this.floorC = col.floorC;
    // steep ground acts as a wall you can grab
    if (!this.floorC) { const n = this.g.terrain.normal(p.x, p.z, n1, 0.5); if (n.y < 0.62 && f > p.y - 0.1) { const up = -(n.x * this.wx + n.z * this.wz); if (up > 0.15) wall = [n.x, n.y, n.z]; else if (n.y < 0.52) { v.x += n.x * 14 * dt; v.z += n.z * 14 * dt; } if (n.y < 0.62 && up > 0.1) { p.x = x0; p.z = z0; f = col.floor(p.x, p.z, p.y + 0.5); } } }
    if (wall && this.wm > 0.4 && !this.tired && this.wx * wall[0] + this.wz * wall[2] < -0.35 * Math.hypot(wall[0], wall[2])) { this.grab = (this.grab || 0) + dt; if (this.grab > 0.13 && this.startClimb()) return; } else this.grab = 0;
    // low walls, fences and the sides of stairs: lean on them for a moment and the traveller vaults up
    if (low && !wall && this.wm > 0.4 && this.wx * low[0] + this.wz * low[2] < -0.5 * this.wm && Math.hypot(p.x - x0, p.z - z0) < 1.2 * dt) { this.push = (this.push || 0) + dt; if (this.push > 0.22) { this.push = 0; this.cn.set(low[0], 0, low[2]).normalize(); if (this.tryMantle(this.cn, 0.45)) return; } } else this.push = 0;
    if (p.y - f > 0.55) { this.state = 'air'; this.air = 0; this.jumped = false; this.apex = p.y; this.coyote = 0.12; return; }
    p.y = f > p.y ? damp(p.y, f, 22, dt) : damp(p.y, f, 26, dt); v.y = 0; if (wl - f > 1.18 && p.y < wl - 1.0) { this.state = 'swim'; this.emit('splash', 0.6); return; }
    if (this.jumpBuf > 0 && !inp.locked) { this.jumpBuf = 0; this.jump(); }
  }
  jump(k = 1) { this.state = 'air'; this.air = 0; this.jumped = true; this.v.y = 7.3 * k; this.apex = this.p.y; this.coyote = 0; this.emit('jump'); }
  s_air(dt, inp) {
    const p = this.p, v = this.v, col = this.g.col; this.air += dt; this.coyote -= dt; this.sprint = false; if (this.jumpBuf > 0 && this.coyote > 0) { this.jumpBuf = 0; this.jump(); return; }
    const up = this.jumped && this.g.updraft ? this.g.updraft(p.x, p.y, p.z) : 0; if (up > 0) v.y = damp(v.y, up * 0.62, 2.2, dt); else v.y -= (v.y > 0 && !inp.jumpHeld ? 26 : 18) * dt; v.y = Math.max(v.y, -34); const k = 1.6; if (this.wm) { const s = Math.max(Math.hypot(v.x, v.z), 4.6); v.x = damp(v.x, this.wx * s, k, dt); v.z = damp(v.z, this.wz * s, k, dt); } this.turn(dt, 5);
    p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt; this.apex = Math.max(this.apex, p.y); let wall = null; const hit = (n, c) => { const d = v.x * n[0] + v.y * n[1] + v.z * n[2]; if (d < 0) { v.x -= n[0] * d; v.z -= n[2] * d; if (n[1] < -0.5) v.y = Math.min(v.y, 0); } if (Math.abs(n[1]) < 0.6 && !c.noClimb) wall = n.slice(); }; col.push(p, 0.6, 0.31, hit); col.push(p, 1.4, 0.29, hit);
    if (inp.jump && this.air > 0.18 && this.coyote < 0 && !this.tired && p.y - Math.max(col.floor(p.x, p.z, p.y + 0.3), this.wl) > (up > 0 ? 0.5 : 1.6)) { this.state = 'glide'; this.gl = 0; this.emit('glide'); this.jumpBuf = 0; return; }
    const f = col.floor(p.x, p.z, p.y + 0.45); if (!col.floorC) { const n = this.g.terrain.normal(p.x, p.z, n1, 0.5); if (n.y < 0.62 && p.y < f + 0.5) wall = [n.x, n.y, n.z]; }
    if (wall && this.wm > 0.4 && !this.tired && this.air > 0.12 && this.wx * wall[0] + this.wz * wall[2] < -0.3 * Math.hypot(wall[0], wall[2]) && this.startClimb()) return;
    if (p.y <= f && v.y <= 0.1) { p.y = f; this.floorC = col.floorC; const fall = this.apex - p.y; if (this.wl - f > 1.1) return; this.state = 'ground'; this.land = clamp(fall / 7, 0.25, 1); this.emit('land', fall); if (fall > 9) { this.cam.shake = Math.min(0.5, fall * 0.02); v.x *= 0.5; v.z *= 0.5; this.use(Math.min(30, fall)); } v.y = 0; return; }
    if (p.y < this.wl - 1.15 && this.wl - f > 1.1) { this.emit('splash', clamp(-v.y / 14, 0.4, 1.6)); v.y *= 0.25; this.state = 'swim'; }
  }
  s_swim(dt, inp) {
    const p = this.p, v = this.v, col = this.g.col, fast = inp.sprint && this.wm > 0.2 && !this.tired; this.sprint = fast; if (this.wm) this.use((fast ? 9 : 1.3) * dt); const sp = this.wm * (fast ? 4.7 : this.tired ? 1.3 : 2.7); v.x = damp(v.x, this.wx * sp, 3, dt); v.z = damp(v.z, this.wz * sp, 3, dt); this.turn(dt, 5);
    v.y = damp(v.y, (this.wl - 1.27 - p.y) * 5, 6, dt); p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt; let wall = null; const hit = (n, c) => { const d = v.x * n[0] + v.z * n[2]; if (d < 0) { v.x -= n[0] * d; v.z -= n[2] * d; } if (Math.abs(n[1]) < 0.6 && !c.noClimb) wall = n.slice(); }; col.push(p, 1.1, 0.34, hit);
    const f = col.floor(p.x, p.z, p.y + 1.0); if (!col.floorC) { const n = this.g.terrain.normal(p.x, p.z, n1, 0.5); if (n.y < 0.62 && f > p.y - 0.2) wall = [n.x, n.y, n.z]; } if (wall && this.wm > 0.4 && !this.tired && this.wx * wall[0] + this.wz * wall[2] < -0.3 && this.startClimb()) return;
    if (this.wl - f < 1.05) { p.y = Math.max(p.y, f); this.state = 'ground'; this.floorC = col.floorC; this.emit('wade'); return; } if (inp.jump && !this.tired) { this.jump(0.86); this.emit('splash', 0.5); this.use(6); }
  }
  s_glide(dt, inp) {
    const p = this.p, v = this.v, col = this.g.col; this.air += dt; this.sprint = false; this.use(2.7 * this.ease.glide * dt); const fwd = this.wm ? clamp(Math.cos(angDiff(this.yaw, Math.atan2(this.wx, this.wz))), -0.3, 1) : 0.25; const turn = this.wm ? clamp(angDiff(this.yaw, Math.atan2(this.wx, this.wz)), -1, 1) : 0;
    this.bank = damp(this.bank, turn, 3, dt); this.yaw += this.bank * 1.9 * dt; const dive = inp.sprint ? 1 : 0; this.dive = damp(this.dive, dive, 3, dt); const sp = lerp(5.2, 10.6, sat(fwd * 0.5 + 0.5)) + this.dive * 6.5; const s = damp(Math.hypot(v.x, v.z), sp, 1.4, dt); v.x = Math.sin(this.yaw) * s; v.z = Math.cos(this.yaw) * s; this.pitch = damp(this.pitch, sat((s - 6) / 10), 3, dt);
    const up = this.g.updraft ? this.g.updraft(p.x, p.y, p.z) : 0; v.y = damp(v.y, up > 0 ? up : -(1.45 * this.ease.sink + this.dive * 4.4 + Math.abs(this.bank) * 0.5), up > 0 ? 1.8 : 2.8, dt); if (up > 0) { this.stam = Math.min(this.stamMax, this.stam + 6 * dt); this.lift = 1; } else this.lift = 0;
    p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt; let wall = null; const hit = (n, c) => { const d = v.x * n[0] + v.z * n[2]; if (d < 0) { v.x -= n[0] * d; v.z -= n[2] * d; } if (Math.abs(n[1]) < 0.6 && !c.noClimb) wall = n.slice(); }; col.push(p, 0.6, 0.34, hit); col.push(p, 1.5, 0.34, hit); this.apex = p.y;
    const f = col.floor(p.x, p.z, p.y + 0.5); if (!col.floorC) { const n = this.g.terrain.normal(p.x, p.z, n1, 0.5); if (n.y < 0.62 && p.y < f + 0.6) wall = [n.x, n.y, n.z]; }
    const close = () => { this.emit('close'); this.bank = 0; }; if (wall && this.wm > 0.3 && this.wx * wall[0] + this.wz * wall[2] < -0.3 && this.startClimb()) { close(); return; }
    if (p.y <= f) { p.y = f; this.floorC = col.floorC; close(); this.state = this.wl - f > 1.1 ? 'swim' : 'ground'; this.land = 0.35; this.emit(this.state === 'swim' ? 'splash' : 'land', 1); v.y = 0; return; } if (p.y < this.wl - 1.0) { close(); this.state = 'swim'; this.emit('splash', 0.7); return; }
    if (inp.jump || inp.drop || this.tired) { close(); this.state = 'air'; this.air = 0; this.coyote = -1; this.jumped = true; }
  }
  startClimb() {
    const p = this.p, col = this.g.col; col.age = 99; let y = p.y + 1.0, x = p.x, z = p.z; let d = col.surface(x, y, z, n1); if (d > 0.95 || n1.y > 0.66 || n1.y < -0.45) { d = col.surface(x, p.y + 0.7, z, n1); if (d > 0.95 || n1.y > 0.66 || n1.y < -0.45) return false; } this.state = 'climb'; this.cn.copy(n1); this.v.set(0, 0, 0); this.grab = 0; this.hang = 0; this.emit('grab'); this.p.y += 0.12; return true;
  }
  s_climb(dt, inp) {
    const p = this.p, v = this.v, col = this.g.col, n = this.cn, rain = U.uWet.value; this.sprint = false; const mv = Math.hypot(inp.mx, inp.mz), hop = this.hop || 0; this.use((mv > 0.1 ? 5.2 : 1.1) * this.ease.climb * (1 + rain * 0.5) * dt);
    if (inp.drop || this.tired) { this.state = 'air'; this.air = 0; this.coyote = -1; this.apex = p.y; v.set(n.x * 1.5, 0, n.z * 1.5); return; }
    a0.set(-n.z, 0, n.x); if (a0.lengthSq() < 1e-4) a0.set(1, 0, 0); a0.normalize(); a1.crossVectors(n, a0); if (a1.y < 0) a1.negate(); // a0: along the wall, a1: up the wall
    // a0 should point to the climber's right-hand side seen by the camera
    a2.set(Math.sin(this.cam.yaw - Math.PI / 2), 0, Math.cos(this.cam.yaw - Math.PI / 2)); if (a0.dot(a2) < 0) a0.negate(); const mx = clamp(inp.mx, -1, 1), mz = clamp(inp.mz, -1, 1);
    if (inp.jump && !this.tired && hop <= 0) { if (mz < -0.3) { this.state = 'air'; this.air = 0; this.coyote = -1; this.jumped = true; this.apex = p.y; v.set(n.x * 5.5, 5, n.z * 5.5); this.yaw = Math.atan2(n.x, n.z); this.emit('jump'); return; } this.hop = 0.34; this.hx = mx; this.hz = Math.max(mz, Math.abs(mx) > 0.5 ? mz : 1); this.use(9); this.emit('hop'); }
    let su, sv; if (hop > 0) { this.hop -= dt; su = this.hx * 4.6; sv = this.hz * 5.4 * smooth(0, 0.2, hop); } else { const sp = 1.75; su = mx * sp; sv = mz * sp; } this.climbing = Math.hypot(su, sv);
    let cx = p.x + (a0.x * su + a1.x * sv) * dt, cy = p.y + 1.0 + (a0.y * su + a1.y * sv) * dt, cz = p.z + (a0.z * su + a1.z * sv) * dt; let d = 0; for (let i = 0; i < 2; i++) { d = col.surface(cx, cy, cz, n1); if (d > 1.1) break; const k = 0.40 - d; cx += n1.x * k; cy += n1.y * k; cz += n1.z * k; }
    this.cph += this.climbing * dt * 0.62; this.side = damp(this.side || 0, mx, 6, dt);
    if (d > 1.1) { if (sv > 0 && this.tryMantle(n)) return; this.state = 'air'; this.air = 0; this.coyote = -1; this.apex = p.y; return; }
    if (n1.y < -0.5 && sv > 0 && this.tryOver(n)) return; // under a ledge: swing out and pull up over it
    if (n1.y > 0.68) { if (sv > 0 || n1.y > 0.8) { if (this.tryMantle(n)) return; } this.state = 'ground'; p.x = cx; p.z = cz; p.y = col.floor(cx, cz, cy + 0.4); return; }
    n.lerp(n1, 1 - Math.exp(-14 * dt)).normalize(); const y0 = p.y; p.x = cx; p.y = cy - 1.0; p.z = cz; if (sv > 0.5 && p.y - y0 < sv * dt * 0.3) { this.stall = (this.stall || 0) + dt; if (this.stall > 0.16) { this.stall = 0; if (this.tryOver(n)) return; } } else this.stall = 0; const f = col.floor(p.x + n.x * 0.15, p.z + n.z * 0.15, p.y + 0.3); if (sv < -0.1 && p.y < f + 0.06 && this.g.terrain.normal(p.x, p.z, n1, 0.5).y > 0.6) { p.y = f; this.state = 'ground'; } if (p.y < this.wl - 1.35) { this.state = 'swim'; }
    this.yaw = Math.atan2(-n.x, -n.z);
  }
  /** Climbs around the lip of an overhang onto whatever lies on top of it. */
  tryOver(n) {
    const p = this.p, col = this.g.col, l = Math.hypot(n.x, n.z) || 1, nx = n.x / l, nz = n.z / l; for (const k of [-0.5, -0.25, 0, 0.3, 0.6, 0.9]) { const x = p.x + nx * k, z = p.z + nz * k, f = col.floor(x, z, p.y + 3.1); if (f < p.y + 0.9) continue; let ok = true; for (const c of col.gather(x, z)) if (col.dist(c, x, f + 1.05, z) < 0.24) ok = false; if (!ok) continue; this.m0 = { ...p }; this.m1 = { x, y: f, z, ox: nx * 0.7, oz: nz * 0.7 }; this.mantle = 1.5; this.use(6); this.emit('mantle'); return true; } return false;
  }
  tryMantle(n, min = -0.3) { const p = this.p, col = this.g.col, l = Math.hypot(n.x, n.z) || 1; for (const k of [0.55, 0.8, 1.1]) { const x = p.x - n.x / l * k, z = p.z - n.z / l * k, f = col.floor(x, z, p.y + 2.3); if (f > p.y + min && f < p.y + 2.3) { let ok = true; for (const c of col.gather(x, z)) if (col.dist(c, x, f + 1.0, z) < 0.2) ok = false; if (!ok) continue; this.m0 = { ...p }; this.m1 = { x, y: f, z }; this.mantle = 1; this.emit('mantle'); return true; } } return false; }
  turn(dt, k) { if (this.wm > 0.05) { const a = Math.atan2(this.wx, this.wz), d = angDiff(this.yaw, a); this.yaw += d * (1 - Math.exp(-k * dt)); this.lean = damp(this.lean, clamp(d, -1, 1), 6, dt); } else this.lean = damp(this.lean, 0, 6, dt); }

  animate(dt) {
    const p = this.p, v = this.v, P = this.P, W = this.W, ox = this.g.ox, oz = this.g.oz, t = this.t; const sp = Math.hypot(v.x, v.z); this.spd = damp(this.spd, this.state === 'ground' ? sp : 0, 14, dt); const onG = this.state === 'ground';
    const g = Pz.gait(this.spd), ph0 = this.phase; if (onG) this.phase += g.f * dt * sat(this.spd / 0.6); else if (this.state === 'swim') this.phase += (sp > 0.4 ? 0.55 + sp * 0.12 : 0.3) * dt;
    if (onG && this.spd > 0.6) for (const o of [0, 0.5]) if (Math.floor(this.phase + o - 0.04) !== Math.floor(ph0 + o - 0.04)) this.emit('step', this.spd); if (this.state === 'swim' && sp > 0.5 && Math.floor(this.phase) !== Math.floor(ph0)) this.emit('stroke'); if (this.state === 'climb' && Math.floor(this.cph * 2) !== Math.floor((this.lc || 0) * 2)) this.emit('hold'); this.lc = this.cph;
    Pz.idle(P.idle, t); Pz.move(P.move, this.phase, this.spd, t); Pz.air(P.air, v.y, t); Pz.swim(P.swim, this.phase, sp, t); Pz.climb(P.climb, this.cph, this.side || 0, this.climbing > 0.1); Pz.glide(P.glide, this.bank, this.pitch, t); Pz.sit(P.sit, t);
    const tg = { idle: 0, move: 0, air: 0, swim: 0, climb: 0, glide: 0, sit: 0 }; if (this.sit) tg.sit = 1; else if (onG) { const k = sat(this.spd / 1.1); tg.move = k; tg.idle = 1 - k; } else tg[this.state] = 1; const rate = this.state === 'climb' || this.state === 'glide' ? 13 : onG ? 13 : 10; let s = 0; for (const k in W) { W[k] = damp(W[k], tg[k], rate, dt); s += W[k]; } const o = this.out; for (const c of CH) { let a = 0; for (const k in W) a += P[k][c] * W[k]; o[c] = a / s; }
    this.land = damp(this.land, 0, 5.5, dt); if (this.mantle > 0) Pz.crouch(o, Math.sin((1 - this.mantle / (this.mt || 1)) * Math.PI) * 0.9); else if (this.land > 0.01 && onG) Pz.crouch(o, this.land);
    // feet meet the ground
    if (onG && !this.sit) { const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw), base = p.y; let low = 0; for (const f of ['fl', 'fr']) { const lx = o[f + 'x'], lz = o[f + 'z'], h = clamp(this.g.col.floor(p.x + cs * lx + sn * lz, p.z - sn * lx + cs * lz, base + 0.5) - base, -0.42, 0.42); const k = f + 'h'; this[k] = damp(this[k] || 0, h, 18, dt); o[f + 'y'] += this[k]; low = Math.min(low, this[k]); } this.low = damp(this.low || 0, low, 14, dt); o.hy += this.low * 0.85; }
    o.hrz -= this.lean * 0.16 * sat(this.spd / 7); this.rig.apply(o);
    // orient the body: upright, or against the wall while climbing
    const G = this.group; a2.copy(UP); if (this.state === 'climb' || (this.mantle > 0 && this.cn)) { const n = this.cn; a0.crossVectors(UP, n).normalize(); a1.crossVectors(n, a0); a2.lerp(a1, this.mantle > 0 ? Math.min(1, this.mantle) : 0.92).normalize(); } this.up.lerp(a2, 1 - Math.exp(-12 * dt)).normalize(); a0.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); a0.addScaledVector(this.up, -a0.dot(this.up)).normalize(); a1.crossVectors(this.up, a0); m0.makeBasis(a1, this.up, a0); G.quaternion.setFromRotationMatrix(m0); G.position.set(p.x - ox, p.y, p.z - oz); if (this.state === 'climb') { G.position.y += 1.0; G.position.addScaledVector(this.up, -1.0); }
    this.gl = damp(this.gl, this.state === 'glide' ? 1 : 0, this.state === 'glide' ? 9 : 14, dt); this.glider.visible = this.gl > 0.03; this.glider.userData.wing.uniforms.uOpen.value = this.gl; this.frame.scale.x = lerp(0.08, 1, this.gl); this.glider.rotation.set(this.pitch * 0.12, 0, -this.bank * 0.24); G.updateMatrixWorld(true);
    // cape
    const b = this.rig.b, sph = []; const add = (bn, x, y, z, r) => { a0.set(x, y, z).applyMatrix4(b[bn].matrixWorld); sph.push([a0.x, a0.y, a0.z, r]); }; add('chest', 0, 0.10, 0.0, 0.175); add('chest', 0.10, 0.12, 0, 0.13); add('chest', -0.10, 0.12, 0, 0.13); add('spine', 0, 0.02, 0, 0.155); add('hips', 0, 0, 0, 0.185); add('hips', 0, -0.13, 0, 0.21); add('thighL', 0, -0.16, 0, 0.17); add('thighR', 0, -0.16, 0, 0.17); add('shinL', 0, 0, 0, 0.11); add('shinR', 0, 0, 0, 0.11);
    const wd = U.uWind.value, k = 1.1 + wd.z * 2.2, ov = this.state === 'glide' ? 0.9 : 0.62; a1.set(wd.x * k - v.x * ov, (this.state === 'air' || this.state === 'glide' ? -v.y * 0.75 : 0) + 0.1, wd.y * k - v.z * ov); const inW = this.state === 'swim' || this.wl - p.y > 0.9; this.cape.step(Math.min(dt, 0.04), b.chest.matrixWorld, sph, a1, t, p.y - 1.0 + (onG ? 1.0 : 0), inW);
    U.uPlayer.value.set(p.x - ox, p.y, p.z - oz, onG ? 1 : 0); this.mat.uniforms.uGlow.value = U.uNight.value;
  }

  camera(dt) {
    const c = this.cam, p = this.p, v = this.v, cam = this.g.camera, st = this.state; if (st === 'glide' && c.idle > 0.6) c.yaw += angDiff(c.yaw, this.yaw) * (1 - Math.exp(-1.1 * dt)); else if (st === 'ground' && this.spd > 3 && c.idle > 2.2 && this.wm) c.yaw += angDiff(c.yaw, this.yaw) * (1 - Math.exp(-0.35 * dt)) * (Math.abs(angDiff(c.yaw, this.yaw)) < 2 ? 1 : 0);
    const hy = st === 'swim' ? 1.35 : st === 'glide' ? 1.5 : this.sit ? 1.0 : 1.52, k = 1 - Math.exp(-18 * dt), ky = 1 - Math.exp(-(st === 'ground' ? 11 : 20) * dt); if (Math.hypot(c.x - p.x, c.z - p.z) > 30) { c.x = p.x; c.y = p.y + hy; c.z = p.z; } c.x += (p.x - c.x) * k; c.z += (p.z - c.z) * k; c.y += (p.y + hy - c.y) * ky;
    const want = c.dist * (st === 'glide' ? 1.45 : st === 'climb' ? 1.12 : 1), cp = Math.cos(c.pitch), dx = -Math.sin(c.yaw) * cp, dy = Math.sin(c.pitch), dz = -Math.cos(c.yaw) * cp, rx = -Math.cos(c.yaw), rz = Math.sin(c.yaw), sh = st === 'glide' ? 0 : 0.32 * sat(c.dist / 5); const sx = c.x + rx * sh, sz = c.z + rz * sh; const fr = this.g.col.sweep(c.x, c.y, c.z, sx + dx * want, c.y + dy * want, sz + dz * want, 0.22), d = Math.max(0.75, want * fr); c.d = d < c.d ? damp(c.d, d, 24, dt) : damp(c.d, d, 4, dt); const q = c.d / want;
    let X = c.x + rx * sh * Math.min(1, q * 1.5) + dx * c.d, Y = c.y + dy * c.d, Z = c.z + rz * sh * Math.min(1, q * 1.5) + dz * c.d; const fl = Math.max(this.g.terrain.height(X, Z), this.g.gen.waterLevel(X, Z)) + 0.28; if (Y < fl) Y = fl; c.shake = damp(c.shake, 0, 6, dt); if (c.shake > 0.001) { X += Math.sin(this.t * 47) * c.shake * 0.12; Y += Math.sin(this.t * 59) * c.shake * 0.16; }
    cam.position.set(X - this.g.ox, Y, Z - this.g.oz); cam.rotation.set(-Math.asin(clamp((Y - (c.y + 0.06)) / Math.max(0.5, Math.hypot(X - c.x - rx * sh, Y - c.y, Z - c.z - rz * sh)), -1, 1)), c.yaw + Math.PI, 0, 'YXZ'); const fv = this.g.fov + (st === 'glide' ? 7 + this.dive * 8 : this.sprint ? 5 : 0); c.fov = damp(c.fov, fv, 4, dt); if (Math.abs(cam.fov - c.fov) > 0.02) { cam.fov = c.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
}
