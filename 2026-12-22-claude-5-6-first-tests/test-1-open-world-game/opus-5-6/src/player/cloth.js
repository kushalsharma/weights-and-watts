// Verlet cloth for the cape, pinned to the shoulders and kept outside the body.
import * as THREE from '../../vendor/three.module.js';
import { mat } from '../render/glsl.js';
import { noise2 } from '../core/rand.js';

export class Cape {
  constructor(tex, pal, shadows) {
    const W = this.W = 11, H = this.H = 12, n = W * H; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.len = 0.98; this.first = true;
    const g = this.geo = new THREE.BufferGeometry(); this.nr = new Float32Array(n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nr, 3).setUsage(THREE.DynamicDrawUsage));
    const uv = [], idx = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) uv.push(i / (W - 1), j / (H - 1)); for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = i + j * W; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mat = mat({ name: 'cape', side: THREE.DoubleSide, uniforms: { uPal: { value: pal }, tBA: { value: tex.buildA } }, vert: `varying vec3 vP,vN; varying vec2 vUv; void main(){ vP=position; vN=normal; vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      frag: /* glsl */`uniform vec3 uPal[11]; uniform sampler2DArray tBA; varying vec3 vP,vN; varying vec2 vUv; float star(vec2 p,float r){ float a=atan(p.x,p.y),l=length(p); return smoothstep(.01,-.01,l-r*(.42+.58*pow(abs(cos(a*2.)),7.))); }
        void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; vec3 alb=uPal[2]*(gl_FrontFacing?1.:.62); float t=texture(tBA,vec3(vUv*vec2(3.,3.6),7.)).r; vec2 e=vec2(min(vUv.x,1.-vUv.x),1.-vUv.y); float tr=step(e.y,.045)+step(e.x,.028)+(step(.062,e.y)*step(e.y,.072)); tr=min(tr,1.); tr=max(tr,star((vUv-vec2(.5,.56))*vec2(1.,1.05),.15)); alb=mix(alb,uPal[3]*(gl_FrontFacing?1.:.5),tr*.92); alb*=.35+t*.70;
        float sh=shadowAt(vP,N)*cloudShadow(vP); alb*=1.-uWet*.25; vec3 c=shade(alb,N,V,vP,.92,.85,sh,.30); c+=alb*pow(1.-sat(dot(N,V)),3.)*uAmbUp*.5; gl_FragColor=vec4(fogged(c,vP),1.); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; shadows.add(this.mesh, [0, 1]); this.pins = []; for (let i = 0; i < W; i++) { const a = (i / (W - 1) - 0.5) * 2.5; this.pins.push(new THREE.Vector3(Math.sin(a) * 0.205, 0.215 - Math.abs(Math.sin(a)) * 0.035, -Math.cos(a) * 0.135 - 0.02)); }
  }
  shift(dx, dz) { for (let i = 0; i < this.p.length; i += 3) { this.p[i] += dx; this.p[i + 2] += dz; this.o[i] += dx; this.o[i + 2] += dz; } }
  reset() { this.first = true; }
  /** chest, hips...: world matrices of bones; spheres: [x,y,z,r] body volumes. */
  step(dt, chest, spheres, wind, t, floorY, wet) {
    const { W, H, p, o } = this, rl = this.len / (H - 1), v = V1;
    if (this.first) { this.first = false; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { v.copy(this.pins[i]).applyMatrix4(chest); const k = (i + j * W) * 3; p[k] = o[k] = v.x + (i / (W - 1) - 0.5) * 0.3 * j / H; p[k + 1] = o[k + 1] = v.y - j * rl; p[k + 2] = o[k + 2] = v.z; } }
    const n = Math.min(4, Math.max(1, Math.round(dt * 120))), h = dt / n, damp = Math.pow(wet ? 0.02 : 0.16, h), g = wet ? -3 : -9.0;
    for (let s = 0; s < n; s++) {
      for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) { const k = (i + j * W) * 3, gust = 0.5 + 0.9 * noise2(p[k] * 0.9 + t * 2.1, p[k + 1] * 1.3 - t * 1.4 + p[k + 2] * 0.7, 5); for (let c = 0; c < 3; c++) { const x = p[k + c], vel = (x - o[k + c]) * damp, a = c === 1 ? g + wind.y * gust * 2.4 : (c ? wind.z : wind.x) * gust * 2.4; o[k + c] = x; p[k + c] = x + vel + a * h * h; } }
      for (let i = 0; i < W; i++) { v.copy(this.pins[i]).applyMatrix4(chest); const k = i * 3; p[k] = v.x; p[k + 1] = v.y; p[k + 2] = v.z; o[k] = v.x; o[k + 1] = v.y; o[k + 2] = v.z; }
      for (let it = 0; it < 5; it++) {
        for (let j = 0; j < H; j++) { const rw = (0.046 + 0.052 * j / (H - 1)); for (let i = 0; i < W; i++) { const a = i + j * W; if (j < H - 1) this.link(a, a + W, rl, j === 0); if (i < W - 1 && j) this.link(a, a + 1, rw, false); if (i < W - 1 && j < H - 1 && j) this.link(a, a + W + 1, Math.hypot(rl, rw), false, 0.3); if (j < H - 2) this.link(a, a + 2 * W, rl * 2, j === 0, 0.12); } }
        for (let a = W; a < W * H; a++) { const k = a * 3; for (const s2 of spheres) { const dx = p[k] - s2[0], dy = p[k + 1] - s2[1], dz = p[k + 2] - s2[2], d = dx * dx + dy * dy + dz * dz; if (d < s2[3] * s2[3]) { const l = Math.sqrt(d) || 1e-5, q = s2[3] / l; p[k] = s2[0] + dx * q; p[k + 1] = s2[1] + dy * q; p[k + 2] = s2[2] + dz * q; } } if (p[k + 1] < floorY + 0.03) p[k + 1] = floorY + 0.03; }
      }
    }
    // smooth normals
    const N = this.nr; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const l = (Math.max(0, i - 1) + j * W) * 3, r = (Math.min(W - 1, i + 1) + j * W) * 3, u = (i + Math.max(0, j - 1) * W) * 3, d = (i + Math.min(H - 1, j + 1) * W) * 3, ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]; let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const q = Math.hypot(nx, ny, nz) || 1, k = (i + j * W) * 3; N[k] = nx / q; N[k + 1] = ny / q; N[k + 2] = nz / q; }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }
  link(a, b, L, pin, stiff = 1) { const p = this.p; a *= 3; b *= 3; const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (d - L) / d * stiff; if (stiff < 1 && d > L && stiff < 0.2) return; if (pin) { p[b] -= dx * k; p[b + 1] -= dy * k; p[b + 2] -= dz * k; } else { const q = k * 0.5; p[a] += dx * q; p[a + 1] += dy * q; p[a + 2] += dz * q; p[b] -= dx * q; p[b + 1] -= dy * q; p[b + 2] -= dz * q; } }
}
const V1 = new THREE.Vector3();

/** The glider: an arched fabric wing on a bent-wood frame. */
export function makeGlider(tex, pal, shadows) {
  const grp = new THREE.Group(), P = [], N = [], UV = [], I = [], A = 25, B = 9, span = 1.95, chord = 0.62;
  const surf = (u, v) => { const x = (u * 2 - 1), e = 1 - Math.abs(x) ** 2.6; const ch = chord * (0.42 + 0.58 * Math.sqrt(Math.max(0, e))), z = 0.10 + (0.5 - v) * 2 * ch * 0.9 - Math.abs(x) ** 2 * 0.42, rib = Math.abs(Math.sin(u * Math.PI * 6)); return [x * span, 2.52 - x * x * 0.50 + 0.13 * Math.sin(v * Math.PI) * (0.5 + 0.5 * e) + rib * 0.045 * Math.sin(v * Math.PI) - v * 0.10, z]; };
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A * 2; i++) { const u = i / (A * 2), v = j / B, p = surf(u, v), e = 0.004, a = surf(Math.min(1, u + e), v), b = surf(Math.max(0, u - e), v), c = surf(u, Math.min(1, v + e)), d = surf(u, Math.max(0, v - e)); P.push(...p); const n = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).normalize(); if (n.y < 0) n.negate(); N.push(n.x, n.y, n.z); UV.push(u, v); }
  const R = A * 2 + 1; for (let j = 0; j < B; j++) for (let i = 0; i < A * 2; i++) { const a = i + j * R; I.push(a, a + 1, a + R, a + 1, a + R + 1, a + R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  const m = mat({ name: 'wing', side: THREE.DoubleSide, uniforms: { uPal: { value: pal }, tBA: { value: tex.buildA }, uOpen: { value: 0 } }, vert: `uniform float uOpen; varying vec3 vP,vN; varying vec2 vUv; void main(){ vec3 p=position; p.x*=mix(.08,1.,uOpen); p.y=mix(2.1,p.y,uOpen); p.y+=sin(uTime*17.+p.x*5.+p.z*9.)*.012*(1.-uv.y*.0)*uv.y; vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; vUv=uv; gl_Position=projectionMatrix*viewMatrix*w; }`,
    frag: /* glsl */`uniform vec3 uPal[11]; uniform sampler2DArray tBA; varying vec3 vP,vN; varying vec2 vUv; void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; vec2 p=(vUv-vec2(.5,.5))*vec2(3.9,1.15); float x=abs(vUv.x-.5)*2.; vec3 cr=uPal[9]; vec3 alb=cr; float band=smoothstep(.004,-.004,abs(x-.62)-.055)+step(.90,x); alb=mix(alb,uPal[2],min(band,1.)); float a=atan(p.x,p.y),l=length(p); float st=smoothstep(.01,-.01,l-.40*(.36+.64*pow(abs(cos(a*2.)),6.))),rg=smoothstep(.01,-.01,abs(l-.46)-.014); alb=mix(alb,uPal[3],max(st,rg)); float sm=smoothstep(.10,.0,abs(sin(vUv.x*18.85))); alb*=1.-sm*.35; alb*=.4+.65*texture(tBA,vec3(p*2.2,7.)).r; float ed=step(vUv.y,.03)+step(.97,vUv.y); alb=mix(alb,uPal[3]*.8,min(ed,1.));
      float sh=shadowAt(vP+N*.05,N)*cloudShadow(vP); vec3 c=shade(alb,N,V,vP,.8,1.,sh,.0)+alb*uSunCol*sat(-dot(N,uSunDir))*cloudShadow(vP)*.42; gl_FragColor=vec4(fogged(c,vP),1.); }` });
  const wing = new THREE.Mesh(g, m); wing.frustumCulled = false; shadows.add(wing, [0, 1]); grp.add(wing); grp.userData.wing = m;
  return grp;
}
/** Round bars between points, as one mesh in the people material (slot colours). */
export function bars(list, slot, material, shadows) {
  const P = [], N = [], S = [], I = [], a = V1, b = new THREE.Vector3(), d = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), n = new THREE.Vector3(); for (const [p, q, r] of list) { a.set(...p); b.set(...q); d.copy(b).sub(a).normalize(); x.set(0, 1, 0).cross(d); if (x.lengthSq() < 0.01) x.set(1, 0, 0).cross(d); x.normalize(); y.crossVectors(d, x); const s = P.length / 3; for (const e of [a, b]) for (let k = 0; k < 7; k++) { const t = k / 7 * 6.2832; n.copy(x).multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); P.push(e.x + n.x * r, e.y + n.y * r, e.z + n.z * r); N.push(n.x, n.y, n.z); S.push(slot); } for (let k = 0; k < 7; k++) { const u = s + k, v = s + (k + 1) % 7; I.push(u, v, v + 7, u, v + 7, u + 7); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); const m = new THREE.Mesh(g, material); m.frustumCulled = false; shadows.add(m, [0, 1]); return m;
}
