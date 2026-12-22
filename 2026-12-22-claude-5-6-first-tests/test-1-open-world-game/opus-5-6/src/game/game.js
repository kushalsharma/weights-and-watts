// The game itself: start-up, the frame loop, saving, travel and the camera for quiet moments.
import * as THREE from '../../vendor/three.module.js';
import { U } from '../render/glsl.js';
import { makeTextures } from '../render/textures.js';
import { floraTexture } from '../render/floratex.js';
import { Sky } from '../render/sky.js';
import { Shadows } from '../render/shadows.js';
import { Pipeline, QUALITY } from '../render/pipeline.js';
import { FX } from '../render/fx.js';
import { K } from '../render/fx.js';
import { WorldGen } from '../world/gen.js';
import { Pool } from '../world/pool.js';
import { Terrain } from '../world/terrain.js';
import { Forest } from '../world/forest.js';
import { Grass } from '../world/grass.js';
import { Water } from '../world/water.js';
import { Colliders } from '../world/collide.js';
import { Sites } from '../world/sites.js';
import { bodyGeo } from '../entities/sculpt.js';
import { Rig } from '../entities/humanoid.js';
import { Player } from '../player/player.js';
import { Animals } from '../life/animals.js';
import { Villagers } from '../life/villagers.js';
import { Input } from './input.js';
import { Weather } from './weather.js';
import { WorldMap } from './map.js';
import { Finds } from './finds.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { clamp, damp, lerp, sat, smooth, angDiff } from '../core/rand.js';

const SAVE = 'unlitsky:save', SET = 'unlitsky:settings', BOOT = 'unlitsky:boot', HOUR0 = 6.7;
const tick = () => new Promise((r) => setTimeout(r));
const read = (k, s = localStorage) => { try { return JSON.parse(s.getItem(k)); } catch { return null; } };
const blank = (seed) => ({ v: 1, seed, x: null, z: 0, yaw: 0, hour: HOUR0, motes: 0, total: 0, vigor: 0, dye: 0, dyes: [0], lit: {}, order: [], opened: {}, taken: {}, done: {}, found: {}, known: {}, regions: {}, relics: [], pages: 0, finds: 0, way: null, map: {}, stats: { dist: 0, climb: 0, glide: 0, swim: 0, time: 0, chests: 0, songs: 0, gates: 0, stars: 0 } });

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas; this.uiRoot = ui; this.t = 0; this.night = 0; this.busy = null; this.paused = true; this.settings = { quality: 'high', sens: 1, invert: false, volume: 0.8, music: 0.7, fov: 58, fps: false, ...(read(SET) || {}) }; if (!QUALITY[this.settings.quality]) this.settings.quality = 'high'; this.fov = this.settings.fov;
    const s = read(SAVE); this.stored = s && s.v === 1 ? s : null; const b = read(BOOT, sessionStorage) || {}; sessionStorage.removeItem(BOOT); this.go = b; const url = new URLSearchParams(location.search).get('seed'); this.seed = b.seed ?? (this.stored && !url ? this.stored.seed : url ? +url || 12345 : 12345); if (b.fresh || (url && this.stored && this.stored.seed !== this.seed)) this.stored = null; this.save = this.stored ? Object.assign(blank(this.seed), this.stored) : blank(this.seed); this.save.stats = { ...blank(0).stats, ...this.save.stats }; this.hour = this.save.hour;
  }
  /** Records how long each start-up stage takes (see G.times). */
  lap(n) { const t = performance.now(); (this.times ||= {})[n] = Math.round(t - (this.lt || 0)); this.lt = t; }
  loading(k, t) { const l = document.getElementById('load'); l.querySelector('i').style.width = Math.round(k * 100) + '%'; if (t) l.querySelector('p').textContent = t; }
  async boot() {
    this.lt = performance.now(); this.gen = new WorldGen(this.seed); this.pool = new Pool(this.seed); const body = new Promise((ok) => this.pool.run('body', { name: 'traveller' }, -1, (d) => ok(d))); this.pool.pump();
    let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { throw new Error('this browser did not provide WebGL 2. Turn on hardware acceleration in its settings and reload.'); } this.renderer = renderer; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.debug.checkShaderErrors = !!this.debug;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.persist(); const d = document.createElement('div'); d.className = 'fatal'; d.innerHTML = '<p>The graphics driver restarted. Your journey is saved.</p>'; const b = document.createElement('button'); b.className = 'btn gold'; b.textContent = 'Continue'; b.onclick = () => this.restart(true); d.append(b); document.body.append(d); });
    await tick(); const tex = this.tex = makeTextures(renderer); this.lap('textures'); this.loading(0.2, 'Raising the hills'); await tick(); tex.flora = floraTexture(renderer); this.lap('flora'); await tick();
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.camera = new THREE.PerspectiveCamera(this.fov, 1, 0.3, 14000); this.quality = QUALITY[this.settings.quality];
    this.sky = new Sky(renderer, tex); this.shadows = new Shadows(renderer, this.quality.shadow); this.pipe = new Pipeline(renderer, tex.baker, this.quality); this.scene.add(this.sky.dome, this.sky.stars);
    this.terrain = new Terrain(this.scene, this.pool, this.gen, tex, this.shadows); this.terrain.renderer = renderer; this.lap('systems'); this.loading(0.3, 'Planting the forests'); await tick();
    this.forest = new Forest(renderer, this.scene, this.pool, tex, this.shadows, this.quality); this.lap('forest'); await tick(); this.grass = new Grass(this.scene, this.terrain, this.shadows, this.quality.grass); this.water = new Water(this.pipe, this.sky, tex, this.gen); this.lap('grass+water'); await tick();
    this.col = new Colliders(this.terrain, this.forest); this.fx = new FX(this.pipe); this.sites = new Sites(this); this.bodies = { traveller: bodyGeo(await body) }; this.player = new Player(this); this.lap('player'); this.input = new Input(this.canvas, this.settings);
    this.audio = new Audio(this); this.audio.vol = this.settings.volume; this.audio.mus = this.settings.music; this.map = new WorldMap(this); this.weather = new Weather(this); this.finds = new Finds(this); this.animals = new Animals(this); this.villagers = new Villagers(this); this.life = { addSite: (s) => this.villagers.addSite(s), dropSite: (s) => this.villagers.dropSite(s) }; this.updraft = (x, y, z) => this.finds.lift(x, y, z); this.ui = new UI(this, this.uiRoot);
    this.input.on.key = (c) => this.ui.key(c); this.input.on.unlock = () => { if (this.ui.mode === 'play' && !this.busy) this.ui.pause(); }; this.input.on.pad = (u, b) => { const menu = this.ui.mode !== 'play'; if (menu) this.audio.start(); this.ui.padButtons(u, b); return menu; };
    const s = this.save; if (s.x === null) { const q = this.gen.findSpawn(); s.x = q.x; s.z = q.z; s.yaw = q.yaw; this.first = true; } this.player.p.x = s.x; this.player.p.z = s.z; this.origin(true); this.player.place(s.x, s.z, s.yaw); this.map.load(s.map); this.finds.init(); this.ui.motes(); this.resize(); addEventListener('resize', () => this.resize()); addEventListener('pagehide', () => this.persist()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.persist(); });
    this.sky.refresh(); this.lap('spawn'); this.loading(0.45, 'Waking the villages'); this.last = performance.now(); this.player.sit = 1; requestAnimationFrame((t) => this.frame(t)); const n0 = this.pool.done; let top = 1; const t0 = performance.now();
    while (!(this.frames > 8 && this.ready()) && performance.now() - t0 < 25000) { const p = this.pool.pending; top = Math.max(top, p + this.pool.done - n0); this.loading(0.45 + 0.55 * sat((this.pool.done - n0) / top)); await new Promise((r) => setTimeout(r, 40)); }
    await this.warm(); this.settle(); this.lap('world'); this.booted = true; document.getElementById('load').classList.add('done'); if (this.go.go) this.begin(!!this.stored); else this.ui.title();
  }
  /** Draws one of everything behind the loading screen, so nothing compiles in the middle of play. */
  async warm() {
    const S = this.sites, V = this.villagers, P = this.player, x = P.p.x - this.ox, z = P.p.z - this.oz, y = P.p.y - 6, frames = (n) => new Promise((r) => { const f0 = this.frames; const t = () => this.frames >= f0 + n || this.lost ? r() : setTimeout(t, 8); t(); }); for (const k in { deer: 1 }) this.animals.load(k); for (let i = 0; i < 150 && !(this.animals.geo.deer && V.geo[0]); i++) await new Promise((r) => setTimeout(r, 20));
    const L = [], add = (o) => { o.traverse((m) => { m.frustumCulled = false; if (m.isMesh) m.layers.enableAll(); }); o.position.set(x, y, z); this.scene.add(o); o.updateMatrixWorld(true); L.push(o); return o; }; S.elder ||= S.elderSetup(); add(S.prop('chest', S.kept)); add(S.prop('relic0', S.aged)); this.shadows.add(add(new THREE.Mesh(S.elder.geo, S.elder.green)), [0, 1, 2, 3]);
    const herd = this.animals.warm(); for (const a of herd) { a.group.position.set(x, y, z); a.group.updateMatrixWorld(true); } const r = V.geo[0] ? new Rig(V.geo[0], P.mat, this.shadows, [0, 1]) : null; if (r) add(r.group); this.finds.rm[0].visible = true; this.finds.rm[0].position.set(x, y, z); this.finds.rm[0].updateMatrixWorld(); P.gl = 1; P.glider.visible = true; this.fx.drops.visible = true; this.fx.beams.push({ x: P.p.x, y, z: P.p.z, w: 1, c: [0, 0, 0], a: 0 });
    this.wx.rain = 0.05; for (const b of [0, 1]) { this.shadows.invalidate(); await frames(4); if (!b) { P.glider.visible = true; P.glider.updateMatrixWorld(true); } } for (const o of L) { this.scene.remove(o); o.traverse((m) => { if (m.isMesh) this.shadows.remove(m); }); } for (const a of herd) this.animals.free(a); this.finds.rm[0].visible = false; this.wx.rain = 0; P.gl = 0;
  }
  /** Puts the traveller on the finished ground (the first placement only had an estimate). */
  settle() { const s = this.save, p = this.player; p.place(p.p.x, p.p.z, p.yaw); if (s.y !== undefined && s.y !== null && s.y > p.p.y + 1 && s.y < p.p.y + 60) { const f = this.col.floor(p.p.x, p.p.z, s.y + 0.6); if (f > p.p.y) { p.p.y = f; } } s.y = null; p.cam.y = p.p.y + 1.5; }
  begin(cont) { this.audio.start(); this.ui.resume(); this.paused = false; this.player.sit = 0; this.player.cam.pitch = 0.16; this.player.cam.dist = 4.8; this.playing = true; if (!cont) { this.persist(); this.intro(); } else { this.ui.banner(this.gen.regionAt(this.player.p.x, this.player.p.z).name, 'You take up the road again'); } }
  intro() { const lines = [[1.2, 'The Unlit Sky', 'There were stars here once'], [6.4, 'The towers went dark', 'and one by one the constellations followed'], [11.6, 'Take the lantern', 'Gather motes. Climb. Light what was lit before.']]; for (const [t, a, b] of lines) setTimeout(() => { if (this.playing) this.ui.banner(a, b, 4400); }, t * 1000); }
  saveSettings() { localStorage.setItem(SET, JSON.stringify(this.settings)); }
  persist() { if (!this.playing) return; const s = this.save, p = this.player; if (p.state === 'ground' || s.x === null) { s.x = p.p.x; s.z = p.p.z; s.y = p.p.y; s.yaw = p.yaw; } if (!this.busy) s.hour = this.hour; s.map = this.map.save(); try { localStorage.setItem(SAVE, JSON.stringify(s)); this.stored = s; } catch (e) { console.warn('could not save', e.message); } }
  restart(go) { this.persist(); this.playing = false; sessionStorage.setItem(BOOT, JSON.stringify({ go })); location.reload(); }
  newWorld(seed) { this.playing = false; localStorage.removeItem(SAVE); sessionStorage.setItem(BOOT, JSON.stringify({ go: true, fresh: true, seed })); location.reload(); }

  // --- quiet moments ----------------------------------------------------------------------------
  play(c) { c.t = 0; this.film = c; }
  async curtain(fn, text = '') { if (this.busy) return; this.busy = 'curtain'; const f = this.ui.fade; f.textContent = text; f.classList.add('on'); await new Promise((r) => setTimeout(r, 650)); try { await fn(); } finally { f.classList.remove('on'); this.busy = null; this.persist(); } }
  rest(h) { this.ui.resume(); this.curtain(async () => { this.hour = h; this.finds.star = null; if (Math.random() < 0.7) this.weather.set(Math.random() < 0.6 ? 'clear' : this.weather.pick(), true); this.player.stam = this.player.stamMax; this.sky.refresh(); this.sky.update(h, this.weather.wx, 2, this.camera, 0.4); await new Promise((r) => setTimeout(r, 900)); }, 'The fire burns down').then(() => this.ui.banner(h < 10 ? 'Morning' : h < 15 ? 'Midday' : h < 20 ? 'Dusk' : 'Deep night', 'You wake rested')); }
  travel(q) { this.ui.resume(); this.curtain(async () => { const P = this.player, a = Math.atan2(P.p.x - q.x, P.p.z - q.z), R = q.type === 'beacon' ? 12 : 10.5; const x = q.x + Math.sin(a) * R, z = q.z + Math.cos(a) * R; P.p.x = x; P.p.z = z; this.origin(true); P.place(x, z, a + Math.PI); this.sky.refresh(); const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 12000 && (n++ < 12 || !this.ready())) await new Promise((r) => setTimeout(r, 40)); P.place(x, z, a + Math.PI); P.stam = P.stamMax; }, `Walking to ${q.name}`).then(() => this.ui.banner(q.name, 'You arrive')); }
  /** Rings, spray and droplets where something meets the water. */
  splash(x, y, z, k) { const f = this.fx, R = Math.random; f.add({ k: K.ripple, x, y: y + 0.03, z, s: 0.15 * k, grow: 1.5 * k ** 0.5, c: [1, 1, 1], a: 0.5, life: 1.4, in: 20, pow: 1, soft: 0 }); f.burst(Math.round(10 + 26 * k), () => { const a = R() * 6.28, s = R() * 1.9 * k; return { k: K.spark, x: x + Math.cos(a) * 0.2 * k, y: y + 0.05, z: z + Math.sin(a) * 0.2 * k, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: (1.2 + R() * 3.2) * Math.sqrt(k), g: 9.8, s: 0.02 + R() * 0.03 * k, c: [0.8, 0.88, 0.95], a: 0.75, life: 0.8, in: 30, soft: 0.02 }; }); }

  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.pipe.setSize(innerWidth, innerHeight, devicePixelRatio); }
  origin(force) {
    const p = this.free || this.player.p; if (!force && Math.abs(p.x - this.ox - 512) < 800 && Math.abs(p.z - this.oz - 512) < 800) return;
    const ox = Math.floor(p.x / 1024) * 1024, oz = Math.floor(p.z / 1024) * 1024, dx = (this.ox || 0) - ox, dz = (this.oz || 0) - oz; this.ox = ox; this.oz = oz; U.uOriginW.value.set(((ox % 16384) + 16384) % 16384, ((oz % 16384) + 16384) % 16384);
    this.fx.ox = ox; this.fx.oz = oz; for (const o of [this.terrain, this.forest, this.water, this.sites]) o.setOrigin(ox, oz); this.player.cape.shift(dx, dz); this.shadows.invalidate();
  }
  ready() { return this.terrain.missing === 0 && this.pool.pending === 0 && !(this.sky.warm > 0); }

  frame(now) {
    if (this.lost) return; requestAnimationFrame((t) => this.frame(t)); const raw = (now - this.last) / 1000, dt = clamp(raw, 0.001, 0.05), cam = this.camera, P = this.player, ui = this.ui; this.last = now; this.frames = (this.frames || 0) + 1; this.t += dt; U.uTime.value += dt; this.night = U.uNight.value;
    const inp = this.input.read(dt), live = this.playing && (ui.playing || ui.mode === 'talk'); if (this.auto) Object.assign(inp, this.auto); this.paused = this.playing && !live && !this.busy; this.timeScale = live && !this.busy ? 1 : 0; if (!ui.playing || this.busy) { inp.locked = true; inp.mx = inp.mz = inp.lx = inp.ly = inp.zoom = 0; inp.jump = inp.use = inp.drop = inp.sprint = inp.jumpHeld = false; if (this.auto) Object.assign(inp, this.auto, { locked: false }); }
    this.input.flush(); this.origin(); const p = P.p, bx = p.x, by = p.y, bz = p.z, ground = !!this.terrain.leafAt(p.x, p.z);
    if (ground && !this.paused) { P.update(dt, inp); if (this.playing) { this.audio.events(P.events); this.react(P.events); const s = this.save.stats, d = Math.hypot(p.x - bx, p.z - bz); if (live) { s.time += dt; if (d < 3) { s.dist += d; if (P.state === 'glide') s.glide += d; else if (P.state === 'swim') s.swim += d; else if (P.state === 'climb') s.climb += Math.max(0, p.y - by); } } } if (!Number.isFinite(p.x + p.y + p.z)) { p.x = bx; p.z = bz; P.v.set(0, 0, 0); P.place(bx, bz); } else if (p.y < this.terrain.height(p.x, p.z) - 4) P.place(p.x, p.z); }
    let cx = p.x, cz = p.z; if (this.film) { const f = this.film; f.t += dt; f.step(f.t, dt); if (f.t > f.len) { this.film = null; f.end(); } }
    if (!this.playing && !this.free && this.booted !== undefined) { const a = P.yaw + Math.PI - 0.12 + Math.sin(this.t * 0.03) * 0.35; this.view(1, p.x + Math.sin(a) * 8.6, p.y + 4.3, p.z + Math.cos(a) * 8.6, a + Math.PI + 0.36, -0.06, 56); } if (this.cineCam) { const c = this.cineCam; this.view(c.k, c.x, c.y, c.z, c.yaw, c.pitch, c.fov); }
    if (this.free) { const f = this.free; cx = f.x; cz = f.z; cam.position.set(f.x - this.ox, f.y, f.z - this.oz); cam.rotation.set(f.pitch, f.yaw, 0, 'YXZ'); cam.updateMatrixWorld(); }
    U.uCam.value.copy(cam.position); this.pipe.mark('sky'); this.fx.begin(); this.weather.update(dt); this.terrain.update(cx, cz, cam); this.forest.update(cx, cz, cam); this.grass.update(cam, this.ox, this.oz); this.water.update(cx, cz); this.sites.update(cx, cz); this.sites.animate(dt, U.uTime.value); this.villagers.update(dt); this.animals.update(dt); if (this.playing) this.finds.update(dt, inp); else this.finds.beams(U.uTime.value); this.fx.end(dt, this.wx); this.pool.pump(); this.audio.update(dt, this.wx);
    this.pipe.u.uFocus.value = damp(this.pipe.u.uFocus.value, ui.mode === 'pause' || ui.mode === 'settings' && this.playing || ui.mode === 'rest' || ui.mode === 'paper' ? 1 : 0, 7, dt); ui.update(dt); if (!ui.covers) this.pipe.render(this.scene, cam, { sky: this.sky, shadows: this.shadows, dt: raw }); this.sv = (this.sv || 0) + dt; if (this.sv > 12 && live && !this.busy) { this.sv = 0; this.persist(); } window.__f = (window.__f || 0) + 1;
  }
  /** Blends the player's camera towards a composed view. */
  view(k, x, y, z, yaw, pitch, fov) { const c = this.camera, P = c.position; const fl = Math.max(this.terrain.height(x, z), this.gen.waterLevel(x, z)) + 0.5; y = Math.max(y, fl); P.set(lerp(P.x, x - this.ox, k), lerp(P.y, y, k), lerp(P.z, z - this.oz, k)); const y0 = c.rotation.y, p0 = c.rotation.x; c.rotation.set(lerp(p0, pitch, k), y0 + angDiff(y0, yaw + Math.PI) * k, 0, 'YXZ'); const f = lerp(this.player.cam.fov, fov, k); if (Math.abs(c.fov - f) > 0.01) { c.fov = f; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
  /** Dust, spray and leaves kicked up by the traveller. */
  react(ev) {
    const P = this.player, p = P.p, f = this.fx, R = Math.random; for (const [n, d] of ev) { if (n === 'splash') this.splash(p.x, P.wl, p.z, d); else if (n === 'stroke') f.add({ k: K.ripple, x: p.x, y: P.wl + 0.03, z: p.z, s: 0.35, grow: 1.1, c: [1, 1, 1], a: 0.35, life: 1.6, in: 20, pow: 1, soft: 0 }); else if (n === 'step') { const w = P.wl - p.y; if (w > 0.05) this.splash(p.x, P.wl, p.z, 0.22); else if (d > 7) { const m = this.terrain.material(p.x, p.z), dust = m[0] + m[2], sn = m[1]; if (dust + sn > 0.4) f.burst(3, () => ({ k: K.smoke, x: p.x + (R() - 0.5) * 0.3, y: p.y + 0.08, z: p.z + (R() - 0.5) * 0.3, vy: 0.4, s: 0.12, grow: 0.5, c: sn > 0.5 ? [1, 1, 1.05] : [0.85, 0.72, 0.52], a: 0.2, life: 0.9, r: R() * 6, soft: 0.25 })); } } else if (n === 'land' && d > 2.5) f.burst(9, () => { const a = R() * 6.28; return { k: K.smoke, x: p.x, y: p.y + 0.08, z: p.z, vx: Math.cos(a) * 1.6, vz: Math.sin(a) * 1.6, vy: 0.3, drag: 3, s: 0.15, grow: 0.6, c: [0.75, 0.7, 0.58], a: 0.2, life: 1, r: R() * 6, soft: 0.25 }; }); }
    if (P.state === 'glide' && (P.dive > 0.4 || P.lift) && R() < 0.5) { const a = P.yaw, s = R() < 0.5 ? 1 : -1; f.add({ k: K.streak, x: p.x + Math.cos(a) * 1.8 * s, y: p.y + 2, z: p.z - Math.sin(a) * 1.8 * s, s: 0.01, st: 20, c: [1, 1, 1], a: 0.14, life: 0.5, soft: 0.05 }); }
  }
}
