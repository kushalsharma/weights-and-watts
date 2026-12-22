// Movement styles as pose channels (see CH in humanoid.js). Model space: +y up, +z forward, metres.
import { pose } from '../entities/humanoid.js';
import { lerp, sat, smooth, TAU } from '../core/rand.js';
const S = Math.sin, C = Math.cos;
const foot = (P, s, p, duty, A, lift, w) => {
  p = p - Math.floor(p); let z, y = 0.1, pt; if (p < duty) { const u = p / duty; z = A * (1 - 2 * u); const off = smooth(0.62, 1, u); y += off * lerp(0.07, 0.1, w); pt = lerp(-0.28 * (1 - w * 0.6) * (1 - smooth(0, 0.22, u)), 0.85, off); }
  else { const u = (p - duty) / (1 - duty), e = u * u * (3 - 2 * u); z = -A + 2 * A * e; y += 0.08 * (1 - u) + S(Math.pow(u, 0.72) * Math.PI) * lift; pt = lerp(lerp(0.85, 1.15, w), -0.28, smooth(0.1, 0.85, u)); }
  P['f' + s + 'z'] = z; P['f' + s + 'y'] = y; P['f' + s + 'p'] = pt;
};
export const gait = (spd) => { const w = smooth(2.4, 5.4, spd), sp = smooth(6.8, 9.4, spd); return { w, sp, f: lerp(lerp(0.75, 1.2, sat(spd / 2.2)), lerp(1.55, 1.95, sp), w), duty: lerp(0.62, lerp(0.36, 0.29, sp), w) }; };
export function move(P, ph, spd, t) {
  const { w, sp, f, duty } = gait(spd), A = Math.min(0.68, spd * duty / f / 2), k = sat(spd / 1.2);
  foot(P, 'l', ph, duty, A, lerp(0.10, lerp(0.34, 0.46, sp), w) * k, w); foot(P, 'r', ph + 0.5, duty, A, lerp(0.10, lerp(0.34, 0.46, sp), w) * k, w);
  const a = ph * TAU, sw = C(a - duty * 0.6), b2 = C(2 * a - (w > 0.5 ? 2.2 : 0.6));
  P.flx = lerp(0.095, 0.06, w); P.frx = -P.flx; P.hy = 0.925 - lerp(0.018, 0.05, w) + b2 * lerp(0.014, 0.042, w) * k; P.hz = lerp(0, -0.05, w); P.hx = -S(a) * lerp(0.02, 0.01, w) * k;
  P.hrx = lerp(0.03, lerp(0.17, 0.33, sp), w); P.hry = -sw * lerp(0.10, 0.20, w) * k; P.hrz = S(a) * 0.035 * k; P.sx = lerp(0.03, 0.06, w); P.sy = sw * lerp(0.17, 0.42, w) * k; P.sz = -S(a) * 0.03 * k; P.nx = -(P.hrx + P.sx) * 0.62; P.ny = -(P.hry + P.sy) * 0.9; P.nz = 0;
  const L = -sw, R = sw; // hands swing against the feet
  P.alx = lerp(0.285, 0.235 - 0.05 * Math.max(0, L), w); P.aly = lerp(0.865 + Math.abs(L) * 0.03, 1.10 + L * 0.16, w) - 0.02; P.alz = lerp(0.03 + L * 0.21 * k, 0.12 + L * lerp(0.30, 0.36, sp), w);
  P.arx = -lerp(0.285, 0.235 - 0.05 * Math.max(0, R), w); P.ary = lerp(0.865 + Math.abs(R) * 0.03, 1.10 + R * 0.16, w) - 0.02; P.arz = lerp(0.03 + R * 0.21 * k, 0.12 + R * lerp(0.30, 0.36, sp), w);
  P.elx = 0.5; P.erx = -0.5; P.ely = P.ery = -0.3; P.elz = P.erz = -1; P.klx = 0.08; P.krx = -0.08; P.hdl = P.hdr = 0.15; return P;
}
export function idle(P, t) {
  const b = S(t * 1.5), w = S(t * 0.31) * 0.6 + S(t * 0.17); P.flx = 0.12; P.frx = -0.12; P.fly = P.fry = 0.1; P.flz = 0.05; P.frz = -0.05; P.flp = P.frp = 0; P.hx = w * 0.014; P.hy = 0.915 + b * 0.004; P.hz = 0; P.hrx = 0.01; P.hry = 0.06; P.hrz = w * 0.012; P.sx = 0.015 + b * 0.014; P.sy = -0.05; P.sz = -w * 0.012; P.nx = -0.02 - b * 0.01 + S(t * 0.23) * 0.05; P.ny = S(t * 0.37) * S(t * 0.11) * 0.45; P.nz = 0;
  P.alx = 0.292 + b * 0.005; P.arx = -0.292 - b * 0.005; P.aly = P.ary = 0.862 + b * 0.005; P.alz = 0.045; P.arz = 0.02; P.elx = 0.55; P.erx = -0.55; P.ely = P.ery = -0.2; P.elz = P.erz = -1; P.klx = 0.16; P.krx = -0.16; P.hdl = P.hdr = 0.1; return P;
}
export function air(P, vy, t) { // rising: tucked; falling: open and balancing
  const f = smooth(3, -7, vy), wv = S(t * 7) * 0.07 * f; P.flx = 0.12; P.frx = -0.12; P.fly = lerp(0.40, 0.22, f); P.flz = lerp(0.22, 0.16, f); P.fry = lerp(0.18, 0.30, f); P.frz = lerp(-0.30, -0.24, f); P.flp = lerp(0.3, 0.25, f); P.frp = lerp(1.0, 0.6, f); P.hx = 0; P.hy = 0.94; P.hz = 0; P.hrx = lerp(0.12, 0.08, f); P.hry = 0; P.hrz = 0; P.sx = lerp(0.05, 0.10, f); P.sy = 0.1; P.sz = 0; P.nx = lerp(-0.1, 0.12, f); P.ny = 0; P.nz = 0;
  P.alx = lerp(0.42, 0.60, f); P.aly = lerp(1.25, 1.52, f) + wv; P.alz = lerp(0.24, 0.06, f); P.arx = -P.alx; P.ary = lerp(1.05, 1.50, f) - wv; P.arz = lerp(-0.12, 0.02, f); P.elx = 0.6; P.erx = -0.6; P.ely = P.ery = -0.8; P.elz = P.erz = -0.5; P.klx = 0.2; P.krx = -0.2; P.hdl = P.hdr = 0; return P;
}
export function crouch(P, k) { P.hy -= 0.30 * k; P.hrx += 0.38 * k; P.hz -= 0.06 * k; P.nx -= 0.25 * k; P.alz += 0.12 * k; P.arz += 0.12 * k; P.aly -= 0.16 * k; P.ary -= 0.16 * k; P.klx = 0.35; P.krx = -0.35; return P; }
export function swim(P, ph, spd, t) { // breast stroke when moving, treading water when still
  const m = sat(spd / 1.6), a = ph * TAU, up = 1 - m; const st = ph - Math.floor(ph); const pull = smooth(0.0, 0.42, st), rec = smooth(0.42, 0.62, st), gl = smooth(0.62, 0.85, st);
  const reach = pull * (1 - rec) + 0, side = S(Math.min(1, st / 0.5) * Math.PI) * 0.42, z = lerp(lerp(0.78, 0.18, pull), 0.78, gl * 1), y = lerp(1.18, 1.02, reach); const kick = S(sat((st - 0.45) / 0.3) * Math.PI); const tr = t * 3.2;
  P.hx = 0; P.hy = lerp(0.98 + S(t * 1.8) * 0.02, 1.08 + S(a) * 0.03, m); P.hz = lerp(0, -0.25, m); P.hrx = lerp(0.18, 1.22, m); P.hry = 0; P.hrz = 0; P.sx = lerp(0.0, -0.26 - 0.16 * reach, m); P.sy = 0; P.sz = 0; P.nx = lerp(-0.1, -0.62 - 0.12 * reach, m); P.ny = 0; P.nz = 0;
  P.alx = lerp(0.52 + C(tr) * 0.12, 0.13 + side, m); P.aly = lerp(1.15 + S(tr) * 0.03, y, m); P.alz = lerp(0.25 + S(tr) * 0.12, z, m); P.arx = -P.alx; P.ary = P.aly; P.arz = P.alz; P.elx = 1; P.erx = -1; P.ely = P.ery = lerp(-0.5, 0.15, m); P.elz = P.erz = -0.4;
  P.flx = lerp(0.16 + C(tr) * 0.08, 0.10 + kick * 0.24, m); P.fly = lerp(0.24 + S(tr) * 0.06, 0.92 + kick * 0.05, m); P.flz = lerp(0.05 + S(tr) * 0.15, -1.02 + kick * 0.34, m); P.frx = -lerp(0.16 - C(tr) * 0.08, 0.10 + kick * 0.24, m); P.fry = lerp(0.24 - S(tr) * 0.06, 0.92 + kick * 0.05, m); P.frz = lerp(0.05 - S(tr) * 0.15, -1.02 + kick * 0.34, m); P.flp = P.frp = lerp(0.5, 1.45, m); P.klx = lerp(0.3, 0.9, m); P.krx = -P.klx; P.hdl = P.hdr = 0; return P;
}
export function climb(P, ph, side, moving) { // hands and feet on the wall, which lies 0.4 m ahead
  const a = ph * TAU, s = S(a), c = C(a), lh = Math.max(0, c) * (moving ? 0.10 : 0), rh = Math.max(0, -c) * (moving ? 0.10 : 0);
  P.hx = -s * 0.03 + side * 0.05; P.hy = 0.90 + Math.abs(s) * 0.02; P.hz = 0.02; P.hrx = 0.10; P.hry = s * 0.12; P.hrz = s * 0.07; P.sx = -0.06; P.sy = -s * 0.10; P.sz = s * 0.05; P.nx = -0.38; P.ny = side * 0.5; P.nz = 0;
  P.alx = 0.27 + side * 0.10; P.aly = 1.60 + s * 0.20; P.alz = 0.385 - lh; P.arx = -0.27 + side * 0.10; P.ary = 1.60 - s * 0.20; P.arz = 0.385 - rh; P.elx = 0.9; P.erx = -0.9; P.ely = P.ery = -0.7; P.elz = P.erz = -0.25;
  P.flx = 0.17 + side * 0.06; P.fly = 0.36 - s * 0.17; P.flz = 0.25 - rh; P.frx = -0.17 + side * 0.06; P.fry = 0.36 + s * 0.17; P.frz = 0.25 - lh; P.flp = P.frp = -0.15; P.klx = 0.95; P.krx = -0.95; P.hdl = P.hdr = -0.4; return P;
}
export function glide(P, bank, pitch, t) {
  const sw = S(t * 1.7) * 0.05, l = 0.34 + pitch * 0.3; P.hx = bank * 0.10; P.hy = 0.90; P.hz = -0.10 - pitch * 0.16; P.hrx = l; P.hry = 0; P.hrz = -bank * 0.22; P.sx = -0.10; P.sy = 0; P.sz = bank * 0.10; P.nx = -0.16 - pitch * 0.2; P.ny = bank * -0.35; P.nz = 0; P.alx = 0.30; P.aly = 1.93; P.alz = 0.16; P.arx = -0.30; P.ary = 1.93; P.arz = 0.16; P.elx = 1; P.erx = -1; P.ely = P.ery = -0.2; P.elz = P.erz = 0.1;
  P.flx = 0.10; P.fly = 0.26 + sw + pitch * 0.12; P.flz = -0.44 - pitch * 0.24 + sw; P.frx = -0.10; P.fry = 0.18 - sw + pitch * 0.12; P.frz = -0.32 - pitch * 0.26 - sw; P.flp = P.frp = 0.95; P.klx = 0.15; P.krx = -0.15; P.hdl = P.hdr = -0.5; return P;
}
export function sit(P, t) { idle(P, t); P.hy = 0.42; P.hz = -0.05; P.hrx = -0.05; P.sx = 0.22; P.nx = -0.1; P.flz = 0.42; P.frz = 0.36; P.flx = 0.16; P.frx = -0.13; P.alx = 0.2; P.arx = -0.2; P.aly = P.ary = 0.58; P.alz = 0.30; P.arz = 0.28; P.elx = 1; P.erx = -1; return P; }
export const fresh = pose;
