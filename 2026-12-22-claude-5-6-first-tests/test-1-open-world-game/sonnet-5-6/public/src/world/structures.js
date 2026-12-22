// Builds points of interest as they come into range: villages, ruins, beacons, singing stones,
// windrun trials, camps and statues, together with their colliders, lights and interactions.
import * as THREE from 'three';
import { Builder, disposeGroup } from './build.js';
import { cylinder, box } from './colliders.js';
import { lambert } from '../render/shared.js';
import { buildingTextures } from '../render/textures.js';
import { linHex, rngAt, pick, range, TAU, clamp, damp } from '../core/math.js';

const C = {
  stone: linHex(0x9d988c), stoneDark: linHex(0x77736a), stoneWarm: linHex(0xb0a48c), moss: linHex(0x7b8a58),
  wood: linHex(0x8a6140), woodDark: linHex(0x5a3e2a), door: linHex(0x6a4028), thatch: linHex(0xcba65a),
  red: linHex(0xb2533a), slate: linHex(0x55768a), green: linHex(0x6b8a4a), brass: linHex(0xc99a48),
  cloth: linHex(0xd8ceb2), clothRed: linHex(0xbd4c3c), clothBlue: linHex(0x3f6f88), hay: linHex(0xd0ac52),
  dirt: linHex(0x6e5138), crop: linHex(0x8cab3a), pumpkin: linHex(0xd67a2a),
};
const PLASTER = [0xf2e4c6, 0xe8d0ae, 0xdee0d4, 0xecbc9a].map(linHex);
const STONES = [C.stone, C.stoneDark, C.stoneWarm];
const NOTE_COLORS = [[0.5, 2.4, 2.6], [2.6, 1.6, 0.4], [1.4, 0.8, 2.8], [0.7, 2.6, 0.9], [2.8, 0.8, 1.0]];

export class Structures {
  constructor({ scene, world, colliders, particles, lights, interactions, villagers, game }) {
    Object.assign(this, { scene, world, colliders, particles, lights, interactions, villagers, game });
    const tex = buildingTextures();
    const textured = (map, extra = {}) => lambert({ map, vertexColors: true, ...extra }, {});
    this.materials = {
      stone: textured(tex.stone),
      wood: textured(tex.wood),
      roof: textured(tex.roof),
      thatch: textured(tex.thatch),
      plaster: textured(tex.plaster),
      cloth: textured(tex.cloth, { side: THREE.DoubleSide }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
      window: lambert({ color: 0x35404a, emissive: 0xffb45a, emissiveIntensity: 0, vertexColors: true }, { wet: false }),
    };
    this.sites = new Map();
    this.updrafts = new Set();
    this.beams = new Map();
    this.queue = [];
    this.scanClock = 0;
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPower: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uTime, uPower; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main() {
          float core = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 2.0 );
          float fade = pow( 1.0 - vUv.y, 1.6 );
          float flow = 0.82 + 0.18 * sin( vUv.y * 90.0 - uTime * 3.0 + vUv.x * 12.0 );
          gl_FragColor = vec4( vec3( 1.0, 0.82, 0.46 ) * core * fade * flow * uPower, 1.0 );
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    this.beamGeo = new THREE.CylinderGeometry(1.1, 0.8, 520, 14, 1, true);
    this.beamGeo.translate(0, 260, 0);
  }

  // ------------------------------------------------------------------ streaming
  update(dt, player, time, night) {
    this.scanClock -= dt;
    if (this.scanClock <= 0) {
      this.scanClock = 0.4;
      const near = this.world.poisAround(player.x, player.z, 1500);
      for (const poi of near) {
        const d = Math.hypot(poi.x - player.x, poi.z - player.z);
        const reach = poi.type === 'beacon' ? 1500 : 430;
        if (d < reach && !this.sites.has(poi.id) && !this.queue.includes(poi)) this.queue.push(poi);
      }
      this.queue.sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
      for (const [id, site] of this.sites) {
        const reach = site.poi.type === 'beacon' ? 1700 : 520;
        if (Math.hypot(site.poi.x - player.x, site.poi.z - player.z) > reach) this.unload(id);
      }
      this.updateBeams(player);
    }
    // one site per frame keeps building from stalling the game
    if (this.queue.length) this.load(this.queue.shift());

    this.materials.window.emissiveIntensity = 0.02 + night * 1.9;
    this.beamMat.uniforms.uTime.value = time;
    this.beamMat.uniforms.uPower.value = 0.28 + night * 0.62;
    for (const site of this.sites.values()) {
      const d2 = (site.poi.x - player.x) ** 2 + (site.poi.z - player.z) ** 2;
      const detail = d2 < 300 * 300;
      if (site.detail !== detail && site.poi.type === 'beacon') {
        site.detail = detail;
        site.group.traverse((o) => { if (o.isMesh) o.castShadow = detail && o.material !== this.materials.glow; });
      }
      if (d2 < 260 * 260) for (const fn of site.anim) fn(dt, time, player, night);
    }
  }

  updateBeams(player) {
    for (const [id, pos] of this.game.state.litBeacons) {
      const d = Math.hypot(pos.x - player.x, pos.z - player.z);
      if (d < 3600 && !this.beams.has(id)) {
        const beam = new THREE.Mesh(this.beamGeo, this.beamMat);
        beam.position.set(pos.x, pos.y + 14.5, pos.z);
        beam.renderOrder = 6;
        this.scene.add(beam);
        this.beams.set(id, beam);
      } else if (d >= 3900 && this.beams.has(id)) {
        this.scene.remove(this.beams.get(id));
        this.beams.delete(id);
      }
    }
  }

  load(poi) {
    if (this.sites.has(poi.id)) return;
    const site = {
      poi, group: null, colliders: [], items: [], emitters: [], lightSources: [], updrafts: [], anim: [], extra: [], villagers: false,
      rng: rngAt(poi.seed, 77),
    };
    const b = new Builder();
    const builders = {
      village: this.village, ruin: this.ruin, sunken: this.sunken, beacon: this.beacon,
      stones: this.stones, camp: this.camp, trial: this.trial, statue: this.statue,
    };
    builders[poi.type].call(this, site, b);
    site.group = b.build(this.materials);
    for (const m of site.extra) site.group.add(m);
    site.group.position.set(poi.x, poi.y, poi.z);
    this.scene.add(site.group);
    this.sites.set(poi.id, site);
  }

  unload(id) {
    const s = this.sites.get(id);
    if (!s) return;
    disposeGroup(s.group);
    s.colliders.forEach((k) => this.colliders.remove(k));
    s.items.forEach((i) => this.interactions.remove(i));
    s.emitters.forEach((e) => this.particles.emitters.delete(e));
    s.lightSources.forEach((l) => this.lights.sources.delete(l));
    s.updrafts.forEach((u) => this.updrafts.delete(u));
    if (s.villagers) this.villagers.remove(id);
    this.sites.delete(id);
  }

  dispose() {
    for (const id of [...this.sites.keys()]) this.unload(id);
    for (const beam of this.beams.values()) this.scene.remove(beam);
    this.beams.clear();
  }

  // ------------------------------------------------------------------ helpers (local coordinates)
  ground(site, x, z) {
    return this.world.groundHeight(site.poi.x + x, site.poi.z + z) - site.poi.y;
  }

  solid(site, k) {
    site.colliders.push(this.colliders.add(k));
  }

  cylAt(site, x, z, r, y0, y1, climb = false) {
    const p = site.poi;
    this.solid(site, cylinder(p.x + x, p.z + z, r, p.y + y0, p.y + y1, climb));
  }

  boxAt(site, x, z, hw, hd, yaw, y0, y1, climb = true, rise = 0) {
    const p = site.poi;
    this.solid(site, box(p.x + x, p.z + z, hw, hd, yaw, p.y + y0, p.y + y1, climb, rise));
  }

  interact(site, x, y, z, radius, label, action, extra = {}) {
    const p = site.poi;
    const item = this.interactions.add({ x: p.x + x, y: p.y + y, z: p.z + z, radius, label, action, ...extra });
    site.items.push(item);
    return item;
  }

  emitter(site, type, x, y, z, rate, extra = {}) {
    const p = site.poi;
    const e = { type, x: p.x + x, y: p.y + y, z: p.z + z, rate, ...extra };
    this.particles.emitters.add(e);
    site.emitters.push(e);
    return e;
  }

  light(site, x, y, z, color, intensity, rangeM, extra = {}) {
    const p = site.poi;
    const l = { x: p.x + x, y: p.y + y, z: p.z + z, color, intensity, range: rangeM, ...extra };
    this.lights.sources.add(l);
    site.lightSources.push(l);
    return l;
  }

  updraft(site, x, y, z, radius, height, strength) {
    const p = site.poi;
    const u = { x: p.x + x, y: p.y + y, z: p.z + z, radius, height, strength };
    this.updrafts.add(u);
    site.updrafts.push(u);
    return u;
  }

  // ------------------------------------------------------------------ shared props
  campfire(site, b, x, z, { rest = true } = {}) {
    const y = this.ground(site, x, z);
    b.frame(x, y, z, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      b.ball('stone', Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72, 0.21, C.stoneDark, { jitter: 0.25, seed: i, sy: 0.75 });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      b.box('wood', Math.cos(a) * 0.22, 0.2, Math.sin(a) * 0.22, 0.75, 0.13, 0.13, C.woodDark, { ry: -a, rz: 0.42 });
    }
    b.ball('glow', 0, 0.12, 0, 0.22, [2.6, 0.8, 0.15], { sy: 0.55 });
    b.frame();
    this.emitter(site, 'fire', x, y + 0.12, z, 34);
    this.emitter(site, 'smoke', x, y + 1.3, z, 2.2, { range: 120 });
    this.light(site, x, y + 1.0, z, 0xff8c3c, 22, 17, { flicker: true, always: true });
    this.updraft(site, x, y, z, 1.6, 12, 5);
    this.cylAt(site, x, z, 0.75, y - 1, y + 0.3);
    if (rest) this.interact(site, x, y + 0.5, z, 2.8, () => 'Rest by the fire', () => this.game.rest(site.poi, { x: site.poi.x + x, z: site.poi.z + z }));
  }

  lantern(site, b, x, z) {
    const y = this.ground(site, x, z);
    b.frame(x, y, z, 0);
    b.cyl('wood', 0, -0.3, 0, 0.11, 0.08, 2.7, 6, C.woodDark);
    b.box('wood', 0.22, 2.3, 0, 0.55, 0.08, 0.08, C.woodDark);
    b.box('wood', 0.42, 2.22, 0, 0.26, 0.05, 0.26, C.brass);
    b.box('window', 0.42, 2.04, 0, 0.2, 0.3, 0.2, [1, 1, 1]);
    b.box('wood', 0.42, 1.86, 0, 0.26, 0.05, 0.26, C.brass);
    b.frame();
    this.cylAt(site, x, z, 0.14, y - 1, y + 2.4);
    this.light(site, x + 0.42, y + 2.0, z, 0xffb060, 12, 14);
  }

  chest(site, x, y, z, ry, id, kind) {
    const body = new Builder();
    body.box('wood', 0, 0.27, 0, 1.1, 0.54, 0.72, C.wood);
    for (const sx of [-0.45, 0, 0.45]) body.box('wood', sx, 0.27, 0, 0.09, 0.57, 0.75, C.brass);
    body.box('glow', 0, 0.5, 0, 1.0, 0.04, 0.62, [1.6, 1.15, 0.35]);
    const lidB = new Builder();
    lidB.add('wood', new THREE.CylinderGeometry(0.36, 0.36, 1.1, 10, 1, false, 0, Math.PI), 0, 0, 0.36, C.wood, { rz: Math.PI / 2 });
    for (const sx of [-0.45, 0, 0.45]) {
      lidB.add('wood', new THREE.CylinderGeometry(0.385, 0.385, 0.09, 10, 1, false, 0, Math.PI), sx, 0, 0.36, C.brass, { rz: Math.PI / 2 });
    }
    lidB.box('wood', 0, 0.02, 0.74, 0.16, 0.2, 0.06, C.brass);
    const chest = new THREE.Group();
    chest.add(body.build(this.materials));
    const lid = lidB.build(this.materials);
    lid.position.set(0, 0.54, -0.36);
    chest.add(lid);
    chest.position.set(x, y, z);
    chest.rotation.y = ry;
    site.extra.push(chest);
    const opened = () => this.game.state.opened.has(id);
    let angle = opened() ? -1.9 : 0;
    lid.rotation.x = angle;
    site.anim.push((dt) => {
      angle = damp(angle, opened() ? -1.9 : 0, 7, dt);
      lid.rotation.x = angle;
    });
    this.boxAt(site, x, z, 0.6, 0.42, ry, y - 0.5, y + 0.6, false);
    (site.chests || (site.chests = [])).push({ id, x: site.poi.x + x, y: site.poi.y + y, z: site.poi.z + z });
    const sparkle = this.emitter(site, 'sparkle', x, y + 0.9, z, 4, { range: 60 });
    sparkle.off = opened();
    this.interact(site, x, y + 0.5, z, 2.2, () => (opened() ? null : 'Open the chest'), () => {
      sparkle.off = true;
      this.game.openChest(id, site.poi, kind, { x: site.poi.x + x, y: site.poi.y + y + 0.8, z: site.poi.z + z });
    }, { priority: 1 });
  }

  // ------------------------------------------------------------------ village
  house(site, b, slot, index) {
    const p = site.poi;
    const rng = rngAt(p.seed, 400 + index);
    const x = slot.x - p.x, z = slot.z - p.z;
    const yaw = Math.atan2(-x, -z); // the door faces the square
    const y = this.ground(site, x, z);
    const { w, dp } = slot;
    const H = slot.tall ? 4.5 : 2.75;
    const plaster = PLASTER[slot.tone];
    const thatched = slot.roof === 2;
    const roofCol = thatched ? C.thatch : slot.roof === 0 ? C.red : C.slate;
    const roofMat = thatched ? 'thatch' : 'roof';
    b.frame(x, y, z, yaw);
    b.box('stone', 0, -0.55, 0, w + 0.5, 1.75, dp + 0.5, C.stoneDark);
    b.box('plaster', 0, 0.3 + H / 2, 0, w, H, dp, plaster);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) b.box('wood', (sx * w) / 2, 0.3 + H / 2, (sz * dp) / 2, 0.24, H, 0.24, C.woodDark);
    }
    for (const sz of [-1, 1]) {
      b.box('wood', 0, 0.3 + H - 0.09, (sz * dp) / 2 + sz * 0.02, w + 0.1, 0.18, 0.14, C.woodDark);
      b.box('wood', 0, 0.42, (sz * dp) / 2 + sz * 0.02, w + 0.1, 0.16, 0.12, C.woodDark);
      if (slot.tall) b.box('wood', 0, 2.55, (sz * dp) / 2 + sz * 0.02, w + 0.1, 0.18, 0.14, C.woodDark);
    }
    for (const sx of [-1, 1]) {
      b.box('wood', (sx * w) / 2 + sx * 0.02, 0.3 + H - 0.09, 0, 0.14, 0.18, dp + 0.1, C.woodDark);
      b.box('wood', (sx * w) / 2 + sx * 0.01, 0.3 + H * 0.5, -dp * 0.27, 0.08, H * 1.12, 0.12, C.woodDark, { rx: 0.55 });
      b.box('wood', (sx * w) / 2 + sx * 0.01, 0.3 + H * 0.5, dp * 0.27, 0.08, H * 1.12, 0.12, C.woodDark, { rx: -0.55 });
    }
    // door and step
    const doorX = -w * 0.2;
    b.box('wood', doorX, 1.35, dp / 2 + 0.05, 1.3, 2.18, 0.1, C.woodDark);
    b.box('wood', doorX, 1.3, dp / 2 + 0.09, 1.08, 2.02, 0.1, C.door);
    b.ball('wood', doorX + 0.34, 1.25, dp / 2 + 0.17, 0.06, C.brass);
    b.box('stone', doorX, 0.08, dp / 2 + 0.55, 1.5, 0.28, 0.7, C.stone);

    const window = (wx, wy, wz, ry) => {
      const c = Math.cos(ry), s = Math.sin(ry);
      const at = (dx, dy, dz) => [wx + dx * c + dz * s, wy + dy, wz - dx * s + dz * c];
      b.box('window', ...at(0, 0, 0.03), 0.86, 0.82, 0.06, [1, 1, 1], { ry });
      for (const [dx, dy, ww, hh] of [[0, 0.46, 1.06, 0.1], [0, -0.46, 1.16, 0.12], [-0.48, 0, 0.1, 0.9], [0.48, 0, 0.1, 0.9], [0, 0, 0.05, 0.82], [0, 0, 0.86, 0.05]]) {
        b.box('wood', ...at(dx, dy, 0.07), ww, hh, 0.07, C.woodDark, { ry });
      }
      for (const side of [-1, 1]) b.box('wood', ...at(side * 0.74, 0, 0.05), 0.34, 0.9, 0.05, roofCol === C.slate ? C.clothBlue : C.green, { ry });
      if (rng() < 0.5) {
        b.box('wood', ...at(0, -0.62, 0.17), 0.95, 0.2, 0.26, C.wood, { ry });
        for (let f = -2; f <= 2; f++) b.ball('cloth', ...at(f * 0.18, -0.46, 0.2), 0.09, pick(rng, [C.clothRed, C.hay, C.crop]));
      }
    };
    window(w * 0.24, 1.6, dp / 2, 0);
    window(w / 2, 1.6, 0.1, Math.PI / 2);
    window(-w / 2, 1.6, -0.1, -Math.PI / 2);
    window(0, 1.6, -dp / 2, Math.PI);
    if (slot.tall) {
      window(w * 0.24, 3.55, dp / 2, 0);
      window(-w * 0.22, 3.55, dp / 2, 0);
      window(w / 2, 3.55, 0, Math.PI / 2);
    }

    // gable roof, ridge running across the front
    const rise = dp * 0.46, half = dp / 2 + 0.55, slope = rise / (dp / 2);
    const eaveY = 0.3 + H - 0.55 * slope, ridgeY = 0.3 + H + rise;
    const ang = Math.atan2(ridgeY - eaveY, half), len = Math.hypot(half, ridgeY - eaveY) + 0.12;
    for (const s of [-1, 1]) {
      b.box(roofMat, 0, (eaveY + ridgeY) / 2 + 0.08, (s * half) / 2, w + 0.9, thatched ? 0.3 : 0.16, len, roofCol, { rx: s * ang });
      b.triangle('plaster', [(s * w) / 2, 0.3 + H, s * (dp / 2)], [(s * w) / 2, ridgeY - 0.05, 0], [(s * w) / 2, 0.3 + H, -s * (dp / 2)], plaster);
      b.box('wood', (s * w) / 2 + s * 0.02, 0.3 + H + rise * 0.4, 0, 0.1, rise * 0.8, 0.16, C.woodDark);
    }
    b.box('wood', 0, ridgeY + 0.14, 0, w + 1.0, 0.18, 0.24, C.woodDark);
    // chimney
    const chx = w * 0.3, chz = -dp * 0.2, chTop = ridgeY + 0.55;
    b.box('stone', chx, (0.3 + H + chTop) / 2, chz, 0.66, chTop - H - 0.3, 0.66, C.stoneWarm);
    b.box('stone', chx, chTop + 0.08, chz, 0.82, 0.16, 0.82, C.stoneDark);
    // yard clutter
    if (rng() < 0.7) {
      for (let i = 0; i < 2 + Math.floor(rng() * 3); i++) {
        b.cyl('wood', w / 2 + 0.55, 0, -dp / 2 + 0.6 + i * 0.66, 0.29, 0.29, 0.8, 9, i % 2 ? C.wood : C.woodDark);
      }
    }
    if (rng() < 0.5) {
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 4 - row; i++) {
          b.cyl('wood', -w / 2 - 0.45, 0.02 + row * 0.24, -dp * 0.2 + i * 0.28 + row * 0.14, 0.13, 0.13, 0.7, 7, C.wood, { rz: Math.PI / 2 });
        }
      }
    }
    b.frame();

    const c = Math.cos(yaw), s = Math.sin(yaw);
    const rot = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    this.boxAt(site, x, z, w / 2 + 0.12, dp / 2 + 0.12, yaw, y - 2, y + 0.3 + H, true);
    this.boxAt(site, x, z, dp / 2 + 0.12, w / 2 + 0.3, yaw + Math.PI / 2, y + H - 0.2, y + 0.3 + H, true, rise);
    const [cx, cz] = rot(chx, chz);
    this.boxAt(site, cx, cz, 0.36, 0.36, yaw, y + H, y + chTop + 0.15, true);
    this.emitter(site, 'smoke', cx, y + chTop + 0.4, cz, rng() < 0.65 ? 1.4 : 0, { range: 130 });
    const [dx, dz] = rot(doorX, dp / 2 + 1.3);
    return { x: p.x + dx, z: p.z + dz };
  }

  village(site, b) {
    const p = site.poi;
    const rng = site.rng;
    const doors = p.slots.map((slot, i) => this.house(site, b, slot, i));
    const spot = (angle, d) => [Math.cos(angle) * d, Math.sin(angle) * d];
    const a0 = p.gate + Math.PI;

    // well
    const [wx, wz] = spot(a0 + 0.5, 5.2);
    const wy = this.ground(site, wx, wz);
    b.frame(wx, wy, wz, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      b.box('stone', Math.cos(a) * 1.02, 0.42, Math.sin(a) * 1.02, 0.34, 0.95, 0.6, i % 2 ? C.stone : C.stoneWarm, { ry: -a });
    }
    b.cyl('glow', 0, 0.35, 0, 0.86, 0.86, 0.05, 14, [0.02, 0.07, 0.09]);
    for (const s of [-1, 1]) b.box('wood', s * 0.95, 1.6, 0, 0.16, 1.6, 0.16, C.woodDark);
    b.cyl('wood', 0, 1.9, 0, 0.09, 0.09, 1.9, 8, C.wood, { rz: Math.PI / 2 });
    for (const s of [-1, 1]) b.box('roof', 0, 2.62, s * 0.45, 2.5, 0.12, 1.15, C.red, { rx: s * 0.62 });
    b.frame();
    this.cylAt(site, wx, wz, 1.25, wy - 2, wy + 0.9, true);

    const [fx, fz] = spot(a0 - 0.9, 3.6);
    this.campfire(site, b, fx, fz);
    for (const k of [0.8, 3.9]) {
      const lx = fx + Math.cos(k) * 2.1, lz = fz + Math.sin(k) * 2.1;
      b.frame(lx, this.ground(site, lx, lz), lz, -k + Math.PI / 2);
      b.cyl('wood', 0, 0.22, 0, 0.24, 0.24, 1.7, 8, C.wood, { rz: Math.PI / 2 });
      b.frame();
    }

    // market stall
    const [mx, mz] = spot(a0 + 2.4, 7);
    const my = this.ground(site, mx, mz);
    const myaw = Math.atan2(-mx, -mz);
    b.frame(mx, my, mz, myaw);
    b.box('wood', 0, 0.5, 0, 2.6, 1.0, 0.9, C.wood);
    for (const sx of [-1.3, 1.3]) {
      for (const sz of [-0.55, 0.75]) b.box('wood', sx, 1.25, sz, 0.11, 2.5, 0.11, C.woodDark);
    }
    for (let i = 0; i < 6; i++) b.box('cloth', -1.25 + i * 0.5, 2.55, 0.12, 0.5, 0.06, 1.75, i % 2 ? C.cloth : C.clothRed, { rx: 0.2 });
    for (let i = 0; i < 14; i++) b.ball('cloth', -1.1 + rng() * 2.2, 1.1, -0.3 + rng() * 0.6, 0.11, pick(rng, [C.clothRed, C.hay, C.crop, C.pumpkin]), { detail: 1 });
    for (let i = 0; i < 3; i++) b.box('wood', 1.9, 0.3 + (i === 2 ? 0.6 : 0), -0.4 + (i % 2) * 0.7, 0.6, 0.6, 0.6, C.wood, { ry: i * 0.4 });
    b.frame();
    this.boxAt(site, mx, mz, 1.35, 0.5, myaw, my - 1, my + 1.0, true);

    // notice board by the road in
    const [nx, nz] = spot(p.gate + 0.16, 12);
    const ny = this.ground(site, nx, nz);
    const nyaw = Math.atan2(-nx, -nz);
    b.frame(nx, ny, nz, nyaw);
    for (const s of [-0.75, 0.75]) b.box('wood', s, 0.9, 0, 0.12, 1.9, 0.12, C.woodDark);
    b.box('wood', 0, 1.45, 0, 1.6, 0.95, 0.08, C.wood);
    for (let i = 0; i < 4; i++) b.box('cloth', -0.55 + i * 0.37, 1.4 + (i % 2) * 0.12, 0.06, 0.26, 0.34, 0.02, C.cloth, { rz: (rng() - 0.5) * 0.3 });
    b.box('roof', 0, 2.02, 0, 1.9, 0.1, 0.5, C.slate, { rx: 0.25 });
    b.frame();
    this.boxAt(site, nx, nz, 0.85, 0.1, nyaw, ny - 1, ny + 1.9, false);
    this.interact(site, nx, ny + 1.3, nz, 2.6, () => `Read the notices of ${p.name}`, () => this.game.readNotice(p));

    for (let i = 0; i < 4; i++) {
      const [lx, lz] = spot(p.gate + 0.45 + (i / 4) * TAU, 11.5);
      this.lantern(site, b, lx, lz);
    }

    // fences and a vegetable plot
    for (let i = 0; i < p.slots.length; i++) {
      if (rng() < 0.45) continue;
      const a = p.slots[i].a + Math.PI / (p.slots.length + 1);
      if (Math.abs(Math.atan2(Math.sin(a - p.gate), Math.cos(a - p.gate))) < 0.4) continue;
      for (let k = 0; k < 4; k++) {
        const aa = a - 0.09 + k * 0.06;
        const [x, z] = spot(aa, 31);
        const y = this.ground(site, x, z);
        b.frame(x, y, z, -aa);
        b.box('wood', 0, 0.45, 0, 0.14, 1.0, 0.14, C.woodDark);
        for (const h of [0.42, 0.75]) b.box('wood', 0, h, 0.93, 0.07, 0.1, 1.9, C.wood);
        b.frame();
      }
    }
    const [gx, gz] = spot(a0, 33);
    const gy = this.ground(site, gx, gz);
    b.frame(gx, gy, gz, -a0);
    b.box('wood', 0, -0.1, 0, 7, 0.3, 6, C.dirt);
    for (let r = 0; r < 5; r++) {
      for (let k = 0; k < 8; k++) {
        const x = -2.8 + r * 1.4, z = -2.45 + k * 0.7;
        if (r === 4) b.ball('cloth', x, 0.22, z, 0.2 + rng() * 0.09, C.pumpkin, { detail: 1, sy: 0.75 });
        else b.add('cloth', new THREE.ConeGeometry(0.17, 0.4 + rng() * 0.35, 5), x, 0.28, z, C.crop, { ry: rng() * 3 });
      }
    }
    b.frame();

    const points = doors.concat([
      { x: p.x + wx + 1.8, z: p.z + wz }, { x: p.x + fx + 1.7, z: p.z + fz + 0.6 },
      { x: p.x + mx * 0.78, z: p.z + mz * 0.78 }, { x: p.x + nx * 0.85, z: p.z + nz * 0.85 }, { x: p.x, z: p.z },
    ]);
    site.villagers = true;
    this.villagers.spawn(p.id, p, points, { x: p.x + fx, z: p.z + fz }, 5);
  }

  // ------------------------------------------------------------------ ruins
  brokenWall(site, b, x0, z0, x1, z1, hMin, hMax, rng) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 1.5));
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    let h = range(rng, hMin, hMax);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      h = clamp(h + (rng() - 0.5) * 1.6, hMin, hMax);
      const y = this.ground(site, x, z);
      const col = pick(rng, STONES);
      b.box('stone', x, y + h / 2 - 0.4, z, len / n + 0.04, h + 0.8, 0.8, col, { ry: yaw });
      if (rng() < 0.6) b.box('stone', x, y + h + 0.05, z, len / n * 0.9, 0.18, 0.84, C.moss, { ry: yaw });
      this.boxAt(site, x, z, len / n / 2 + 0.02, 0.4, yaw, y - 2, y + h, true);
    }
  }

  column(site, b, x, z, h, rng, fallen = false) {
    const y = this.ground(site, x, z);
    b.box('stone', x, y + 0.1, z, 1.3, 0.55, 1.3, C.stoneDark);
    b.cyl('stone', x, y + 0.35, z, 0.46, 0.4, h, 9, C.stoneWarm);
    if (h > 3.6) b.box('stone', x, y + h + 0.5, z, 1.2, 0.34, 1.2, C.stone);
    else b.ball('stone', x, y + h + 0.3, z, 0.42, C.moss, { jitter: 0.3, seed: Math.floor(h * 100), sy: 0.6 });
    this.cylAt(site, x, z, 0.5, y - 1, y + h + 0.66, true);
    if (fallen) {
      const a = rng() * TAU;
      const fx = x + Math.cos(a) * 2.6, fz = z + Math.sin(a) * 2.6;
      const fy = this.ground(site, fx, fz);
      b.cyl('stone', fx, fy - 1.0, fz, 0.42, 0.4, 2.6, 9, C.stone, { rz: Math.PI / 2, ry: rng() * TAU });
      this.cylAt(site, fx, fz, 0.8, fy - 1, fy + 0.7, true);
    }
  }

  rubble(site, b, rng, count, radius) {
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU, d = 3 + rng() * radius;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const y = this.ground(site, x, z);
      b.box('stone', x, y + 0.08, z, 0.4 + rng() * 0.8, 0.3 + rng() * 0.4, 0.4 + rng() * 0.6, pick(rng, STONES),
        { ry: rng() * 3, rx: (rng() - 0.5) * 0.5, rz: (rng() - 0.5) * 0.5 });
    }
  }

  ruin(site, b) {
    const p = site.poi;
    const rng = site.rng;
    const variant = Math.floor(rng() * 3);
    const turn = p.rot;
    const at = (x, z) => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
    const wall = (ax, az, bx, bz, lo, hi) => this.brokenWall(site, b, ...at(ax, az), ...at(bx, bz), lo, hi, rng);
    this.rubble(site, b, rng, 24, 12);

    if (variant === 0) {
      // a keep with a standing tower; the chest waits on top
      wall(-8, -7, 8, -7, 1.0, 3.6);
      wall(8, -7, 8, 6, 0.8, 3.2);
      wall(-8, -7, -8, 7, 1.0, 3.8);
      wall(-8, 7, -3, 7, 0.8, 2.6);
      wall(2, 7, 8, 6, 0.8, 2.2);
      wall(-1, -7, -1, -1, 0.6, 1.8);
      const [tx, tz] = at(7.5, -6.5);
      const ty = this.ground(site, tx, tz);
      const h = 8 + Math.floor(rng() * 3);
      b.cyl('stone', tx, ty - 1, tz, 3.1, 2.75, h + 1, 14, C.stone);
      b.cyl('stone', tx, ty + h, tz, 3.0, 3.05, 0.35, 14, C.stoneDark);
      for (let i = 0; i < 10; i++) {
        if (rng() < 0.3) continue;
        const a = (i / 10) * TAU;
        b.box('stone', tx + Math.cos(a) * 2.75, ty + h + 0.75, tz + Math.sin(a) * 2.75, 0.5, 0.85, 0.8, C.stone, { ry: -a });
      }
      for (let i = 0; i < 3; i++) {
        const a = turn + 2.2 + i * 1.3;
        b.box('glow', tx + Math.cos(a) * 2.93, ty + 2.4 + i * 1.9, tz + Math.sin(a) * 2.93, 0.14, 0.8, 0.45, [0.03, 0.025, 0.02], { ry: -a });
      }
      this.cylAt(site, tx, tz, 2.95, ty - 2, ty + h + 0.35, true);
      this.chest(site, tx, ty + h + 0.35, tz, turn, `${p.id}:c0`, 'relic');
    } else if (variant === 1) {
      // a colonnade leading to an altar
      for (let i = 0; i < 5; i++) {
        for (const side of [-1, 1]) {
          const [x, z] = at(side * 3.6, -8 + i * 4);
          const broken = rng() < 0.4;
          this.column(site, b, x, z, broken ? 1 + rng() * 2 : 4.4, rng, broken && rng() < 0.6);
        }
      }
      for (let i = 0; i < 4; i += 2) {
        const [x, z] = at(-3.6, -6 + i * 4);
        if (rng() < 0.7) b.box('stone', x, this.ground(site, x, z) + 5.35, z, 0.9, 0.45, 4.6, C.stone, { ry: -turn });
      }
      const [ax, az] = at(0, 10);
      const ay = this.ground(site, ax, az);
      b.box('stone', ax, ay + 0.15, az, 4.2, 0.35, 3.2, C.stoneDark, { ry: -turn });
      b.box('stone', ax, ay + 0.5, az, 2.2, 0.4, 1.6, C.stoneWarm, { ry: -turn });
      this.boxAt(site, ax, az, 2.1, 1.6, -turn, ay - 1, ay + 0.33, true);
      this.boxAt(site, ax, az, 1.1, 0.8, -turn, ay - 1, ay + 0.7, true);
      this.chest(site, ax, ay + 0.7, az, -turn + Math.PI, `${p.id}:c0`, 'relic');
      wall(-7, 12.5, 7, 12.5, 1.0, 3.0);
    } else {
      // a great gate
      for (let i = 0; i < 3; i++) {
        const y = this.ground(site, 0, 0) + 0.14 + i * 0.26;
        b.box('stone', 0, y, 0, 11 - i * 1.4, 0.3, 7 - i * 1.3, i % 2 ? C.stone : C.stoneDark, { ry: -turn });
        this.boxAt(site, 0, 0, (11 - i * 1.4) / 2, (7 - i * 1.3) / 2, -turn, y - 2, y + 0.15, true);
      }
      const base = this.ground(site, 0, 0) + 0.8;
      for (const side of [-1, 1]) {
        const [x, z] = at(side * 3.1, 0);
        b.box('stone', x, base + 2.4, z, 1.5, 4.8, 1.5, C.stone, { ry: -turn });
        this.boxAt(site, x, z, 0.75, 0.75, -turn, base - 2, base + 4.8, true);
      }
      for (let i = 0; i <= 10; i++) {
        if (i === 7 && rng() < 0.8) continue;
        const a = (i / 10) * Math.PI;
        const [x, z] = at(Math.cos(a) * 3.1, 0);
        b.box('stone', x, base + 4.8 + Math.sin(a) * 2.4, z, 1.25, 0.95, 1.35, i === 5 ? C.stoneWarm : C.stone,
          { ry: -turn, rz: Math.PI / 2 + a });
      }
      wall(-9, 0.5, -4.2, 0, 0.8, 3.4);
      wall(4.2, 0, 9, -1, 0.6, 2.6);
      wall(-9, 0.5, -10, 7, 0.6, 2.2);
      const [cx, cz] = at(1.5, -8);
      this.chest(site, cx, this.ground(site, cx, cz), cz, -turn, `${p.id}:c0`, 'relic');
    }
  }

  sunken(site, b) {
    const p = site.poi;
    const rng = site.rng;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const x = Math.cos(a) * 7, z = Math.sin(a) * 7;
      const gy = this.ground(site, x, z);
      // a few columns still break the surface and give the place away
      const tall = i % 3 === 0;
      const h = tall ? -p.y - gy + 0.6 + rng() * 1.6 : 1.5 + rng() * 2.5;
      b.cyl('stone', x, gy - 0.5, z, 0.55, 0.45, h + 0.5, 9, C.stoneWarm);
      b.box('stone', x, gy + h + 0.1, z, 1.2, 0.3, 1.2, C.moss);
      this.cylAt(site, x, z, 0.55, gy - 2, gy + h + 0.25, true);
    }
    this.brokenWall(site, b, -5, -9, 5, -9.5, 0.6, 2.4, rng);
    this.rubble(site, b, rng, 18, 10);
    const y = this.ground(site, 0, 0);
    b.box('stone', 0, y + 0.25, 0, 3, 0.7, 2.4, C.stoneDark);
    this.boxAt(site, 0, 0, 1.5, 1.2, 0, y - 2, y + 0.6, true);
    this.chest(site, 0, y + 0.6, 0, p.rot, `${p.id}:c0`, 'relic');
    this.emitter(site, 'sparkle', 0, -p.y + 0.3, 0, 2.5, { color: [0.6, 1.8, 2.2], range: 90 });
  }

  // ------------------------------------------------------------------ beacon
  beacon(site, b) {
    const p = site.poi;
    const rng = site.rng;
    const lit = () => this.game.state.litBeacons.has(p.id);
    b.cyl('stone', 0, -2.2, 0, 4.8, 4.6, 2.55, 16, C.stoneDark);
    b.cyl('stone', 0, 0.35, 0, 3.6, 3.4, 0.4, 16, C.stone);
    this.cylAt(site, 0, 0, 4.6, -3, 0.35, true);
    this.cylAt(site, 0, 0, 3.4, -3, 0.75, true);
    b.cyl('stone', 0, 0.6, 0, 2.35, 2.05, 12.4, 14, C.stoneWarm);
    for (const h of [3.6, 7.2, 10.8]) b.cyl('stone', 0, h, 0, 2.42 - h * 0.025, 2.42 - h * 0.025, 0.34, 14, C.stoneDark);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      b.box('stone', Math.cos(a) * 2.5, 2.2, Math.sin(a) * 2.5, 0.9, 4.4, 0.7, C.stone, { ry: -a, rz: 0 });
      for (const h of [5.4, 9.0]) {
        const r = 2.34 - h * 0.022;
        b.box('window', Math.cos(a + 0.78) * r, h, Math.sin(a + 0.78) * r, 0.1, 0.9, 0.42, [1, 1, 1], { ry: -(a + 0.78) });
      }
    }
    b.cyl('stone', 0, 12.6, 0, 2.05, 2.75, 0.55, 14, C.stone);
    b.cyl('stone', 0, 13.15, 0, 2.8, 2.8, 0.35, 14, C.stoneDark);
    this.cylAt(site, 0, 0, 2.3, -2, 13.5, true);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      b.box('stone', Math.cos(a) * 2.5, 13.85, Math.sin(a) * 2.5, 0.34, 0.75, 0.34, C.stone, { ry: -a });
      b.box('wood', Math.cos(a) * 2.5, 14.28, Math.sin(a) * 2.5, 0.44, 0.14, 0.44, C.brass, { ry: -a });
    }
    b.cyl('wood', 0, 13.5, 0, 0.35, 0.3, 0.55, 8, C.brass);
    b.cyl('wood', 0, 14.0, 0, 0.3, 0.75, 0.35, 10, C.brass);
    this.cylAt(site, 0, 0, 0.55, 13.5, 14.3);
    for (let i = 0; i < 7; i++) {
      const a = rng() * TAU, d = 5.5 + rng() * 3;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      b.box('stone', x, this.ground(site, x, z) + 0.2, z, 0.8, 0.7 + rng(), 0.6, C.stoneDark, { ry: rng() * 3, rz: (rng() - 0.5) * 0.4 });
    }

    const crystalMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.4, 0.8), fog: false });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), crystalMat);
    crystal.scale.y = 1.6;
    crystal.position.y = 15.5;
    site.extra.push(crystal);
    const glowMat = new THREE.SpriteMaterial({ map: this.game.glow, color: 0x6a90ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const glow = new THREE.Sprite(glowMat);
    glow.position.y = 15.5;
    site.extra.push(glow);
    const light = this.light(site, 0, 15.6, 0, 0x88aaff, 16, 26, { always: true });
    const apply = () => {
      const on = lit();
      crystalMat.color.setRGB(...(on ? [5, 3.3, 1.2] : [0.3, 0.55, 1.1]));
      glowMat.color.setHex(on ? 0xffc060 : 0x5a80ee);
      light.color = on ? 0xffc070 : 0x6a90ff;
      light.intensity = on ? 60 : 14;
    };
    apply();
    let wasLit = lit();
    const animate = (dt, t) => {
      crystal.rotation.y += dt * (lit() ? 1.4 : 0.4);
      crystal.position.y = 15.5 + Math.sin(t * 1.6) * 0.16;
      glow.position.y = crystal.position.y;
      if (wasLit !== lit()) { wasLit = lit(); apply(); }
    };
    site.anim.push(animate);
    // the glimmer is visible from far away, well past the animation range
    const far = () => {
      glow.scale.setScalar(lit() ? 16 : 7);
      glowMat.opacity = lit() ? 0.85 : 0.6;
    };
    far();
    site.anim.push(far);
    this.emitter(site, 'sparkle', 0, 15.4, 0, 3, { color: [0.8, 1.2, 2.6], range: 70 });
    this.interact(site, 0, 14.6, 0, 3.4, () => (lit() ? null : 'Light the beacon'), () => this.game.lightBeacon(p), { height: 2.4, priority: 2 });
  }

  // ------------------------------------------------------------------ singing stones
  stones(site, b) {
    const p = site.poi;
    const rng = site.rng;
    const N = 5;
    const order = [0, 1, 2, 3, 4];
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const id = `${p.id}:s`;
    const solved = () => this.game.state.solved.has(id);
    const stones = [];
    let progress = 0, playing = -1, playClock = 0;

    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + p.rot;
      const x = Math.cos(a) * 7.5, z = Math.sin(a) * 7.5;
      const y = this.ground(site, x, z);
      const h = 2.3 + ((i * 7) % 5) * 0.28;
      b.box('stone', x, y + h / 2 - 0.3, z, 1.25, h + 0.4, 0.75, C.stoneDark, { ry: -a + Math.PI / 2, rz: (rng() - 0.5) * 0.12, shade: 0.1 });
      b.box('stone', x, y + h + 0.02, z, 1.05, 0.3, 0.6, C.moss, { ry: -a + Math.PI / 2 });
      this.boxAt(site, x, z, 0.62, 0.4, -a + Math.PI / 2, y - 1, y + h + 0.1, true);
      // the rune on the inner face
      const mat = new THREE.MeshBasicMaterial({ color: 0x223038 });
      const rune = new THREE.Group();
      const bar = (w, hh, ox, oy, rz = 0) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.04), mat);
        m.position.set(ox, oy, 0);
        m.rotation.z = rz;
        rune.add(m);
      };
      for (let k = 0; k <= i; k++) bar(0.5, 0.07, 0, -0.3 + k * 0.17, k % 2 ? 0.12 : -0.12);
      bar(0.07, 0.95, 0, 0.05);
      rune.position.set(x - Math.cos(a) * 0.42, y + h * 0.58, z - Math.sin(a) * 0.42);
      rune.rotation.y = -a - Math.PI / 2;
      site.extra.push(rune);
      stones.push({ mat, flash: 0, x, y, z });
      this.interact(site, x - Math.cos(a) * 0.9, y + 1.2, z - Math.sin(a) * 0.9, 1.9, () => 'Sound the stone', () => touch(i));
    }

    const py = this.ground(site, 0, 0);
    b.cyl('stone', 0, py - 0.3, 0, 1.25, 1.0, 0.8, 10, C.stone);
    b.cyl('stone', 0, py + 0.5, 0, 0.55, 0.7, 0.45, 10, C.stoneWarm);
    b.ball('glow', 0, py + 1.12, 0, 0.17, [0.5, 1.6, 2.2], { detail: 1 });
    this.cylAt(site, 0, 0, 1.0, py - 1, py + 0.95, true);

    const ring = (i, loud = 1) => {
      stones[i].flash = 1;
      this.game.sfx.note(i, { x: p.x + stones[i].x, z: p.z + stones[i].z }, loud);
      this.particles.burst(p.x + stones[i].x, p.y + stones[i].y + 2.2, p.z + stones[i].z, NOTE_COLORS[i], 16, 1.8, 0.14, 1);
    };
    const touch = (i) => {
      playing = -1;
      ring(i);
      if (solved()) return;
      if (order[progress] === i) progress++;
      else {
        progress = order[0] === i ? 1 : 0;
        if (!progress) this.game.stonesWrong();
      }
      if (progress === N) {
        progress = 0;
        this.game.solveStones(id, p);
      }
    };
    this.interact(site, 0, py + 1, 0, 2.5, () => 'Hear the song of the stones', () => {
      playing = 0;
      playClock = 0.2;
      progress = 0;
      this.game.stonesHint(solved());
    });
    site.anim.push((dt) => {
      if (playing >= 0) {
        playClock -= dt;
        if (playClock <= 0) {
          ring(order[playing], 0.85);
          playing++;
          playClock = 0.72;
          if (playing >= N) playing = -1;
        }
      }
      for (let i = 0; i < N; i++) {
        const s = stones[i];
        s.flash = Math.max(0, s.flash - dt * 1.1);
        const base = solved() ? 0.55 : 0.07;
        const k = base + s.flash * 1.5;
        s.mat.color.setRGB(NOTE_COLORS[i][0] * k, NOTE_COLORS[i][1] * k, NOTE_COLORS[i][2] * k);
      }
    });
    // the chest rises out of the ground once the song is answered
    if (solved()) this.chest(site, 0, this.ground(site, 0, 3), 3, p.rot, `${p.id}:c0`, 'stones');
    else site.onSolved = () => {
      this.unload(p.id);
      this.load(p);
    };
  }

  // ------------------------------------------------------------------ camp
  camp(site, b) {
    const p = site.poi;
    const rng = site.rng;
    this.campfire(site, b, 0, 0);
    const a = p.rot;
    const tx = Math.cos(a) * 4.2, tz = Math.sin(a) * 4.2;
    const ty = this.ground(site, tx, tz);
    const tyaw = Math.atan2(-tx, -tz);
    b.frame(tx, ty, tz, tyaw);
    for (const s of [-1, 1]) b.box('cloth', s * 0.82, 0.86, 0, 0.07, 2.35, 2.8, pick(rng, [C.clothRed, C.clothBlue, C.cloth]), { rz: s * 0.76 });
    b.triangle('cloth', [-1.55, 0, -1.38], [0, 1.72, -1.38], [1.55, 0, -1.38], C.cloth);
    b.box('wood', 0, 1.75, 0, 0.08, 0.08, 3.1, C.woodDark);
    for (const s of [-1.45, 1.45]) b.box('wood', 0, 0.85, s, 0.07, 1.8, 0.07, C.woodDark);
    b.box('cloth', 0, 0.06, 0, 1.5, 0.12, 2.2, C.hay);
    b.frame();
    this.boxAt(site, tx, tz, 1.3, 1.4, tyaw, ty - 1, ty + 0.5, true, 1.2);
    for (const k of [1.7, 4.2]) {
      const lx = Math.cos(a + k) * 2.2, lz = Math.sin(a + k) * 2.2;
      b.frame(lx, this.ground(site, lx, lz), lz, -(a + k) + Math.PI / 2);
      b.cyl('wood', 0, 0.23, 0, 0.26, 0.26, 1.8, 8, C.wood, { rz: Math.PI / 2 });
      b.frame();
    }
    const cx = Math.cos(a + 3) * 5, cz = Math.sin(a + 3) * 5;
    const cy = this.ground(site, cx, cz);
    b.box('wood', cx, cy + 0.35, cz, 0.75, 0.75, 0.75, C.wood, { ry: 0.3 });
    b.cyl('wood', cx + 0.9, cy, cz + 0.2, 0.33, 0.33, 0.9, 9, C.woodDark);
    this.boxAt(site, cx, cz, 0.4, 0.4, 0.3, cy - 1, cy + 0.75, true);
    if (rng() < 0.45) {
      const kx = Math.cos(a - 1.7) * 4.6, kz = Math.sin(a - 1.7) * 4.6;
      this.chest(site, kx, this.ground(site, kx, kz), kz, Math.atan2(-kx, -kz), `${p.id}:c0`, 'supplies');
    }
    if (rng() < 0.55) {
      site.villagers = true;
      this.villagers.spawn(p.id, p, [{ x: p.x + 1.8, z: p.z + 0.5 }, { x: p.x - 1.5, z: p.z + 1.6 }, { x: p.x + tx * 0.6, z: p.z + tz * 0.6 }], { x: p.x, z: p.z }, 1);
    }
  }

  // ------------------------------------------------------------------ windrun
  trial(site, b) {
    const p = site.poi;
    const rng = site.rng;
    const id = `${p.id}:t`;
    const y0 = this.ground(site, 0, 0);
    b.cyl('stone', 0, y0 - 0.5, 0, 1.3, 1.1, 0.9, 8, C.stoneDark);
    const cols = [C.clothRed, C.clothBlue, C.hay, C.green];
    for (let i = 0; i < 4; i++) {
      b.cyl('wood', 0, y0 + 0.4 + i * 0.85, 0, 0.42 - i * 0.03, 0.4 - i * 0.03, 0.8, 8, cols[(i + Math.floor(rng() * 4)) % 4]);
    }
    for (const s of [-1, 1]) b.box('wood', s * 0.95, y0 + 3.3, 0, 1.4, 0.5, 0.12, C.clothRed, { rz: s * 0.28 });
    b.ball('glow', 0, y0 + 4.1, 0, 0.24, [0.8, 2.4, 2.8], { detail: 1 });
    this.cylAt(site, 0, 0, 0.5, y0 - 1, y0 + 3.9);

    // a wind vent to get aloft
    const vx = Math.cos(p.rot) * 4.5, vz = Math.sin(p.rot) * 4.5;
    const vy = this.ground(site, vx, vz);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      b.ball('stone', vx + Math.cos(a) * 1.9, vy + 0.1, vz + Math.sin(a) * 1.9, 0.33, C.stone, { jitter: 0.25, seed: i + 3, sy: 0.7 });
    }
    this.updraft(site, vx, vy, vz, 2.3, 34, 13);
    this.emitter(site, 'vent', vx, vy, vz, 24, { radius: 2.1, range: 160 });

    // lay the course towards the lowest ground around
    let dir = 0, lowest = Infinity;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      let s = 0;
      for (const d of [60, 110, 170]) s += Math.max(0, this.world.height(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d));
      if (s < lowest) { lowest = s; dir = a; }
    }
    const bend = (rng() - 0.5) * 0.28;
    let x = vx, z = vz, a = dir, h = vy + 26;
    const rings = [];
    const ringGeo = new THREE.TorusGeometry(3.1, 0.2, 8, 36);
    for (let i = 0; i < 7; i++) {
      x += Math.cos(a) * 24;
      z += Math.sin(a) * 24;
      h = Math.max(h - (i ? 4.6 : 1.5), this.ground(site, x, z) + 4, -p.y + 4);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd880, fog: true });
      const mesh = new THREE.Mesh(i ? ringGeo.clone() : ringGeo, mat);
      mesh.position.set(x, h, z);
      mesh.rotation.y = -a + Math.PI / 2;
      site.extra.push(mesh);
      rings.push({ mesh, mat, x: p.x + x, y: p.y + h, z: p.z + z });
      a += bend;
    }

    let active = false, next = 0, clock = 0;
    const done = () => this.game.state.solved.has(id);
    this.interact(site, 0, y0 + 1.2, 0, 2.8, () => (active ? null : done() ? 'Fly the windrun again' : 'Begin the windrun'), () => {
      active = true;
      next = 0;
      clock = 60;
      this.game.trialStarted();
    });
    site.anim.push((dt, t, player) => {
      if (active) {
        clock -= dt;
        const r = rings[next];
        if (Math.hypot(player.x - r.x, player.y + 0.9 - r.y, player.z - r.z) < 3.5) {
          next++;
          this.game.trialRing(next, rings.length, r);
          if (next >= rings.length) {
            active = false;
            this.game.trialDone(id, p, r);
          }
        } else if (clock <= 0) {
          active = false;
          this.game.trialFailed();
        }
        this.game.trialClock = active ? { time: clock, next, total: rings.length, target: rings[Math.min(next, rings.length - 1)] } : null;
      }
      rings.forEach((r, i) => {
        r.mesh.rotation.z += dt * (i === next && active ? 1.6 : 0.25);
        if (!active) r.mat.color.setRGB(1.0, 0.82, 0.42);
        else if (i < next) r.mat.color.setRGB(0.5, 1.6, 0.7);
        else if (i === next) r.mat.color.setRGB(4, 2.6, 0.7).multiplyScalar(0.8 + Math.sin(t * 7) * 0.2);
        else r.mat.color.setRGB(0.5, 1.2, 1.6);
      });
    });
  }

  // ------------------------------------------------------------------ statue
  statue(site, b) {
    const p = site.poi;
    const yaw = p.rot;
    const y = this.ground(site, 0, 0);
    b.frame(0, y, 0, yaw);
    b.box('stone', 0, 0.15, 0, 3.4, 0.7, 3.4, C.stoneDark);
    b.box('stone', 0, 0.9, 0, 2.0, 0.9, 2.0, C.stone);
    b.cyl('stone', 0, 1.3, 0, 0.85, 0.42, 2.5, 10, C.stoneWarm);
    b.ball('stone', 0, 3.75, 0, 0.5, C.stoneWarm, { detail: 1 });
    b.ball('stone', 0, 4.35, 0.05, 0.3, C.stone, { detail: 1 });
    b.add('stone', new THREE.ConeGeometry(0.45, 0.9, 10), 0, 4.62, -0.06, C.stoneWarm, { rx: -0.22 });
    b.box('stone', 0.5, 3.6, 0.35, 0.22, 0.22, 0.95, C.stoneWarm, { rx: -0.55 });
    b.box('stone', -0.42, 3.15, 0.3, 0.2, 0.2, 0.8, C.stoneWarm, { rx: 0.35 });
    b.box('wood', 0.5, 3.9, 0.82, 0.34, 0.06, 0.34, C.brass);
    b.box('glow', 0.5, 3.66, 0.82, 0.22, 0.36, 0.22, [2.6, 1.8, 0.7]);
    b.box('wood', 0.5, 3.44, 0.82, 0.3, 0.06, 0.3, C.brass);
    b.frame();
    this.boxAt(site, 0, 0, 1.7, 1.7, yaw, y - 2, y + 0.5, true);
    this.boxAt(site, 0, 0, 1.0, 1.0, yaw, y - 2, y + 1.35, true);
    this.cylAt(site, 0, 0, 0.6, y, y + 4.4, true);
    this.light(site, Math.sin(yaw) * 0.9, y + 3.7, Math.cos(yaw) * 0.9, 0xffc070, 8, 11, { always: true });
    this.interact(site, Math.sin(yaw) * 2, y + 1.2, Math.cos(yaw) * 2, 2.6, () => 'Read the inscription', () => this.game.readStatue(p));
  }
}
