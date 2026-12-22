// Endless terrain as a quadtree: fine tiles near the traveller, coarse ones out to the horizon.
import * as THREE from 'three';
import { lambert } from '../render/shared.js';

const LEAF = 48;
const MAXL = 5;
const RES = 48;

function buildIndex(res) {
  const N = res + 1;
  const idx = [];
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const edges = [(i) => i, (i) => (N - 1) * N + i, (i) => i * N, (i) => i * N + N - 1];
  for (let e = 0; e < 4; e++) {
    const base = N * N + e * N;
    for (let i = 0; i < res; i++) {
      const a = edges[e](i), b = edges[e](i + 1), c = base + i, d = base + i + 1;
      // both windings, so skirts are never culled away
      idx.push(a, c, b, b, c, d, a, b, c, b, d, c);
    }
  }
  return new THREE.BufferAttribute(new Uint16Array(idx), 1);
}

export class Terrain {
  constructor(scene, pool, waterMaterial) {
    this.scene = scene;
    this.pool = pool;
    this.waterMaterial = waterMaterial;
    this.material = lambert({ vertexColors: true }, { terrain: true });
    this.index = buildIndex(RES);
    this.roots = new Map();
    this.visible = [];
    this.view = 2100;
    this.split = 1.25;
    this.tiles = 0;
  }

  makeNode(level, ix, iz) {
    const size = LEAF << level;
    return { level, ix, iz, size, x: ix * size, z: iz * size, children: null, mesh: null, water: null, job: null, minY: -20, maxY: 140, ready: false, dead: false };
  }

  distanceTo(node, p) {
    const dx = Math.max(node.x - p.x, 0, p.x - (node.x + node.size));
    const dz = Math.max(node.z - p.z, 0, p.z - (node.z + node.size));
    const dy = Math.max(node.minY - p.y, 0, p.y - node.maxY) * 0.5;
    return Math.hypot(dx, dy, dz);
  }

  request(node, dist) {
    if (node.ready || node.job) return;
    node.job = this.pool.run('terrain', { x0: node.x, z0: node.z, size: node.size, res: RES },
      dist - node.level * 140, (r) => this.receive(node, r));
  }

  receive(node, r) {
    node.job = null;
    if (node.dead) return;
    const g = new THREE.BufferGeometry();
    g.setIndex(this.index);
    g.setAttribute('position', new THREE.BufferAttribute(r.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(r.normals, 3));
    g.setAttribute('color', new THREE.BufferAttribute(r.colors, 3));
    const half = node.size / 2;
    g.boundingBox = new THREE.Box3(new THREE.Vector3(0, r.minY, 0), new THREE.Vector3(node.size, r.maxY, node.size));
    g.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(half, (r.minY + r.maxY) / 2, half), Math.hypot(half, half, (r.maxY - r.minY) / 2));
    const mesh = new THREE.Mesh(g, this.material);
    mesh.position.set(node.x, 0, node.z);
    mesh.receiveShadow = true;
    mesh.castShadow = node.level <= 1;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.visible = false;
    this.scene.add(mesh);
    node.mesh = mesh;
    node.minY = r.minY;
    node.maxY = r.maxY;
    if (r.water) {
      const wg = new THREE.BufferGeometry();
      wg.setIndex(new THREE.BufferAttribute(r.water.index, 1));
      wg.setAttribute('position', new THREE.BufferAttribute(r.water.positions, 3));
      wg.setAttribute('depth', new THREE.BufferAttribute(r.water.depth, 1));
      wg.boundingSphere = new THREE.Sphere(new THREE.Vector3(half, 0, half), Math.hypot(half, half));
      const w = new THREE.Mesh(wg, this.waterMaterial);
      w.position.set(node.x, 0, node.z);
      w.matrixAutoUpdate = false;
      w.updateMatrix();
      w.visible = false;
      w.renderOrder = 1;
      this.scene.add(w);
      node.water = w;
    }
    node.ready = true;
    this.tiles++;
  }

  release(node) {
    node.dead = true;
    if (node.job) { node.job.cancelled = true; node.job = null; }
    if (node.children) node.children.forEach((c) => this.release(c));
    node.children = null;
    this.drop(node);
  }

  drop(node) {
    if (node.mesh) {
      this.scene.remove(node.mesh);
      // the index buffer is shared between tiles, so detach it before disposing
      node.mesh.geometry.setIndex(null);
      node.mesh.geometry.dispose();
      node.mesh = null;
      this.tiles--;
    }
    if (node.water) {
      this.scene.remove(node.water);
      node.water.geometry.dispose();
      node.water = null;
    }
    node.ready = false;
  }

  // Can this subtree draw its whole area right now?
  covered(node) {
    if (node.ready) return true;
    return !!node.children && node.children.every((c) => this.covered(c));
  }

  show(node) {
    node.mesh.visible = true;
    if (node.water) node.water.visible = true;
    this.visible.push(node);
  }

  showCovering(node) {
    if (node.ready) this.show(node);
    else if (node.children) node.children.forEach((c) => this.showCovering(c));
  }

  visit(node, p) {
    const dist = this.distanceTo(node, p);
    const wantSplit = node.level > 0 && dist < node.size * this.split;
    if (wantSplit) {
      if (!node.children) {
        const l = node.level - 1, ix = node.ix * 2, iz = node.iz * 2;
        node.children = [this.makeNode(l, ix, iz), this.makeNode(l, ix + 1, iz), this.makeNode(l, ix, iz + 1), this.makeNode(l, ix + 1, iz + 1)];
      }
      if (node.children.every((c) => this.covered(c))) {
        node.children.forEach((c) => this.visit(c, p));
      } else {
        this.request(node, dist);
        for (const c of node.children) this.request(c, this.distanceTo(c, p));
        if (node.ready) this.show(node);
        else node.children.forEach((c) => this.showCovering(c));
      }
    } else if (node.ready) {
      this.show(node);
      if (node.children) {
        node.children.forEach((c) => this.release(c));
        node.children = null;
      }
    } else {
      this.request(node, dist);
      if (node.children) node.children.forEach((c) => this.showCovering(c));
    }
  }

  update(p) {
    for (const n of this.visible) {
      if (n.mesh) n.mesh.visible = false;
      if (n.water) n.water.visible = false;
    }
    this.visible.length = 0;
    const R = LEAF << MAXL;
    const i0 = Math.floor((p.x - this.view) / R), i1 = Math.floor((p.x + this.view) / R);
    const j0 = Math.floor((p.z - this.view) / R), j1 = Math.floor((p.z + this.view) / R);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const key = i + ',' + j;
        if (!this.roots.has(key)) this.roots.set(key, this.makeNode(MAXL, i, j));
      }
    }
    for (const [key, node] of this.roots) {
      if (node.ix < i0 - 1 || node.ix > i1 + 1 || node.iz < j0 - 1 || node.iz > j1 + 1) {
        this.release(node);
        this.roots.delete(key);
      } else if (node.ix >= i0 && node.ix <= i1 && node.iz >= j0 && node.iz <= j1) {
        this.visit(node, p);
      }
    }
  }

  // True once the finest tile under (x, z) is on screen.
  readyAt(x, z) {
    return this.visible.some((n) => n.level === 0 && x >= n.x && x < n.x + n.size && z >= n.z && z < n.z + n.size);
  }
}
