// Streams trees, bushes, rocks and grass in cells around the traveller, drawn with instancing.
import * as THREE from 'three';
import { lambert, U } from '../render/shared.js';
import { buildVegetationGeometry, grassGeometry, flowerGeometry } from './veggeo.js';
import { cylinder } from './colliders.js';

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpC = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// data: x, y, z, rotation, scale, r, g, b per instance, relative to the cell origin
function instanced(geometry, material, data, x0, z0, stretch = false) {
  const count = data.length / 8;
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  for (let i = 0; i < count; i++) {
    const o = i * 8;
    tmpP.set(data[o], data[o + 1], data[o + 2]);
    tmpQ.setFromAxisAngle(UP, data[o + 3]);
    const s = data[o + 4];
    if (stretch) tmpS.set(1, s, 1);
    else tmpS.set(s, s, s);
    mesh.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
    mesh.setColorAt(i, tmpC.setRGB(data[o + 5], data[o + 6], data[o + 7]));
  }
  mesh.position.set(x0, 0, z0);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.computeBoundingSphere();
  return mesh;
}

// Keeps a square of cells of one kind loaded around a point.
class CellRing {
  constructor(size, hooks) {
    this.size = size;
    this.hooks = hooks;
    this.cells = new Map();
    this.pending = 0;
  }

  update(p, radius) {
    const S = this.size;
    const keep = radius + S * 0.75;
    for (const [key, cell] of this.cells) {
      if (this.dist(cell.cx, cell.cz, p) > keep) {
        cell.dead = true;
        if (cell.job && !cell.ready) { cell.job.cancelled = true; this.pending--; }
        this.hooks.unload(cell);
        this.cells.delete(key);
      }
    }
    const i0 = Math.floor((p.x - radius) / S), i1 = Math.floor((p.x + radius) / S);
    const j0 = Math.floor((p.z - radius) / S), j1 = Math.floor((p.z + radius) / S);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const key = i + ',' + j;
        if (this.cells.has(key)) continue;
        const d = this.dist(i, j, p);
        if (d > radius) continue;
        const cell = { cx: i, cz: j, x0: i * S, z0: j * S, dead: false, ready: false, meshes: [] };
        this.cells.set(key, cell);
        this.pending++;
        cell.job = this.hooks.load(cell, d, (result) => {
          this.pending--;
          if (cell.dead) return;
          cell.ready = true;
          this.hooks.receive(cell, result);
        });
      }
    }
  }

  dist(i, j, p) {
    const S = this.size;
    const dx = Math.max(i * S - p.x, 0, p.x - (i + 1) * S);
    const dz = Math.max(j * S - p.z, 0, p.z - (j + 1) * S);
    return Math.hypot(dx, dz);
  }

  clear() {
    for (const cell of this.cells.values()) {
      cell.dead = true;
      if (cell.job) cell.job.cancelled = true;
      this.hooks.unload(cell);
    }
    this.cells.clear();
    this.pending = 0;
  }
}

export class Vegetation {
  constructor(scene, pool, colliders, atlas) {
    this.scene = scene;
    this.pool = pool;
    this.colliders = colliders;
    this.geo = buildVegetationGeometry();
    this.grassGeo = grassGeometry();
    this.flowerGeo = flowerGeometry();
    const foliage = { map: atlas, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true };
    this.nearMat = lambert(foliage, { sway: true, leaves: true, fade: 'near', clearView: true });
    this.farMat = lambert(foliage, { sway: true, leaves: true, fade: 'far', wet: false });
    this.grassMat = lambert({ vertexColors: true, side: THREE.DoubleSide }, { grass: true, leaves: true });
    this.flowerMat = lambert({ map: atlas, vertexColors: true, side: THREE.DoubleSide }, { sway: true, leaves: true });
    this.farRadius = 850;
    this.grassSpacing = 0.52;
    this.treeCount = 0;

    this.near = new CellRing(64, {
      load: (c, d, done) => pool.run('veg', { x0: c.x0, z0: c.z0, size: 64, far: false }, d + 20, done),
      receive: (c, r) => this.receiveNear(c, r),
      unload: (c) => this.unload(c),
    });
    this.far = new CellRing(192, {
      load: (c, d, done) => pool.run('veg', { x0: c.x0, z0: c.z0, size: 192, far: true }, d + 150, done),
      receive: (c, r) => this.receiveFar(c, r),
      unload: (c) => this.unload(c),
    });
    this.grass = new CellRing(16, {
      load: (c, d, done) => pool.run('grass', { x0: c.x0, z0: c.z0, size: 16, spacing: this.grassSpacing }, d - 10, done),
      receive: (c, r) => this.receiveGrass(c, r),
      unload: (c) => this.unload(c),
    });
  }

  add(cell, mesh, castShadow) {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    cell.meshes.push(mesh);
  }

  receiveNear(cell, r) {
    for (const name in r.lists) {
      const mesh = instanced(this.geo[name].near, this.nearMat, r.lists[name], cell.x0, cell.z0);
      this.add(cell, mesh, name !== 'reed');
    }
    cell.colliders = [];
    const c = r.colliders;
    for (let i = 0; i < c.length; i += 6) {
      cell.colliders.push(this.colliders.add(cylinder(c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5] === 1)));
    }
  }

  receiveFar(cell, r) {
    for (const name in r.lists) {
      if (!this.geo[name].far) continue;
      this.add(cell, instanced(this.geo[name].far, this.farMat, r.lists[name], cell.x0, cell.z0), false);
    }
  }

  receiveGrass(cell, r) {
    if (r.tufts.length) {
      const mesh = instanced(this.grassGeo, this.grassMat, r.tufts, cell.x0, cell.z0, true);
      this.add(cell, mesh, false);
    }
    if (r.flowers.length) this.add(cell, instanced(this.flowerGeo, this.flowerMat, r.flowers, cell.x0, cell.z0), false);
  }

  unload(cell) {
    for (const m of cell.meshes) {
      this.scene.remove(m);
      m.dispose();
    }
    cell.meshes.length = 0;
    if (cell.colliders) cell.colliders.forEach((k) => this.colliders.remove(k));
    cell.colliders = null;
  }

  setQuality({ treeLod, farRadius, grassRadius, grassSpacing }) {
    U.uTreeLod.value = treeLod;
    U.uGrassRadius.value = grassRadius;
    this.farRadius = farRadius;
    if (grassSpacing !== this.grassSpacing) {
      this.grassSpacing = grassSpacing;
      this.grass.clear();
    }
  }

  update(p) {
    this.near.update(p, U.uTreeLod.value + 24);
    this.far.update(p, this.farRadius);
    this.grass.update(p, U.uGrassRadius.value + 4);
  }

  get pending() {
    return this.near.pending + this.grass.pending;
  }
}
