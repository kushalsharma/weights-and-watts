// Draws every simulated piece, instanced, one mesh per shape. Facades are painted in the shader.
import * as THREE from '../../vendor/three.module.js';
import { NOISE, SKY, LIGHT, QUAKE, QUAT } from './shaders.js';
import { KIND, OFF_PIECES, PSTRIDE } from '../layout.js';

// ------------------------------------------------------------------ geometry
class Geo {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
  }
  tri(a, b, c, part, na, nb, nc) {
    if (!na) {
      const u = new THREE.Vector3().subVectors(b, a);
      const v = new THREE.Vector3().subVectors(c, a);
      na = nb = nc = u.cross(v).normalize();
    }
    for (const [v, n] of [[a, na], [b, nb], [c, nc]]) {
      this.p.push(v.x, v.y, v.z);
      this.n.push(n.x, n.y, n.z);
      this.c.push(...part);
    }
  }
  quad(a, b, c, d, part) {
    this.tri(a, b, c, part);
    this.tri(a, c, d, part);
  }
  // corners: 4 bottom then 4 top, each counter-clockwise seen from above
  hexa(v, part) {
    const [a, b, c, d, e, f, g, h] = v.map((q) => new THREE.Vector3(...q));
    this.quad(a, b, c, d, part);
    this.quad(e, h, g, f, part);
    this.quad(a, e, f, b, part);
    this.quad(b, f, g, c, part);
    this.quad(c, g, h, d, part);
    this.quad(d, h, e, a, part);
  }
  box(x, y, z, sx, sy, sz, part, taperX = 1, taperZ = 1) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, tx = hx * taperX, tz = hz * taperZ;
    this.hexa(
      [
        [x - hx, y - hy, z - hz], [x + hx, y - hy, z - hz], [x + hx, y - hy, z + hz], [x - hx, y - hy, z + hz],
        [x - tx, y + hy, z - tz], [x + tx, y + hy, z - tz], [x + tx, y + hy, z + tz], [x - tx, y + hy, z + tz],
      ],
      part,
    );
  }
  add(geometry, part, matrix) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      this.p.push(p.getX(i), p.getY(i), p.getZ(i));
      this.n.push(n.getX(i), n.getY(i), n.getZ(i));
      this.c.push(...part);
    }
  }
  build() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.c, 4));
    return g;
  }
}
const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );

const TINT = [1, 1, 1, 0];
const GLASSP = [0.05, 0.09, 0.13, 2];
const solid = (r, g, b) => [r, g, b, 1];
const glow = (r, g, b) => [r, g, b, 3];
const leaf = (s) => [s, s, s, 4];

function carGeo() {
  const g = new Geo();
  g.box(0, -0.17, 0, 4.3, 0.56, 1.95, TINT, 0.97, 0.93);
  g.box(-0.2, 0.3, 0, 2.5, 0.42, 1.84, GLASSP, 0.68, 0.86);
  g.box(-0.29, 0.56, 0, 1.66, 0.11, 1.6, TINT, 0.92, 0.94);
  const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10);
  for (const x of [-1.38, 1.38])
    for (const z of [-0.88, 0.88]) {
      g.add(wheel, solid(0.015, 0.015, 0.017), M(x, -0.37, z, 1, 1, 1, Math.PI / 2));
      g.add(new THREE.CylinderGeometry(0.19, 0.19, 0.3, 8), solid(0.35, 0.36, 0.38), M(x, -0.37, z, 1, 1, 1, Math.PI / 2));
    }
  for (const z of [-0.66, 0.66]) {
    g.box(2.14, -0.08, z, 0.06, 0.16, 0.36, glow(1.4, 1.3, 1.0));
    g.box(-2.14, -0.08, z, 0.06, 0.16, 0.36, glow(1.1, 0.05, 0.03));
  }
  g.box(2.13, -0.34, 0, 0.1, 0.18, 1.6, solid(0.03, 0.03, 0.035));
  g.box(-2.13, -0.34, 0, 0.1, 0.18, 1.6, solid(0.03, 0.03, 0.035));
  return g.build();
}

function trunkGeo() {
  const g = new Geo();
  g.add(new THREE.CylinderGeometry(0.72, 1.15, 2.1, 7), TINT, M(0, 0.02, 0));
  return g.build();
}

function blob(radius, seed) {
  const g = new THREE.IcosahedronGeometry(radius, 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const s = Math.sin(v.x * 7.1 + seed) * Math.sin(v.y * 6.3 + seed * 2) * Math.sin(v.z * 8.7 - seed);
    v.multiplyScalar(1 + s * 0.3);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // keep spherical normals: foliage reads softer
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

function crownGeo() {
  const g = new Geo();
  g.add(blob(0.72, 1), leaf(1.0), M(0, -0.05, 0));
  g.add(blob(0.55, 2), leaf(1.18), M(0.38, 0.34, 0.14));
  g.add(blob(0.52, 3), leaf(0.85), M(-0.4, 0.2, -0.24));
  g.add(blob(0.46, 4), leaf(1.3), M(-0.08, 0.56, 0.32));
  g.add(blob(0.48, 5), leaf(0.75), M(0.14, -0.36, -0.36));
  return g.build();
}

function palmGeo() {
  const g = new Geo();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let f = 0; f < 10; f++) {
    const a = (f / 10) * Math.PI * 2 + (f % 2) * 0.2;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const lift = f % 2 ? 0.9 : 0.45;
    let prev = null;
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      const y = -0.2 + lift * t * 2.0 - t * t * 2.3;
      const w = 0.17 * Math.sin(Math.PI * Math.min(0.97, t * 0.85 + 0.12));
      const c = V(dx * t, y, dz * t);
      const l = V(c.x + px * w, y - 0.12, c.z + pz * w), r = V(c.x - px * w, y - 0.12, c.z - pz * w);
      if (prev) {
        const part = leaf(f % 2 ? 1.15 : 0.9);
        g.quad(prev.c, c, l, prev.l, part);
        g.quad(prev.r, r, c, prev.c, part);
      }
      prev = { c, l, r };
    }
  }
  g.add(new THREE.IcosahedronGeometry(0.14, 1), solid(0.22, 0.14, 0.05), M(0, -0.3, 0, 1, 2.2, 1));
  return g.build();
}

function boatGeo() {
  const g = new Geo();
  const ring = (y, sx, sz) => [
    [-0.98 * sx, y, -0.78 * sz], [-0.98 * sx, y, 0.78 * sz], [0.34 * sx, y, 0.9 * sz], [1.0 * sx, y, 0], [0.34 * sx, y, -0.9 * sz],
  ].map((q) => new THREE.Vector3(...q));
  const low = ring(-0.92, 0.82, 0.5), mid = ring(-0.3, 0.95, 0.92), top = ring(0.32, 1.02, 1.05);
  const band = (a, b, part) => {
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5;
      g.quad(a[i], a[j], b[j], b[i], part);
    }
  };
  band(low, mid, solid(0.30, 0.03, 0.02));
  band(mid, top, TINT);
  for (let i = 1; i < 4; i++) {
    g.tri(low[0], low[i + 1], low[i], solid(0.2, 0.03, 0.02));
    g.tri(top[0], top[i], top[i + 1], solid(0.55, 0.40, 0.22));
  }
  g.box(-0.25, 0.68, 0, 0.62, 0.72, 1.15, solid(0.85, 0.85, 0.82), 0.82, 0.9);
  g.box(-0.22, 0.86, 0, 0.58, 0.24, 1.18, GLASSP, 0.95, 1);
  g.box(0.2, 1.7, 0, 0.022, 2.8, 0.06, solid(0.5, 0.5, 0.52));
  g.box(-0.95, 0.5, 0, 0.1, 0.4, 1.1, solid(0.1, 0.1, 0.12));
  return g.build();
}

function cylGeo() {
  const g = new Geo();
  g.add(new THREE.CylinderGeometry(1, 1, 2, 24), TINT);
  return g.build();
}
function coneGeo() {
  const g = new Geo();
  const c = new THREE.ConeGeometry(1.16, 2, 8, 1, false).toNonIndexed();
  c.computeVertexNormals();
  g.add(c, TINT, M(0, 0, 0, 1, 1, 1, 0, Math.PI / 8, 0));
  return g.build();
}
function lampGeo() {
  // modelled in metres around the pole's box (half size 0.1 x 2.6 x 0.1)
  const g = new Geo();
  const dark = solid(0.04, 0.045, 0.055);
  g.add(new THREE.CylinderGeometry(0.07, 0.12, 5.2, 8), dark);
  g.box(0, 2.55, 0.45, 0.09, 0.09, 0.95, dark);
  g.box(0, 2.48, 0.98, 0.34, 0.16, 0.5, dark);
  g.box(0, 2.38, 0.98, 0.26, 0.06, 0.4, glow(1.6, 1.15, 0.6));
  return g.build();
}

// ------------------------------------------------------------------ shaders
const VERT = /* glsl */ `
in vec4 aPart;
in vec4 iPos;
in vec4 iQuat;
in vec3 iHalf;
in vec3 iColor;
in vec4 iInfo;
out vec3 vWorld;
out vec3 vN;
out vec3 vNL;
out vec3 vLocal;
flat out vec3 vHalf;
flat out vec3 vColor;
flat out vec4 vInfo;
flat out float vState;
out vec4 vPart;
uniform float uTime;
${QUAT}
${QUAKE}
uniform vec4 uTornado; // x, z, strength, radius
void main(){
  float state = iPos.w;
  if (iPos.y < -900.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 local = position * iHalf;
  vec3 nl = normal / max(iHalf, vec3(0.001));
#ifdef KIND_LAMP
  local = position; nl = normal;
#endif
#ifdef KIND_CAR
  local = position * (iHalf / vec3(2.15, 0.725, 0.975));
  nl = normal;
#endif
  vec3 wp = iPos.xyz + qrot(iQuat, local);
  vec3 n = normalize(qrot(iQuat, normalize(nl)));
  bool isStatic = state >= 8.0;
#ifdef FOLIAGE
  if (aPart.a > 3.5) {
    float w = 0.05 + uTornado.z * smoothstep(uTornado.w * 2.5, 0.0, distance(wp.xz, uTornado.xy)) * 0.55;
    wp.x += sin(uTime * 2.3 + wp.x * 0.7 + wp.z * 0.4 + wp.y) * w * (local.y + 1.0) * 0.6;
    wp.z += cos(uTime * 1.9 + wp.z * 0.8 + wp.y * 1.3) * w * (local.y + 1.0) * 0.6;
  }
#endif
  if (isStatic) wp += quakeOffset(wp);
  vWorld = wp;
  vN = n;
  vNL = normal;
  vLocal = local;
  vHalf = iHalf;
  vColor = iColor;
  vInfo = iInfo;
  vState = state;
  vPart = aPart;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const DEPTH_FRAG = /* glsl */ `
out vec4 outColor;
void main(){ outColor = vec4(1.0); }
`;

const COMMON_FRAG = /* glsl */ `
in vec3 vWorld;
in vec3 vN;
in vec3 vNL;
in vec3 vLocal;
flat in vec3 vHalf;
flat in vec3 vColor;
flat in vec4 vInfo;
flat in float vState;
in vec4 vPart;
uniform float uTime;
out vec4 outColor;
${NOISE}
${SKY}
${LIGHT}

vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 reflection(vec3 n){
  vec3 v = normalize(vWorld - cameraPosition);
  vec3 r = reflect(v, n);
  vec3 sky = skyColor(normalize(vec3(r.x, abs(r.y) * 0.8 + 0.02, r.z)));
  // below the horizon the glass sees the city, not the sky
  float blocks = vnoise(r.xz / max(abs(r.y) + 0.3, 0.3) * 5.0);
  vec3 town = mix(vec3(0.06, 0.055, 0.05), vec3(0.34, 0.27, 0.2), blocks);
  return mix(town, sky, smoothstep(-0.12, 0.16, r.y));
}
float fresnel(vec3 n){
  vec3 v = normalize(cameraPosition - vWorld);
  return 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
}

// char, embers, wetness and fog: applied to every surface
vec3 finish(vec3 albedo, vec3 emissive, vec3 n, vec2 uv, float gloss){
  float s = vState >= 8.0 ? vState - 8.0 : vState;
  float wet = 0.0;
  if (s >= 4.0) { wet = 1.0; s -= 4.0; }
  float burning = 0.0;
  if (s >= 2.0) { burning = 1.0; s -= 2.0; }
  float charr = clamp(s, 0.0, 1.0);
  if (charr > 0.001) {
    float k = smoothstep(0.0, 1.0, charr * 1.6 - fbm(uv * 1.3 + vInfo.w * 9.0) * 0.6);
    albedo = mix(albedo, vec3(0.040, 0.031, 0.026) * (0.6 + 1.1 * vnoise(uv * 5.0)), k * 0.93);
    emissive *= 1.0 - k;
    gloss *= 1.0 - k;
  }
  if (burning > 0.5) {
    float e = fbm(uv * 2.4 + vec2(vInfo.w * 31.0, -uTime * 1.6));
    float hot = smoothstep(0.48, 0.8, e);
    emissive += vec3(3.6, 0.85, 0.10) * hot * (0.7 + 0.3 * sin(uTime * 11.0 + vInfo.w * 40.0));
  }
  if (wet > 0.5) { albedo *= 0.62; gloss = max(gloss, 0.25); }
  float ao = mix(0.62, 1.0, clamp((vWorld.y - 0.2) / 6.0, 0.0, 1.0));
  vec3 col = shade(albedo, n, vWorld, ao) + emissive;
  if (gloss > 0.0) {
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 h = normalize(v + uSunDir);
    col += uSunColor * pow(max(dot(n, h), 0.0), 120.0) * gloss * shadowAt(vWorld, n);
  }
  return applyFog(col, vWorld);
}
`;

const FACADE_FRAG = /* glsl */ `
${COMMON_FRAG}
float aaw;
float rectCov(vec2 p, vec2 h){
  vec2 d = abs(p) - h;
  return 1.0 - smoothstep(-aaw, aaw, max(d.x, d.y));
}
float lineCov(float x, float period, float width){
  float f = abs(fract(x / period - 0.5) - 0.5) * period;
  float c = 1.0 - smoothstep(width * 0.5 - aaw, width * 0.5 + aaw, f);
  return mix(c, width / period, clamp(aaw * 2.5 / period, 0.0, 1.0));
}
vec3 glassPane(vec3 n, vec2 cell, vec3 tint, out vec3 emis, float litChance){
  float h = hash12(cell + vInfo.w * 113.0);
  vec3 nn = normalize(n + vec3(hash12(cell) - 0.5, hash12(cell + 3.1) - 0.5, hash12(cell + 7.7) - 0.5) * 0.05);
  float f = fresnel(nn);
  emis = reflection(nn) * mix(vec3(1.0), tint * 3.0, 0.35) * (0.16 + 0.84 * f);
  vec3 inside = vec3(0.012, 0.016, 0.022);
  if (h > 1.0 - litChance) emis += vec3(1.1, 0.68, 0.30) * (0.35 + 0.5 * hash12(cell.yx + 5.0));
  else if (h < 0.16) inside = vec3(0.45, 0.40, 0.32);
  return inside;
}

void main(){
  int mat = int(vInfo.x + 0.5);
  int faces = int(vInfo.y + 0.5);
  int style = int(vInfo.z + 0.5);
  vec3 base = lin(vColor);
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec2 uv, size;
  int face;
#ifdef KIND_CYL
  float ang = atan(vLocal.z, vLocal.x);
  if (abs(vNL.y) > 0.6) { face = vNL.y > 0.0 ? 2 : 3; uv = vLocal.xz; size = vHalf.xz * 2.0; }
  else { face = 0; uv = vec2(-ang * vHalf.x, vLocal.y); size = vec2(6.2831853 * vHalf.x, vHalf.y * 2.0); }
#else
  vec3 an = abs(vNL);
  if (an.x > an.y && an.x > an.z) { face = vNL.x > 0.0 ? 0 : 1; uv = vec2(vNL.x > 0.0 ? -vLocal.z : vLocal.z, vLocal.y); size = vHalf.zy * 2.0; }
  else if (an.y > an.z) { face = vNL.y > 0.0 ? 2 : 3; uv = vLocal.xz; size = vHalf.xz * 2.0; }
  else { face = vNL.z > 0.0 ? 4 : 5; uv = vec2(vNL.z > 0.0 ? vLocal.x : -vLocal.x, vLocal.y); size = vHalf.xy * 2.0; }
#endif
  bool ext = (faces & (1 << face)) != 0;
  aaw = max(length(fwidth(uv)) * 0.6, 0.004);
  vec3 albedo = base;
  vec3 emis = vec3(0.0);
  float gloss = 0.0;
  float grain = vnoise(uv * 7.0 + vInfo.w * 50.0);
  float blot = vnoise(uv * 0.8 + vInfo.w * 19.0);
  bool isWall = mat == 0 || mat == 1 || mat == 2 || mat == 3 || mat == 14 || mat == 17;
  bool side = face != 2 && face != 3;
  bool thin = min(size.x, size.y) < 0.6;

  if (style == 4 && mat == 11) {                      // shipping container
    float rib = sin(uv.x * 22.0);
    n = normalize(n + (side && size.x > 3.0 ? vec3(cos(uv.x * 22.0) * 0.25) * (abs(vNL.z) > 0.5 ? vec3(1,0,0) : vec3(0,0,1)) : vec3(0.0)));
    albedo = base * (0.82 + 0.18 * rib * clamp(1.0 - aaw * 8.0, 0.0, 1.0));
    if (size.x < 3.0 && side) albedo = base * 0.85 * (1.0 - 0.5 * lineCov(uv.x, 0.6, 0.07));
    albedo *= 1.0 - 0.45 * (1.0 - rectCov(uv, size * 0.5 - 0.14));
    albedo = mix(albedo, vec3(0.10, 0.04, 0.015), smoothstep(0.66, 0.9, blot) * 0.6);
  } else if (mat == 16) {                             // fuel tank
    albedo = base;
    if (side) {
      albedo = mix(albedo, vec3(0.55, 0.03, 0.02), rectCov(vec2(0.0, uv.y - 0.4), vec2(1e3, 0.55)));
      albedo *= 1.0 - 0.3 * lineCov(uv.x, 2.6, 0.06);
    }
    albedo = mix(albedo, vec3(0.22, 0.09, 0.03), smoothstep(0.62, 0.95, vnoise(uv * vec2(2.0, 0.35))) * 0.6);
    gloss = 0.3;
  } else if (style == 5) {                            // lighthouse lantern
    float m = lineCov(uv.x, 1.0, 0.1);
    albedo = vec3(0.05);
    emis = side ? vec3(3.2, 2.2, 0.8) * (1.0 - m) : vec3(0.0);
  } else if (mat == 6) {                              // roof tiles
    float along = face == 2 || face == 3 ? uv.y : uv.x;
    float across = face == 2 || face == 3 ? uv.x : uv.y;
    float row = floor(along / 0.38);
    float tile = hash12(vec2(row, floor((across + mod(row, 2.0) * 0.15) / 0.3)) + vInfo.w * 17.0);
    albedo = base * (0.75 + 0.45 * tile);
    albedo *= 1.0 - 0.5 * lineCov(along, 0.38, 0.07);
    albedo *= 0.9 + 0.2 * grain;
#ifdef KIND_CONE
    albedo = base * (0.8 + 0.25 * grain) * (1.0 - 0.35 * lineCov(vLocal.y, 0.42, 0.07));
#endif
    if (face == 3) albedo = lin(vec3(0.45, 0.32, 0.22));
  } else if (mat == 4) {                              // floor slabs, parapets
    if (face == 2) {
      if (ext && style == 1) { albedo = lin(vec3(0.36, 0.35, 0.34)) * (0.7 + 0.6 * vnoise(uv * 11.0)) * (0.85 + 0.3 * blot); }
      else {
        albedo = fract(vInfo.w * 7.0) < 0.5 ? lin(vec3(0.55, 0.40, 0.26)) : lin(vec3(0.62, 0.60, 0.55));
        albedo *= (0.85 + 0.3 * grain) * (1.0 - 0.35 * lineCov(uv.x, 0.45, 0.025));
      }
    } else if (face == 3) albedo = lin(vec3(0.72, 0.70, 0.66)) * (0.9 + 0.2 * blot);
    else if (ext) albedo = base * (0.92 + 0.14 * grain) * (1.0 - 0.3 * rectCov(vec2(0.0, uv.y + size.y * 0.5), vec2(1e3, 0.06)));
    else {
      albedo = lin(vec3(0.50, 0.48, 0.45)) * (0.7 + 0.5 * grain);
      albedo = mix(albedo, vec3(0.12, 0.045, 0.02), lineCov(uv.x + 0.1, 0.55, 0.04) * rectCov(vec2(0.0, uv.y), vec2(1e3, 0.04)));
    }
  } else if (isWall && ext && side && !thin) {        // the street side of a wall
    float w = size.x, h = size.y;
    if (mat == 2) {                                   // glass curtain wall
      float cw = w / max(1.0, floor(w / 1.35 + 0.5));
      vec2 cell = vec2(floor((uv.x + w * 0.5) / cw), floor(vWorld.y / 1.6));
      vec3 e;
      albedo = glassPane(n, cell, base, e, 0.04);
      emis = e * 1.25;
      float frame = max(lineCov(uv.x + w * 0.5, cw, 0.09), 1.0 - rectCov(vec2(0.0, uv.y), vec2(1e3, h * 0.5 - 0.09)));
      float spandrel = rectCov(vec2(0.0, uv.y + h * 0.5 - 0.3), vec2(1e3, 0.3));
      albedo = mix(albedo, lin(vColor) * 0.55, spandrel);
      emis = mix(emis, emis * 0.5, spandrel);
      albedo = mix(albedo, lin(vec3(0.70, 0.73, 0.75)), frame);
      emis *= 1.0 - frame;
      gloss = 0.9 * (1.0 - frame);
    } else if (mat == 17) {                           // shopfront
      float awnH = 0.55;
      float awning = rectCov(vec2(0.0, uv.y - (h * 0.5 - awnH * 0.5)), vec2(1e3, awnH * 0.5));
      vec3 ac = fract(vInfo.w * 3.7) < 0.33 ? vec3(0.62, 0.08, 0.05) : (fract(vInfo.w * 3.7) < 0.66 ? vec3(0.04, 0.28, 0.20) : vec3(0.06, 0.14, 0.40));
      vec3 e;
      albedo = glassPane(n, vec2(floor(uv.x), 2.0), vec3(0.3, 0.4, 0.45), e, 0.0);
      emis = e * 0.8 + vec3(0.85, 0.55, 0.25) * 0.22 * smoothstep(h * 0.5, -h * 0.1, uv.y) * step(0.4, vnoise(uv * 2.3));
      float frame = max(lineCov(uv.x + w * 0.5, w * 0.5, 0.11), 1.0 - rectCov(vec2(uv.x, uv.y), vec2(w * 0.5 - 0.1, h * 0.5 - 0.1)));
      albedo = mix(albedo, lin(vec3(0.14, 0.13, 0.12)), frame);
      emis *= 1.0 - frame;
      vec3 stripes = mix(ac, ac * 0.55 + 0.35, step(0.5, fract(uv.x / 0.6)));
      albedo = mix(albedo, stripes, awning);
      emis *= 1.0 - awning;
    } else {
      // wall surface
      if (mat == 1) {
        float row = floor(uv.y / 0.21);
        float ux = uv.x + mod(row, 2.0) * 0.24;
        float brick = hash12(vec2(floor(ux / 0.48), row) + vInfo.w * 7.0);
        float detail = clamp(1.0 - aaw / 0.09, 0.0, 1.0);
        albedo = base * mix(1.0, 0.72 + 0.6 * brick, detail);
        float mortar = max(lineCov(uv.y, 0.21, 0.028), lineCov(ux, 0.48, 0.028));
        albedo = mix(albedo, lin(vec3(0.72, 0.68, 0.60)), mortar * 0.75);
      } else if (mat == 14) {
        float row = floor(uv.y / 0.55);
        float ux = uv.x + mod(row, 2.0) * 0.5;
        albedo = base * (0.8 + 0.35 * hash12(vec2(floor(ux / 1.0), row) + vInfo.w));
        albedo *= 1.0 - 0.35 * max(lineCov(uv.y, 0.55, 0.035), lineCov(ux, 1.0, 0.035));
      } else albedo = base * (0.9 + 0.12 * grain + 0.1 * blot);
      if (mat == 0) albedo *= 1.0 - 0.28 * (1.0 - rectCov(uv, size * 0.5 - 0.035));
      // rain streaks and grime
      albedo *= 1.0 - 0.16 * smoothstep(0.55, 0.9, vnoise(uv * vec2(3.5, 0.45) + vInfo.w * 11.0));

      // windows
      float n_ = 1.0; vec2 half_ = vec2(0.0); float cy = 0.05 * h;
      if (mat == 14) {
        if (style == 1) half_ = vec2(0.28, 0.45);
        else if (style == 2) half_ = vec2(min(0.55, w * 0.22), h * 0.32);
      } else if (style == 0) { n_ = max(1.0, floor(w / 1.55 + 0.4)); half_ = vec2(min(0.48, w / n_ * 0.3), h * 0.29); }
      else if (style == 1) { half_ = vec2(w * 0.5 - 0.28, h * 0.25); }
      else if (style == 2) { n_ = max(1.0, floor(w / 1.2 + 0.4)); half_ = vec2(w / n_ * 0.27, h * 0.37); }
      if (half_.x > 0.05) {
        float cw = w / n_;
        float ix = clamp(floor((uv.x + w * 0.5) / cw), 0.0, n_ - 1.0);
        vec2 p = vec2(uv.x + w * 0.5 - (ix + 0.5) * cw, uv.y - cy);
        float frame = rectCov(p, half_ + 0.085);
        float glass = rectCov(p, half_);
        if (mat == 14 && style == 2) {
          vec2 q = vec2(p.x, max(p.y - half_.y, 0.0));
          float arch = 1.0 - smoothstep(half_.x - aaw, half_.x + aaw, length(q));
          glass = max(rectCov(p + vec2(0.0, 0.0), half_), arch * step(half_.y - 0.01, p.y));
          frame = glass;
        }
        float sill = rectCov(p + vec2(0.0, half_.y + 0.13), vec2(half_.x + 0.16, 0.06));
        vec3 trim = mat == 1 ? vec3(0.80, 0.76, 0.68) : (mat == 3 ? vec3(0.88) : base * 0.55);
        albedo = mix(albedo, trim, max(frame, sill));
        // shadow under the sill
        albedo *= 1.0 - 0.35 * rectCov(p + vec2(0.0, half_.y + 0.26), vec2(half_.x + 0.12, 0.07)) * (1.0 - sill);
        if (glass > 0.001) {
          vec3 e;
          vec2 cell = vec2(ix, floor(vWorld.y / 3.0) + floor(vWorld.x * 0.3 + vWorld.z * 0.17));
          vec3 g = glassPane(n, cell, vec3(0.3, 0.42, 0.5), e, 0.08);
          float mull = max(lineCov(p.x + half_.x, max(half_.x, 0.3), 0.045), lineCov(p.y + half_.y * 0.8, half_.y * 1.45, 0.045));
          float recess = smoothstep(half_.y - 0.22, half_.y, p.y);
          g = mix(g, trim, mull);
          e *= (1.0 - mull) * (1.0 - recess * 0.65);
          albedo = mix(albedo, g, glass);
          emis = e * glass;
          gloss = 0.6 * glass;
        }
      }
    }
  } else if (mat == 7) {                              // metal cladding / steel
    albedo = base * (0.88 + 0.16 * grain);
    if (side && style == 0 && size.y > 3.0) {
      albedo *= 1.0 - 0.3 * lineCov(uv.x, 0.34, 0.11);
      if (ext && fract(vInfo.w * 5.3) < 0.3) {
        float door = rectCov(uv - vec2(0.0, -size.y * 0.16), vec2(min(1.4, size.x * 0.4), size.y * 0.33));
        albedo = mix(albedo, lin(vec3(0.32, 0.33, 0.35)) * (1.0 - 0.4 * lineCov(uv.y, 0.3, 0.05)), door);
      }
      albedo = mix(albedo, vec3(0.13, 0.05, 0.02), smoothstep(0.64, 0.9, vnoise(uv * vec2(1.7, 0.4) + vInfo.w * 3.0)) * 0.55);
    }
    if (style == 3 && side) albedo *= 1.0 - 0.4 * max(lineCov(uv.x + uv.y, 1.1, 0.12), lineCov(uv.x - uv.y, 1.1, 0.12));
    gloss = 0.25;
  } else if (isWall && !thin && side) {               // the inside of a room
    float pick = fract(vInfo.w * 13.0);
    vec3 paint = pick < 0.25 ? vec3(0.83, 0.74, 0.55) : (pick < 0.5 ? vec3(0.56, 0.70, 0.68) : (pick < 0.75 ? vec3(0.86, 0.84, 0.79) : vec3(0.80, 0.56, 0.46)));
    albedo = lin(paint) * (0.85 + 0.2 * blot);
    albedo *= 1.0 - 0.45 * rectCov(vec2(0.0, uv.y + size.y * 0.5), vec2(1e3, 0.12));
    if (mat == 2) albedo = vec3(0.03, 0.05, 0.07);
  } else if (isWall || mat == 5) {                    // columns and broken edges
    if (mat == 5 && ext) albedo = base * (0.9 + 0.15 * grain);
    else {
      vec3 core = mat == 1 ? vec3(0.60, 0.28, 0.18) : (mat == 3 ? vec3(0.72, 0.66, 0.52) : (mat == 2 ? vec3(0.5, 0.62, 0.66) : vec3(0.55, 0.53, 0.49)));
      albedo = lin(core) * (0.62 + 0.75 * grain);
      if (mat == 5) albedo = mix(albedo, vec3(0.10, 0.04, 0.02), rectCov(abs(uv) - size * 0.24, vec2(0.025)));
    }
  } else if (style == 6) {                            // timber
    albedo = base * (0.7 + 0.5 * hash12(vec2(floor((face == 2 ? uv.y : uv.x) / 0.42), vInfo.w)));
    albedo *= (0.85 + 0.3 * vnoise(uv * vec2(14.0, 2.0))) * (1.0 - 0.6 * lineCov(face == 2 ? uv.y : uv.x, 0.42, 0.04));
  } else if (mat == 15 && style == 2) {               // rooftop plant
    albedo = base * (0.85 + 0.2 * grain);
    if (side) albedo *= 1.0 - 0.55 * lineCov(uv.y, 0.16, 0.06) * rectCov(uv, size * 0.5 - 0.14);
    else if (face == 2) {
      float r = length(uv);
      float rr = min(size.x, size.y) * 0.34;
      albedo = mix(albedo, vec3(0.04), 1.0 - smoothstep(rr - aaw, rr + aaw, r));
    }
    gloss = 0.2;
  } else {
    albedo = base * (0.88 + 0.2 * grain);
    if (mat == 9 || mat == 8) albedo = base * (0.7 + 0.5 * grain);
  }
  outColor = vec4(finish(albedo, emis, n, uv, gloss), 1.0);
}
`;

const PARTS_FRAG = /* glsl */ `
${COMMON_FRAG}
void main(){
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  int mode = int(vPart.a + 0.5);
  vec2 uv = vLocal.xz + vLocal.y * 0.7;
  float grain = vnoise(uv * 6.0 + vInfo.w * 40.0);
  vec3 albedo = lin(vColor);
  vec3 emis = vec3(0.0);
  float gloss = 0.0;
  if (mode == 0) { albedo *= 0.92 + 0.12 * grain; gloss = int(vInfo.x + 0.5) == 8 ? 0.0 : 0.55; }
  else if (mode == 1) albedo = vPart.rgb * (0.9 + 0.2 * grain);
  else if (mode == 2) { albedo = vec3(0.01); emis = reflection(n) * (0.2 + 0.8 * fresnel(n)) * 0.8; gloss = 1.0; }
  else if (mode == 3) { albedo = vPart.rgb * 0.3; emis = vPart.rgb * 0.9; }
  else {
    albedo *= vPart.rgb * (0.55 + 0.9 * vnoise(vWorld.xz * 3.1 + vWorld.y * 2.3));
    emis = albedo * uSunColor * 0.09 * pow(max(dot(normalize(vWorld - cameraPosition), uSunDir), 0.0), 2.0);
  }
  vec3 col = finish(albedo, emis, n, uv, gloss);
  outColor = vec4(col, 1.0);
}
`;

// ------------------------------------------------------------------ meshes
const KINDS = {
  [KIND.BOX]: { geo: null, facade: true },
  [KIND.CAR]: { geo: carGeo, define: 'KIND_CAR' },
  [KIND.TRUNK]: { geo: trunkGeo },
  [KIND.CROWN]: { geo: crownGeo, define: 'FOLIAGE', double: true },
  [KIND.BOAT]: { geo: boatGeo, double: true },
  [KIND.CYL]: { geo: cylGeo, facade: true, define: 'KIND_CYL' },
  [KIND.CONE]: { geo: coneGeo, facade: true, define: 'KIND_CONE' },
  [KIND.PALM]: { geo: palmGeo, define: 'FOLIAGE', double: true },
  [KIND.LAMP]: { geo: lampGeo, define: 'KIND_LAMP' },
};

function boxGeo() {
  const b = new THREE.BoxGeometry(2, 2, 2);
  const g = new THREE.InstancedBufferGeometry();
  g.index = b.index;
  g.setAttribute('position', b.attributes.position);
  g.setAttribute('normal', b.attributes.normal);
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(b.attributes.position.count * 4), 4));
  return g;
}

export class PieceRenderer {
  constructor(uniforms, scene, shadowScene) {
    this.uniforms = uniforms;
    this.scene = scene;
    this.shadowScene = shadowScene;
    this.groups = [];
  }

  build(city) {
    this.dispose();
    const byKind = new Map();
    city.pieces.forEach((p, i) => {
      if (!byKind.has(p.kind)) byKind.set(p.kind, []);
      byKind.get(p.kind).push(i);
    });
    for (const [kind, ids] of byKind) {
      const def = KINDS[kind];
      const geo = def.geo ? def.geo() : boxGeo();
      const n = ids.length;
      const dyn = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 8), 8);
      dyn.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(dyn, 4, 0));
      geo.setAttribute('iQuat', new THREE.InterleavedBufferAttribute(dyn, 4, 4));
      const half = new Float32Array(n * 3), color = new Float32Array(n * 3), info = new Float32Array(n * 4);
      ids.forEach((id, j) => {
        const p = city.pieces[id];
        half.set([p.hx, p.hy, p.hz], j * 3);
        color.set(p.color, j * 3);
        // one seed per building so rooms and trim agree, plus a little per piece
        const seed = ((p.building * 0.6180339) % 1) * 0.985 + ((id * 0.7548776) % 1) * 0.015;
        info.set([p.mat, p.faces, p.style, seed], j * 4);
      });
      geo.setAttribute('iHalf', new THREE.InstancedBufferAttribute(half, 3));
      geo.setAttribute('iColor', new THREE.InstancedBufferAttribute(color, 3));
      geo.setAttribute('iInfo', new THREE.InstancedBufferAttribute(info, 4));
      geo.instanceCount = n;

      const defines = def.define ? { [def.define]: 1 } : {};
      const side = def.double ? THREE.DoubleSide : THREE.FrontSide;
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms: this.uniforms, defines, side,
        vertexShader: VERT, fragmentShader: def.facade ? FACADE_FRAG : PARTS_FRAG,
      });
      const depth = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms: this.uniforms, defines, side: def.double ? THREE.DoubleSide : THREE.BackSide,
        vertexShader: VERT, fragmentShader: DEPTH_FRAG, colorWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      const shadow = new THREE.Mesh(geo, depth);
      shadow.frustumCulled = false;
      this.scene.add(mesh);
      this.shadowScene.add(shadow);
      this.groups.push({ ids: Int32Array.from(ids), dyn, geo, mat, depth, mesh, shadow });
    }
  }

  // Copy transforms from the simulation's output into the instance buffers.
  update(out) {
    for (const g of this.groups) {
      const a = g.dyn.array, ids = g.ids;
      for (let j = 0; j < ids.length; j++) {
        let s = OFF_PIECES + ids[j] * PSTRIDE, d = j * 8;
        a[d] = out[s]; a[d + 1] = out[s + 1]; a[d + 2] = out[s + 2]; a[d + 3] = out[s + 3];
        a[d + 4] = out[s + 4]; a[d + 5] = out[s + 5]; a[d + 6] = out[s + 6]; a[d + 7] = out[s + 7];
      }
      g.dyn.needsUpdate = true;
    }
  }

  dispose() {
    for (const g of this.groups) {
      this.scene.remove(g.mesh);
      this.shadowScene.remove(g.shadow);
      g.geo.dispose();
      g.mat.dispose();
      g.depth.dispose();
    }
    this.groups = [];
  }
}
