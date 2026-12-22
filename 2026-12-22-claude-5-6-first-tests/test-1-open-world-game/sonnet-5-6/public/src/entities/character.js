// A jointed little person built from primitives, with procedural animation, scarf and sail.
import * as THREE from 'three';
import { Builder } from '../world/build.js';
import { lambert } from '../render/shared.js';
import { linHex, damp } from '../core/math.js';
import { gliderTexture } from '../render/textures.js';

let materials = null;
function mats() {
  if (!materials) {
    materials = {
      char: lambert({ vertexColors: true }, { wet: false }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    };
  }
  return materials;
}

export const TRAVELLER = {
  skin: 0xe8b48a, tunic: 0x2f7478, trim: 0xe2bd62, legs: 0x4a4157, boots: 0x6b472e, hair: 0x4a2c1d, hood: 0x2a5f66, pack: 0x8a5a33, scarf: 0xd9553a,
};

function bone(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function skin(parent, build) {
  const b = new Builder();
  build(b);
  const mesh = b.build(mats());
  parent.add(mesh);
  return mesh;
}

export class Character {
  constructor(palette = TRAVELLER, { hero = false, hat = 0 } = {}) {
    const c = Object.fromEntries(Object.entries(palette).map(([k, v]) => [k, linHex(v)]));
    const dark = linHex(0x1d1713);
    this.root = new THREE.Group();
    this.body = bone(this.root, 0, 0.9, 0);
    this.hips = bone(this.body, 0, 0, 0);
    this.spine = bone(this.body, 0, 0.04, 0);
    this.head = bone(this.spine, 0, 0.55, 0);
    this.armL = bone(this.spine, -0.245, 0.42, 0);
    this.armR = bone(this.spine, 0.245, 0.42, 0);
    this.foreL = bone(this.armL, 0, -0.29, 0);
    this.foreR = bone(this.armR, 0, -0.29, 0);
    this.legL = bone(this.body, -0.11, -0.02, 0);
    this.legR = bone(this.body, 0.11, -0.02, 0);
    this.shinL = bone(this.legL, 0, -0.43, 0);
    this.shinR = bone(this.legR, 0, -0.43, 0);

    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 3, 9);
    skin(this.hips, (b) => {
      b.add('char', cap(0.15, 0.06), 0, 0.02, 0, c.legs);
      b.cyl('char', 0, 0.03, 0, 0.175, 0.17, 0.09, 10, c.boots);
    });
    skin(this.spine, (b) => {
      b.cyl('char', 0, 0.0, 0, 0.215, 0.165, 0.2, 10, c.tunic);
      b.cyl('char', 0, 0.2, 0, 0.165, 0.2, 0.24, 10, c.tunic);
      b.add('char', new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.42, 0, c.tunic);
      b.cyl('char', 0, -0.01, 0, 0.222, 0.215, 0.045, 10, c.trim);
      // shoulder mantle
      b.cyl('char', 0, 0.3, -0.01, 0.31, 0.11, 0.24, 9, c.hood, { open: true });
      if (hero) {
        b.box('char', 0, 0.22, -0.24, 0.3, 0.34, 0.15, c.pack);
        b.box('char', 0, 0.34, -0.255, 0.32, 0.09, 0.17, c.boots);
        b.add('char', cap(0.065, 0.3), 0, 0.45, -0.25, c.trim, { rz: Math.PI / 2 });
        b.box('char', 0.19, -0.02, 0.06, 0.09, 0.13, 0.12, c.pack);
      }
    });
    skin(this.head, (b) => {
      b.cyl('char', 0, -0.05, 0, 0.065, 0.065, 0.09, 8, c.skin);
      b.add('char', new THREE.SphereGeometry(0.162, 14, 11), 0, 0.165, 0, c.skin);
      b.box('char', -0.055, 0.17, 0.15, 0.028, 0.04, 0.02, dark);
      b.box('char', 0.055, 0.17, 0.15, 0.028, 0.04, 0.02, dark);
      b.add('char', new THREE.SphereGeometry(0.178, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), 0, 0.182, -0.012, c.hair, { rx: -0.28 });
      b.ball('char', -0.1, 0.19, -0.07, 0.09, c.hair, { detail: 1 });
      b.ball('char', 0.1, 0.19, -0.07, 0.09, c.hair, { detail: 1 });
      b.ball('char', 0, 0.14, -0.1, 0.11, c.hair, { detail: 1 });
      if (hero) {
        // hood thrown back
        b.add('char', new THREE.SphereGeometry(0.17, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 0.02, -0.13, c.hood, { rx: -1.9 });
      } else if (hat === 1) {
        b.cyl('char', 0, 0.25, 0, 0.27, 0.27, 0.025, 14, c.trim);
        b.cyl('char', 0, 0.265, 0, 0.15, 0.09, 0.13, 12, c.trim);
      } else if (hat === 2) {
        b.add('char', new THREE.ConeGeometry(0.19, 0.34, 10), 0, 0.42, -0.02, c.hood, { rx: -0.25 });
      }
    });
    const arm = (g, fore) => {
      skin(g, (b) => {
        b.add('char', cap(0.066, 0.2), 0, -0.13, 0, c.tunic);
      });
      skin(fore, (b) => {
        b.add('char', cap(0.055, 0.17), 0, -0.11, 0, c.skin);
        b.cyl('char', 0, -0.2, 0, 0.066, 0.066, 0.09, 8, c.boots);
        b.ball('char', 0, -0.265, 0.008, 0.06, c.skin, { detail: 1 });
      });
    };
    arm(this.armL, this.foreL);
    arm(this.armR, this.foreR);
    const leg = (g, shin) => {
      skin(g, (b) => b.add('char', cap(0.087, 0.28), 0, -0.2, 0, c.legs));
      skin(shin, (b) => {
        b.add('char', cap(0.07, 0.22), 0, -0.14, 0, c.legs);
        b.cyl('char', 0, -0.41, 0, 0.085, 0.092, 0.2, 9, c.boots);
        b.add('char', cap(0.072, 0.09), 0, -0.405, 0.055, c.boots, { rx: Math.PI / 2 });
      });
    };
    leg(this.legL, this.shinL);
    leg(this.legR, this.shinR);

    this.joints = ['body', 'spine', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR'];
    this.phase = 0;
    this.time = Math.random() * 10;
    if (hero) this.makeExtras(c);
  }

  makeExtras(c) {
    // lantern on the hip
    this.lantern = bone(this.hips, -0.21, 0.02, 0.04);
    skin(this.lantern, (b) => {
      const brass = linHex(0x9c7a3a);
      b.box('char', 0, -0.02, 0, 0.11, 0.025, 0.11, brass);
      b.box('char', 0, -0.16, 0, 0.11, 0.025, 0.11, brass);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('char', x * 0.045, -0.09, z * 0.045, 0.012, 0.14, 0.012, brass);
      b.ball('glow', 0, -0.09, 0, 0.038, [4.5, 2.6, 0.9], { detail: 1 });
    });

    // scarf: a short verlet chain drawn as a ribbon in world space
    const N = 9;
    this.scarf = { pts: [], prev: [], n: N };
    for (let i = 0; i < N; i++) {
      this.scarf.pts.push(new THREE.Vector3(0, 1.4 - i * 0.1, 0));
      this.scarf.prev.push(new THREE.Vector3(0, 1.4 - i * 0.1, 0));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const col = [], nor = [], idx = [];
    for (let i = 0; i < N; i++) {
      const stripe = i === N - 2 ? c.trim : c.scarf;
      col.push(...stripe, ...stripe);
      nor.push(0, 1, 0, 0, 1, 0);
      if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    this.scarfMesh = new THREE.Mesh(g, lambert({ vertexColors: true, side: THREE.DoubleSide }, { wet: false }));
    this.scarfMesh.frustumCulled = false;
    this.scarfMesh.castShadow = true;
    skin(this.head, (b) => b.add('char', new THREE.TorusGeometry(0.11, 0.047, 6, 14), 0, -0.02, 0, c.scarf, { rx: Math.PI / 2 }));

    // the sail
    this.glider = new THREE.Group();
    this.glider.position.set(0, 2.18, 0.12);
    const span = 3.3, chord = 1.25;
    const sail = new THREE.PlaneGeometry(span, chord, 16, 4);
    const p = sail.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const u = x / (span / 2);
      const back = u * u * 0.42;
      const taper = 1 - Math.abs(u) * 0.45;
      const scallop = y < 0 ? Math.abs(Math.sin(u * Math.PI * 4)) * 0.07 : 0;
      p.setXYZ(i, x, 0.34 - u * u * 0.5 + (y / chord) * 0.06, y * taper - back + scallop);
    }
    sail.computeVertexNormals();
    const tex = gliderTexture();
    const sailMesh = new THREE.Mesh(sail, lambert({ map: tex, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }, { wet: false }));
    sailMesh.castShadow = true;
    this.glider.add(sailMesh);
    skin(this.glider, (b) => {
      const wood = linHex(0x6e4a2c);
      for (const s of [-1, 1]) {
        b.cyl('char', s * 0.78, 0.19, 0.23, 0.022, 0.022, 0.01, 5, wood);
        b.box('char', s * 0.79, 0.25, 0.19, 1.66, 0.035, 0.035, wood, { rz: -s * 0.21, ry: s * 0.2 });
        b.box('char', s * 0.29, 0.02, -0.02, 0.03, 0.66, 0.03, wood, { rz: -s * 0.42 });
      }
      b.box('char', 0, -0.29, -0.02, 0.72, 0.04, 0.04, wood);
    });
    this.glider.visible = false;
    this.glider.scale.setScalar(0.01);
    this.root.add(this.glider);
    this.gliderOpen = 0;
  }

  setLanternLit(on) {
    if (this.lantern) this.lantern.children[0].children.forEach((m) => { if (m.material === mats().glow) m.visible = on; });
  }

  // Pose the figure. `s` describes what the body is doing.
  animate(dt, s) {
    this.time += dt;
    const t = this.time;
    const pose = {
      body: [0, 0, 0], spine: [Math.sin(t * 1.7) * 0.018, 0, 0], head: [0, Math.sin(t * 0.43) * 0.22 * (s.speed < 0.2 ? 1 : 0), 0],
      armL: [0.04, 0, -0.14 - Math.sin(t * 1.7) * 0.015], armR: [0.04, 0, 0.14 + Math.sin(t * 1.7) * 0.015],
      foreL: [-0.14, 0, 0], foreR: [-0.14, 0, 0],
      legL: [0, 0, -0.02], legR: [0, 0, 0.02], shinL: [0.02, 0, 0], shinR: [0.02, 0, 0],
    };
    let lift = 0.9;
    let rate = 14;
    const speed = s.speed || 0;
    switch (s.state) {
      case 'ground': {
        if (speed > 0.25) {
          this.phase += dt * (2.6 + speed * 1.05);
          const p = this.phase;
          const a = Math.min(1.15, speed / 6.4);
          const run = Math.min(1, Math.max(0, (speed - 2.5) / 4));
          const sn = Math.sin(p), cs = Math.cos(p);
          pose.legL[0] = -sn * (0.45 + a * 0.5);
          pose.legR[0] = sn * (0.45 + a * 0.5);
          pose.shinL[0] = 0.12 + Math.max(0, cs) * (0.5 + run * 1.3);
          pose.shinR[0] = 0.12 + Math.max(0, -cs) * (0.5 + run * 1.3);
          pose.armL[0] = sn * (0.3 + a * 0.75);
          pose.armR[0] = -sn * (0.3 + a * 0.75);
          pose.foreL[0] = -0.35 - run * 0.9 + sn * 0.2;
          pose.foreR[0] = -0.35 - run * 0.9 - sn * 0.2;
          pose.spine = [0.05 + run * 0.14 + (speed > 7.5 ? 0.14 : 0), -sn * 0.09 * a, 0];
          pose.head[0] = -run * 0.08;
          lift = 0.9 + Math.abs(cs) * 0.065 * a - 0.02 * run;
          rate = 18;
        }
        if (s.land > 0) {
          lift -= s.land * 0.28;
          pose.legL[0] -= s.land * 0.9; pose.legR[0] -= s.land * 0.9;
          pose.shinL[0] += s.land * 1.6; pose.shinR[0] += s.land * 1.6;
          pose.spine[0] += s.land * 0.5;
        }
        break;
      }
      case 'air': {
        const up = s.vy > 0;
        pose.legL = [up ? -0.9 : -0.35, 0, -0.08];
        pose.legR = [up ? 0.15 : 0.2, 0, 0.08];
        pose.shinL = [up ? 1.3 : 0.6, 0, 0];
        pose.shinR = [up ? 0.5 : 0.8, 0, 0];
        const flail = up ? 0 : Math.sin(t * 9) * 0.18;
        pose.armL = [up ? -0.5 : -0.2, 0, -0.75 - flail];
        pose.armR = [up ? 0.35 : -0.2, 0, 0.75 + flail];
        pose.spine[0] = 0.08;
        break;
      }
      case 'glide': {
        const sway = Math.sin(t * 2.3) * 0.08;
        pose.body = [0.34 + (s.dive || 0) * 0.25, 0, -(s.turn || 0) * 0.45];
        pose.armL = [-2.82, 0, -0.34];
        pose.armR = [-2.82, 0, 0.34];
        pose.foreL = [-0.28, 0, 0];
        pose.foreR = [-0.28, 0, 0];
        pose.legL = [0.12 + sway, 0, -0.07];
        pose.legR = [0.3 - sway, 0, 0.07];
        pose.shinL = [0.45, 0, 0];
        pose.shinR = [0.32, 0, 0];
        pose.head[0] = -0.3;
        rate = 9;
        break;
      }
      case 'swim':
      case 'dive': {
        const moving = speed > 0.4;
        const diving = s.state === 'dive';
        this.phase += dt * (moving ? 2.2 + speed * 0.65 : 2.2);
        const p = this.phase;
        if (diving) {
          const k = Math.sin(p);
          pose.body = [1.45 - (s.pitch || 0), 0, 0];
          pose.armL = [-2.7 + Math.max(0, k) * 1.6, 0, -0.2 - Math.max(0, k) * 1.0];
          pose.armR = [-2.7 + Math.max(0, k) * 1.6, 0, 0.2 + Math.max(0, k) * 1.0];
          pose.legL = [Math.sin(p * 2) * 0.35, 0, -0.1];
          pose.legR = [-Math.sin(p * 2) * 0.35, 0, 0.1];
          pose.shinL = [0.35, 0, 0];
          pose.shinR = [0.35, 0, 0];
          pose.head[0] = -0.9;
          lift = 0.9;
        } else if (moving) {
          pose.body = [1.22, 0, Math.sin(p) * 0.14];
          pose.armL = [-((p % 6.283) + 0), 0, -0.3];
          pose.armR = [-(((p + Math.PI) % 6.283) + 0), 0, 0.3];
          pose.foreL = [-0.45, 0, 0];
          pose.foreR = [-0.45, 0, 0];
          pose.legL = [Math.sin(p * 3) * 0.38, 0, -0.04];
          pose.legR = [-Math.sin(p * 3) * 0.38, 0, 0.04];
          pose.shinL = [0.3, 0, 0];
          pose.shinR = [0.3, 0, 0];
          pose.head[0] = -0.95;
          lift = 1.12;
          rate = 60;
        } else {
          pose.body = [0.18, 0, 0];
          pose.armL = [-0.5, 0, -1.05 - Math.sin(p) * 0.25];
          pose.armR = [-0.5, 0, 1.05 + Math.sin(p) * 0.25];
          pose.foreL = [-0.7, 0, 0];
          pose.foreR = [-0.7, 0, 0];
          pose.legL = [-0.3 + Math.sin(p * 1.6) * 0.4, 0, -0.1];
          pose.legR = [-0.3 - Math.sin(p * 1.6) * 0.4, 0, 0.1];
          pose.shinL = [0.8, 0, 0];
          pose.shinR = [0.8, 0, 0];
        }
        break;
      }
      case 'climb': {
        this.phase += dt * speed * 2.4;
        const k = Math.sin(this.phase);
        pose.body = [s.lean || 0, 0, k * 0.05];
        pose.armL = [-2.5 - k * 0.45, 0, -0.42];
        pose.armR = [-2.5 + k * 0.45, 0, 0.42];
        pose.foreL = [-0.45 - Math.max(0, -k) * 0.6, 0, 0];
        pose.foreR = [-0.45 - Math.max(0, k) * 0.6, 0, 0];
        pose.legL = [-0.7 + k * 0.55, 0, -0.3];
        pose.legR = [-0.7 - k * 0.55, 0, 0.3];
        pose.shinL = [1.25 - k * 0.4, 0, 0];
        pose.shinR = [1.25 + k * 0.4, 0, 0];
        pose.head = [-0.35, 0, 0];
        break;
      }
      case 'slide': {
        pose.body = [-0.45, 0, 0];
        pose.legL = [-0.8, 0, -0.1];
        pose.legR = [-0.35, 0, 0.1];
        pose.shinL = [0.3, 0, 0];
        pose.shinR = [0.8, 0, 0];
        pose.armL = [0.5, 0, -0.9];
        pose.armR = [0.5, 0, 0.9];
        break;
      }
      case 'sit': {
        lift = 0.36;
        pose.legL = [-1.45, 0, -0.18];
        pose.legR = [-1.35, 0, 0.18];
        pose.shinL = [1.25, 0, 0];
        pose.shinR = [1.1, 0, 0];
        pose.armL = [-0.6, 0, -0.1];
        pose.armR = [-0.6, 0, 0.1];
        pose.foreL = [-0.7, 0, 0];
        pose.foreR = [-0.7, 0, 0];
        pose.spine = [0.16 + Math.sin(t * 1.3) * 0.02, 0, 0];
        break;
      }
      case 'wave': {
        pose.armR = [0, 0, 2.55 + Math.sin(t * 9) * 0.22];
        pose.foreR = [0, 0, 0.35];
        break;
      }
      default:
        break;
    }
    for (const name of this.joints) {
      const r = this[name].rotation;
      const p = pose[name];
      // the swimming arms wheel round, so they are set directly rather than eased
      if (s.state === 'swim' && speed > 0.4 && (name === 'armL' || name === 'armR')) r.set(p[0], p[1], p[2]);
      else r.set(damp(wrapNear(r.x, p[0]), p[0], rate, dt), damp(r.y, p[1], rate, dt), damp(r.z, p[2], rate, dt));
    }
    this.body.position.y = damp(this.body.position.y, lift, 14, dt);
    if (this.glider) {
      this.gliderOpen = damp(this.gliderOpen, s.state === 'glide' ? 1 : 0, 14, dt);
      this.glider.visible = this.gliderOpen > 0.04;
      const k = this.gliderOpen;
      this.glider.scale.set(k, 0.3 + 0.7 * k, 0.5 + 0.5 * k);
      this.glider.rotation.set(0.1 + (s.dive || 0) * 0.3, 0, -(s.turn || 0) * 0.4 + Math.sin(t * 3.1) * 0.012);
    }
  }

  // Verlet scarf, blown by wind and the traveller's own motion.
  updateScarf(dt, wind, velocity) {
    if (!this.scarf) return;
    const { pts, prev, n } = this.scarf;
    this.root.updateMatrixWorld(true);
    const anchor = this.spine.localToWorld(tmp.set(0, 0.5, -0.13));
    if (pts[0].distanceToSquared(anchor) > 16) {
      for (let i = 0; i < n; i++) { pts[i].copy(anchor).y -= i * 0.05; prev[i].copy(pts[i]); }
    }
    const step = Math.min(dt, 1 / 30);
    const seg = 0.105;
    const back = tmp2.set(0, 0, -1).applyQuaternion(this.root.quaternion);
    for (let i = 1; i < n; i++) {
      const p = pts[i], q = prev[i];
      const vx = (p.x - q.x) * 0.9, vy = (p.y - q.y) * 0.9, vz = (p.z - q.z) * 0.9;
      q.copy(p);
      const flutter = Math.sin(this.time * 11 - i * 0.9);
      const air = 2.2 + Math.min(14, velocity.length());
      p.x += vx + (wind.x * 3 - velocity.x * 0.9 + back.x * 2.5 + flutter * back.z * air * 0.22) * step * step * 6;
      p.y += vy + (-7 - velocity.y * 0.6 + flutter * air * 0.3) * step * step * 3;
      p.z += vz + (wind.y * 3 - velocity.z * 0.9 + back.z * 2.5 - flutter * back.x * air * 0.22) * step * step * 6;
    }
    pts[0].copy(anchor);
    prev[0].copy(anchor);
    for (let it = 0; it < 4; it++) {
      for (let i = 1; i < n; i++) {
        const d = tmp3.subVectors(pts[i], pts[i - 1]);
        const len = d.length() || 1;
        pts[i].copy(pts[i - 1]).addScaledVector(d, seg / len);
        // keep the cloth behind the back
        const rel = tmp3.subVectors(pts[i], anchor);
        const front = -(rel.x * back.x + rel.z * back.z);
        if (front > 0) pts[i].addScaledVector(back, front);
      }
    }
    const side = tmp2.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    const attr = this.scarfMesh.geometry.getAttribute('position');
    for (let i = 0; i < n; i++) {
      const w = 0.075 - i * 0.003;
      attr.setXYZ(i * 2, pts[i].x - side.x * w, pts[i].y - side.y * w, pts[i].z - side.z * w);
      attr.setXYZ(i * 2 + 1, pts[i].x + side.x * w, pts[i].y + side.y * w, pts[i].z + side.z * w);
    }
    attr.needsUpdate = true;
  }

  dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.root.removeFromParent();
  }
}

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3();
// unwind a spinning joint so it eases the short way round
function wrapNear(current, target) {
  while (current - target > Math.PI) current -= Math.PI * 2;
  while (target - current > Math.PI) current += Math.PI * 2;
  return current;
}
