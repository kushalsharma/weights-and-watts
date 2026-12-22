// Things scattered over the wilds: star shards, herbs, natural wind vents and fallen stars.
import * as THREE from 'three';
import { Builder } from '../world/build.js';
import { lambert } from '../render/shared.js';
import { rngAt, linHex, TAU } from '../core/math.js';

const CELL = 96;
export const HERB_INFO = {
  sunpetal: { label: 'sunpetal', color: [2.2, 1.6, 0.2] },
  glowcap: { label: 'glowcap', color: [0.3, 1.8, 2.0] },
  moonreed: { label: 'moonreed', color: [1.2, 1.3, 2.2] },
};

export class Pickups {
  constructor({ scene, world, colliders, particles, interactions, updrafts, glow, game }) {
    Object.assign(this, { scene, world, colliders, particles, interactions, updrafts, glow, game });
    this.cells = new Map();
    this.queue = [];
    this.picked = new Set();
    this.falls = [];
    this.scan = 0;

    this.shardGeo = new THREE.OctahedronGeometry(0.3);
    this.shardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.4, 0.9) });
    this.glowMat = new THREE.SpriteMaterial({ map: glow, color: 0xffcc66, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75, fog: false });
    this.pillarGeo = new THREE.CylinderGeometry(0.09, 0.2, 11, 6, 1, true);
    this.pillarGeo.translate(0, 5.5, 0);
    this.pillarMat = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.beamGeo = new THREE.CylinderGeometry(0.5, 1.1, 260, 10, 1, true);
    this.beamGeo.translate(0, 130, 0);
    // soft-edged: bright where we look through the middle, gone at the rim and at the top
    this.beamMat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main() {
          float core = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 3.0 );
          float fade = pow( 1.0 - vUv.y, 1.8 ) * smoothstep( 0.0, 0.012, vUv.y );
          gl_FragColor = vec4( vec3( 0.55, 0.78, 1.0 ) * core * fade * 0.6, 1.0 );
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });

    this.herbMat = lambert({ vertexColors: true, side: THREE.DoubleSide }, {});
    this.capMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.herbGeo = this.makeHerbs();
  }

  makeHerbs() {
    const make = (fn) => {
      const b = new Builder();
      fn(b);
      return b.build({ char: this.herbMat, glow: this.capMat });
    };
    const stem = linHex(0x567c2e);
    return {
      sunpetal: make((b) => {
        for (const [x, z, h] of [[0, 0, 0.62], [0.22, 0.12, 0.45], [-0.18, 0.16, 0.5]]) {
          b.cyl('char', x, 0, z, 0.025, 0.02, h, 4, stem);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            b.box('glow', x + Math.cos(a) * 0.09, h + 0.02, z + Math.sin(a) * 0.09, 0.13, 0.02, 0.07, [1.5, 1.05, 0.08], { ry: -a });
          }
          b.ball('char', x, h + 0.03, z, 0.05, linHex(0xa85a18));
        }
        b.box('char', 0.1, 0.1, -0.08, 0.3, 0.02, 0.09, stem, { ry: 0.6, rz: 0.4 });
      }),
      glowcap: make((b) => {
        for (const [x, z, s] of [[0, 0, 1], [0.24, 0.1, 0.68], [-0.14, 0.2, 0.55]]) {
          b.cyl('char', x, 0, z, 0.055 * s, 0.04 * s, 0.3 * s, 6, linHex(0xe8e2cc));
          b.add('glow', new THREE.SphereGeometry(0.17 * s, 10, 5, 0, TAU, 0, Math.PI / 2), x, 0.28 * s, z, [0.18, 1.0, 1.15]);
        }
      }),
      moonreed: make((b) => {
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4, d = 0.05 + (i % 3) * 0.06;
          const h = 0.65 + ((i * 5) % 4) * 0.12;
          b.box('char', Math.cos(a) * d, h / 2, Math.sin(a) * d, 0.03, h, 0.012, linHex(0x93a58a), { ry: a, rz: (i % 2 ? 0.1 : -0.1) });
          if (i % 2 === 0) b.ball('glow', Math.cos(a) * d * 1.8, h, Math.sin(a) * d * 1.8, 0.055, [1.0, 1.15, 1.9], { sy: 2 });
        }
      }),
    };
  }

  makeShard(x, y, z, value, id, pillar = true) {
    const group = new THREE.Group();
    const gem = new THREE.Mesh(this.shardGeo, this.shardMat);
    gem.scale.y = 1.55;
    const halo = new THREE.Sprite(this.glowMat);
    halo.scale.setScalar(2.1);
    group.add(gem, halo);
    if (pillar) {
      const p = new THREE.Mesh(this.pillarGeo, this.pillarMat);
      group.add(p);
    }
    group.position.set(x, y, z);
    this.scene.add(group);
    return { group, gem, x, y, z, value, id };
  }

  loadCell(i, j) {
    const world = this.world;
    const rng = rngAt(world.seed, i, j, 555);
    const cell = { i, j, shard: null, herbs: [], vent: null };
    const rx = () => (i + rng()) * CELL, rz = () => (j + rng()) * CELL;
    const inPoi = (x, z) => world.poisNearCell(x, z).some((p) => Math.hypot(x - p.x, z - p.z) < p.r);

    // a star shard, preferring the high places and the deep ones
    const roll = rng();
    if (roll < 0.3) {
      let best = null, score = -Infinity;
      for (let k = 0; k < 7; k++) {
        const x = rx(), z = rz();
        const h = world.height(x, z);
        const s = h < -2.5 ? 40 + rng() * 30 : h + rng() * 12;
        if (s > score && !inPoi(x, z)) { score = s; best = { x, z, h }; }
      }
      const id = `w:${i},${j}`;
      if (best && !this.game.state.taken.has(id)) {
        const deep = best.h < -2.5;
        cell.shard = this.makeShard(best.x, world.groundHeight(best.x, best.z) + (deep ? 0.8 : 1.1), best.z, 1, id, !deep);
      }
    }

    // herbs grow in little stands
    for (let c = 0; c < 2; c++) {
      const cx = rx(), cz = rz();
      const h = world.height(cx, cz);
      if (h < 0.25 || h > 90 || inPoi(cx, cz)) continue;
      const biome = world.biomeAt(cx, cz, h);
      let type = null;
      if (h < 1.6) type = 'moonreed';
      else if ([1, 2, 4, 7].includes(biome)) type = 'glowcap';
      else if ([0, 5, 6].includes(biome)) type = 'sunpetal';
      if (!type || rng() < 0.25) continue;
      const n = 2 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const x = cx + (rng() - 0.5) * 6, z = cz + (rng() - 0.5) * 6;
        const id = `h:${i},${j},${c},${k}`;
        const y = world.groundHeight(x, z);
        if (y < 0.05 || this.picked.has(id) || world.normalAt(x, z).y < 0.75) continue;
        const mesh = this.herbGeo[type].clone();
        mesh.position.set(x, y - 0.02, z);
        mesh.rotation.y = rng() * TAU;
        mesh.scale.setScalar(0.85 + rng() * 0.4);
        this.scene.add(mesh);
        const herb = { mesh, type, id, x, y, z };
        herb.item = this.interactions.add({
          x, y: y + 0.4, z, radius: 1.7, label: () => `Pick ${HERB_INFO[type].label}`,
          action: () => {
            this.picked.add(id);
            this.removeHerb(cell, herb);
            this.game.pickHerb(type, herb);
          },
        });
        cell.herbs.push(herb);
      }
    }

    // a place where the wind rises on its own
    if (rng() < 0.11) {
      const x = rx(), z = rz();
      const y = world.groundHeight(x, z);
      if (y > 2 && world.normalAt(x, z, 2).y > 0.9 && !inPoi(x, z)) {
        const u = { x, y, z, radius: 2.6, height: 30, strength: 11 };
        const e = { type: 'vent', x, y, z, rate: 16, radius: 2.4, range: 170 };
        this.updrafts.add(u);
        this.particles.emitters.add(e);
        cell.vent = { u, e };
      }
    }
    return cell;
  }

  removeHerb(cell, herb) {
    this.scene.remove(herb.mesh);
    this.interactions.remove(herb.item);
    cell.herbs.splice(cell.herbs.indexOf(herb), 1);
  }

  unloadCell(cell) {
    if (cell.shard) this.scene.remove(cell.shard.group);
    for (const h of cell.herbs) {
      this.scene.remove(h.mesh);
      this.interactions.remove(h.item);
    }
    if (cell.vent) {
      this.updrafts.delete(cell.vent.u);
      this.particles.emitters.delete(cell.vent.e);
    }
  }

  // A star comes down somewhere nearby; its pieces fade at dawn.
  dropStar(player) {
    let x = 0, z = 0, h = -99;
    for (let k = 0; k < 20 && h < 0.5; k++) {
      const a = Math.random() * TAU, d = 130 + Math.random() * 230;
      x = player.x + Math.cos(a) * d;
      z = player.z + Math.sin(a) * d;
      h = this.world.groundHeight(x, z);
    }
    if (h < 0.5) return null;
    const trail = new THREE.Mesh(this.shardGeo, this.shardMat);
    trail.scale.set(2.5, 2.5, 2.5);
    const halo = new THREE.Sprite(this.glowMat);
    halo.scale.setScalar(9);
    trail.add(halo);
    this.scene.add(trail);
    const from = new THREE.Vector3(x + 380, h + 420, z - 250);
    const fall = { x, y: h, z, t: 0, trail, from, shard: null, beam: null };
    this.falls.push(fall);
    return fall;
  }

  clearFall(fall) {
    if (fall.trail) this.scene.remove(fall.trail);
    if (fall.shard) this.scene.remove(fall.shard.group);
    if (fall.beam) this.scene.remove(fall.beam);
    this.falls.splice(this.falls.indexOf(fall), 1);
  }

  update(dt, player, time, night) {
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.5;
      const pi = Math.floor(player.x / CELL), pj = Math.floor(player.z / CELL);
      for (const [key, cell] of this.cells) {
        if (Math.abs(cell.i - pi) > 4 || Math.abs(cell.j - pj) > 4) {
          this.unloadCell(cell);
          this.cells.delete(key);
        }
      }
      this.queue.length = 0;
      for (let r = 0; r <= 3; r++) {
        for (let j = pj - r; j <= pj + r; j++) {
          for (let i = pi - r; i <= pi + r; i++) {
            if (Math.max(Math.abs(i - pi), Math.abs(j - pj)) === r && !this.cells.has(i + ',' + j)) this.queue.push([i, j]);
          }
        }
      }
    }
    for (let k = 0; k < 2 && this.queue.length; k++) {
      const [i, j] = this.queue.shift();
      if (!this.cells.has(i + ',' + j)) this.cells.set(i + ',' + j, this.loadCell(i, j));
    }

    const collect = (s) => {
      s.gem.rotation.y += dt * 1.8;
      s.group.position.y = s.y + Math.sin(time * 2 + s.x) * 0.14;
      const dx = s.x - player.x, dz = s.z - player.z, dy = s.y - (player.y + 0.9);
      if (dx * dx + dz * dz + dy * dy < 1.7 * 1.7) {
        this.scene.remove(s.group);
        this.particles.burst(s.x, s.y, s.z, [3, 2.2, 0.8], 46, 3.5, 0.2, 1.3);
        this.game.takeShard(s);
        return true;
      }
      return false;
    };
    for (const cell of this.cells.values()) {
      if (cell.shard && collect(cell.shard)) cell.shard = null;
    }
    this.capMat.color.setScalar(0.55 + night * 1.7);

    for (const fall of [...this.falls]) {
      fall.t += dt;
      if (fall.trail) {
        const k = Math.min(1, fall.t / 3.2);
        fall.trail.position.set(
          fall.from.x + (fall.x - fall.from.x) * k, fall.from.y + (fall.y - fall.from.y) * k, fall.from.z + (fall.z - fall.from.z) * k);
        for (let i = 0; i < 4; i++) {
          this.particles.spawn('glow', fall.trail.position.x + (Math.random() - 0.5) * 2, fall.trail.position.y + (Math.random() - 0.5) * 2, fall.trail.position.z + (Math.random() - 0.5) * 2,
            { life: 0.9 + Math.random() * 0.7, size: 3 + Math.random() * 3, color: [1.6, 2.0, 3.2], alpha: 0.5, grow: -0.6 });
        }
        if (k >= 1) {
          this.scene.remove(fall.trail);
          fall.trail = null;
          this.particles.burst(fall.x, fall.y + 1, fall.z, [2, 2.4, 4], 90, 12, 0.6, 2);
          fall.shard = this.makeShard(fall.x, fall.y + 1.2, fall.z, 3, null, false);
          fall.beam = new THREE.Mesh(this.beamGeo, this.beamMat);
          fall.beam.position.set(fall.x, fall.y, fall.z);
          this.scene.add(fall.beam);
          this.game.starLanded(fall);
        }
      } else if (fall.shard && collect(fall.shard)) {
        fall.shard = null;
        this.clearFall(fall);
      } else if (night < 0.15 || Math.hypot(fall.x - player.x, fall.z - player.z) > 1200) {
        this.clearFall(fall);
        this.game.starFaded();
      }
    }
  }

  // Shards near enough to appear on the compass once the Moth constellation is lit.
  nearbyShards(p, radius) {
    const out = [];
    for (const c of this.cells.values()) {
      if (c.shard && Math.hypot(c.shard.x - p.x, c.shard.z - p.z) < radius) out.push(c.shard);
    }
    return out;
  }

  dispose() {
    for (const c of this.cells.values()) this.unloadCell(c);
    this.cells.clear();
    for (const f of [...this.falls]) this.clearFall(f);
  }
}
