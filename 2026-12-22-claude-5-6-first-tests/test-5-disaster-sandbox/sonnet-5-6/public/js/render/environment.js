// Sky, ground (deformable, scorchable), distant hills and the sea.
import * as THREE from '../../vendor/three.module.js';
import { NOISE, SKY, LIGHT, QUAKE } from './shaders.js';
import { GRID, NCELL, CELL, WX0, WZ0, WSIZE, SEA } from '../layout.js';
import { terrainHeight, mulberry } from '../city.js';
import { paintGround } from './ground.js';

const EXT0X = WX0 + CELL / 2, EXT1X = WX0 + WSIZE - CELL / 2;
const EXT0Z = WZ0 + CELL / 2, EXT1Z = WZ0 + WSIZE - CELL / 2;

function gridGeometry() {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(NCELL * 3), uv = new Float32Array(NCELL * 2);
  for (let k = 0; k < GRID; k++)
    for (let i = 0; i < GRID; i++) {
      const c = k * GRID + i;
      pos.set([WX0 + (i + 0.5) * CELL, 0, WZ0 + (k + 0.5) * CELL], c * 3);
      uv.set([(i + 0.5) / GRID, (k + 0.5) / GRID], c * 2);
    }
  const idx = new Uint32Array((GRID - 1) * (GRID - 1) * 6);
  let n = 0;
  for (let k = 0; k < GRID - 1; k++)
    for (let i = 0; i < GRID - 1; i++) {
      const a = k * GRID + i, b = a + 1, c = a + GRID, d = c + 1;
      idx.set([a, c, b, b, c, d], n);
      n += 6;
    }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// ------------------------------------------------------------------ ground
const GROUND_VERT = /* glsl */ `
uniform highp sampler2D uHeight;
out vec3 vWorld;
out vec3 vN;
out vec2 vUv;
out float vDelta;
${QUAKE}
void main(){
  vec4 h = texture(uHeight, uv);
  float t = ${(1 / GRID).toFixed(10)};
  float l = texture(uHeight, uv - vec2(t, 0)).r, r = texture(uHeight, uv + vec2(t, 0)).r;
  float d = texture(uHeight, uv - vec2(0, t)).r, u = texture(uHeight, uv + vec2(0, t)).r;
  vN = normalize(vec3(l - r, ${(2 * CELL).toFixed(2)}, d - u));
  vec3 wp = vec3(position.x, h.r, position.z);
  wp += quakeOffset(vec3(wp.x, 0.0, wp.z));
  vWorld = wp;
  vUv = uv;
  vDelta = h.r - h.g;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const GROUND_FRAG = /* glsl */ `
in vec3 vWorld;
in vec3 vN;
in vec2 vUv;
in float vDelta;
uniform sampler2D uGround;
uniform sampler2D uDamage;
uniform sampler2D uWet;
uniform vec4 uCraters[6];
uniform float uTime;
out vec4 outColor;
${NOISE}
${SKY}
${LIGHT}
void main(){
  vec3 albedo = texture(uGround, vUv).rgb;
  vec3 n = normalize(vN);
  float dist = length(vWorld - cameraPosition);
  float near = clamp(1.0 - dist / 260.0, 0.0, 1.0);
  float grain = vnoise(vWorld.xz * 2.7);
  albedo *= 1.0 + (grain - 0.5) * 0.3 * near + (vnoise(vWorld.xz * 0.13) - 0.5) * 0.22;
  // torn-up earth wherever the ground has moved
  float torn = smoothstep(0.15, 0.9, abs(vDelta));
  if (torn > 0.0) {
    float rock = fbm(vWorld.xz * 0.9);
    vec3 dirt = mix(vec3(0.085, 0.048, 0.026), vec3(0.23, 0.17, 0.11), rock) * (0.7 + 0.6 * vnoise(vWorld.xz * 4.0));
    dirt *= 1.0 - 0.55 * smoothstep(1.0, 4.5, -vDelta);
    albedo = mix(albedo, dirt, torn);
  }
  float steep = smoothstep(0.86, 0.62, n.y);
  albedo = mix(albedo, vec3(0.13, 0.11, 0.09) * (0.6 + 0.8 * fbm(vWorld.xz * 0.5 + vWorld.y)), steep * (1.0 - torn));
  vec4 dmg = texture(uDamage, vUv);
  albedo = mix(albedo, dmg.rgb, dmg.a * (0.8 + 0.4 * grain));
  float wet = texture(uWet, vUv).r;
  albedo *= 1.0 - 0.45 * wet;
  albedo = mix(albedo, vec3(0.10, 0.075, 0.045), wet * 0.3 * step(${SEA.toFixed(2)} + 0.6, vWorld.y));
  vec3 emis = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 c = uCraters[i];
    if (c.w <= 0.0) continue;
    float r = length(vWorld.xz - c.xy) / c.z;
    if (r > 1.0) continue;
    float vein = smoothstep(0.52, 0.75, fbm(vWorld.xz * 0.75 + vec2(0.0, uTime * 0.12)));
    emis += vec3(4.0, 0.95, 0.12) * c.w * vein * (1.0 - r * r) + vec3(0.8, 0.14, 0.02) * c.w * c.w * (1.0 - r);
  }
  float ao = 1.0;
  vec3 col = shade(albedo, n, vWorld, ao) + emis;
  if (wet > 0.05) {
    vec3 v = normalize(cameraPosition - vWorld);
    col += skyColor(reflect(-v, n)) * wet * 0.09 * pow(1.0 - max(dot(n, v), 0.0), 2.0);
  }
  outColor = vec4(applyFog(col, vWorld), 1.0);
}
`;

const DEPTH_VERT = /* glsl */ `
uniform highp sampler2D uHeight;
${QUAKE}
void main(){
  vec3 wp = vec3(position.x, texture(uHeight, uv).r, position.z);
  wp += quakeOffset(vec3(wp.x, 0.0, wp.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

// ------------------------------------------------------------------ distant land
const HILL_VERT = /* glsl */ `
in vec3 color;
out vec3 vWorld; out vec3 vN; out vec3 vC;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
#ifdef USE_INSTANCING
  wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(instanceMatrix) * normal);
#else
  vN = normal;
#endif
  vWorld = wp.xyz;
  vC = color;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const HILL_FRAG = /* glsl */ `
in vec3 vWorld; in vec3 vN; in vec3 vC;
out vec4 outColor;
${NOISE}
${SKY}
${LIGHT}
void main(){
  vec3 albedo = vC * (0.75 + 0.5 * fbm(vWorld.xz * 0.11)) * (0.9 + 0.2 * vnoise(vWorld.xz * 0.9));
  outColor = vec4(applyFog(shade(albedo, normalize(vN), vWorld, 1.0), vWorld), 1.0);
}
`;

// ------------------------------------------------------------------ water
const WATER_VERT = /* glsl */ `
uniform highp sampler2D uWater;
uniform float uTime;
out vec3 vWorld;
out vec3 vN;
out vec4 vData;
vec3 swell(vec2 p){ // height, d/dx, d/dz
  vec3 r = vec3(0.0);
  vec4 w[4] = vec4[4](vec4(0.10, -1.0, 0.16, 0.13), vec4(-0.55, -0.83, 0.27, 0.07), vec4(0.7, -0.71, 0.43, 0.04), vec4(-0.9, 0.43, 0.71, 0.02));
  for (int i = 0; i < 4; i++) {
    vec2 d = normalize(w[i].xy); float k = w[i].z, a = w[i].w;
    float ph = dot(d, p) * k - uTime * sqrt(9.81 * k);
    r.x += a * sin(ph);
    r.yz += d * a * k * cos(ph);
  }
  return r;
}
void main(){
#ifdef OUTER
  vec3 wp = vec3(position.x, ${SEA.toFixed(2)}, position.z);
  vec4 data = vec4(${SEA.toFixed(2)}, 14.0, 0.0, 0.0);
  vec3 n = vec3(0.0, 1.0, 0.0);
  float amp = 1.0;
#else
  vec4 data = texture(uWater, uv);
  float t = ${(1 / GRID).toFixed(10)};
  float l = texture(uWater, uv - vec2(t, 0)).r, r = texture(uWater, uv + vec2(t, 0)).r;
  float d = texture(uWater, uv - vec2(0, t)).r, u = texture(uWater, uv + vec2(0, t)).r;
  // ease the open-sea edges of the grid into the flat ocean beyond
  float edge = min(min(uv.x, 1.0 - uv.x), 1.0 - uv.y) * ${GRID}.0;
  float open_ = smoothstep(${(60).toFixed(1)}, ${(90).toFixed(1)}, position.z);
  float keep = mix(1.0, smoothstep(0.6, 14.0, edge), open_);
  data.r = mix(${SEA.toFixed(2)}, data.r, keep);
  data.b *= keep;
  vec3 wp = vec3(position.x, data.r, position.z);
  float wetN = step(0.02, data.g);
  vec3 n = normalize(mix(vec3(0.0, 1.0, 0.0), vec3(clamp(l - r, -5.0, 5.0), ${(2 * CELL).toFixed(2)}, clamp(d - u, -5.0, 5.0)), wetN));
  n = normalize(mix(vec3(0.0, 1.0, 0.0), n, keep));
  float amp = mix(1.0, smoothstep(0.0, 2.5, data.g), keep);
#endif
  vec3 s = swell(wp.xz);
  wp.y += s.x * amp;
  n = normalize(n + vec3(-s.y, 0.0, -s.z) * amp);
  vWorld = wp;
  vN = n;
  vData = data;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const WATER_FRAG = /* glsl */ `
in vec3 vWorld;
in vec3 vN;
in vec4 vData;
uniform highp sampler2D uHeight;
uniform float uTime;
out vec4 outColor;
${NOISE}
${SKY}
${LIGHT}
void main(){
#ifdef OUTER
  float ground = -15.0;
#else
  vec2 uvw = (vWorld.xz - vec2(${WX0.toFixed(2)}, ${WZ0.toFixed(2)})) / ${WSIZE.toFixed(2)};
  float ground = texture(uHeight, uvw).r;
#endif
  float thick = vWorld.y - ground;
  if (thick <= 0.015) discard;
  vec3 v = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  // small ripples
  vec2 p = vWorld.xz;
  float e = 0.25;
  vec2 q1 = p * 0.55 + vec2(uTime * 0.6, -uTime * 0.4), q2 = p * 1.3 - vec2(uTime * 0.5, uTime * 0.7);
  float h0 = vnoise(q1) + 0.5 * vnoise(q2);
  float hx = vnoise(q1 + vec2(e, 0)) + 0.5 * vnoise(q2 + vec2(e, 0));
  float hz = vnoise(q1 + vec2(0, e)) + 0.5 * vnoise(q2 + vec2(0, e));
  float speed = vData.a;
  float rough = (0.22 + min(speed * 0.04, 0.45)) * clamp(1.0 - dist / 700.0, 0.25, 1.0);
  vec3 n = normalize(vN + vec3(h0 - hx, 0.0, h0 - hz) * rough);

  float land = smoothstep(${(SEA + 0.1).toFixed(2)}, ${(SEA + 1.3).toFixed(2)}, ground);
  float ndv = max(dot(n, v), 0.0);
  float fres = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
  vec3 refl = reflect(-v, n);
  refl.y = abs(refl.y);
  vec3 sky = skyColor(normalize(refl));
  vec3 deep = vec3(0.004, 0.040, 0.075), shallow = vec3(0.030, 0.24, 0.22);
  vec3 body = mix(shallow, deep, smoothstep(0.3, 8.0, thick));
  body = mix(body, vec3(0.085, 0.085, 0.052), land * 0.85); // flood water carries mud
  float sh = shadowAt(vWorld, vec3(0, 1, 0));
  body *= uSunColor * 0.22 * (0.5 + 0.5 * sh) + uAmbSky * 0.9;
  // light through the crest of a wave
  float crest = clamp((vWorld.y - (${SEA.toFixed(2)} + 1.0)) / 6.0, 0.0, 1.0) * (1.0 - land);
  body += vec3(0.02, 0.22, 0.17) * crest * (0.4 + max(dot(-v, uSunDir), 0.0));
  // shape the wave: faces turned from the sun go deep, raised water glows green
  float slope = clamp(length(vN.xz) * 2.2, 0.0, 1.0) * (1.0 - land);
  float facing = max(dot(normalize(vN), uSunDir), 0.0);
  body *= mix(1.0, 0.35 + 1.1 * facing, slope);
  body += vec3(0.008, 0.10, 0.085) * slope * smoothstep(${SEA.toFixed(2)}, ${(SEA + 5.0).toFixed(2)}, vWorld.y) * uSunColor.g * 0.45;
  vec3 col = mix(body, sky, fres * 0.85);
  vec3 h = normalize(v + uSunDir);
  col += uSunColor * pow(max(dot(n, h), 0.0), 260.0) * 2.2 * sh;
  col += pointLights(vWorld, n) * 0.12;

  float foamTex = fbm(p * 0.85 + vec2(uTime * 0.35, uTime * 0.2)) * 0.65 + vnoise(p * 3.1 - uTime * 0.6) * 0.35;
  float foam = smoothstep(0.62 - vData.b * 0.52, 0.86 - vData.b * 0.40, foamTex) * clamp(vData.b * 1.6, 0.0, 1.0);
  float surf = smoothstep(0.55, 0.0, thick + (foamTex - 0.5) * 0.5 + 0.12 * sin(uTime * 1.3 + p.x * 0.13));
  foam = max(foam, surf * 0.85 * (1.0 - land * 0.7));
  foam = max(foam, smoothstep(0.72, 0.95, foamTex) * smoothstep(11.0, 22.0, speed) * 0.45);
  // a tall steep face gets a ragged white lip
  float steep = clamp(1.0 - vN.y, 0.0, 1.0);
  foam = max(foam, smoothstep(0.16, 0.48, steep) * smoothstep(${(SEA + 2.0).toFixed(2)}, ${(SEA + 6.0).toFixed(2)}, vWorld.y) * smoothstep(0.34, 0.66, foamTex) * (1.0 - land));
  vec3 foamCol = vec3(0.80, 0.84, 0.82) * (uSunColor * 0.2 * (0.35 + 0.65 * sh) + uAmbSky * 0.55);
  col = mix(col, foamCol, foam);

  float alpha = mix(0.45, 0.97, smoothstep(0.0, 2.6, thick));
  alpha = max(max(alpha, fres), foam);
  alpha *= smoothstep(0.015, 0.14, thick);
  alpha = mix(alpha, max(alpha, 0.82 * smoothstep(0.05, 0.4, thick)), land);
  outColor = vec4(applyFog(col, vWorld), alpha);
}
`;

// ------------------------------------------------------------------ sky
const SKY_VERT = /* glsl */ `
uniform mat4 uInvViewProj;
out vec3 vDir;
void main(){
  vec4 far = uInvViewProj * vec4(position.xy, 1.0, 1.0);
  vDir = far.xyz / far.w - cameraPosition;
  gl_Position = vec4(position.xy, 0.99999, 1.0);
}
`;
const SKY_FRAG = /* glsl */ `
in vec3 vDir;
uniform float uTime;
out vec4 outColor;
${NOISE}
${SKY}
void main(){
  vec3 d = normalize(vDir);
  vec3 c = skyColor(d);
  float s = max(dot(d, uSunDir), 0.0);
  c += vec3(30.0, 22.0, 13.0) * smoothstep(0.99945, 0.99975, s) * (1.0 - uStorm);
  if (d.y > 0.012) {
    vec2 p = d.xz / (d.y + 0.08) * 1.4 + vec2(uTime * 0.008, uTime * 0.003);
    float n = fbm(p) * 0.7 + fbm(p * 3.1 + 4.0) * 0.3;
    float cov = smoothstep(0.52 - uStorm * 0.3, 0.80 - uStorm * 0.2, n) * smoothstep(0.012, 0.12, d.y);
    float lit = fbm(p + uSunDir.xz * 0.18);
    vec3 cc = mix(vec3(1.05, 0.80, 0.66), vec3(0.42, 0.42, 0.55), smoothstep(0.35, 0.75, lit));
    cc += vec3(1.6, 0.9, 0.45) * pow(s, 8.0);
    cc = mix(cc, vec3(0.09, 0.095, 0.11) + 0.12 * (1.0 - lit), uStorm);
    c = mix(c, cc, cov * 0.92);
  }
  outColor = vec4(c, 1.0);
}
`;

export class Environment {
  constructor(uniforms, scene, shadowScene) {
    this.uniforms = uniforms;
    this.scene = scene;

    // sky
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    uniforms.uInvViewProj = { value: new THREE.Matrix4() };
    const sky = new THREE.Mesh(tri, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, depthWrite: false,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = 10; // after opaques: only fills what is left
    scene.add(sky);

    // ground
    this.heightData = new Float32Array(NCELL * 2);
    this.heightTex = new THREE.DataTexture(this.heightData, GRID, GRID, THREE.RGFormat, THREE.FloatType);
    this.heightTex.magFilter = this.heightTex.minFilter = THREE.LinearFilter;
    uniforms.uHeight = { value: this.heightTex };

    this.damageCanvas = document.createElement('canvas');
    this.damageCanvas.width = this.damageCanvas.height = 1024;
    this.damageCtx = this.damageCanvas.getContext('2d');
    this.damageTex = new THREE.CanvasTexture(this.damageCanvas);
    this.damageTex.flipY = false;
    this.damageTex.colorSpace = THREE.SRGBColorSpace;
    this.damageDirty = false;
    this.wet = new Uint8Array(NCELL);
    this.wetF = new Float32Array(NCELL);
    this.wetTex = new THREE.DataTexture(this.wet, GRID, GRID, THREE.RedFormat, THREE.UnsignedByteType);
    this.wetTex.magFilter = this.wetTex.minFilter = THREE.LinearFilter;
    uniforms.uDamage = { value: this.damageTex };
    uniforms.uWet = { value: this.wetTex };
    uniforms.uGround = { value: null };
    this.craters = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 1, 0));
    uniforms.uCraters = { value: this.craters };

    const grid = gridGeometry();
    const ground = new THREE.Mesh(grid, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
    }));
    ground.frustumCulled = false;
    scene.add(ground);
    const gs = new THREE.Mesh(grid, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, vertexShader: DEPTH_VERT,
      fragmentShader: 'out vec4 o; void main(){ o = vec4(1.0); }', colorWrite: false,
    }));
    gs.frustumCulled = false;
    shadowScene.add(gs);

    this.buildHills();

    // water
    this.waterData = new Float32Array(NCELL * 4);
    this.waterTex = new THREE.DataTexture(this.waterData, GRID, GRID, THREE.RGBAFormat, THREE.FloatType);
    this.waterTex.magFilter = this.waterTex.minFilter = THREE.LinearFilter;
    uniforms.uWater = { value: this.waterTex };
    const waterMat = (defines) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, defines, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG,
      transparent: true, depthWrite: true,
    });
    const water = new THREE.Mesh(grid, waterMat({}));
    water.frustumCulled = false;
    water.renderOrder = 20;
    scene.add(water);
    const outer = new THREE.Mesh(this.outerSea(), waterMat({ OUTER: 1 }));
    outer.frustumCulled = false;
    outer.renderOrder = 20;
    scene.add(outer);
    this.waterWasActive = false;
  }

  outerSea() {
    const pos = [], idx = [];
    const patch = (x0, z0, x1, z1, nx, nz) => {
      const base = pos.length / 3;
      for (let k = 0; k <= nz; k++)
        for (let i = 0; i <= nx; i++) pos.push(x0 + ((x1 - x0) * i) / nx, 0, z0 + ((z1 - z0) * k) / nz);
      for (let k = 0; k < nz; k++)
        for (let i = 0; i < nx; i++) {
          const a = base + k * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
    };
    patch(-1500, EXT1Z, EXT0X, 1500, 24, 24);
    patch(EXT0X, EXT1Z, EXT1X, 1500, 128, 80);
    patch(EXT1X, EXT1Z, 1500, 1500, 24, 24);
    patch(-1500, 40, EXT0X, EXT1Z, 40, 40);
    patch(EXT1X, 40, 1500, EXT1Z, 40, 40);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  buildHills() {
    const rand = mulberry(5);
    const pos = [], col = [];
    const height = (x, z) => {
      let h = terrainHeight(x, z);
      const d = Math.max(Math.abs(x) - 260, -z - 220, 0);
      if (z < 60) h += Math.min(d * 0.16, 34) * (0.6 + 0.4 * Math.sin(x * 0.013) * Math.cos(z * 0.017));
      return h;
    };
    const colorAt = (h) => (h < -0.6 ? [0.32, 0.27, 0.15] : h < 30 ? [0.085, 0.125, 0.04] : [0.11, 0.12, 0.07]);
    const axis = (lo, a, b, hi) => {
      const out = [];
      for (let v = lo; v < a - 1e-3; v += Math.min(22, a - v)) out.push(v);
      for (let v = a; v < b - 1e-3; v += CELL * 5) out.push(v);
      out.push(b);
      for (let v = b; v < hi - 1e-3; ) {
        v = Math.min(hi, v + 22);
        out.push(v);
      }
      return out;
    };
    const xs = axis(-900, EXT0X, EXT1X, 900), zs = axis(-800, EXT0Z, EXT1Z, 420);
    for (let k = 0; k < zs.length - 1; k++)
      for (let i = 0; i < xs.length - 1; i++) {
        const x0 = xs[i], x1 = xs[i + 1], z0 = zs[k], z1 = zs[k + 1];
        if (x0 >= EXT0X - 0.01 && x1 <= EXT1X + 0.01 && z0 >= EXT0Z - 0.01 && z1 <= EXT1Z + 0.01) continue;
        const q = [[x0, z0], [x0, z1], [x1, z0], [x1, z0], [x0, z1], [x1, z1]];
        for (const [x, z] of q) {
          // match the detailed grid exactly on the shared edge
          const onEdge = x >= EXT0X - 0.01 && x <= EXT1X + 0.01 && z >= EXT0Z - 0.01 && z <= EXT1Z + 0.01;
          const h = onEdge ? terrainHeight(x, z) : height(x, z);
          pos.push(x, h, z);
          col.push(...colorAt(h));
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader: HILL_VERT, fragmentShader: HILL_FRAG, side: THREE.DoubleSide });
    this.scene.add(new THREE.Mesh(g, mat));

    // woodland on the hills
    const crown = new THREE.IcosahedronGeometry(1, 1);
    crown.setAttribute('color', new THREE.Float32BufferAttribute(new Array(crown.attributes.position.count * 3).fill(1).map((_, i) => [0.045, 0.085, 0.022][i % 3]), 3));
    const trees = new THREE.InstancedMesh(crown, mat.clone(), 3200);
    trees.material.uniforms = this.uniforms;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    let n = 0;
    for (let tries = 0; tries < 30000 && n < 3200; tries++) {
      const x = -520 + rand() * 1040, z = -460 + rand() * 540;
      if (Math.abs(x) < 168 && z > -146) continue;
      const inside = x > EXT0X && x < EXT1X && z > EXT0Z && z < EXT1Z;
      const h = inside ? terrainHeight(x, z) : height(x, z);
      if (h < 1.2) continue;
      const s = 1.8 + rand() * 2.6;
      m.compose(new THREE.Vector3(x, h + s * 0.7, z), q, new THREE.Vector3(s, s * (1.1 + rand() * 0.6), s));
      trees.setMatrixAt(n++, m);
    }
    trees.count = n;
    trees.frustumCulled = false;
    this.scene.add(trees);
  }

  setCity(city) {
    this.city = city;
    if (!this.groundCanvas) {
      this.groundCanvas = paintGround(city);
      const t = new THREE.CanvasTexture(this.groundCanvas);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      this.uniforms.uGround.value = t;
    }
    for (let i = 0; i < NCELL; i++) {
      this.heightData[i * 2] = this.heightData[i * 2 + 1] = city.terrain[i];
    }
    this.heightTex.needsUpdate = true;
    this.damageCtx.clearRect(0, 0, 1024, 1024);
    this.damageTex.needsUpdate = true;
    this.wet.fill(0);
    this.wetF.fill(0);
    this.wetTex.needsUpdate = true;
    this.wetAny = false;
    for (const c of this.craters) c.w = 0;
    this.calmWater();
    this.waterWasActive = false;
  }

  calmWater() {
    const d = this.waterData, h = this.heightData;
    for (let i = 0; i < NCELL; i++) {
      const g = h[i * 2];
      const wet = g < SEA;
      d[i * 4] = wet ? SEA : g - 0.7;
      d[i * 4 + 1] = wet ? SEA - g : 0;
      d[i * 4 + 2] = 0;
      d[i * 4 + 3] = 0;
      // dry shore cells next to the sea carry the sea level so the waterline is crisp
      if (!wet && g < SEA + 0.8) d[i * 4] = SEA;
    }
    this.waterTex.needsUpdate = true;
  }

  setTerrain(src) {
    const h = this.heightData;
    for (let i = 0; i < NCELL; i++) h[i * 2] = src[i];
    this.heightTex.needsUpdate = true;
    if (!this.waterWasActive) this.calmWater();
  }

  setWater(src, active, dt) {
    if (active) {
      this.waterData.set(src);
      this.waterTex.needsUpdate = true;
      this.waterWasActive = true;
    } else if (this.waterWasActive) {
      this.waterWasActive = false;
      this.calmWater();
    }
    // wet ground: soaks fast, dries slowly
    if (active || this.wetAny) {
      let any = false;
      const w = this.wetF, out = this.wet, data = this.waterData, h = this.heightData;
      const dry = dt * 0.012;
      for (let i = 0; i < NCELL; i++) {
        let v = w[i];
        if (active && h[i * 2] > SEA && data[i * 4 + 1] > 0.06 && data[i * 4] - h[i * 2] > 0.04) v = 1;
        else if (v > 0) v = Math.max(0, v - dry);
        w[i] = v;
        out[i] = v * 255;
        if (v > 0) any = true;
      }
      this.wetAny = any;
      this.wetTex.needsUpdate = true;
    }
  }

  // ---- scorch marks and cracks ----
  px(x) { return ((x - WX0) / WSIZE) * 1024; }
  pz(z) { return ((z - WZ0) / WSIZE) * 1024; }
  scorch(x, z, r, strength = 0.9) {
    const g = this.damageCtx, cx = this.px(x), cz = this.pz(z), R = (r / WSIZE) * 1024;
    const grad = g.createRadialGradient(cx, cz, R * 0.2, cx, cz, R);
    grad.addColorStop(0, `rgba(14,10,8,${strength})`);
    grad.addColorStop(0.55, `rgba(22,17,13,${strength * 0.75})`);
    grad.addColorStop(1, 'rgba(30,24,18,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cz, R, 0, 7);
    g.fill();
    // ejecta streaks
    if (r > 8) {
      g.strokeStyle = `rgba(26,19,13,${strength * 0.55})`;
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * 6.283, l = R * (0.9 + Math.random() * 1.2);
        g.lineWidth = 1 + Math.random() * 3;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * R * 0.55, cz + Math.sin(a) * R * 0.55);
        g.lineTo(cx + Math.cos(a) * l, cz + Math.sin(a) * l);
        g.stroke();
      }
    }
    this.damageDirty = true;
  }
  // Returns crack branches as polylines that grow over time.
  makeCracks(x, z, power) {
    const branches = [];
    // a slowly wandering heading with a sharp zigzag on every step
    const spawn = (bx, bz, a, len, w, delay) => {
      const pts = [[bx, bz]];
      for (let i = 0; i < len; i++) {
        a += (Math.random() - 0.5) * 0.3;
        const kink = a + (Math.random() - 0.5) * 1.7;
        bx += Math.cos(kink) * 2;
        bz += Math.sin(kink) * 2;
        pts.push([bx, bz]);
        if (w > 1 && Math.random() < 0.09) spawn(bx, bz, a + (Math.random() < 0.5 ? 1.1 : -1.1), (len - i) * 0.6, w * 0.55, delay + i * 0.075);
      }
      branches.push({ pts, w, delay, done: 0 });
    };
    const n = 5 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) spawn(x, z, (i / n) * 6.283 + Math.random() * 0.5, 18 + Math.random() * 28 * power, 2.2 * power + 0.8, Math.random() * 1.5);
    return branches;
  }
  growCracks(branches, t) {
    const g = this.damageCtx;
    g.lineCap = 'round';
    for (const b of branches) {
      const upto = Math.min(b.pts.length - 1, Math.floor((t - b.delay) / 0.075));
      while (b.done < upto) {
        const [ax, az] = b.pts[b.done], [bx, bz] = b.pts[b.done + 1];
        const w = b.w * (1 - b.done / b.pts.length) + 0.5;
        for (const [color, lw] of [['rgba(120,104,84,0.3)', w * 1.7], ['rgba(34,24,16,0.85)', w * 0.7]]) {
          g.strokeStyle = color;
          g.lineWidth = lw;
          g.beginPath();
          g.moveTo(this.px(ax), this.pz(az));
          g.lineTo(this.px(bx), this.pz(bz));
          g.stroke();
        }
        b.done++;
        this.damageDirty = true;
      }
    }
  }
  flushDamage(now) {
    if (this.damageDirty && now - (this.lastFlush || 0) > 90) {
      this.damageTex.needsUpdate = true;
      this.damageDirty = false;
      this.lastFlush = now;
    }
  }
}
