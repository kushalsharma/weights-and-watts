// GPU particles: motion is solved analytically in the vertex shader, so the CPU only writes spawns.
import * as THREE from '../../vendor/three.module.js';
import { NOISE, SKY, LIGHT } from './shaders.js';
import { WX0, WZ0, WSIZE } from '../layout.js';

export const P = { DUST: 0, SMOKE: 1, FIRE: 2, SPARK: 3, SPRAY: 4, STEAM: 5, FLASH: 6, MIST: 7, EMBER: 8 };

// Four soft, lumpy puffs packed into one texture.
function puffTexture() {
  const S = 128, data = new Uint8Array(S * 2 * S * 2 * 4);
  const hash = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const noise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 3) * 0.17;
  for (let v = 0; v < 4; v++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const u = (x / (S - 1)) * 2 - 1, w = (y / (S - 1)) * 2 - 1;
        const n = fbm(u * 3 + v * 11, w * 3 + v * 5);
        const r = Math.hypot(u, w) + (n - 0.5) * 0.75;
        const edge = Math.max(0, Math.min(1, (1 - r) / 0.55));
        const rim = Math.max(0, Math.min(1, (1 - Math.hypot(u, w)) * 6));
        const dens = edge * edge * (3 - 2 * edge) * (0.45 + 0.9 * fbm(u * 5 + 20 + v, w * 5)) * rim;
        const o = ((Math.floor(v / 2) * S + y) * S * 2 + (v % 2) * S + x) * 4;
        data[o] = Math.min(255, dens * 255);
        data[o + 1] = Math.min(255, fbm(u * 2.5 + 40, w * 2.5 + v) * 255);
        data[o + 2] = 0;
        data[o + 3] = 255;
      }
  const t = new THREE.DataTexture(data, S * 2, S * 2, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const PREMULT = {
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
};

const SOFT_COMMON = /* glsl */ `
uniform highp sampler2D uDepth;
uniform vec2 uHalfRes;
uniform vec2 uNearFar;
float sceneDepth(){
  float d = texture(uDepth, gl_FragCoord.xy / uHalfRes).r;
  float n = uNearFar.x, f = uNearFar.y;
  return n * f / (f - d * (f - n));
}
`;

const SOFT_VERT = /* glsl */ `
in vec4 aStart;
in vec4 aVel;
in vec4 aParam;
uniform float uTime;
uniform vec2 uWind;
uniform highp sampler2D uHeight;
out vec2 vUv;
out vec2 vAtlas;
out float vViewZ;
out float vSize;
flat out int vType;
out vec4 vColor;
out vec3 vLit;
out vec3 vSunView;
${SKY}
${LIGHT}
void main(){
  float age = uTime - aStart.w, life = aVel.w;
  if (age < 0.0 || age >= life || life <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int type = int(aParam.z + 0.5);
  float k = 1.0; vec3 a = vec3(0.0);
  if (type == 0) { k = 1.7; a = vec3(uWind.x, -0.5, uWind.y); }
  else if (type == 1) { k = 0.8; a = vec3(uWind.x * 1.3, 2.2, uWind.y * 1.3); }
  else if (type == 2) { k = 1.4; a = vec3(uWind.x, 6.0, uWind.y); }
  else if (type == 3) { k = 0.5; a = vec3(0.0, -9.8, 0.0); }
  else if (type == 4) { k = 0.45; a = vec3(0.0, -9.8, 0.0); }
  else if (type == 5) { k = 1.2; a = vec3(uWind.x, 3.0, uWind.y); }
  else if (type == 6) { k = 1.0; }
  else if (type == 7) { k = 2.0; a = vec3(uWind.x, -1.2, uWind.y); }
  else { k = 0.9; a = vec3(uWind.x * 2.0, 3.0, uWind.y * 2.0); }
  float e = exp(-k * age);
  vec3 term = a / k;
  vec3 p = aStart.xyz + (aVel.xyz - term) * (1.0 - e) / k + term * age;
  float t = age / life;
  float size = mix(aParam.x, aParam.y, type == 6 ? t : sqrt(t));
  if (type == 8) p += vec3(sin(age * 5.0 + aParam.w * 30.0), 0.0, cos(age * 4.0 + aParam.w * 50.0)) * age * 0.5;
  if (type != 6) {
    float g = texture(uHeight, (p.xz - vec2(${WX0.toFixed(2)}, ${WZ0.toFixed(2)})) / ${WSIZE.toFixed(2)}).r;
    p.y = max(p.y, g + size * 0.22);
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vec2 corner = position.xy;
  float rot = aParam.w * 6.2831 + age * (aParam.w - 0.5) * 1.2;
  vec2 rc = mat2(cos(rot), sin(rot), -sin(rot), cos(rot)) * corner;
  if (type == 3) {
    vec3 v = (aVel.xyz - term) * e + term;
    vec2 d = (viewMatrix * vec4(v, 0.0)).xy;
    float l = length(d);
    vec2 dir = l > 0.001 ? d / l : vec2(0.0, 1.0);
    float stretch = 1.0 + min(l * 0.14, 6.0);
    mv.xy += dir * corner.y * size * stretch + vec2(-dir.y, dir.x) * corner.x * size * 0.5;
    rc = corner;
  } else if (type == 2) {
    // flames lick upwards: tall, narrow and leaning with the noise
    vec2 f = vec2(corner.x * 0.72, corner.y * 1.55 + 0.35);
    f.x += sin(age * 9.0 + aParam.w * 40.0) * 0.28 * (corner.y + 1.0);
    mv.xy += f * size;
    rc = corner;
  } else mv.xy += rc * size;
  gl_Position = projectionMatrix * mv;
  vUv = corner;
  float v = floor(aParam.w * 3.999);
  vAtlas = (rc * 0.0 + corner * 0.5 + 0.5) * 0.5 + vec2(mod(v, 2.0), floor(v / 2.0)) * 0.5;
  vViewZ = -mv.z;
  vSize = size;
  vType = type;

  float fadeIn = smoothstep(0.0, type == 2 || type == 6 ? 0.04 : 0.10, t);
  float fadeOut = 1.0 - smoothstep(type == 0 || type == 1 ? 0.45 : 0.6, 1.0, t);
  float alpha = fadeIn * fadeOut;
  vec3 c = vec3(1.0);
  if (type == 0) { c = mix(vec3(0.21, 0.155, 0.105), vec3(0.34, 0.29, 0.23), aParam.w); alpha *= 0.46; }
  else if (type == 1) { c = mix(vec3(0.015, 0.012, 0.011), vec3(0.13, 0.12, 0.115), t); alpha *= 0.74; }
  else if (type == 2) {
    c = mix(vec3(7.0, 4.2, 1.3), vec3(4.6, 1.25, 0.1), smoothstep(0.0, 0.45, t));
    c = mix(c, vec3(1.1, 0.10, 0.01), smoothstep(0.4, 1.0, t));
    alpha *= 0.62;
  }
  else if (type == 3) { c = mix(vec3(9.0, 5.0, 1.6), vec3(3.0, 0.5, 0.05), t); }
  else if (type == 4) { c = vec3(0.46, 0.58, 0.64); alpha *= 0.55; }
  else if (type == 5) { c = vec3(0.85, 0.86, 0.88); alpha *= 0.42; }
  else if (type == 6) { c = vec3(16.0, 9.0, 3.5); alpha = (1.0 - t) * (1.0 - t); }
  else if (type == 7) { c = vec3(0.50, 0.60, 0.66); alpha *= 0.2; }
  else { c = vec3(6.0, 2.2, 0.4) * (0.6 + 0.4 * sin(age * 20.0 + aParam.w * 90.0)); }
  vColor = vec4(c, alpha);
  float sh = shadowAt(p + vec3(0.0, size * 0.5, 0.0), vec3(0.0, 1.0, 0.0));
  vLit = uAmbSky * 0.85 + uAmbGround * 0.6 + pointLights(p, vec3(0.0, 1.0, 0.0)) * 0.8;
  vSunView = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz) * sh;
}
`;

const SOFT_FRAG = /* glsl */ `
in vec2 vUv;
in vec2 vAtlas;
in float vViewZ;
in float vSize;
flat in int vType;
in vec4 vColor;
in vec3 vLit;
in vec3 vSunView;
uniform sampler2D uPuff;
uniform vec3 uSunColor;
out vec4 outColor;
${SOFT_COMMON}
void main(){
  float r2 = dot(vUv, vUv);
  vec4 tex = texture(uPuff, vAtlas);
  float dens = tex.r;
  if (vType == 3 || vType == 8) dens = clamp(1.0 - r2, 0.0, 1.0);
  if (vType == 4) dens = clamp(tex.r * 1.8, 0.0, 1.0);
  float soft = clamp((sceneDepth() - vViewZ) / max(vSize * 0.7, 0.3), 0.0, 1.0);
  float a = vColor.a * dens * soft * clamp((vViewZ - 1.0) / max(vSize * 1.5, 3.0), 0.0, 1.0);
  if (a < 0.004) discard;
  vec3 col = vColor.rgb;
  if (vType == 2 || vType == 3 || vType == 6 || vType == 8) {
    float k = vType == 2 ? 0.55 + tex.g * 0.9 : 1.0;
    outColor = vec4(col * a * k, vType == 2 ? a * 0.28 : 0.0); // glow that still covers a little
    return;
  }
  // fake a rounded surface so puffs have a lit side
  vec3 n = vec3(vUv * 0.9, sqrt(max(0.0, 1.0 - min(r2, 1.0) * 0.8)));
  float ndl = dot(normalize(n + vec3((tex.g - 0.5) * 1.4)), vSunView);
  float lit = max(ndl * 0.6 + 0.4, 0.0) * step(0.001, length(vSunView));
  col *= vLit + uSunColor * lit * (vType == 1 ? 0.55 : 0.75);
  outColor = vec4(col * a, a);
}
`;

// ------------------------------------------------------------------ solid fragments
const CHIP_VERT = /* glsl */ `
in vec4 aStart;
in vec4 aVel;
in vec4 aParam;
in vec3 aColor;
uniform float uTime;
out vec3 vWorld;
out vec3 vColor;
flat out float vGlass;
void main(){
  float age = uTime - aStart.w, life = aVel.w;
  if (age < 0.0 || age >= life || life <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float size = aParam.x, ground = aParam.y + size * 0.4;
  float disc = aVel.y * aVel.y + 19.62 * max(aStart.y - ground, 0.0);
  float tl = (aVel.y + sqrt(disc)) / 9.81;
  float t = min(age, tl);
  vec3 p = aStart.xyz + aVel.xyz * t + vec3(0.0, -4.905 * t * t, 0.0);
  float ang = t * (4.0 + aParam.z * 9.0) + aParam.z * 20.0;
  vec3 ax = normalize(vec3(sin(aParam.z * 91.0), cos(aParam.z * 47.0), sin(aParam.z * 13.0 + 1.0)));
  vec3 v = position * size * (1.0 - smoothstep(life * 0.8, life, age));
  if (age > tl) v.y *= 0.45;
  v = v * cos(ang) + cross(ax, v) * sin(ang) + ax * dot(ax, v) * (1.0 - cos(ang));
  if (aParam.w > 0.5) v.z *= 0.18;
  vWorld = p + v;
  vColor = aColor;
  vGlass = aParam.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;
const CHIP_FRAG = /* glsl */ `
in vec3 vWorld;
in vec3 vColor;
flat in float vGlass;
out vec4 outColor;
${NOISE}
${SKY}
${LIGHT}
void main(){
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  vec3 col = shade(pow(vColor, vec3(2.2)), n, vWorld, 0.9);
  if (vGlass > 0.5) {
    col = col * 0.3 + skyColor(reflect(-v, n)) * 0.55;
    col += uSunColor * pow(max(dot(n, normalize(v + uSunDir)), 0.0), 40.0) * 2.0;
  }
  outColor = vec4(applyFog(col, vWorld), 1.0);
}
`;

// ------------------------------------------------------------------ tornado
const FUNNEL_COMMON = /* glsl */ `
uniform float uTime;
uniform vec4 uTw;      // x, ground y, z, strength 0..1
uniform float uTwSize;
float funnelR(float h){ return (4.4 + 3.0 * h / 20.0 + 17.0 * pow(h / 66.0, 3.0)) * uTwSize; }
vec3 funnelAxis(float h){
  return vec3(uTw.x + sin(h * 0.07 + uTime * 1.1) * h * 0.09 + sin(h * 0.19 - uTime * 2.3) * 1.2, uTw.y + h,
              uTw.z + cos(h * 0.055 + uTime * 0.8) * h * 0.08);
}
`;
const FUNNEL_VERT = /* glsl */ `
uniform float uLayer;
out vec2 vUv;
out float vViewZ;
out vec3 vN;
out vec3 vV;
${NOISE}
${FUNNEL_COMMON}
void main(){
  float h = uv.y * 70.0;
  float ang = uv.x * 6.2831853;
  float wob = 1.0 + 0.22 * (vnoise(vec2(ang * 2.0 + uTime * 3.0, h * 0.18 - uTime * 4.0)) - 0.5);
  vec3 p = funnelAxis(h) + vec3(cos(ang), 0.0, sin(ang)) * funnelR(h) * uLayer * wob;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vUv = uv;
  vViewZ = -mv.z;
  vN = vec3(cos(ang), 0.0, sin(ang));
  vV = cameraPosition - p;
  gl_Position = projectionMatrix * mv;
}
`;
const FUNNEL_FRAG = /* glsl */ `
in vec2 vUv;
in float vViewZ;
in vec3 vN;
in vec3 vV;
uniform float uLayer;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbSky;
uniform float uTime;
uniform vec4 uTw;
out vec4 outColor;
${NOISE}
${SOFT_COMMON}
float tile(vec2 p, float period){ // noise that wraps around the funnel
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  float a = hash12(vec2(mod(i.x, period), i.y)), b = hash12(vec2(mod(i.x+1., period), i.y));
  float c = hash12(vec2(mod(i.x, period), i.y+1.)), d = hash12(vec2(mod(i.x+1., period), i.y+1.));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
void main(){
  float spin = uTime * (1.5 / uLayer);
  float u = vUv.x + vUv.y * 1.3 - spin * 0.45;
  float n = tile(vec2(u * 9.0, vUv.y * 9.0 - uTime * 2.2), 9.0) * 0.55
          + tile(vec2(u * 23.0, vUv.y * 24.0 - uTime * 4.0), 23.0) * 0.3
          + tile(vec2(u * 47.0, vUv.y * 60.0 - uTime * 7.0), 47.0) * 0.15;
  float facing = abs(dot(normalize(vN), normalize(vec3(vV.x, 0.0, vV.z))));
  // dense core with a crisp outline, ragged streaks around it
  float a;
  if (uLayer < 0.8) a = smoothstep(0.02, 0.3, facing) * (0.5 + 0.42 * n);
  else if (uLayer < 1.2) a = smoothstep(0.03, 0.2, facing) * smoothstep(0.26, 0.6, n) * 0.95;
  else a = smoothstep(0.0, 0.45, facing) * smoothstep(0.46, 0.8, n) * 0.5;
  a *= uTw.w * smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
  a = min(1.0, a);
  a *= clamp((sceneDepth() - vViewZ) / 3.0, 0.0, 1.0);
  if (a < 0.004) discard;
  // light and shadow side give the column its roundness
  float side = dot(normalize(vN) * sign(dot(vN, vV) + 0.001), normalize(vec3(uSunDir.x, 0.0, uSunDir.z)));
  float lit = smoothstep(-0.7, 1.0, side);
  vec3 base = mix(vec3(0.075, 0.056, 0.040), vec3(0.085, 0.092, 0.11), smoothstep(0.0, 0.6, vUv.y));
  vec3 col = base * (uAmbSky * 0.7 + uSunColor * lit * 0.7) * (0.35 + 1.3 * n);
  outColor = vec4(col * a, a);
}
`;
// the rotating storm cloud the funnel hangs from
const CLOUD_VERT = /* glsl */ `
out vec2 vDisc;
out float vViewZ;
out float vAbove;
${FUNNEL_COMMON}
void main(){
  vec2 d = uv * 2.0 - 1.0;
  float r = length(d);
  vec3 p = funnelAxis(66.0) + vec3(d.x, 0.0, d.y) * 58.0 * uTwSize;
  p.y += 7.0 * r * r;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vDisc = d;
  vViewZ = -mv.z;
  vAbove = smoothstep(-6.0, 26.0, cameraPosition.y - p.y);
  gl_Position = projectionMatrix * mv;
}
`;
const CLOUD_FRAG = /* glsl */ `
in vec2 vDisc;
in float vViewZ;
in float vAbove;
uniform float uTime;
uniform vec4 uTw;
uniform vec3 uAmbSky;
out vec4 outColor;
${NOISE}
${SOFT_COMMON}
void main(){
  float r = length(vDisc);
  if (r > 1.0) discard;
  float a0 = atan(vDisc.y, vDisc.x) + r * 3.2 - uTime * 0.8;
  vec2 q = vec2(cos(a0), sin(a0)) * r;
  float n = vnoise(q * 4.0 + 7.0) * 0.55 + vnoise(q * 9.0) * 0.3 + vnoise(q * 21.0 - uTime) * 0.15;
  float a = smoothstep(0.18, 0.62, n + (1.0 - r) * 0.42 - 0.2) * (1.0 - smoothstep(0.62, 1.0, r)) * uTw.w;
  a *= mix(0.92, 0.22, vAbove);   // thin from above so it never hides the city
  a *= clamp((sceneDepth() - vViewZ) / 6.0, 0.0, 1.0);
  if (a < 0.004) discard;
  vec3 col = vec3(0.075, 0.082, 0.1) * uAmbSky * (0.5 + 1.2 * n);
  outColor = vec4(col * a, a);
}
`;
const SWIRL_VERT = /* glsl */ `
in vec4 aSeed;
out vec2 vUv;
out vec2 vAtlas;
out float vViewZ;
out float vSize;
flat out int vType;
out vec4 vColor;
out vec3 vLit;
out vec3 vSunView;
uniform vec3 uSunDir;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
${FUNNEL_COMMON}
void main(){
  if (uTw.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  bool base = aSeed.w < 0.38;
  float cyc = fract(aSeed.x + uTime * (base ? 0.45 : 0.09 + 0.08 * aSeed.y));
  float h, r, ang, size;
  if (base) {          // dust skirt at the ground
    h = cyc * cyc * 9.0 + aSeed.y * 2.0;
    r = (5.0 + aSeed.y * 9.0 + cyc * 5.0) * uTwSize;
    ang = aSeed.z * 6.2831 + uTime * (30.0 / r);
    size = 1.0 + cyc * 2.2;
  } else {
    h = cyc * 64.0;
    r = funnelR(h) * (0.75 + aSeed.y * 0.85);
    ang = aSeed.z * 6.2831 + uTime * (26.0 / (r + 2.0));
    size = 0.6 + h * 0.035;
  }
  vec3 p = funnelAxis(h) + vec3(cos(ang), 0.0, sin(ang)) * r;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy;
  float v = floor(aSeed.y * 3.999);
  vAtlas = (position.xy * 0.5 + 0.5) * 0.5 + vec2(mod(v, 2.0), floor(v / 2.0)) * 0.5;
  vViewZ = -mv.z;
  vSize = size;
  vType = 0;
  vec3 c = base ? vec3(0.33, 0.25, 0.17) : mix(vec3(0.17, 0.13, 0.10), vec3(0.24, 0.25, 0.27), h / 62.0);
  vColor = vec4(c, uTw.w * smoothstep(0.0, 0.12, cyc) * (1.0 - smoothstep(0.7, 1.0, cyc)) * (base ? 0.34 : 0.11));
  vLit = uAmbSky * 0.85 + uAmbGround * 0.6;
  vSunView = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
}
`;

// ------------------------------------------------------------------
function quad() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  return g;
}

class Ring {
  constructor(geo, capacity, layout) {
    this.capacity = capacity;
    this.head = 0;
    this.from = -1;
    this.count = 0;
    this.attrs = {};
    for (const [name, size] of Object.entries(layout)) {
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, attr);
      this.attrs[name] = attr;
    }
    geo.instanceCount = capacity;
    this.geo = geo;
  }
  slot() {
    const i = this.head;
    if (this.from < 0) this.from = i;
    this.head = (i + 1) % this.capacity;
    this.count++;
    return i;
  }
  flush() {
    if (this.from < 0) return;
    for (const a of Object.values(this.attrs)) {
      a.clearUpdateRanges();
      const wrapped = this.count >= this.capacity || this.from + this.count > this.capacity;
      if (!wrapped) a.addUpdateRange(this.from * a.itemSize, this.count * a.itemSize);
      a.needsUpdate = true;
    }
    this.from = -1;
    this.count = 0;
  }
  clear() {
    this.attrs.aVel.array.fill(0);
    this.head = 0;
    this.from = 0;
    this.count = this.capacity;
    this.flush();
  }
}

export class Particles {
  constructor(uniforms, scene, fxScene) {
    this.time = 0;
    uniforms.uPTime = { value: 0 };
    const U = (extra) => Object.assign(Object.create(null), uniforms, extra);
    this.wind = new THREE.Vector2(1.6, -0.7);
    const soft = U({ uTime: uniforms.uPTime, uWind: { value: this.wind }, uPuff: { value: puffTexture() } });
    this.softUniforms = soft;

    const sg = quad();
    this.soft = new Ring(sg, 36000, { aStart: 4, aVel: 4, aParam: 4 });
    const sm = new THREE.Mesh(sg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: soft, vertexShader: SOFT_VERT, fragmentShader: SOFT_FRAG, ...PREMULT }));
    sm.frustumCulled = false;
    sm.renderOrder = 2;
    fxScene.add(sm);

    const tet = new THREE.InstancedBufferGeometry();
    const v = [[1, 0.1, 0], [-0.6, 0.3, 0.8], [-0.5, 0.2, -0.9], [0.05, -0.75, 0.05]];
    const faces = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]];
    tet.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap((f) => f.flatMap((i) => v[i])), 3));
    this.chips = new Ring(tet, 9000, { aStart: 4, aVel: 4, aParam: 4, aColor: 3 });
    const cm = new THREE.Mesh(tet, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U({ uTime: uniforms.uPTime }), vertexShader: CHIP_VERT, fragmentShader: CHIP_FRAG, side: THREE.DoubleSide }));
    cm.frustumCulled = false;
    scene.add(cm);

    // tornadoes: funnel shells plus swirling dust
    this.tornadoes = [];
    const tube = new THREE.PlaneGeometry(1, 1, 64, 48);
    const disc = new THREE.PlaneGeometry(1, 1, 24, 24);
    const swirlGeo = quad();
    const seeds = new Float32Array(1500 * 4).map(() => Math.random());
    swirlGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    swirlGeo.instanceCount = 1100;
    for (let i = 0; i < 3; i++) {
      const shared = { uTime: uniforms.uPTime, uTw: { value: new THREE.Vector4() }, uTwSize: { value: 1 } };
      const meshes = [0.62, 1.0, 1.55].map((layer) => {
        const m = new THREE.Mesh(tube, new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3, uniforms: U({ ...shared, uLayer: { value: layer } }), vertexShader: FUNNEL_VERT,
          fragmentShader: FUNNEL_FRAG, side: THREE.DoubleSide, ...PREMULT,
        }));
        m.frustumCulled = false;
        m.renderOrder = layer < 0.8 ? 3 : 1;  // the core draws over its own dust so the column stays readable
        m.visible = false;
        fxScene.add(m);
        return m;
      });
      const cloud = new THREE.Mesh(disc, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms: U({ ...shared }), vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, side: THREE.DoubleSide, ...PREMULT,
      }));
      cloud.frustumCulled = false;
      cloud.visible = false;
      fxScene.add(cloud);
      const swirl = new THREE.Mesh(swirlGeo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U({ ...shared, uPuff: soft.uPuff }), vertexShader: SWIRL_VERT, fragmentShader: SOFT_FRAG, ...PREMULT }));
      swirl.frustumCulled = false;
      swirl.renderOrder = 1;
      swirl.visible = false;
      fxScene.add(swirl);
      this.tornadoes.push({ uniforms: shared, meshes: [...meshes, swirl, cloud] });
    }
  }

  setTornado(i, active, x, y, z, strength, size) {
    const t = this.tornadoes[i];
    for (const m of t.meshes) m.visible = active;
    t.uniforms.uTw.value.set(x, y, z, active ? strength : 0);
    t.uniforms.uTwSize.value = size;
  }

  spawn(type, x, y, z, vx, vy, vz, life, size0, size1) {
    const r = this.soft, i = r.slot() * 4;
    const s = r.attrs.aStart.array, v = r.attrs.aVel.array, p = r.attrs.aParam.array;
    s[i] = x; s[i + 1] = y; s[i + 2] = z; s[i + 3] = this.time;
    v[i] = vx; v[i + 1] = vy; v[i + 2] = vz; v[i + 3] = life;
    p[i] = size0; p[i + 1] = size1; p[i + 2] = type; p[i + 3] = Math.random();
  }

  chip(x, y, z, vx, vy, vz, size, ground, color, glass = 0, life = 9) {
    const r = this.chips, i = r.slot();
    r.attrs.aStart.array.set([x, y, z, this.time], i * 4);
    r.attrs.aVel.array.set([vx, vy, vz, life * (0.7 + Math.random() * 0.6)], i * 4);
    r.attrs.aParam.array.set([size, ground, Math.random(), glass], i * 4);
    r.attrs.aColor.array.set(color, i * 3);
  }

  update(dt, uniforms) {
    this.time += dt;
    uniforms.uPTime.value = this.time;
    this.soft.flush();
    this.chips.flush();
  }

  clear() {
    this.soft.clear();
    this.chips.clear();
    for (let i = 0; i < 3; i++) this.setTornado(i, false, 0, 0, 0, 0, 1);
  }
}
