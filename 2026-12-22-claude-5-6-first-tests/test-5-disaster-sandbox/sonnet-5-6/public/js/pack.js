// Turns a generated city into the flat arrays the simulation reads.
import { IN_STRIDE } from './layout.js';

export function packCity(city) {
  const n = city.pieces.length;
  const input = new Float32Array(n * IN_STRIDE);
  city.pieces.forEach((p, i) => {
    input.set([p.x, p.y, p.z, p.hx, p.hy, p.hz, p.q[0], p.q[1], p.q[2], p.q[3], p.mat, p.building, p.level, p.flags, 1, p.kind], i * IN_STRIDE);
  });
  return { n, buildings: city.buildings, input, terrain: city.terrain.slice(), resonance: city.resonance.slice() };
}
