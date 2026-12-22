// Disaster motion that the renderer and the physics worker must agree on.
import { smooth } from './math.js';
export const TORNADO_LIFE = 27, TORNADO_H = 125;
export function tornadoState(T, t, out) {
  const a = t - T.t0, sp = 5.6, d = sp * Math.max(0, a - 1), w = 7 * Math.sin(a * 0.42 + T.ph) + 4 * Math.sin(a * 0.93 + T.ph * 2.3), cx = Math.cos(T.dir), cz = Math.sin(T.dir), c = T.curve * d * d * 0.004;
  out.x = T.x + cx * d - cz * (w - 7 * Math.sin(T.ph) * Math.exp(-a) + c); out.z = T.z + cz * d + cx * (w + c);
  out.s = smooth(0, 2.6, a) * (1 - smooth(TORNADO_LIFE - 4, TORNADO_LIFE, a)); out.age = a; return out;
}
// Funnel axis leans and wobbles with height.
export const funnelX = (y, t, T) => Math.sin(y * 0.035 + t * 1.1 + T.ph) * y * 0.075 + Math.sin(y * 0.09 - t * 1.9) * y * 0.018;
export const funnelZ = (y, t, T) => Math.cos(y * 0.03 + t * 0.9 + T.ph * 1.7) * y * 0.075 + Math.cos(y * 0.08 - t * 1.7) * y * 0.018;
export const funnelR = (y, T) => (4.2 + Math.pow(Math.max(y, 0) * 0.055, 1.75)) * T.size;
export const quakeEnv = (Q, t) => { const a = t - Q.t0; return smooth(0, 0.7, a) * (1 - smooth(Q.dur - 3.5, Q.dur, a)); };
// Incoming tsunami as a plane wave. Used as the water solver's boundary condition and to draw the open sea beyond the grid.
export const WAVE_C = 22;
export function incoming(T, x, z, t) {
  const rx = x - T.px, rz = z - T.pz, along = rx * T.dx + rz * T.dz, side = rx * -T.dz + rz * T.dx, s = WAVE_C * (t - T.t0) - along; if (s <= -40) return 0;
  const g = 0.45 + 0.55 * Math.exp(-(side * side) / (125 * 125)); if (s <= 0) return -0.1 * T.A * g * smooth(-40, 0, s);
  return T.A * g * (-0.1 + 1.1 * smooth(0, 26, s)) * (1 - smooth(120, 250, s)) * (1 + 0.1 * Math.sin(s * 0.09));
}
