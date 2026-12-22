// Villagers potter between the well, their doors and the stall, and gather at the fire by night.
import { Character } from './character.js';
import { pushOut } from '../world/colliders.js';
import { rngAt, pick, dampAngle } from '../core/math.js';

const NAMES = ['Ansel', 'Bryony', 'Corin', 'Della', 'Emmet', 'Faye', 'Garrick', 'Hazel', 'Ivo', 'Junie', 'Kestrel', 'Linnet', 'Marlo', 'Nettle', 'Orrin', 'Pip', 'Quenby', 'Rowan', 'Sable', 'Tamsin', 'Ulla', 'Vesna', 'Wilf', 'Yarrow'];
const ROLES = ['the herbalist', 'the carter', 'the weaver', 'the baker', 'the carpenter', 'the shepherd', 'the beekeeper'];
const TUNICS = [0x8a4b3a, 0x52704a, 0x45608a, 0x8c7040, 0x6b4a7a, 0x3d6a6c, 0x9a5668];
const SKINS = [0xf1c9a5, 0xe0a97e, 0xc08660, 0x8c5a3c, 0xf5d5bb];
const HAIR = [0x2a1a12, 0x6a3c20, 0xb07a3a, 0x9a9a98, 0x161212, 0x8a3a1c];

export class Villagers {
  constructor(scene, world, colliders, interactions, game) {
    Object.assign(this, { scene, world, colliders, interactions, game });
    this.groups = new Map();
  }

  spawn(siteId, poi, points, fire, count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const rng = rngAt(poi.seed, 900 + i);
      const palette = {
        skin: pick(rng, SKINS), tunic: pick(rng, TUNICS), trim: 0xd9c490, legs: 0x4c4038, boots: 0x4a3526,
        hair: pick(rng, HAIR), hood: pick(rng, TUNICS), pack: 0x7a5535, scarf: 0x888888,
      };
      const char = new Character(palette, { hat: Math.floor(rng() * 3) });
      const scale = 0.9 + rng() * 0.14;
      char.root.scale.setScalar(scale);
      this.scene.add(char.root);
      const start = points[(i * 3 + 1) % points.length];
      const v = {
        poi, index: i, char, points, fire, rng,
        name: NAMES[(poi.seed + i * 7) % NAMES.length],
        role: poi.type === 'camp' ? 'a wanderer' : ROLES[(poi.seed + i * 3) % ROLES.length],
        x: start.x, z: start.z, yaw: rng() * 6.28, target: start, wait: 1 + rng() * 5, stuck: 0, waved: false, wave: 0, speaking: false,
      };
      v.item = this.interactions.add({
        x: v.x, y: 0, z: v.z, radius: 2.4, priority: 0.6,
        label: () => `Talk to ${v.name}`,
        action: () => this.game.talk(v),
      });
      list.push(v);
    }
    this.groups.set(siteId, list);
  }

  remove(siteId) {
    for (const v of this.groups.get(siteId) || []) {
      v.char.dispose();
      this.interactions.remove(v.item);
    }
    this.groups.delete(siteId);
  }

  dispose() {
    for (const id of [...this.groups.keys()]) this.remove(id);
  }

  update(dt, player, hour) {
    const night = hour >= 20.5 || hour < 6;
    for (const list of this.groups.values()) {
      for (const v of list) {
        const dp = Math.hypot(player.x - v.x, player.z - v.z);
        const root = v.char.root;
        root.visible = dp < 170;
        let speed = 0, state = 'ground', face = null;
        if (dp < 3.6 || v.speaking) {
          face = Math.atan2(player.x - v.x, player.z - v.z);
          if (!v.waved && !v.speaking) { v.waved = true; v.wave = 1.4; }
        } else {
          if (dp > 9) v.waved = false;
          if (night) {
            const a = (v.index / 5) * Math.PI * 2 + 0.7;
            const seat = { x: v.fire.x + Math.cos(a) * 2.0, z: v.fire.z + Math.sin(a) * 2.0 };
            v.target = seat;
            v.wait = 0;
          }
          const dx = v.target.x - v.x, dz = v.target.z - v.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.45 && v.wait <= 0) {
            speed = 1.35;
            face = Math.atan2(dx, dz);
          } else if (night && d <= 0.9) {
            state = 'sit';
            face = Math.atan2(v.fire.x - v.x, v.fire.z - v.z);
          } else if (!night) {
            if (v.wait <= 0) {
              v.wait = 2 + v.rng() * 8;
              v.target = v.points[Math.floor(v.rng() * v.points.length)];
            }
            v.wait -= dt;
          }
        }
        if (v.wave > 0) { v.wave -= dt; state = 'wave'; speed = 0; }
        if (face !== null) v.yaw = dampAngle(v.yaw, face, 7, dt);
        const y = this.world.groundHeight(v.x, v.z);
        if (speed > 0) {
          const ox = v.x, oz = v.z;
          let nx = v.x + Math.sin(v.yaw) * speed * dt, nz = v.z + Math.cos(v.yaw) * speed * dt;
          for (const k of this.colliders.query(nx, nz, 2)) {
            if (k.y1 < y + 0.4 || k.y0 > y + 1.6) continue;
            const hit = pushOut(k, nx, nz, 0.32);
            if (hit) {
              // slide along the obstacle and drift sideways around it
              nx = hit.x - hit.nz * speed * dt * 0.7;
              nz = hit.z + hit.nx * speed * dt * 0.7;
            }
          }
          v.x = nx; v.z = nz;
          v.stuck = Math.hypot(nx - ox, nz - oz) < speed * dt * 0.35 ? v.stuck + dt : 0;
          if (v.stuck > 1.5) {
            v.stuck = 0;
            v.target = v.points[Math.floor(v.rng() * v.points.length)];
          }
        }
        root.position.set(v.x, y, v.z);
        root.rotation.y = v.yaw;
        v.item.x = v.x; v.item.y = y + 1.2; v.item.z = v.z;
        if (root.visible) v.char.animate(dt, { state, speed });
      }
    }
  }
}
