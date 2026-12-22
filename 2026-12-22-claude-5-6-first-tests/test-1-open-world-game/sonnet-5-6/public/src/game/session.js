// One journey through one world: owns the scene and every system in it, and the rules of play.
import * as THREE from 'three';
import { createWorld, BIOMES, POI_CELL } from '../world/gen.js';
import { WorkerPool } from '../world/workerpool.js';
import { Terrain } from '../world/terrain.js';
import { createWaterMaterial } from '../world/water.js';
import { Vegetation } from '../world/vegetation.js';
import { Structures } from '../world/structures.js';
import { Colliders } from '../world/colliders.js';
import { Sky, constellationDirs } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Particles, LightPool } from '../render/particles.js';
import { U } from '../render/shared.js';
import { Player } from '../entities/player.js';
import { FollowCamera } from '../entities/camera.js';
import { Villagers } from '../entities/villagers.js';
import { Pickups, HERB_INFO } from '../entities/pickups.js';
import { Wildlife } from '../entities/wildlife.js';
import { Interactions } from './interact.js';
import { WorldMap } from '../ui/map.js';
import { Journal } from '../ui/journal.js';
import { STARS_PER, BOONS, constellationFor } from './constellations.js';
import { pageFor, INSCRIPTIONS } from './lore.js';
import { converse, direction } from './quests.js';
import { saturate, smoothstep, pick, damp } from '../core/math.js';

const PER_VESSEL = 4;
const MAX_VESSELS = 10;
const WOODED = [1, 2, 4, 5, 7];

export class Session {
  constructor(app, state) {
    this.app = app;
    this.state = state;
    const { sound, hud, textures } = app;
    this.sfx = sound;
    this.hud = hud;
    this.glow = textures.glow;

    this.scene = new THREE.Scene();
    this.world = createWorld(state.seed);
    this.pool = new WorkerPool(state.seed);
    this.colliders = new Colliders();
    this.interactions = new Interactions();
    this.terrain = new Terrain(this.scene, this.pool, createWaterMaterial(textures.water));
    this.vegetation = new Vegetation(this.scene, this.pool, this.colliders, textures.atlas);
    this.sky = new Sky(this.scene, app.renderer);
    this.sky.time = state.time;
    this.weather = new Weather(this.scene, this.world);
    this.weather.set(state.weather, 90);
    this.weather.onThunder = (d) => sound.thunder(d);
    this.particles = new Particles(this.scene);
    this.lights = new LightPool(this.scene, 4);
    this.villagers = new Villagers(this.scene, this.world, this.colliders, this.interactions, this);
    this.structures = new Structures({
      scene: this.scene, world: this.world, colliders: this.colliders, particles: this.particles,
      lights: this.lights, interactions: this.interactions, villagers: this.villagers, game: this,
    });
    this.pickups = new Pickups({
      scene: this.scene, world: this.world, colliders: this.colliders, particles: this.particles,
      interactions: this.interactions, updrafts: this.structures.updrafts, glow: textures.glow, game: this,
    });
    this.wildlife = new Wildlife(this.scene, this.world, this.particles);
    this.player = new Player(this.scene, this.world, this.colliders, this.structures.updrafts, this.playerEvents());
    this.camera = app.camera;
    this.follow = new FollowCamera(this.camera, this.world, this.colliders);
    this.map = new WorldMap(this.pool, state);
    this.journal = new Journal(state);

    this.lantern = new THREE.PointLight(0xffab66, 0, 16, 1.5);
    this.scene.add(this.lantern);

    this.time = 0;
    this.saveClock = 12;
    this.slow = 0;
    this.exploreClock = 0;
    this.chimeCooldown = 0;
    this.starClock = 45;
    this.trialClock = null;
    this.cinematic = null;
    this.fade = 0;
    this.flashFade = 0;
    this.biome = -1;
    this.wooded = 0;
    this.nearWater = 0;
    this.fireNear = 0;
    this.village = null;
    this.speaker = null;
    this.markerCache = [];

    this.computeBoons();
    this.sky.setStars(state.litBeacons.size);
    if (state.pos) {
      this.player.place(state.pos.x, state.pos.z, state.pos.y + 0.05);
      this.follow.yaw = state.camYaw;
      this.player.yaw = state.camYaw;
    } else this.spawn();
    this.player.stamina = this.player.maxStamina;
  }

  // ------------------------------------------------------------- setup
  spawn() {
    const world = this.world;
    let village = null;
    for (let r = 0; r < 14 && !village; r++) {
      for (let i = -r; i <= r && !village; i++) {
        for (let j = -r; j <= r && !village; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const p = world.poiCell(i, j);
          if (p && p.type === 'village' && world.biomeAt(p.x, p.z, p.y) !== 3) village = p;
        }
      }
    }
    let x = 0, z = 0, yaw = 0;
    if (village) {
      let beacon = null, bd = Infinity;
      for (const p of world.poisAround(village.x, village.z, POI_CELL * 5)) {
        const d = Math.hypot(p.x - village.x, p.z - village.z);
        if (p.type === 'beacon' && d < bd) { bd = d; beacon = p; }
      }
      const toward = beacon ? Math.atan2(beacon.z - village.z, beacon.x - village.x) : 0;
      // stand behind the village so it and the tower beyond are both in view
      for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.2, -1.2, 2, -2, 3.14]) {
        const a = toward + Math.PI + off;
        // just inside the village clearing, so no tree stands in the first view
        x = village.x + Math.cos(a) * 43;
        z = village.z + Math.sin(a) * 43;
        if (world.height(x, z) > 1.5 && world.normalAt(x, z, 2).y > 0.85) break;
      }
      const target = beacon || village;
      yaw = Math.atan2(target.x - x, target.z - z);
      this.firstBeacon = beacon;
      this.state.found.set(village.id, { x: village.x, z: village.z, name: village.name, type: 'village' });
      if (beacon) this.state.marks.set(beacon.id, { x: beacon.x, z: beacon.z, name: beacon.name, type: 'beacon' });
    } else {
      for (let k = 0; k < 400 && world.height(x, z) < 2; k++) { x = (k % 20) * 60; z = Math.floor(k / 20) * 60; }
    }
    this.player.place(x, z, world.groundHeight(x, z) + 0.05);
    this.player.yaw = yaw;
    this.follow.yaw = yaw;
    this.follow.pitch = 0.2;
  }

  intro() {
    const h = this.state.hints;
    if (h.has('intro')) return;
    h.add('intro');
    const b = this.firstBeacon;
    this.hud.banner('The sky has gone dark', 'Starwake', b ? `Begin with the ${b.name}, ${direction(this.player.pos, b)} of here.` : 'Find a beacon tower and climb it.', 6);
    this.hud.hint('Click the view to steer with the mouse. Walk into any wall or cliff to climb it. Jump, then press Space again to open your sail.', 12);
  }

  once(key, text, seconds = 7) {
    if (this.state.hints.has(key)) return;
    this.state.hints.add(key);
    this.hud.hint(text, seconds);
  }

  // How much of the surroundings has been generated, 0..1.
  loadProgress() {
    const p = this.player.pos;
    const total = this.terrain.tiles + this.pool.pending;
    const done = total ? this.terrain.tiles / total : 0;
    const ready = this.terrain.readyAt(p.x, p.z) && this.vegetation.near.pending === 0 && this.pool.pending < 6 && this.structures.queue.length === 0;
    return ready ? 1 : Math.min(0.96, done);
  }

  computeBoons() {
    const boons = { glide: 0, sprint: 0, swim: 0, climb: 0, sense: 0, updraft: 0 };
    const complete = Math.floor(this.state.litBeacons.size / STARS_PER);
    for (let i = 0; i < complete; i++) boons[constellationFor(i).boon]++;
    this.player.boons = boons;
    this.player.maxStamina = 100 + Math.min(MAX_VESSELS, Math.floor(this.state.shards / PER_VESSEL)) * 20;
  }

  // ------------------------------------------------------------- player feedback
  playerEvents() {
    return {
      time: () => this.time,
      step: (on, speed) => this.sfx.step(this.surfaceUnderfoot(on), speed),
      jump: () => this.sfx.jump(),
      land: (speed) => {
        if (speed > 4) this.sfx.land(speed);
        if (speed > 17) {
          this.follow.shake = Math.min(1, speed / 40);
          const p = this.player.pos;
          this.particles.burst(p.x, p.y + 0.2, p.z, [0.5, 0.45, 0.35], 20, 2.5, 0.25, 0.7);
        }
      },
      splash: (k) => {
        const p = this.player.pos;
        this.sfx.splash(k);
        this.particles.splash(p.x, 0.05, p.z, k);
      },
      stroke: () => {
        this.sfx.stroke();
        if (this.player.state === 'swim') this.particles.splash(this.player.pos.x, 0.05, this.player.pos.z, 0.2);
      },
      scrape: () => this.sfx.scrape(),
      grab: () => {
        this.sfx.grab();
        this.once('climb', 'Climbing uses stamina. Space leaps upward, C lets go.');
      },
      sail: (open) => {
        this.sfx.sail(open);
        if (open) this.once('glide', 'Steer with the camera or WASD; W dives, S floats. Smoke and swirling air will lift you.', 9);
      },
      glided: (d) => { this.state.stats.glided += d; },
      exhausted: () => {
        this.sfx.tired();
        this.once('tired', 'Out of breath. Rest a moment, or drink a tonic with T. Star shards give you more stamina.', 8);
      },
    };
  }

  surfaceUnderfoot(on) {
    const p = this.player.pos;
    if (p.y < -0.05 && !on) return 'water';
    if (on) return on.rise || on.kind === 'box' && p.y > this.world.groundHeight(p.x, p.z) + 1 ? 'wood' : 'stone';
    const s = this.world.surface(p.x, p.z, p.y, this.world.normalAt(p.x, p.z).y);
    if (s.snow > 0.4) return 'snow';
    if (p.y < 1.6) return 'sand';
    if (s.grassD < 0.12) return 'stone';
    return 'grass';
  }

  // ------------------------------------------------------------- rewards
  addShards(n) {
    const before = Math.min(MAX_VESSELS, Math.floor(this.state.shards / PER_VESSEL));
    this.state.shards += n;
    const after = Math.min(MAX_VESSELS, Math.floor(this.state.shards / PER_VESSEL));
    if (after > before) {
      this.computeBoons();
      this.player.stamina = this.player.maxStamina;
      this.player.exhausted = false;
      this.sfx.vessel();
      this.hud.banner('The shards take root', 'Your stamina grows', 'Climb higher, sail farther, swim longer.');
    }
  }

  takeShard(shard) {
    if (shard.id) this.state.taken.add(shard.id);
    this.sfx.chime();
    this.hud.toast(shard.value > 1 ? `A fallen star: ${shard.value} star shards` : 'Star shard');
    this.addShards(shard.value);
    this.once('shard', `Every ${PER_VESSEL} star shards make your stamina grow.`);
    this.save();
  }

  pickHerb(type, herb) {
    this.state.herbs[type]++;
    this.sfx.pick();
    this.particles.burst(herb.x, herb.y + 0.4, herb.z, HERB_INFO[type].color, 10, 1.4, 0.1, 0.8);
    this.hud.toast(`Picked ${type} (${this.state.herbs[type]})`);
    this.once('herb', 'Herbs brew into stamina tonics at any campfire, and villagers may ask for them.');
  }

  openChest(id, poi, kind, at) {
    if (this.state.opened.has(id)) return;
    this.state.opened.add(id);
    this.sfx.chest();
    this.particles.burst(at.x, at.y, at.z, [3, 2.2, 0.9], 70, 4, 0.2, 1.6);
    if (kind === 'supplies') {
      this.state.tonics += 1;
      const herb = pick(Math.random, Object.keys(this.state.herbs));
      this.state.herbs[herb] += 2;
      this.hud.toast(`Inside: a tonic and 2 ${herb}`);
      this.addShards(1);
    } else {
      const page = pageFor(this.state.pages);
      this.state.pages++;
      const shards = kind === 'stones' ? 3 : 2;
      this.hud.toast(`Inside: ${shards} star shards and an old page`);
      this.addShards(shards);
      if (Math.random() < 0.35) {
        this.state.tonics++;
        this.hud.toast('…and a stoppered tonic');
      }
      this.sfx.page();
      this.hud.say(page.title, [page.text]);
    }
    this.save();
  }

  // ------------------------------------------------------------- beacons
  lightBeacon(poi) {
    if (this.state.litBeacons.has(poi.id) || this.cinematic) return;
    const index = this.state.litBeacons.size;
    this.state.litBeacons.set(poi.id, { x: poi.x, y: poi.y, z: poi.z, name: poi.name });
    this.state.found.set(poi.id, { x: poi.x, z: poi.z, name: poi.name, type: 'beacon' });
    this.state.marks.delete(poi.id);
    this.sfx.beacon();
    this.particles.burst(poi.x, poi.y + 15.5, poi.z, [4, 2.8, 1], 160, 11, 0.45, 2.4);
    this.follow.shake = 0.7;
    this.map.revealBeacon(poi.x, poi.z);
    let shown = 0;
    for (const p of this.world.poisAround(poi.x, poi.z, 520)) {
      if (p.id === poi.id || this.state.found.has(p.id) || this.state.marks.has(p.id)) continue;
      this.mark(p);
      shown++;
    }
    this.cinematic = { t: 0, index, poi, shown, placed: false, done: false };
    this.save();
  }

  mark(p) {
    if (!this.state.found.has(p.id)) this.state.marks.set(p.id, { x: p.x, z: p.z, name: p.name, type: p.type });
    this.map.dirty = true;
  }

  // The camera turns to the sky to watch the new star take its place.
  updateCinematic(dt, skip) {
    const c = this.cinematic;
    c.t += dt;
    if (skip && c.t > 1.2 && c.t < 7) c.t = 7;
    const t = c.t;
    const group = Math.floor(c.index / STARS_PER);
    this.fade = t < 1.6 ? saturate((t - 1.0) / 0.6) : t < 7 ? saturate(1 - (t - 1.6) / 0.7) : t < 7.6 ? saturate((t - 7) / 0.6) : saturate(1 - (t - 7.6) / 0.7);
    c.night = t >= 1.6 && t < 7.6;
    if (c.night) {
      const dirs = constellationDirs(group);
      const star = dirs[c.index % STARS_PER];
      const centre = dirs.reduce((a, d) => a.add(d), new THREE.Vector3()).normalize();
      const look = centre.lerp(star, smoothstep(2.0, 3.4, t) * 0.45 * (1 - smoothstep(4.6, 6, t))).normalize();
      const cam = this.camera;
      const p = this.player.pos;
      cam.position.set(p.x, p.y + 2.4, p.z);
      cam.position.y = Math.max(cam.position.y, p.y + 2.4);
      cam.lookAt(cam.position.x + look.x, cam.position.y + look.y, cam.position.z + look.z);
      cam.fov = 52 - smoothstep(1.8, 6.5, t) * 8;
      cam.updateProjectionMatrix();
      if (!c.placed && t > 2.9) {
        c.placed = true;
        this.sky.setStars(c.index + 1);
        this.sfx.discovery();
        this.sfx.chime();
        const def = constellationFor(group);
        const n = (c.index % STARS_PER) + 1;
        if (n === STARS_PER) {
          this.sfx.vessel();
          this.hud.banner('Constellation restored', def.name, `Its boon is yours: ${BOONS[def.boon]}.`, 4);
        } else this.hud.banner('A star returns', c.poi.name, `${def.name}: ${n} of ${STARS_PER}`, 3.4);
      }
    }
    if (t >= 8.3 && !c.done) {
      c.done = true;
      if (!c.placed) this.sky.setStars(c.index + 1);
      this.computeBoons();
      this.fade = 0;
      this.cinematic = null;
      this.follow.snap = true;
      this.hud.toast(c.shown ? `From the tower you make out ${c.shown} places, now on your map` : 'The land around is charted on your map');
      this.once('lit', 'You are high up. Step off and press Space to sail wherever the horizon looks interesting.', 8);
    }
  }

  // ------------------------------------------------------------- puzzles and trials
  stonesHint(solved) {
    this.hud.toast(solved ? 'The stones sing their song again' : 'Listen, then sound the stones in the same order');
  }

  stonesWrong() {
    this.sfx.wrong();
    this.hud.toast('The stones fall silent. Listen again.');
  }

  solveStones(id, poi) {
    this.state.solved.add(id);
    this.sfx.vessel();
    this.particles.burst(poi.x, poi.y + 2, poi.z, [1, 2.6, 3], 120, 7, 0.3, 2);
    this.hud.banner('The song is answered', poi.name, 'Something rises from the earth.');
    const site = this.structures.sites.get(poi.id);
    if (site?.onSolved) setTimeout(() => { if (this.structures.sites.get(poi.id) === site) site.onSolved(); }, 900);
    this.save();
  }

  trialStarted() {
    this.sfx.discovery();
    this.hud.toast('Ride the wind, open your sail, and fly through the rings');
  }

  trialRing(n, total, ring) {
    this.sfx.ring(n - 1);
    this.particles.burst(ring.x, ring.y, ring.z, [3, 2.4, 0.8], 36, 5, 0.22, 1);
  }

  trialDone(id, poi) {
    const first = !this.state.solved.has(id);
    this.trialClock = null;
    this.sfx.vessel();
    if (first) {
      this.state.solved.add(id);
      this.hud.banner('Windrun flown', poi.name, 'Three star shards drift down to you.');
      this.addShards(3);
    } else this.hud.toast('Flown again. The wind approves.');
    this.save();
  }

  trialFailed() {
    this.trialClock = null;
    this.sfx.wrong();
    this.hud.toast('The rings fade. Try the windrun again.');
  }

  // ------------------------------------------------------------- people and places
  talk(v) {
    const ctx = {
      world: this.world, state: this.state, night: this.sky.night > 0.5, raining: this.weather.rain > 0.3,
      mark: (p) => this.mark(p),
      accept: (id, q) => {
        this.state.quests[id] = { stage: 1, ...q };
        this.sfx.pick();
        this.hud.toast(`New errand: ${q.title}`);
        this.save();
      },
      complete: (id, reward) => {
        this.state.quests[id].stage = 2;
        this.sfx.discovery();
        const got = [];
        if (reward.shards) got.push(`${reward.shards} star shards`);
        if (reward.tonics) got.push(`${reward.tonics} tonic${reward.tonics > 1 ? 's' : ''}`);
        this.state.tonics += reward.tonics || 0;
        this.hud.toast(`Errand done: ${got.join(' and ')}`);
        if (reward.shards) this.addShards(reward.shards);
        this.save();
      },
    };
    const talk = converse(v, ctx);
    v.speaking = true;
    this.speaker = v;
    this.sfx.talk();
    this.hud.say(`${v.name}, ${v.role}`, talk.lines, () => {
      v.speaking = false;
      this.speaker = null;
      talk.done?.();
    });
  }

  readStatue(poi) {
    let best = null, bd = Infinity;
    for (const p of this.world.poisAround(poi.x, poi.z, 1600)) {
      if (p.type !== 'beacon' || this.state.litBeacons.has(p.id)) continue;
      const d = Math.hypot(p.x - poi.x, p.z - poi.z);
      if (d < bd) { bd = d; best = p; }
    }
    const lines = [pick(Math.random, INSCRIPTIONS)];
    if (best) lines.push(`The stone lantern leans ${direction(poi, best)}, toward the ${best.name}.`);
    this.sfx.page();
    this.hud.say(poi.name, lines, () => best && this.mark(best));
  }

  readNotice(poi) {
    const near = this.world.poisAround(poi.x, poi.z, 800).filter((p) => p.id !== poi.id && !this.state.found.has(p.id) && !this.state.marks.has(p.id));
    near.sort((a, b) => Math.hypot(a.x - poi.x, a.z - poi.z) - Math.hypot(b.x - poi.x, b.z - poi.z));
    const some = near.slice(0, 3);
    const lines = [`Welcome to ${poi.name}. Keep the fire in, shut the gate, and ask around: someone always needs a hand.`];
    if (some.length) lines.push(`A hand-drawn sketch shows the country about: ${some.map((p) => `${p.name} (${direction(poi, p)})`).join(', ')}.`);
    this.sfx.page();
    this.hud.say(`Notices of ${poi.name}`, lines, () => some.forEach((p) => this.mark(p)));
  }

  rest(poi, fire) {
    this.restAt = { poi, fire };
    this.player.sitting = true;
    this.player.vel.set(0, 0, 0);
    this.player.yaw = Math.atan2(fire.x - this.player.pos.x, fire.z - this.player.pos.z);
    this.app.openRest(poi);
  }

  sleepUntil(hour) {
    if (hour <= this.sky.time) this.state.day++;
    this.sky.time = hour;
    this.player.stamina = this.player.maxStamina;
    this.player.exhausted = false;
    if (Math.random() < 0.6) this.weather.roll(hour);
    this.save();
  }

  brew() {
    const h = this.state.herbs;
    if (h.sunpetal + h.glowcap + h.moonreed < 3) return false;
    let need = 3;
    for (const k of Object.keys(h).sort((a, b) => h[b] - h[a])) {
      const take = Math.min(need, h[k]);
      h[k] -= take;
      need -= take;
    }
    this.state.tonics++;
    this.sfx.tonic();
    this.save();
    return true;
  }

  drink() {
    if (this.state.tonics <= 0) return this.hud.toast('No tonics. Brew one at a campfire from 3 herbs.');
    if (this.player.stamina > this.player.maxStamina - 5) return this.hud.toast('You are not tired.');
    this.state.tonics--;
    this.player.stamina = this.player.maxStamina;
    this.player.exhausted = false;
    this.sfx.tonic();
    this.particles.burst(this.player.pos.x, this.player.pos.y + 1.2, this.player.pos.z, [0.6, 2.6, 0.8], 30, 1.8, 0.14, 1);
  }

  // Sound the lantern: hidden things nearby answer with light and a note.
  chime() {
    if (this.chimeCooldown > 0) return;
    this.chimeCooldown = 3.5;
    this.sfx.chime();
    const p = this.player.pos;
    this.particles.burst(p.x, p.y + 1.1, p.z, [2.6, 1.8, 0.6], 44, 7, 0.14, 0.9);
    const found = this.pickups.nearbyShards(p, 240).map((s) => ({ x: s.x, y: s.y, z: s.z, what: 'a star shard' }));
    for (const site of this.structures.sites.values()) {
      for (const c of site.chests || []) if (!this.state.opened.has(c.id)) found.push({ ...c, what: 'an old chest' });
    }
    const dist = (a) => Math.hypot(a.x - p.x, a.z - p.z);
    const near = found.filter((f) => dist(f) < 240).sort((a, b) => dist(a) - dist(b)).slice(0, 4);
    near.forEach((f, i) => {
      for (let k = 0; k < 46; k++) {
        this.particles.spawn('glow', f.x, f.y + k * 0.55, f.z, { life: 2.2 + Math.random() * 1.4 + i * 0.2, size: 0.55, color: [2.4, 1.9, 0.7], vy: 1.4, alpha: 0.7 });
      }
      const at = this.sfx.place(f, 120);
      this.sfx.bell(880 * Math.pow(2, i / 6), { at: 0.55 + i * 0.3, gain: 0.05 + at.level * 0.09, pan: at.pan });
    });
    if (near.length) this.hud.toast(`${near[0].what[0].toUpperCase()}${near[0].what.slice(1)} answers, ${Math.round(dist(near[0]))} m ${direction(p, near[0])}${near.length > 1 ? ` (and ${near.length - 1} more)` : ''}`);
    else this.hud.toast('Nothing answers. Try further on.');
  }

  starLanded(fall) {
    this.sfx.impact(fall);
    this.hud.toast('It came down nearby. Follow the pale light before dawn.');
  }

  starFaded() {
    this.hud.toast('The fallen star has faded.');
  }

  // ------------------------------------------------------------- frame
  playerInput(input) {
    const busy = !!this.hud.dialog;
    return {
      x: busy ? 0 : (input.held('KeyD') ? 1 : 0) - (input.held('KeyA') ? 1 : 0),
      y: busy ? 0 : (input.held('KeyW') ? 1 : 0) - (input.held('KeyS') ? 1 : 0),
      sprint: input.held('ShiftLeft', 'ShiftRight'),
      jump: !busy && input.hit('Space'),
      jumpHeld: input.held('Space'),
      drop: !busy && input.hit('KeyC'), // not Ctrl: Ctrl+W would close the tab
      dropHeld: input.held('KeyC'),
    };
  }

  play(dt, input) {
    const look = 700 * dt;
    this.follow.look(
      input.mouseX + ((input.held('ArrowRight') ? 1 : 0) - (input.held('ArrowLeft') ? 1 : 0)) * look * 1.3,
      input.mouseY + ((input.held('ArrowDown') ? 1 : 0) - (input.held('ArrowUp') ? 1 : 0)) * look * 0.8);
    if (input.wheel) this.follow.zoom(input.wheel);

    if (this.cinematic) return;
    const pad = this.playerInput(input);
    const before = this.player.pos.clone();
    this.player.update(dt, pad, this.follow.yaw, this.follow.pitch, U.uWind.value);
    const moved = Math.hypot(this.player.pos.x - before.x, this.player.pos.z - before.z);
    if (moved < 5) this.state.stats.walked += moved;

    const p = this.player.pos;
    this.state.stats.highest = Math.max(this.state.stats.highest, p.y);

    const near = this.interactions.nearest(p, this.player.yaw);
    const blocked = this.hud.dialog || this.player.state === 'glide' || this.player.state === 'dive' && !near;
    this.hud.prompt(!blocked && near ? near.label : null);
    if (input.hit('KeyE', 'Enter')) {
      if (!this.hud.advance() && near && !blocked) near.item.action();
    } else if (this.hud.dialog && input.hit('Space')) this.hud.advance();
    if (this.speaker && Math.hypot(this.speaker.x - p.x, this.speaker.z - p.z) > 5) {
      this.speaker.speaking = false;
      this.speaker = null;
      this.hud.closeDialog(false);
    }
    if (input.hit('KeyQ')) this.chime();
    if (input.hit('KeyT')) this.drink();
    if (this.player.state === 'swim') this.once('swim', 'Hold Shift to swim hard. Press C to dive; Space rises.', 7);
  }

  // Slow-changing facts about the surroundings, gathered twice a second.
  observe() {
    const p = this.player.pos, world = this.world, s = this.state;
    const w = world.biomeWeights(p.x, p.z, p.y);
    const biome = world.dominant(w);
    this.wooded = WOODED.reduce((a, i) => a + w[i], 0);
    if (biome !== this.biome) {
      this.biome = biome;
      const key = `biome:${biome}`;
      if (!s.hints.has(key) && this.app.mode === 'play' && s.hints.has('intro') && this.time > 8) {
        s.hints.add(key);
        this.hud.banner('New country', BIOMES[biome].name, '', 2.8);
      } else if (this.time <= 8) s.hints.add(key);
    }
    let water = 0;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (const r of [5, 15]) if (world.height(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r) < -0.2) water += r < 10 ? 0.16 : 0.08;
    }
    this.nearWater = saturate(water);

    this.village = null;
    for (const poi of world.poisAround(p.x, p.z, 90)) {
      const d = Math.hypot(poi.x - p.x, poi.z - p.z);
      if (poi.type === 'village' && d < 55) this.village = poi;
      if (d < poi.r + 16 && !s.found.has(poi.id) && (poi.type !== 'sunken' || d < 24)) {
        s.found.set(poi.id, { x: poi.x, z: poi.z, name: poi.name, type: poi.type });
        s.marks.delete(poi.id);
        this.sfx.discovery();
        const kind = { village: 'Village', ruin: 'Ruin', sunken: 'Drowned ruin', beacon: 'Beacon', stones: 'Singing stones', camp: 'Camp', trial: 'Windrun', statue: 'Lamplighter' }[poi.type];
        const sub = {
          village: 'Talk to the folk here. They have errands and rumours.',
          ruin: 'Old places keep old chests.',
          sunken: 'Dive with C to search it.',
          beacon: s.litBeacons.has(poi.id) ? '' : 'Climb the tower and light it.',
          stones: 'Hear their song, then sing it back.',
          camp: 'Rest, pass the hours, brew tonics.',
          trial: 'A test for your sail.',
          statue: 'There is writing at its feet.',
        }[poi.type];
        this.hud.banner(`Discovered · ${kind}`, poi.name, sub, 3.6);
        this.map.dirty = true;
      }
    }
    this.markerCache = this.map.markers();
  }

  update(dt, input, mode) {
    this.time += dt;
    const playing = mode === 'play';
    const title = mode === 'title';
    const frozen = mode === 'pause' || mode === 'map' || mode === 'journal';
    const sdt = frozen ? 0 : dt;
    U.uTime.value = this.time;

    if (playing) this.play(dt, input);
    const player = this.player;
    const p = player.pos;
    if (!frozen && !playing && !title && mode === 'rest') player.animate(sdt, U.uWind.value);
    if (title) player.animate(sdt, U.uWind.value);

    if (!this.cinematic) {
      if (title) {
        const a = this.follow.yaw + this.time * 0.045;
        const cam = this.camera;
        const y = Math.max(p.y + 9, this.world.groundHeight(p.x - Math.sin(a) * 24, p.z - Math.cos(a) * 24) + 5);
        cam.position.set(p.x - Math.sin(a) * 24, y, p.z - Math.cos(a) * 24);
        cam.lookAt(p.x + Math.sin(a) * 10, p.y + 2.5, p.z + Math.cos(a) * 10);
        cam.fov = 58;
        cam.updateProjectionMatrix();
      } else if (!frozen) this.follow.update(dt, player, this.time);
    } else if (!frozen) {
      this.updateCinematic(dt, input.hit('Space', 'KeyE', 'Enter'));
      if (this.cinematic) this.hud.prompt(null);
      if (!this.cinematic || !this.cinematic.night) this.follow.update(dt, player, this.time);
    }
    const cam = this.camera;

    // world
    if (!frozen) {
      const hourBefore = this.sky.time;
      this.weather.update(sdt, cam, p, this.sky.time);
      const nightSky = this.cinematic?.night;
      const real = this.sky.time;
      if (nightSky) {
        this.sky.time = 23.2;
        this.sky.update(0, p, { cover: 0.12, dark: 0, fog: 0, flash: 0 }, 0);
        this.sky.time = real;
      } else this.sky.update(playing ? sdt : 0, p, this.weather, this.weather.coldness);
      if (playing && this.sky.time < hourBefore - 12) this.state.day++;
    }
    const night = this.sky.night;

    this.terrain.update(cam.position);
    this.vegetation.update(this.cinematic?.night ? p : cam.position);
    this.structures.update(sdt, p, this.time, night);
    this.pool.pump();

    if (!frozen) {
      this.pickups.update(sdt, p, this.time, night);
      this.villagers.update(sdt, p, this.sky.time);
      this.wildlife.update(sdt, p, Math.hypot(player.vel.x, player.vel.z), this.time, night, this.weather.rain, cam);
      this.particles.update(sdt, p, U.uWind.value);
      U.uPlayer.value.copy(p);
      this.chimeCooldown -= sdt;
      this.lights.update(p, this.time, Math.max(night, this.weather.dark * 0.6));

      // the lantern at the hip comes on after dark
      const dark = Math.max(night, this.weather.dark * 0.55);
      this.lantern.intensity = dark > 0.25 ? dark * 5.5 : 0;
      this.lantern.position.set(p.x + Math.cos(player.yaw) * 0.45 + Math.sin(player.yaw) * 0.35, p.y + 1.25, p.z - Math.sin(player.yaw) * 0.45 + Math.cos(player.yaw) * 0.35);
      player.model.setLanternLit(dark > 0.2);
    }

    if (playing) {
      this.exploreClock -= dt;
      if (this.exploreClock <= 0) {
        this.exploreClock = 0.3;
        this.map.explore(p, this.world.groundHeight(p.x, p.z));
      }
      // falling stars on clear nights
      if (night > 0.85 && !this.pickups.falls.length && this.weather.cover < 0.75) {
        this.starClock -= dt;
        if (this.starClock <= 0) {
          this.starClock = 70 + Math.random() * 90;
          const fall = this.pickups.dropStar(p);
          if (fall) {
            this.sfx.starfall(fall);
            this.hud.banner('Look up', 'A falling star', 'Its pieces will not last past dawn.', 3);
          }
        }
      }
      this.saveClock -= dt;
      if (this.saveClock <= 0) {
        this.saveClock = 12;
        this.save();
      }
    }

    this.slow -= dt;
    if (this.slow <= 0) {
      this.slow = 0.5;
      this.observe();
      let fire = 0;
      for (const e of this.particles.emitters) {
        if (e.type === 'fire') fire = Math.max(fire, saturate(1 - Math.hypot(e.x - p.x, e.z - p.z) / 14));
      }
      this.fireNear = fire;
      if (playing) {
        const vessels = Math.min(MAX_VESSELS, Math.floor(this.state.shards / PER_VESSEL));
        this.hud.tally(this.state, { perVessel: PER_VESSEL, vesselFull: vessels >= MAX_VESSELS });
        const place = this.village ? this.village.name : BIOMES[this.biome]?.name || '';
        this.hud.clock(this.state, this.sky.time, this.weather.label, place);
      }
    }

    // interface
    if (playing) {
      this.hud.trial(this.trialClock);
      const calm = !!this.cinematic;
      this.hud.stamina(dt, calm ? player.maxStamina : player.stamina, player.maxStamina, player.exhausted && !calm, this.time);
      const extra = [];
      if (this.state.waypoint) extra.push({ ...this.state.waypoint, kind: 'waypoint' });
      for (const f of this.pickups.falls) extra.push({ x: f.x, z: f.z, kind: 'fall' });
      if (player.boons.sense) for (const s of this.pickups.nearbyShards(p, 130 * player.boons.sense)) extra.push({ x: s.x, z: s.z, kind: 'shard' });
      if (this.trialClock) extra.push({ x: this.trialClock.target.x, z: this.trialClock.target.z, kind: 'shard' });
      const fwd = cam.getWorldDirection(this.tmpDir || (this.tmpDir = new THREE.Vector3()));
      this.hud.drawCompass(Math.atan2(fwd.x, -fwd.z), p, this.markerCache, extra);
      this.map.renderMini(dt, player, this.follow.yaw);
    }
    if (mode === 'map') this.map.renderFull(player);

    // sound
    const sfx = this.sfx;
    sfx.listener.x = cam.position.x;
    sfx.listener.z = cam.position.z;
    sfx.listener.yaw = this.follow.yaw;
    sfx.update(dt, {
      wind: U.uWindStr.value, altitude: p.y, gliding: player.state === 'glide', speed: player.vel.length(),
      fall: player.state === 'air' ? -player.vel.y : 0, rain: this.weather.rain, water: this.nearWater, fire: this.fireNear,
      night, wooded: this.wooded, cold: this.weather.coldness, underwater: cam.position.y < 0, village: !!this.village,
    });
  }

  // Values the post-processing needs this frame.
  grade(u) {
    const night = this.sky.night;
    const under = this.camera.position.y < 0 ? 1 : 0;
    const overcast = smoothstep(0.6, 0.95, this.weather.cover);
    u.uExposure.value = damp(u.uExposure.value, 1.0 + night * 0.34 + overcast * 0.05, 3, 0.016);
    u.uSaturation.value = 1.12 - overcast * 0.16 - night * 0.14;
    u.uContrast.value = 1.07;
    u.uTint.value.setRGB(1 - night * 0.08, 1, 1 + night * 0.12);
    u.uUnder.value = under;
    u.uTime.value = this.time;
    u.uFlash.value = this.weather.flash * 0.12;
    u.uFade.value = this.fade;
    const y = this.sky.sunDir.y;
    return (1 - overcast) * smoothstep(-0.05, 0.06, y) * (1 - smoothstep(0.25, 0.6, y) * 0.75) * 0.42 * (1 - under);
  }

  save() {
    const p = this.player;
    // never save a spot in mid-air or on a wall: keep the ground below
    let y = p.pos.y;
    if (p.state !== 'ground' && p.state !== 'swim') y = p.floorAt(p.pos.x, p.pos.z, p.pos.y, 0.6).h;
    this.state.pos = { x: p.pos.x, y: Math.max(y, -1.2), z: p.pos.z };
    this.state.camYaw = this.follow.yaw;
    this.state.time = this.cinematic ? this.state.time : this.sky.time;
    this.state.weather = this.weather.state;
    this.state.save();
  }

  dispose() {
    this.pool.dispose();
    this.map.hide();
    this.scene.traverse((o) => {
      if (o.geometry && !o.isSprite) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.sky.sun.shadow.map?.dispose();
    this.scene.clear();
  }
}
