// Boot, screens, quality settings and the main loop.
import * as THREE from 'three';
import { installFog, U } from './render/shared.js';
import { noiseTexture, waterNormalTexture, foliageAtlas, glowTexture } from './render/textures.js';
import { Pipeline } from './render/pipeline.js';
import { Input } from './core/input.js';
import { Sound } from './audio/audio.js';
import { Hud } from './ui/hud.js';
import { Session } from './game/session.js';
import { GameState, loadSettings, saveSettings } from './game/state.js';
import { hashStr } from './core/math.js';

const $ = (id) => document.getElementById(id);

const QUALITY = {
  low: { pixels: 1280 * 720, ratio: 1, samples: 0, shadow: 1024, box: 45, treeLod: 110, farRadius: 500, grassRadius: 30, grassSpacing: 0.66, bloom: false, rays: false, view: 1500, weather: 0.5 },
  medium: { pixels: 1600 * 900, ratio: 1, samples: 2, shadow: 1536, box: 55, treeLod: 150, farRadius: 700, grassRadius: 44, grassSpacing: 0.58, bloom: true, rays: true, view: 1800, weather: 0.75 },
  high: { pixels: 1920 * 1200, ratio: 1.5, samples: 4, shadow: 2048, box: 62, treeLod: 180, farRadius: 850, grassRadius: 56, grassSpacing: 0.52, bloom: true, rays: true, view: 2100, weather: 1 },
  ultra: { pixels: 2560 * 1600, ratio: 2, samples: 4, shadow: 4096, box: 80, treeLod: 240, farRadius: 1100, grassRadius: 68, grassSpacing: 0.46, bloom: true, rays: true, view: 2400, weather: 1 },
};

const randomSeed = () => (Math.random() * 0xffffffff) >>> 0;

class App {
  constructor() {
    this.settings = loadSettings();
    const canvas = $('view');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    installFog();

    this.textures = { noise: noiseTexture(), water: waterNormalTexture(), atlas: foliageAtlas(), glow: glowTexture() };
    U.uNoise.value = this.textures.noise;

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.12, 4200);
    this.pipeline = new Pipeline(this.renderer);
    this.sound = new Sound();
    this.sound.setVolumes({ master: this.settings.master, music: this.settings.music, sfx: this.settings.sfx });
    this.input = new Input(canvas);
    this.hud = new Hud(this.sound);
    this.mode = 'title';
    this.ready = false;
    this.startWhenReady = false;
    this.scale = 1;
    this.perf = { time: 0, frames: 0, good: 0, fps: 60, calls: 0, tris: 0 };
    this.pausedAt = 0;
    this.settleUntil = 0;

    this.saved = GameState.load();
    this.newSession(this.saved || new GameState(randomSeed()));
    this.bindUi();
    this.resize();
    addEventListener('resize', () => this.resize());

    this.last = performance.now();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------- sessions
  newSession(state) {
    if (this.session) this.session.dispose();
    this.hud.dialog = null;
    $('dialog').classList.add('hidden');
    this.session = new Session(this, state);
    this.ready = false;
    this.applySettings();
    $('loading').classList.remove('hidden');
    $('title-buttons').classList.add('hidden');
  }

  onReady() {
    this.ready = true;
    this.settleUntil = performance.now() + 3000;
    $('loading').classList.add('hidden');
    $('title-buttons').classList.remove('hidden');
    $('btn-continue').classList.toggle('hidden', !this.saved);
    if (this.startWhenReady) {
      this.startWhenReady = false;
      this.start();
    }
  }

  start() {
    this.sound.start();
    this.mode = 'play';
    $('title').classList.add('hidden');
    this.hud.show(true);
    this.input.enabled = true;
    this.input.lock();
    this.session.follow.snap = true;
    this.session.follow.yaw = this.session.player.yaw;
    this.session.slow = 0;
    this.session.intro();
    this.session.save();
    this.saved = this.session.state;
  }

  toTitle() {
    this.session.save();
    this.saved = this.session.state;
    this.closeOverlays();
    this.mode = 'title';
    this.input.enabled = false;
    this.input.unlock();
    this.hud.show(false);
    $('title').classList.remove('hidden');
    $('btn-continue').classList.remove('hidden');
    $('btn-new').textContent = 'Begin a new journey';
    this.confirmNew = false;
  }

  // ------------------------------------------------------------- overlays
  open(mode) {
    this.mode = mode;
    this.input.enabled = false;
    this.input.unlock();
    this.input.down.clear();
    this.sound.click();
  }

  closeOverlays() {
    for (const id of ['pause', 'map', 'journal', 'rest']) $(id).classList.add('hidden');
    this.session.map.hide();
    this.session.player.sitting = false;
  }

  resume() {
    this.closeOverlays();
    this.mode = 'play';
    this.input.enabled = true;
    this.input.lock();
    this.sound.start();
  }

  openPause() {
    this.open('pause');
    this.pausedAt = performance.now();
    $('pause').classList.remove('hidden');
    this.session.save();
  }

  openMap() {
    this.open('map');
    $('map').classList.remove('hidden');
    const s = this.session;
    s.map.show(s.player);
    $('map-sub').textContent = `${s.state.litBeacons.size} beacons lit · ${s.state.found.size} places found · ${(s.state.explored.size * 0.001024).toFixed(2)} km² charted`;
  }

  openJournal() {
    this.open('journal');
    this.session.journal.show();
  }

  openRest(poi) {
    this.open('rest');
    this.session.player.sitting = true;
    $('rest').classList.remove('hidden');
    this.restText(`The fire at ${poi.name} is warm.`);
  }

  restText(text) {
    const h = this.session.state.herbs;
    $('rest-sub').textContent = `${text} Herbs carried: ${h.sunpetal + h.glowcap + h.moonreed}.`;
    $('btn-brew').disabled = h.sunpetal + h.glowcap + h.moonreed < 3;
  }

  bindUi() {
    $('btn-continue').onclick = () => { if (this.ready) this.start(); };
    $('btn-new').onclick = () => {
      if (!this.ready) return;
      if (this.saved && !this.confirmNew) {
        this.confirmNew = true;
        $('btn-new').textContent = 'Erase saved journey? Click again';
        return;
      }
      const text = $('seed').value.trim();
      this.sound.start();
      if (!this.saved && !text) return this.start();
      const seed = text ? (/^\d+$/.test(text) ? Number(text) >>> 0 : hashStr(text)) : randomSeed();
      this.saved = null;
      this.startWhenReady = true;
      this.newSession(new GameState(seed));
    };
    $('btn-resume').onclick = () => this.resume();
    $('btn-quit').onclick = () => this.toTitle();
    this.session.journal.root.querySelector('[data-close]').onclick = () => this.resume();

    const rest = $('rest');
    rest.querySelectorAll('button[data-hour]').forEach((b) => {
      b.onclick = () => {
        $('fade').classList.add('on');
        setTimeout(() => {
          this.session.sleepUntil(Number(b.dataset.hour));
          this.resume();
          setTimeout(() => $('fade').classList.remove('on'), 250);
        }, 700);
      };
    });
    rest.querySelector('[data-close]').onclick = () => this.resume();
    $('btn-brew').onclick = () => {
      if (this.session.brew()) this.restText('You brew a sharp green tonic. (Press T to drink it.)');
    };

    const s = this.settings;
    const bind = (id, key, event = 'input') => {
      const el = $(id);
      if (el.type === 'checkbox') el.checked = s[key];
      else el.value = s[key];
      el.addEventListener(event, () => {
        s[key] = el.type === 'checkbox' ? el.checked : el.type === 'range' || key === 'dayLength' ? Number(el.value) : el.value;
        saveSettings(s);
        this.applySettings(key === 'quality');
      });
    };
    bind('set-quality', 'quality', 'change');
    bind('set-master', 'master');
    bind('set-music', 'music');
    bind('set-sfx', 'sfx');
    bind('set-sens', 'sens');
    bind('set-invert', 'invert', 'change');
    bind('set-day', 'dayLength', 'change');
    bind('set-fps', 'fps', 'change');

    this.input.onLockChange = (locked) => {
      if (!locked && this.mode === 'play' && this.wasLocked) this.openPause();
      this.wasLocked = locked;
    };
    addEventListener('beforeunload', () => { if (this.mode !== 'title') this.session.save(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode !== 'title') this.session.save();
      this.sound.suspend(document.hidden);
    });
  }

  applySettings(qualityChanged = true) {
    const s = this.settings, session = this.session;
    const q = QUALITY[s.quality] || QUALITY.high;
    this.quality = q;
    this.sound.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    session.follow.sensitivity = s.sens;
    session.follow.invertY = s.invert;
    session.sky.dayLength = s.dayLength;
    if (!qualityChanged) return;
    this.pipeline.bloomOn = q.bloom;
    this.pipeline.raysOn = q.rays;
    if (this.pipeline.scene.samples !== q.samples) {
      this.pipeline.scene.samples = q.samples;
      this.pipeline.scene.dispose();
    }
    session.sky.setShadowQuality(q.shadow, q.box);
    session.vegetation.setQuality(q);
    session.terrain.view = q.view;
    session.weather.density = q.weather;
    this.scale = 1;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const q = this.quality || QUALITY.high;
    const ratio = Math.min(devicePixelRatio || 1, q.ratio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // cap the pixels shaded, then let the frame rate trim further
    const cap = Math.min(1, Math.sqrt(q.pixels / (w * h * ratio * ratio)));
    this.renderSize = { w: w * ratio * cap, h: h * ratio * cap };
    this.pipeline.setSize(this.renderSize.w * this.scale, this.renderSize.h * this.scale);
    if (this.session) this.session.map.dirty = true;
  }

  // Trade resolution for frame rate when the machine cannot keep up.
  adapt(raw) {
    const p = this.perf;
    // building the world and compiling shaders is not a fair sample of the frame rate
    if (!this.ready || performance.now() < this.settleUntil) {
      p.time = 0;
      p.frames = 0;
      return;
    }
    p.time += raw;
    p.frames++;
    if (p.time < 1) return;
    const avg = p.time / p.frames;
    p.fps = 1 / avg;
    p.time = 0;
    p.frames = 0;
    if (document.hidden || this.mode === 'map' || avg > 0.2) return;
    if (avg > 1 / 52 && this.scale > 0.55) {
      this.scale = Math.max(0.55, this.scale - (avg > 1 / 35 ? 0.15 : 0.08));
      p.good = 0;
    } else if (avg < 1 / 57 && this.scale < 1) {
      if (++p.good >= 4) {
        this.scale = Math.min(1, this.scale + 0.07);
        p.good = 0;
      }
    } else p.good = 0;
    this.pipeline.setSize(this.renderSize.w * this.scale, this.renderSize.h * this.scale);
  }

  keys() {
    const i = this.input;
    switch (this.mode) {
      case 'play':
        if (this.session.cinematic) return;
        if (i.hit('KeyM', 'Tab')) this.openMap();
        else if (i.hit('KeyJ')) this.openJournal();
        else if (i.hit('Escape', 'KeyP')) this.openPause();
        else if (i.hit('KeyH')) this.hud.root.classList.toggle('minimal');
        break;
      case 'map':
        if (i.hit('KeyM', 'Escape', 'Tab')) this.resume();
        break;
      case 'journal':
        if (i.hit('KeyJ', 'Escape')) this.resume();
        break;
      case 'rest':
        if (i.hit('KeyE', 'Escape')) this.resume();
        break;
      case 'pause':
        if (i.hit('Escape', 'KeyP') && performance.now() - this.pausedAt > 300) this.resume();
        break;
      default:
        break;
    }
  }

  frame(now) {
    requestAnimationFrame(this.frame);
    const raw = Math.max(0, (now - this.last) / 1000);
    const dt = Math.min(0.05, raw);
    this.last = now;
    const session = this.session;

    this.keys();
    session.update(dt, this.input, this.mode);
    if (this.mode !== 'pause') this.hud.update(dt);

    if (!this.ready) {
      const k = session.loadProgress();
      $('loading').querySelector('i').style.width = `${Math.round(k * 100)}%`;
      if (k >= 1) this.onReady();
    }

    if (this.mode !== 'map') {
      const rays = session.grade(this.pipeline.composite.uniforms);
      const h = this.pipeline.size.y;
      const pointScale = h / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
      session.particles.scale.value = pointScale;
      session.weather.snowMesh.material.uniforms.uScale.value = pointScale;
      session.sky.starMat.uniforms.uScale.value = h / 900;
      this.renderer.info.reset();
      this.pipeline.render(session.scene, this.camera, session.sky.sunDir, rays);
      this.perf.calls = this.renderer.info.render.calls;
      this.perf.tris = this.renderer.info.render.triangles;
    }
    this.hud.fps(this.settings.fps && this.mode === 'play'
      ? `${this.perf.fps.toFixed(0)} fps · ${this.perf.calls} draws · ${(this.perf.tris / 1e6).toFixed(1)}M tris · ${Math.round(this.scale * 100)}%` : '');
    this.input.endFrame();
    this.adapt(raw);
  }
}

function fail(message) {
  const el = $('error');
  el.textContent = message;
  el.classList.remove('hidden');
}

addEventListener('error', (e) => {
  if (!window.starwake?.ready) fail(`Starwake could not start.\n${e.message}`);
});

try {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('This browser has no WebGL 2. Try a current Chrome or Firefox.');
  window.starwake = new App();
} catch (err) {
  console.error(err);
  fail(`Starwake could not start.\n${err.message}`);
}
