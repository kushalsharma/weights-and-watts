import * as THREE from 'three';
import { HN, WN, STEP, HALF, Ring, MAX_FIRES, SHARD_ROW } from './core/config.js';
import { fillTerrain, sampleH, baseHeight } from './core/terrain.js';
import { clamp } from './core/math.js';
import { buildCity } from './city/city.js';
import { Renderer } from './render/renderer.js';
import { Effects } from './render/effects.js';
import { Audio } from './audio/audio.js';
import { UI, TOOLS } from './ui/ui.js';
import { FreeCam } from './ui/camera.js';

const canvas = document.getElementById('view'), q = new URLSearchParams(location.search), pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; requestAnimationFrame(() => c.port2.postMessage(0)); setTimeout(r, 120); });
const S = { speed: 1, slowSpeed: 0.2, slow: false, paused: false, power: 0.5, tool: 0, tod: 'day', sound: true, stats: false };
let R, fx, cam, ui, audio, phys, water, H, pr, wr, city, ctl, shardState, rt = 0, scale = 1, flow = 1, want = 0, last = 0, stateV = -1, resetV = 0, rebuild = null, intro = true, slowFrames = 0, goodFrames = 0, ft = 16.7, frames = 0, dead = false, hidden = false; const hist = [];

function fatal(msg) { dead = true; console.error(msg); const l = document.getElementById('load'); if (l) ui.fail(msg); else { ui.hint(msg, 1e9); } }

async function boot() {
  audio = new Audio(); const synth = new Worker('synth.worker.js', { type: 'module' }); synth.onmessage = (e) => { audio.give(e.data); synth.terminate(); };
  ui = new UI({ pick: (i) => { S.tool = i; aimStyle(); }, slow: toggleSlow, rebuild: doRebuild, sound: () => { S.sound = !S.sound; audio.setOn(S.sound); ui.setSound(S.sound); }, tod: () => { S.tod = { day: 'sunset', sunset: 'night', night: 'day' }[S.tod]; R.setTime(S.tod); ui.setTod(S.tod); }, speed: (v) => { S.paused = false; if (v > 0.97) { S.slow = false; S.speed = 1; } else { S.slow = true; S.slowSpeed = v; } showSpeed(); }, power: (v) => { S.power = v; aimStyle(); } });
  if (!crossOriginIsolated) return fatal('Shared memory is blocked. Start the sandbox with "npm start" and open the address it prints.');
  ui.progress(0.08, 'Shaping the coast'); await pause(); const sab = (n, T) => new T(new SharedArrayBuffer(n * T.BYTES_PER_ELEMENT)); H = fillTerrain(sab(HN * HN, Float32Array));
  ui.progress(0.2, 'Building the city'); await pause(); city = buildCity(+q.get('seed') || 7); if (city.data.ns > SHARD_ROW * 256) return fatal('City is too large');
  ui.progress(0.45, 'Preparing light, smoke and water'); await pause(); try { R = new Renderer(canvas, city, H); } catch (e) { return fatal(`This browser could not start WebGL 2 graphics.\n${e.message}`); }
  ctl = new Int32Array(new SharedArrayBuffer(64)); shardState = sab(SHARD_ROW * R.rows * 4, Uint8Array); const fires = sab(4 + MAX_FIRES * 4, Float32Array), solid = sab(WN * WN, Uint8Array); pr = new Ring(null, city.data.ns * 8); wr = new Ring(null, WN * WN * 6);
  const send = (m, to) => (to === 'water' ? water : phys).postMessage(m); fx = new Effects(R, city, H, audio, send); fx.fires = fires; const gnd = (x, z) => (Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1 ? sampleH(H, x, z) : baseHeight(x, z)); cam = new FreeCam(R.cam, canvas, gnd, pick); cam.onclick = (x, y) => { audio.start(); const p = pick(x, y); if (p) trigger(TOOLS[S.tool].id, p.x, p.y, p.z); };
  ui.progress(0.62, 'Starting the simulation'); await pause(); const ready = (w) => new Promise((ok, no) => { w.onerror = (e) => no(new Error(e.message || 'worker failed')); w.onmessage = (e) => { const m = e.data; if (m.type === 'ready') ok(); else if (m.type === 'ev') { if (!rebuild) fx.events(m.ev); } else if (m.type === 'error') { console.error(m.msg); no(new Error(m.msg)); } }; });
  water = new Worker('water.worker.js', { type: 'module' }); phys = new Worker('physics.worker.js', { type: 'module' }); const a = ready(water), b = ready(phys); water.postMessage({ type: 'init', height: H, solid, ctl, ring: wr.sab });
  const b2 = city.buildings.map(({ id, kind, name, x, z, y0, h, storeys, masonry, tough, height, p0, p1 }) => ({ id, kind, name, x, z, y0, h, storeys, masonry: !!masonry, tough, height, p0, p1 })), th = clamp((navigator.hardwareConcurrency || 4) - 4, 2, 7);
  phys.postMessage({ type: 'init', joltUrl: new URL('jolt-physics.multithread.wasm-compat.js', location.href).href, data: city.data, buildings: b2, ns: city.data.ns, height: H, ring: pr.sab, water: wr.sab, solid, shardState, fires, ctl, threads: th, traffic: city.traffic, wheelBld: city.wheelBld, axis: city.axis }); try { await Promise.all([a, b]); } catch (e) { return fatal(`The simulation could not start.\n${e.message}`); }
  city.geo = null; ui.progress(0.85, 'Compiling shaders'); await pause(); resize(); R.takePose(pr); const p0 = R.pose[0].image.data; p0.set(R.pose[1].image.data); for (let i = 0; i < city.data.ns; i++) p0[i * 8 + 3] = 0; R.pose[0].needsUpdate = true; R.poseT[0] = R.poseT[1]; rt = R.poseT[1]; R.takeWater(wr); R.takeState(shardState); R.clearGround(); cam.apply(0); R.shardU.uRebuild.value = 0; fx.t = rt; R.funnel.visible = true; R.render(0.016, {}); await pause(); R.gl.finish(); R.funnel.visible = false;
  addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { hidden = document.hidden; last = 0; if (audio.ctx) hidden ? audio.ctx.suspend() : audio.ctx.resume(); }); addEventListener('keydown', key); addEventListener('keyup', (e) => cam.keys.delete(e.code)); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fatal('The graphics driver reset. Reload the page to continue.'); });
  ui.pick(0); ui.setSound(true); ui.setTod('day'); showSpeed(); rebuild = { t: 0, len: 2.6, intro: true, from: null }; ui.ready(); if (q.get('stats')) S.stats = ui.toggleStats(); requestAnimationFrame(frame);
}
function resize() { const w = innerWidth, h = innerHeight; canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; R.resize(w, h, Math.min(devicePixelRatio || 1, 1.5)); }
function showSpeed() { ui.setSpeed(S.slow ? S.slowSpeed : 1, S.slow, S.paused); }
function toggleSlow() { S.paused = false; S.slow = !S.slow; showSpeed(); }
const TOOLC = [[1, 0.42, 0.18], [0.95, 0.68, 0.24], [0.6, 0.76, 0.88], [0.2, 0.72, 0.92]];
function aimStyle() { if (!fx) return; const u = fx.aim.material.uniforms; u.uC.value.set(...TOOLC[S.tool]); u.uK.value = S.tool === 3 ? 1 : 0; }

export function trigger(id, x, y, z) {
  if (rebuild) return false; x = clamp(x, -185, 185); z = clamp(z, -185, 185); let ok = true; const p = S.power; if (id === 'meteor') fx.meteor(x, y, z, p * 1.3 + 0.05); else if (id === 'quake') fx.quake(x, z, p); else if (id === 'tornado') ok = fx.tornado(x, z, p * 1.5); else ok = fx.tsunami(x, z, p * 1.25); if (ok === false) ui.hint(id === 'tornado' ? 'Three tornadoes are already on the ground' : 'Three waves are already on the way'); return ok;
}
function doRebuild() { if (rebuild) return; fx.reset(); const from = new Float32Array(R.hTex.image.data); fillTerrain(H); resetV = Atomics.load(ctl, 7); phys.postMessage({ type: 'reset' }); water.postMessage({ type: 'reset' }); rebuild = { t: 0, len: 2.6, from, wait: true }; S.paused = false; if (S.slow) { S.slow = false; } showSpeed(); if (audio.ctx) { audio.play('crash', 0, 10, 0, 0.35, { pitch: 0.55, ref: 200 }); audio.play('whoosh', 0, 20, 0, 0.35, { ref: 300, pitch: 1.2 }); } }

// Ray against terrain, sea and every visible piece (as spheres). x and y are 0..1 across the canvas.
const ro = new THREE.Vector3(), rd = new THREE.Vector3();
function pick(mx, my) {
  if (!R) return null; const c = R.cam; ro.copy(c.position); rd.set(mx * 2 - 1, 1 - my * 2, 0.5).unproject(c).sub(ro).normalize(); let best = 1e9; for (let t = 1, st = 1; t < 900; t += st) { st = 0.5 + t * 0.006; const x = ro.x + rd.x * t, y = ro.y + rd.y * t, z = ro.z + rd.z * t, g = Math.max(0, Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1 ? sampleH(H, x, z) : baseHeight(x, z)); if (y <= g) { best = t; break; } }
  const D = R.pose[1].image.data, h = city.data.sh, n = city.data.ns; for (let i = 0; i < n; i++) { const o = i * 8; if (D[o + 3] < 0.5) continue; const dx = D[o] - ro.x, dy = D[o + 1] - ro.y, dz = D[o + 2] - ro.z, b = dx * rd.x + dy * rd.y + dz * rd.z; if (b < 0 || b > best) continue; const k = i * 3, r = Math.min(2.2, Math.max(h[k], h[k + 1], h[k + 2]) * 0.8), d2 = dx * dx + dy * dy + dz * dz - b * b; if (d2 < r * r) { const t = b - Math.sqrt(r * r - d2) * 0.6; if (t < best) best = t; } }
  return best < 1e8 ? { x: ro.x + rd.x * best, y: ro.y + rd.y * best, z: ro.z + rd.z * best } : null;
}
function key(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code; if (e.target.tagName === 'INPUT' && c.startsWith('Arrow')) return; if (/^(Key[WASDQE]|Arrow|Page|Shift)/.test(c)) { cam.keys.add(c); if (!c.startsWith('Shift')) e.preventDefault(); return; } if (e.repeat && !/Bracket|Minus|Equal/.test(c)) return; const n = 'Digit1 Digit2 Digit3 Digit4'.split(' ').indexOf(c); audio.start();
  if (n >= 0) ui.pick(n); else if (c === 'Space') { e.preventDefault(); toggleSlow(); } else if (c === 'KeyP') { S.paused = !S.paused; showSpeed(); } else if (c === 'KeyR') doRebuild(); else if (c === 'KeyM') ui.on.sound(); else if (c === 'KeyT') ui.on.tod(); else if (c === 'KeyH' || e.key === '?') ui.help(); else if (c === 'Escape') ui.help(false); else if (c === 'KeyC') cam.home(); else if (c === 'KeyU') ui.hide(); else if (c === 'KeyI') S.stats = ui.toggleStats();
  else if (c === 'BracketLeft' || c === 'BracketRight') { S.slow = true; S.slowSpeed = clamp(S.slowSpeed * (c === 'BracketLeft' ? 0.8 : 1.25), 0.05, 1); showSpeed(); } else if (c === 'Minus' || c === 'Equal' || c === 'NumpadAdd' || c === 'NumpadSubtract') { S.power = clamp(S.power + (c === 'Minus' || c === 'NumpadSubtract' ? -0.1 : 0.1), 0, 1); ui.setPower(S.power); aimStyle(); }
}

function frame(ts) {
  if (dead) return; requestAnimationFrame(frame); if (hidden) return; const raw = last ? ts - last : 16.7; last = ts; const dr = clamp(raw / 1000, 0.001, 0.05); ft += (Math.min(raw, 200) - ft) * 0.06; hist.push(raw); if (hist.length > 600) hist.shift(); const goal = S.paused ? 0 : S.slow ? S.slowSpeed : 1; scale += (goal - scale) * (1 - Math.exp(-dr * 9)); if (Math.abs(goal - scale) < 0.002) scale = goal;
  cam.update(dr);
  // The render clock runs between the two newest physics states and never overtakes the simulation.
  let dt = dr * scale * flow; if (rebuild) dt = dr; const T = R.poseT; if (!rebuild) { if (rt + dt > T[1] && pr.latestTime() > T[1] + 1e-6) R.takePose(pr); const next = Math.min(rt + dt, T[1]); if (rt + dt > T[1] + STEP * 0.25) flow = Math.max(0.2, flow * 0.955); else flow = Math.min(1, flow + dr * 0.22); dt = Math.max(0, next - rt); rt = next; R.shardU.uMix.value = T[1] > T[0] ? clamp((rt - T[0]) / (T[1] - T[0]), 0, 1) : 1; const w = T[1] + Math.max(1, Math.ceil(dr * scale / STEP - 0.2)) * STEP; if (scale > 0 && w > want + 1e-6) { want = w; const m = { type: 'tick', want: w }; phys.postMessage(m); water.postMessage(m); } }
  else {
    const b = rebuild; if (b.wait) { if (Atomics.load(ctl, 7) !== resetV) { b.wait = false; R.takePose(pr); R.takeWater(wr); } } else { b.t += dr; if (b.intro && b.t > b.len) b.t = b.len + 1; } R.shardU.uRebuild.value = clamp(b.t / b.len, 0, 1); R.wu.uWMix.value = clamp(b.t / 1.3, 0, 1); if (b.from && !b.wait) { const k = clamp(b.t / 1.1, 0, 1), h = R.hTex.image.data, f = b.from; for (let i = 0; i < h.length; i++) h[i] = f[i] + (H[i] - f[i]) * k; R.hTex.needsUpdate = true; }
    if (b.t >= b.len) { R.shardU.uRebuild.value = -1; R.pose[0].image.data.set(R.pose[1].image.data); R.pose[0].needsUpdate = true; T[0] = T[1]; rt = T[1]; want = T[1]; R.takeState(shardState); stateV = Atomics.load(ctl, 1); rebuild = null; flow = 1; if (b.intro) intro = false; }
  }
  const u = R.u; u.uTime.value += dt; if (!rebuild) { const v = Atomics.load(ctl, 1); if (v !== stateV) { stateV = v; R.takeState(shardState); } if (rt >= R.wt[1].t) R.takeWater(wr); const w = R.wt; R.wu.uWMix.value = w[1].t > w[0].t ? clamp((rt - w[0].t) / (w[1].t - w[0].t), 0, 1) : 1; }
  fx.wet = ctl[4] !== 0; fx.update(rebuild ? dr : dt, rt, wr.latest()); audio.setRate(clamp(scale * flow, 0.05, 1)); const cm = R.cam, e = cm.matrixWorld.elements; Object.assign(audio.cam, { x: cm.position.x, y: cm.position.y, z: cm.position.z, rx: e[0], rz: e[2] }); cam.apply(fx.shake * (0.35 + 0.65 * scale), dr * Math.max(0.25, scale)); fx.project(); fx.p.upload(R.cam);
  const aim = fx.aim, over = cam.mouse.over && !cam.drag && !rebuild && !document.getElementById('ui').classList.contains('off'), p = over && (frames & 1 ? aim.at : pick(cam.mouse.x, cam.mouse.y)); aim.visible = !!p; if (p) { aim.at = p; const r = [13 + S.power * 15, 38 + S.power * 30, 11 + S.power * 8, 40][S.tool]; aim.matrix.compose(new THREE.Vector3(p.x, p.y + 0.5, p.z), new THREE.Quaternion(), new THREE.Vector3(r, 1, r)); aim.matrixWorld.copy(aim.matrix); const d = fx.waveDir(p.x, p.z); aim.material.uniforms.uDirA.value.set(d[0], d[1]); }
  R.render(dr, { white: fx.white }); frames++; adapt(raw); if (S.stats && frames % 15 === 0) ui.stats(statText());
}
// Lowers the internal resolution a step at a time if the GPU cannot hold 60 fps, and restores it later.
function adapt(raw) { if (q.get('fixed') || frames < 90) return; const g = R.tq?.ms || 0, over = g > 14.2 || (!g && raw > 21); if (over) { slowFrames++; goodFrames = 0; } else { slowFrames = Math.max(0, slowFrames - 1); if (g && g < 8.2 / Math.max(0.6, R.scale)) goodFrames++; } if (slowFrames > 24 && R.scale > 0.56) { R.setScale(Math.max(0.55, R.scale - 0.1)); slowFrames = 0; frames = 60; } else if (goodFrames > 420 && R.scale < 1) { R.setScale(Math.min(1, R.scale + 0.1)); goodFrames = 0; frames = 60; } }
function statText() { return `${(1000 / ft).toFixed(0)} fps\nGPU       ${(R.tq?.ms || 0).toFixed(1)} ms at ${R.W} x ${R.H}\nPhysics   ${(ctl[2] / 1000).toFixed(1)} ms, ${ctl[3]} moving of ${ctl[5]}\nWater     ${(ctl[6] / 1000).toFixed(1)} ms\nParticles ${fx.p.n}\nTime flow ${(scale * flow).toFixed(2)}`; }
// Hooks used by the automated tests.
window.sandbox = { S, trigger, pick, rebuild: doRebuild, get ready() { return !!R && !rebuild && !intro && !dead; }, get cam() { return cam; }, get R() { return R; }, get fx() { return fx; }, get ui() { return ui; }, get city() { return city; }, hist, get dead() { return dead; }, info: () => ({ fps: 1000 / ft, gpu: R.tq?.ms, phys: ctl[2] / 1000, active: ctl[3], bodies: ctl[5], water: ctl[6] / 1000, wet: ctl[4], parts: fx.p.n, flow, rt, scale: R.scale, fires: fx.fires[0], W: R.W, H: R.H }), slow: (v) => { S.slow = v < 1; S.slowSpeed = v; showSpeed(); }, setTod: (t) => { S.tod = t; R.setTime(t); ui.setTod(t); }, audio: () => audio };
boot().catch((e) => fatal(`Something went wrong while starting.\n${e.message}`));
