// Villagers: they keep stalls, stroll between houses, sit by the fire at night and turn to greet you.
import { bodyGeo } from '../entities/sculpt.js';
import { Rig, peopleMat, palette, pose, CH } from '../entities/humanoid.js';
import * as Pz from '../player/poses.js';
import { U } from '../render/glsl.js';
import { RNG, damp, angDiff, TAU, sat } from '../core/rand.js';
const SKIN = [0xc98f6b, 0x8a5a3c, 0xe0ac86, 0x5f3d2a, 0xb87c56, 0xf0c6a0], HAIR = [0x2a1a12, 0x5a3a22, 0x8a5a2a, 0x1a1614, 0x9a8a7a, 0xb06a30], CLO = [0x5b6f7c, 0x7d5a48, 0x6b7a44, 0x8a4a42, 0x4a5a80, 0x9a7a3c, 0x6a4a6a, 0x3f6f66], TRI = [0xd9a441, 0xc9c0a8, 0xb5523a, 0x5f8a8a, 0xe0d2a0, 0x8fa05a];
export class Villagers {
  constructor(g) { this.g = g; this.list = []; this.geo = []; this.mats = []; for (let i = 0; i < 3; i++) g.pool.run('body', { name: 'villager' + i }, 700, (d) => { this.geo[i] = bodyGeo(d); }); }
  addSite(s) { for (const n of s.npcs || []) { const f = s.f, r = new RNG(n.seed); this.list.push({ ...n, id: f.id + ':n' + n.seed, x: n.x + f.x, y: n.y + f.y, z: n.z + f.z, hx: n.x + f.x, hz: n.z + f.z, hyaw: n.yaw, s, r, t: r.range(0, 99), tm: r.range(1, 6), sp: 0, ph: 0, st: 'stay', rumours: 0, P: pose(), Q: pose(), w: 0, scale: r.range(0.93, 1.05), look: 0 }); } }
  dropSite(s) { for (const n of this.list) if (n.s === s) this.hide(n); this.list = this.list.filter((n) => n.s !== s); }
  hide(n) { if (n.rig) { this.g.scene.remove(n.rig.group); this.g.shadows.remove(n.rig.mesh); n.rig.mesh.skeleton.dispose(); n.rig = null; } }
  make(n) { const r = new RNG(n.seed + 1), m = this.mats[n.seed % 9 + n.kind * 9] ||= peopleMat(this.g.tex, palette({ skin: r.pick(SKIN), hair: r.pick(HAIR), cloak: r.pick(CLO), tunic: r.pick(CLO), trousers: r.pick([0x4a3d33, 0x5a5044, 0x3d4048]), trim: r.pick(TRI), white: n.kind === 2 ? 0xd8d2c8 : r.pick([0xe6ddc8, 0xcfc0a0, 0xd8cfd0]) }), 'villager'); n.rig = new Rig(this.geo[n.kind], m, this.g.shadows, [0, 1]); n.rig.group.scale.setScalar(n.scale); this.g.scene.add(n.rig.group); }
  update(dt) {
    const g = this.g, p = g.player.p, night = U.uNight.value > 0.5 || g.wx.rain > 0.55;
    for (const n of this.list) {
      const d = Math.hypot(n.x - p.x, n.z - p.z), home = night && n.job !== 'sit' && !n.talk; n.away = home; const vis = d < 120 && !home && this.geo[n.kind]; if (!vis) { this.hide(n); if (home) { n.x = n.hx; n.z = n.hz; } continue; } if (!n.rig) this.make(n);
      n.t += dt; n.tm -= dt; let want = 0, ty = n.yaw; const near = d < 4.5 || n.talk;
      if (near) ty = Math.atan2(p.x - n.x, p.z - n.z); else if (n.job === 'walk') { if (n.st === 'stay' && n.tm < 0) { const o = n.s.npcs, q = n.r.chance(0.35) ? { x: n.r.range(-6, 6), z: n.r.range(-6, 6) } : n.r.pick(o); n.gx = q.x + n.s.f.x + n.r.range(-1.5, 1.5); n.gz = q.z + n.s.f.z + n.r.range(-1.5, 1.5); n.st = 'go'; n.tm = 40; n.stuck = 0; } if (n.st === 'go') { const gx = n.gx - n.x, gz = n.gz - n.z, L = Math.hypot(gx, gz); if (L < 1 || n.tm < 0 || n.stuck > 3) { n.st = 'stay'; n.tm = n.r.range(3, 11); } else { ty = Math.atan2(gx, gz) + (n.veer || 0); want = 1.25; } } } else ty = n.hyaw;
      n.sp = damp(n.sp, want, 5, dt); if (n.job !== 'sit') n.yaw += angDiff(n.yaw, ty) * (1 - Math.exp(-4 * dt));
      if (n.sp > 0.05 && d < 90) { const fx = Math.sin(n.yaw), fz = Math.cos(n.yaw), hit = this.blocked(n, n.x + fx * 0.9, n.z + fz * 0.9); if (hit) { n.veer = (n.veer || (n.r.chance(0.5) ? 1 : -1)) + Math.sign(n.veer || 1) * dt * 2.5; n.stuck += dt; } else n.veer = damp(n.veer || 0, 0, 1.5, dt); if (!this.blocked(n, n.x + fx * 0.45, n.z + fz * 0.45)) { n.x += fx * n.sp * dt; n.z += fz * n.sp * dt; } }
      const y = this.floor(n); n.y = Math.abs(n.y - y) > 2 ? y : damp(n.y, y, 12, dt); n.ph += Pz.gait(n.sp).f * dt * sat(n.sp / 0.5);
      if (d < 70 || (n.skip = !n.skip)) {
        const P = n.P, Q = n.Q; if (n.job === 'sit') { Pz.sit(P, n.t); if (near) { P.ny += Math.max(-1, Math.min(1, angDiff(n.yaw, ty))); } } else { Pz.idle(P, n.t); const k = sat(n.sp / 0.9); if (k > 0.01) { Pz.move(Q, n.ph, n.sp, n.t); for (const c of CH) P[c] += (Q[c] - P[c]) * k; } if (n.talk) { const s = Math.sin(n.t * 2.6), e = Math.sin(n.t * 1.7); P.arx = -0.30 - e * 0.05; P.ary = 1.12 + s * 0.07; P.arz = 0.30 + e * 0.05; P.nx += s * 0.05; P.nz += e * 0.05; } else if (n.job === 'stand' && !near) { const s = Math.sin(n.t * 1.3); P.alx = 0.2; P.arx = -0.2 + s * 0.1; P.aly = P.ary = 1.02; P.alz = P.arz = 0.34; P.nx += 0.25; } if (near && d < 4.5 && !n.talk && n.wave > 0) { n.wave -= dt; P.arx = -0.34 + Math.sin(n.t * 9) * 0.08; P.ary = 1.62; P.arz = 0.12; P.ery = -1; } else if (!near) n.wave = 1.7; }
        n.rig.apply(P); const G = n.rig.group; G.position.set(n.x - g.ox, n.y, n.z - g.oz); G.rotation.set(0, n.yaw, 0); G.updateMatrixWorld(true);
      }
    }
  }
  /** Colliders of the villager's own site, tested directly so the player's cached list stays intact. */
  near(n) { if (!n.cl || Math.hypot(n.x - n.cx, n.z - n.cz) > 2) { n.cx = n.x; n.cz = n.z; const S = this.g.col.sets.get(n.s.f.id); n.cl = S ? S.list.filter((c) => Math.abs(c.x - n.x) < c.R + 4 && Math.abs(c.z - n.z) < c.R + 4) : []; } return n.cl; }
  blocked(n, x, z) { for (const c of this.near(n)) if (this.g.col.dist(c, x, n.y + 0.95, z) < 0.32) return true; return false; }
  floor(n) { return this.g.terrain.height(n.x, n.z); }
  nearest(x, z, r) { let b = null, bd = r; for (const n of this.list) if (!n.away && n.rig) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = n; } } return b; }
}
