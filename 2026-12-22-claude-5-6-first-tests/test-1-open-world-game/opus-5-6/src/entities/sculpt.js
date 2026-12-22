// Turns sculpted arrays (made in the workers) into skinned geometry and builds skeletons.
import * as THREE from '../../vendor/three.module.js';
export function bodyGeo(d) {
  const G = new THREE.BufferGeometry(), A = THREE.BufferAttribute; G.setAttribute('position', new A(d.pos, 3)); G.setAttribute('normal', new A(d.nor, 3)); G.setAttribute('aSlot', new A(d.slot, 1)); G.setAttribute('skinIndex', new A(d.si, 4)); G.setAttribute('skinWeight', new A(d.sw, 4)); G.setIndex(new A(d.idx, 1)); G.computeBoundingSphere(); return G;
}
export function makeSkeleton(bones) {
  const map = {}, list = []; for (const [n, b] of Object.entries(bones)) { const o = new THREE.Bone(); o.name = n; const p = b.parent ? bones[b.parent].p : [0, 0, 0]; o.position.set(b.p[0] - p[0], b.p[1] - p[1], b.p[2] - p[2]); map[n] = o; list.push(o); if (b.parent) map[b.parent].add(o); }
  return { map, list };
}
