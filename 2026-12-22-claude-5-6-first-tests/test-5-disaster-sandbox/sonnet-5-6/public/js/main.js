// Boot, frame loop, input and UI.
import * as THREE from '../vendor/three.module.js';
import { Renderer } from './render/renderer.js';
import { FreeCamera } from './camera.js';
import { Audio } from './audio.js';
import { Director } from './director.js';
import { generateCity } from './city.js';
import { packCity } from './pack.js';
import { OUT_SIZE, OFF_PIECES, OFF_EVENTS, OFF_WATER, OFF_TERRAIN, PSTRIDE, NCELL, GRID, CELL, WX0, WZ0, SEA } from './layout.js';

const TOOLS = [
  { kind: 'meteor', name: 'Meteor', hint: 'Click anywhere to call down a meteor' },
  { kind: 'quake', name: 'Earthquake', hint: 'Click to set the epicentre' },
  { kind: 'tornado', name: 'Tornado', hint: 'Click where the funnel touches down' },
  { kind: 'tsunami', name: 'Tsunami', hint: 'Click a spot and the sea comes for it' },
];
const POWERS = [{ name: 'S', value: 0.65 }, { name: 'M', value: 1 }, { name: 'L', value: 1.45 }];
const SLOW = 0.18;

const $ = (s) => document.querySelector(s);
const canvas = $('#view');

const state = {
  tool: 0, power: 1, slow: false, paused: false, timeScale: 1,
  ready: false, idle: true, pending: 0, commands: [], rebuilding: null,
  buffer: new ArrayBuffer(OUT_SIZE * 4), simMs: 0, awake: 0, bodies: 0, frameMs: 16.7, time: 0,
  mouse: null, drag: null, hover: null, stable: 0, slowFrames: 0, frames: 0,
};

let renderer, camera, audio, director, city, worker, pieces, terrain;
const ray = new THREE.Raycaster();
const tmp = new THREE.Vector3();

function fail(message) {
  $('#loading').classList.remove('done');
  $('#loading p').textContent = message;
  console.error(message);
}

function boot() {
  try {
    renderer = new Renderer(canvas);
  } catch (e) {
    return fail('This needs WebGL 2 with hardware acceleration. ' + e.message);
  }
  camera = new FreeCamera(renderer.camera);
  audio = new Audio();
  director = new Director(renderer, camera, audio);
  city = generateCity();
  terrain = city.terrain.slice();
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = onWorker;
  worker.onerror = (e) => fail('Simulation failed to start: ' + e.message);
  sendInit();
  bindInput();
  refreshUi();
  requestAnimationFrame(frame);
}

function sendInit() {
  state.ready = false;
  state.idle = false;
  const b = state.buffer;
  state.buffer = null;
  worker.postMessage({ type: 'init', data: packCity(city), buffer: b }, [b]);
}

function onWorker(e) {
  const m = e.data;
  if (m.type === 'error') return fail(m.message);
  state.buffer = m.buffer;
  state.idle = true;
  const buf = new Float32Array(m.buffer);
  if (m.type === 'ready') {
    if (!renderer.pieces.groups.length) renderer.pieces.build(city);
    renderer.environment.setCity(city);
    terrain.set(city.terrain);
    applyPieces(buf);
    director.clear();
    state.ready = true;
    state.pending = 0;
    $('#loading').classList.add('done');
    return;
  }
  if (state.rebuilding || !state.ready) return;
  state.simMs += (m.ms - state.simMs) * 0.1;
  state.awake = buf[1];
  state.bodies = buf[2];
  applyPieces(buf);
  const env = renderer.environment;
  if (m.terrainChanged) {
    const t = buf.subarray(OFF_TERRAIN, OFF_TERRAIN + NCELL);
    terrain.set(t);
    env.setTerrain(t);
  }
  env.setWater(buf.subarray(OFF_WATER, OFF_WATER + NCELL * 4), buf[6] > 0.5, state.lastDt || 1 / 60);
  director.handleEvents(buf, buf[3]);
  director.setState(buf, buf[6] > 0.5);
}

function applyPieces(buf) {
  const n = buf[0];
  pieces = buf.slice(OFF_PIECES, OFF_PIECES + n * PSTRIDE);
  renderer.pieces.update(buf);
}

// ------------------------------------------------------------------ picking
function groundAt(x, z) {
  const fx = Math.min(Math.max((x - WX0) / CELL - 0.5, 0), GRID - 1.001), fz = Math.min(Math.max((z - WZ0) / CELL - 0.5, 0), GRID - 1.001);
  const i = fx | 0, k = fz | 0, tx = fx - i, tz = fz - k, o = k * GRID + i;
  return (terrain[o] * (1 - tx) + terrain[o + 1] * tx) * (1 - tz) + (terrain[o + GRID] * (1 - tx) + terrain[o + GRID + 1] * tx) * tz;
}

function pick(px, py) {
  ray.setFromCamera({ x: (px / window.innerWidth) * 2 - 1, y: -(py / window.innerHeight) * 2 + 1 }, renderer.camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  let best = Infinity;
  // ground or sea surface
  let t = 0, prev = 0;
  for (let i = 0; i < 900 && t < 2500; i++) {
    const y = o.y + d.y * t;
    const h = Math.max(groundAt(o.x + d.x * t, o.z + d.z * t), SEA);
    if (y < h) {
      let a = prev, b = t;
      for (let k = 0; k < 14; k++) {
        const c = (a + b) / 2;
        if (o.y + d.y * c < Math.max(groundAt(o.x + d.x * c, o.z + d.z * c), SEA)) b = c;
        else a = c;
      }
      best = b;
      break;
    }
    prev = t;
    t += Math.max(0.7, (y - h) * 0.35);
  }
  // any piece in front of it
  if (pieces) {
    const list = city.pieces;
    for (let j = 0; j < list.length; j++) {
      const s = j * PSTRIDE;
      const cx = pieces[s] - o.x, cy = pieces[s + 1] - o.y, cz = pieces[s + 2] - o.z;
      if (pieces[s + 1] < -900) continue;
      const along = cx * d.x + cy * d.y + cz * d.z;
      const p = list[j];
      const r2 = p.hx * p.hx + p.hy * p.hy + p.hz * p.hz;
      if (along < 0 || along - Math.sqrt(r2) > best || cx * cx + cy * cy + cz * cz - along * along > r2) continue;
      // slab test in the piece's own frame
      const qx = -pieces[s + 4], qy = -pieces[s + 5], qz = -pieces[s + 6], qw = pieces[s + 7];
      const rot = (vx, vy, vz) => {
        const ax = qy * vz - qz * vy + qw * vx, ay = qz * vx - qx * vz + qw * vy, az = qx * vy - qy * vx + qw * vz;
        return [vx + 2 * (qy * az - qz * ay), vy + 2 * (qz * ax - qx * az), vz + 2 * (qx * ay - qy * ax)];
      };
      const lo = rot(-cx, -cy, -cz), ld = rot(d.x, d.y, d.z), h = [p.hx, p.hy, p.hz];
      let t0 = 0, t1 = best;
      for (let a = 0; a < 3; a++) {
        const inv = 1 / (ld[a] || 1e-9);
        let n = (-h[a] - lo[a]) * inv, f = (h[a] - lo[a]) * inv;
        if (n > f) [n, f] = [f, n];
        t0 = Math.max(t0, n);
        t1 = Math.min(t1, f);
        if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < best) best = t0;
    }
  }
  if (!isFinite(best)) return null;
  return o.clone().addScaledVector(d, best);
}

// ------------------------------------------------------------------ actions
function trigger(tool, point, power = POWERS[state.power].value) {
  if (!state.ready || state.rebuilding || !point) return;
  const x = THREE.MathUtils.clamp(point.x, -200, 200), z = THREE.MathUtils.clamp(point.z, -170, 225);
  const y = Math.max(groundAt(x, z), SEA);
  const kind = TOOLS[tool].kind;
  state.commands.push({ kind, x, y, z, power });
  renderer.effects.shockwave(x, z, tool === 2 ? 30 * power : 14, 0.7);
  if (kind === 'meteor') audio.play('whistle', [x, y + 40, z], 0.8, 1);
  if (kind === 'quake') camera.shake(0.25);
  if (kind === 'tsunami') {
    audio.play('splash', [x, 0, 190], 1.2, 0.4);
    toast('The sea is drawing back. Wave incoming.');
  }
  if (state.paused) toast('Paused. It will hit when you press P.');
}

function rebuild() {
  if (!state.ready || state.rebuilding) return;
  state.commands.length = 0;
  state.paused = false;
  const from = pieces.slice();
  const fromTerrain = terrain.slice();
  director.clear();
  renderer.effects.clear();
  renderer.particles.clear();
  renderer.uniforms.uQuake.value.w = 0;
  renderer.environment.waterWasActive = false;
  audio.play('rebuild', null, 0.7);
  state.rebuilding = { t: 0, from, fromTerrain, buf: new Float32Array(OFF_PIECES + city.pieces.length * PSTRIDE), sent: false };
  refreshUi();
}

// pieces fly home, lowest first
function animateRebuild(dt) {
  const R = state.rebuilding;
  const DURATION = 2.4;
  R.t = Math.min(DURATION, R.t + dt);
  const { from, buf } = R;
  buf[0] = city.pieces.length;
  const list = city.pieces;
  for (let i = 0; i < list.length; i++) {
    const p = list[i], s = i * PSTRIDE, d = OFF_PIECES + s;
    const delay = Math.min(0.9, p.y * 0.02) + ((i * 0.618) % 1) * 0.25;
    let k = Math.min(1, Math.max(0, (R.t - delay) / 1.2));
    k = k * k * (3 - 2 * k);
    let fx = from[s], fy = from[s + 1], fz = from[s + 2];
    let qx = from[s + 4], qy = from[s + 5], qz = from[s + 6], qw = from[s + 7];
    if (fy < -900) {
      fx = p.x; fz = p.z; fy = -p.hy - 6;
      [qx, qy, qz, qw] = p.q;
    }
    const moved = Math.abs(fx - p.x) + Math.abs(fy - p.y) + Math.abs(fz - p.z) > 0.4;
    const lift = moved ? Math.sin(Math.PI * k) * (4 + (i % 7)) : 0;
    buf[d] = fx + (p.x - fx) * k;
    buf[d + 1] = fy + (p.y - fy) * k + lift;
    buf[d + 2] = fz + (p.z - fz) * k;
    buf[d + 3] = 8;
    const sign = qx * p.q[0] + qy * p.q[1] + qz * p.q[2] + qw * p.q[3] < 0 ? -1 : 1;
    let ax = qx + (p.q[0] * sign - qx) * k, ay = qy + (p.q[1] * sign - qy) * k, az = qz + (p.q[2] * sign - qz) * k, aw = qw + (p.q[3] * sign - qw) * k;
    const l = Math.hypot(ax, ay, az, aw) || 1;
    buf[d + 4] = ax / l; buf[d + 5] = ay / l; buf[d + 6] = az / l; buf[d + 7] = aw / l;
  }
  renderer.pieces.update(buf);
  const k = Math.min(1, R.t / 1.2);
  const env = renderer.environment;
  const h = new Float32Array(NCELL);
  for (let i = 0; i < NCELL; i++) h[i] = R.fromTerrain[i] + (city.terrain[i] - R.fromTerrain[i]) * k;
  env.setTerrain(h);
  if (R.t >= DURATION && state.idle && !R.sent) {
    R.sent = true;
    state.rebuilding = null;
    sendInit();
    refreshUi();
  }
}

// ------------------------------------------------------------------ frame
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.1, last ? (now - last) / 1000 : 1 / 60);
  last = now;
  state.frameMs += (realDt * 1000 - state.frameMs) * 0.05;
  state.time += realDt;
  state.frames++;

  const target = state.paused ? 0 : state.slow ? SLOW : 1;
  state.timeScale = state.paused ? 0 : state.timeScale + (target - state.timeScale) * Math.min(1, realDt * 9);
  const dt = state.ready && !state.rebuilding ? realDt * state.timeScale : 0;

  if (state.ready && !state.rebuilding) {
    // If the simulation falls behind, time stretches; the picture stays smooth.
    state.pending = Math.min(1 / 40, state.pending + dt);
    if (state.idle && state.pending > 0.0016 && !state.paused) {
      const b = state.buffer;
      state.buffer = null;
      state.idle = false;
      state.lastDt = state.pending;
      worker.postMessage({ type: 'step', dt: state.pending, commands: state.commands.splice(0), buffer: b }, [b]);
      state.pending = 0;
    }
  }
  if (state.rebuilding) animateRebuild(realDt);

  renderer.uniforms.uTime.value += dt || (state.rebuilding ? realDt : 0);
  camera.update(realDt, state.time);
  renderer.camera.updateMatrixWorld();
  if (state.ready) {
    director.update(dt, realDt, renderer.uniforms.uTime.value);
    renderer.effects.update(dt);
    renderer.particles.update(dt, renderer.uniforms);
    renderer.environment.flushDamage(now);
    updateReticle(now);
    audio.update(director.levels || { ambient: 1 }, state.paused ? 1 : state.timeScale, state.paused, renderer.camera);
  }

  const f = renderer.post.final.uniforms;
  f.uFlash.value = director.flash * 0.9;
  f.uTime.value = state.time % 100;
  f.uSlow.value = THREE.MathUtils.clamp((1 - state.timeScale) / (1 - SLOW), 0, 1) * (state.paused ? 0.6 : 1);
  director.updateShocks(dt, renderer.camera, f.uShock.value, tmp);
  adaptResolution(realDt);
  renderer.resize();
  renderer.render();
  updateStats();
}

// Trade a little sharpness for frame rate only if the GPU cannot keep up.
function adaptResolution(dt) {
  if (document.hidden || state.frames < 180) return;
  if (state.frameMs > 21) state.slowFrames += dt;
  else state.slowFrames = 0;
  if (state.frameMs < 17.6) state.stable += dt;
  else state.stable = 0;
  if (state.slowFrames > 0.8 && renderer.scale > 0.6) {
    renderer.scale = Math.max(0.6, renderer.scale - 0.12);
    state.slowFrames = 0;
  } else if (state.stable > 5 && renderer.scale < 1) {
    renderer.scale = Math.min(1, renderer.scale + 0.08);
    state.stable = 0;
  }
}

let lastHover = 0;
function updateReticle(now) {
  const m = state.mouse;
  if (!m || state.drag?.moved || state.rebuilding) return renderer.effects.setReticle(state.tool, 0, 0, 1, false);
  if (now - lastHover > 45) {
    lastHover = now;
    state.hover = pick(m.x, m.y);
  }
  const h = state.hover;
  renderer.effects.setReticle(state.tool, h?.x || 0, h?.z || 0, POWERS[state.power].value, !!h);
}

let statClock = 0;
function updateStats() {
  if ($('#stats').hidden || state.time - statClock < 0.25) return;
  statClock = state.time;
  $('#stats').textContent =
    `${(1000 / state.frameMs).toFixed(0)} fps\n` +
    `sim ${state.simMs.toFixed(1)} ms\n` +
    `pieces ${city.pieces.length}\n` +
    `moving ${state.awake} / ${state.bodies}\n` +
    `res ${(renderer.scale * 100).toFixed(0)}%`;
}

// ------------------------------------------------------------------ ui
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function refreshUi() {
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', +b.dataset.tool === state.tool));
  document.querySelectorAll('[data-power]').forEach((b) => b.classList.toggle('active', +b.dataset.power === state.power));
  $('#slow').classList.toggle('active', state.slow);
  $('#pause').classList.toggle('active', state.paused);
  $('#cine').classList.toggle('active', !!camera?.cinematic);
  $('#mute').classList.toggle('off', !!audio?.muted);
  $('#badge').textContent = state.paused ? 'PAUSED' : state.slow ? 'SLOW MOTION' : '';
}

const ACTIONS = {
  slow: () => (state.slow = !state.slow),
  pause: () => (state.paused = !state.paused),
  rebuild,
  mute: () => audio.setMuted(!audio.muted),
  cine: () => (camera.cinematic = !camera.cinematic),
  home: () => camera.reset(),
  help: () => ($('#help').hidden = !$('#help').hidden),
  stats: () => ($('#stats').hidden = !$('#stats').hidden),
  hide: () => document.body.classList.toggle('bare'),
};
function act(name) {
  ACTIONS[name]();
  refreshUi();
}
function selectTool(i) {
  state.tool = i;
  toast(TOOLS[i].hint);
  refreshUi();
}

const KEYS = {
  Space: 'slow', KeyP: 'pause', KeyR: 'rebuild', KeyM: 'mute', KeyC: 'cine', KeyV: 'home', Home: 'home',
  KeyH: 'hide', Slash: 'help', F1: 'help', KeyF: 'stats',
};

function bindInput() {
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => { selectTool(+b.dataset.tool); audio.play('blip', null, 0.4); }));
  document.querySelectorAll('[data-power]').forEach((b) => b.addEventListener('click', () => { state.power = +b.dataset.power; refreshUi(); audio.play('blip', null, 0.4, 1.3); }));
  document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => act(b.dataset.act)));
  // buttons must not keep focus, or Space would press them again
  document.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => e.preventDefault()));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    camera.keys.add(e.code);
    if (/^(Space|Arrow|F1|Slash)/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (digit) selectTool(+digit[1] - 1);
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      state.power = Math.min(2, Math.max(0, state.power + (e.code === 'BracketRight' ? 1 : -1)));
      toast('Strength ' + ['small', 'medium', 'large'][state.power]);
      refreshUi();
    } else if (e.code === 'Escape') {
      $('#help').hidden = true;
      camera.cinematic = false;
      refreshUi();
    } else if (KEYS[e.code]) act(KEYS[e.code]);
  });
  window.addEventListener('keyup', (e) => camera.keys.delete(e.code));
  window.addEventListener('blur', () => camera.keys.clear());

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, shift: e.shiftKey, moved: false };
    if (e.button === 0) camera.startOrbit();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    state.mouse = { x: e.clientX, y: e.clientY };
    const d = state.drag;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) d.moved = true;
    if (!d.moved) return;
    if (d.button === 1 || (d.button === 0 && d.shift)) camera.pan(dx, dy);
    else if (d.button === 2) camera.turn(dx, dy);
    else camera.orbit(dx, dy);
  });
  canvas.addEventListener('pointerup', (e) => {
    const d = state.drag;
    state.drag = null;
    if (d && d.button === 0 && !d.moved) trigger(state.tool, pick(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointercancel', () => (state.drag = null));
  canvas.addEventListener('pointerleave', () => (state.mouse = null));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    camera.zoom(-Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 80 + 0.4), pick(e.clientX, e.clientY));
  }, { passive: false });
}

// Small handle for scripted runs (used by tools/).
window.sandbox = {
  get ready() { return state.ready; },
  trigger: (tool, x, z, power = 1) => trigger(tool, new THREE.Vector3(x, 0, z), power),
  view: (pos, at) => camera.look(pos, at, true),
  act,
  stats: () => ({
    frameMs: state.frameMs, simMs: state.simMs, awake: state.awake, bodies: state.bodies, scale: renderer.scale,
    calls: renderer.gl.info.render.calls, triangles: renderer.gl.info.render.triangles, voices: audio.voices,
  }),
  audio: () => audio,
  internals: () => ({ renderer, director, camera, state }),
  // true cost of drawing one frame, GPU included (forces a sync)
  bench(n = 60) {
    const gl = renderer.gl.getContext(), px = new Uint8Array(4), times = [];
    for (let i = 0; i < n; i++) {
      const t = performance.now();
      renderer.render();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    return { median: +times[n >> 1].toFixed(2), worst: +times[n - 1].toFixed(2) };
  },
};

boot();
