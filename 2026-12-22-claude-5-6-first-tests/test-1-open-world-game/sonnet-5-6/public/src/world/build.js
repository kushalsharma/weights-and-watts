// Accumulates primitives into one mesh per material, so a whole village costs a handful of draws.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';

const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
const ab = new THREE.Vector3(), ac = new THREE.Vector3(), nrm = new THREE.Vector3();
const euler = new THREE.Euler(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(1, 1, 1), trn = new THREE.Vector3();

export class Builder {
  constructor() {
    this.parts = new Map();
    this.base = new THREE.Matrix4();
    this.m = new THREE.Matrix4();
  }

  // All following shapes are placed relative to this frame.
  frame(x = 0, y = 0, z = 0, ry = 0) {
    this.base.compose(trn.set(x, y, z), quat.setFromEuler(euler.set(0, ry, 0)), scl);
    return this;
  }

  part(mat) {
    let p = this.parts.get(mat);
    if (!p) this.parts.set(mat, (p = { pos: [], nor: [], uv: [], col: [] }));
    return p;
  }

  // Appends a geometry (consumed). Texture coordinates come from the dominant face direction.
  add(mat, geometry, x, y, z, color, { rx = 0, ry = 0, rz = 0, uvScale = 0.45, shade = 0 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    this.m.compose(trn.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), scl);
    this.m.premultiply(this.base);
    const out = this.part(mat);
    const nm = new THREE.Matrix3().getNormalMatrix(this.m);
    for (let i = 0; i < p.count; i += 3) {
      va.fromBufferAttribute(p, i);
      vb.fromBufferAttribute(p, i + 1);
      vc.fromBufferAttribute(p, i + 2);
      nrm.crossVectors(ab.subVectors(vb, va), ac.subVectors(vc, va));
      const ax = Math.abs(nrm.x), ay = Math.abs(nrm.y), az = Math.abs(nrm.z);
      const k = 1 + (shade ? (Math.sin(i * 12.9898 + x * 78.2 + z * 37.7) * 43758.5453 % 1) * shade : 0);
      for (let q = 0; q < 3; q++) {
        va.fromBufferAttribute(p, i + q);
        if (ay >= ax && ay >= az) out.uv.push(va.x * uvScale, va.z * uvScale);
        else if (ax >= az) out.uv.push(va.z * uvScale, va.y * uvScale);
        else out.uv.push(va.x * uvScale, va.y * uvScale);
        va.applyMatrix4(this.m);
        out.pos.push(va.x, va.y, va.z);
        nrm.fromBufferAttribute(n, i + q).applyMatrix3(nm).normalize();
        out.nor.push(nrm.x, nrm.y, nrm.z);
        out.col.push(color[0] * k, color[1] * k, color[2] * k);
      }
    }
    if (g !== geometry) g.dispose();
    geometry.dispose();
    return this;
  }

  // Centred box.
  box(mat, x, y, z, w, h, d, color, opts) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, color, opts);
  }

  // Cylinder standing on y0.
  cyl(mat, x, y0, z, rBottom, rTop, h, sides, color, opts = {}) {
    return this.add(mat, new THREE.CylinderGeometry(rTop, rBottom, h, sides, 1, !!opts.open), x, y0 + h / 2, z, color, opts);
  }

  ball(mat, x, y, z, r, color, { detail = 0, seed = 0, jitter = 0, sy = 1, ...opts } = {}) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    if (jitter) {
      const rng = mulberry32(seed + 1);
      const p = g.getAttribute('position');
      const seen = new Map();
      for (let i = 0; i < p.count; i++) {
        const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
        let k = seen.get(key);
        if (k === undefined) seen.set(key, (k = 1 + (rng() - 0.5) * jitter * 2));
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * sy, p.getZ(i) * k);
      }
      g.computeVertexNormals();
    } else if (sy !== 1) g.scale(1, sy, 1);
    return this.add(mat, g, x, y, z, color, opts);
  }

  triangle(mat, a, b, c, color) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
    g.computeVertexNormals();
    return this.add(mat, g, 0, 0, 0, color);
  }

  build(materials, { shadows = true } = {}) {
    const group = new THREE.Group();
    for (const [name, p] of this.parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, materials[name]);
      mesh.castShadow = shadows && name !== 'glow';
      mesh.receiveShadow = shadows && name !== 'glow';
      group.add(mesh);
    }
    return group;
  }
}

export function disposeGroup(group) {
  group.traverse((o) => {
    // sprites all share one geometry inside three.js, so leave that alone
    if (o.geometry && !o.isSprite) o.geometry.dispose();
  });
  group.removeFromParent();
}
