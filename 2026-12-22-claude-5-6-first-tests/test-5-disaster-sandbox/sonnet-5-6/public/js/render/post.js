// Frame pipeline: HDR scene (MSAA) -> ambient occlusion -> half-res effects -> bloom -> composite.
import * as THREE from '../../vendor/three.module.js';

const VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const AO_FRAG = /* glsl */ `
in vec2 vUv;
uniform highp sampler2D uDepth;
uniform vec4 uProj;   // p00, p11, near, far
uniform vec2 uRes;
out vec4 outColor;
float viewZ(vec2 uv){
  float d = texture(uDepth, uv).r;
  return uProj.z * uProj.w / (uProj.w - d * (uProj.w - uProj.z));
}
vec3 viewPos(vec2 uv){
  float z = viewZ(uv);
  return vec3((uv.x * 2.0 - 1.0) * z / uProj.x, (uv.y * 2.0 - 1.0) * z / uProj.y, -z);
}
void main(){
  if (texture(uDepth, vUv).r >= 0.99999) { outColor = vec4(1.0, 1e4, 0.0, 1.0); return; }
  vec3 p = viewPos(vUv);
  vec2 t = 1.0 / uRes;
  // pick the smaller difference each way so edges keep their own normal
  vec3 a = viewPos(vUv + vec2(t.x, 0)) - p, b = p - viewPos(vUv - vec2(t.x, 0));
  vec3 c = viewPos(vUv + vec2(0, t.y)) - p, d = p - viewPos(vUv - vec2(0, t.y));
  vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float radius = 1.9;
  vec2 rs = radius * vec2(uProj.x, uProj.y) * 0.5 / -p.z;
  rs = min(rs, vec2(0.08));
  float rnd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0;
  const int N = 10;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + 0.5) / float(N);
    float ang = f * 17.0 + rnd * 6.2831;
    vec3 q = viewPos(vUv + vec2(cos(ang), sin(ang)) * rs * sqrt(f));
    vec3 v = q - p;
    float l = length(v);
    occ += max(dot(n, v / max(l, 1e-3)) - 0.08, 0.0) * clamp(1.0 - l / (radius * 1.8), 0.0, 1.0);
  }
  float ao = clamp(1.0 - occ * 2.5 / float(N), 0.0, 1.0);
  ao = mix(ao, 1.0, clamp((-p.z - 220.0) / 300.0, 0.0, 1.0));
  outColor = vec4(ao, -p.z, 0.0, 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uRes;
out vec4 outColor;
void main(){
  vec2 t = 1.0 / uRes;
  vec2 c = texture(uSrc, vUv).rg;
  float sum = 0.0, w = 0.0;
  for (int x = -2; x < 2; x++)
    for (int y = -2; y < 2; y++) {
      vec2 s = texture(uSrc, vUv + (vec2(x, y) + 0.5) * t).rg;
      float k = max(0.0, 1.0 - abs(s.g - c.g) / (c.g * 0.02 + 0.3));
      sum += s.r * k;
      w += k;
    }
  outColor = vec4(w > 0.0 ? sum / w : c.r, c.g, 0.0, 1.0);
}
`;

const DOWN_FRAG = /* glsl */ `
in vec2 vUv;
uniform sampler2D uSrc;
uniform sampler2D uFx;
uniform vec2 uTexel;
uniform float uFirst;
out vec4 outColor;
vec3 fetch(vec2 uv){
  vec3 c = texture(uSrc, uv).rgb;
  if (uFirst > 0.5) {
    vec4 fx = texture(uFx, uv);
    c = c * (1.0 - fx.a) + fx.rgb;
    float l = max(c.r, max(c.g, c.b));
    c *= max(l - 1.35, 0.0) / max(l, 1e-3);
    c = min(c, vec3(24.0));
  }
  return c;
}
void main(){
  vec3 s = fetch(vUv + uTexel * vec2(-1, -1)) + fetch(vUv + uTexel * vec2(1, -1))
         + fetch(vUv + uTexel * vec2(-1, 1)) + fetch(vUv + uTexel * vec2(1, 1));
  outColor = vec4(s * 0.25, 1.0);
}
`;

const UP_FRAG = /* glsl */ `
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;
out vec4 outColor;
void main(){
  vec3 s = vec3(0.0);
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
      s += texture(uSrc, vUv + vec2(x, y) * uTexel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
  outColor = vec4(s / 16.0, 1.0);
}
`;

const FINAL_FRAG = /* glsl */ `
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uFx;
uniform sampler2D uAo;
uniform sampler2D uBloom;
uniform vec4 uShock[3];   // screen x, y, radius, strength
uniform float uAspect;
uniform float uFlash;
uniform float uTime;
uniform float uSlow;
out vec4 outColor;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec2 uv = vUv;
  float split = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 s = uShock[i];
    if (s.w <= 0.0) continue;
    vec2 d = (uv - s.xy) * vec2(uAspect, 1.0);
    float l = length(d);
    float ring = exp(-pow((l - s.z) / 0.035, 2.0));
    uv -= (l > 1e-4 ? d / l : vec2(0.0)) / vec2(uAspect, 1.0) * ring * s.w * 0.014;
    split += ring * s.w * 0.25;
  }
  vec2 ca = (uv - 0.5) * (split * 0.012 + 0.0009);
  vec3 col = vec3(texture(uScene, uv + ca).r, texture(uScene, uv).g, texture(uScene, uv - ca).b);
  float ao = texture(uAo, uv).r;
  float lum = dot(col, vec3(0.3, 0.6, 0.1));
  col *= mix(ao, 1.0, clamp(lum * 0.22 - 0.05, 0.0, 0.8));
  vec4 fx = texture(uFx, uv);
  col = col * (1.0 - fx.a) + fx.rgb;
  col += texture(uBloom, uv).rgb * 0.17;
  col += vec3(1.0, 0.86, 0.66) * uFlash;
  col = aces(col * 0.66);
  // grade: a touch of warmth in the lights, cool shadows
  float g = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(g), col, 1.14 - uSlow * 0.22);
  col += vec3(-0.008, 0.0, 0.014) * (1.0 - g) * (1.0 + uSlow * 2.0);
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q, q) * (0.34 + uSlow * 0.3);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}
`;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.camera = new THREE.Camera();
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const mat = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, ...extra,
    });
    const u = (v) => ({ value: v });
    this.ao = mat(AO_FRAG, { uDepth: u(null), uProj: u(new THREE.Vector4()), uRes: u(new THREE.Vector2()) });
    this.blur = mat(BLUR_FRAG, { uSrc: u(null), uRes: u(new THREE.Vector2()) });
    this.down = mat(DOWN_FRAG, { uSrc: u(null), uFx: u(null), uTexel: u(new THREE.Vector2()), uFirst: u(0) });
    this.up = mat(UP_FRAG, { uSrc: u(null), uTexel: u(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = mat(FINAL_FRAG, {
      uScene: u(null), uFx: u(null), uAo: u(null), uBloom: u(null), uAspect: u(1), uFlash: u(0), uTime: u(0), uSlow: u(0),
      uShock: u([new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]),
    });
    this.size = new THREE.Vector2();
  }

  setSize(w, h) {
    if (this.size.x === w && this.size.y === h) return;
    this.size.set(w, h);
    this.dispose();
    const rt = (x, y, opts = {}) => new THREE.WebGLRenderTarget(Math.max(1, x), Math.max(1, y), {
      type: THREE.HalfFloatType, depthBuffer: false, ...opts,
    });
    const depth = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.main = rt(w, h, { samples: 4, depthBuffer: true, depthTexture: depth });
    const hw = w >> 1, hh = h >> 1;
    this.fx = rt(hw, hh);
    this.aoA = rt(hw, hh);
    this.aoB = rt(hw, hh);
    this.mips = [];
    let bw = hw, bh = hh;
    for (let i = 0; i < 6; i++) {
      this.mips.push(rt(bw, bh));
      bw >>= 1;
      bh >>= 1;
    }
  }

  dispose() {
    for (const t of [this.main, this.fx, this.aoA, this.aoB, ...(this.mips || [])]) t?.dispose();
  }

  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  render(scene, fxScene, camera, shared) {
    const r = this.renderer;
    r.setRenderTarget(this.main);
    r.setClearColor(0x000000, 1);
    r.clear();
    r.render(scene, camera);

    const depth = this.main.depthTexture;
    const e = camera.projectionMatrix.elements;
    this.ao.uniforms.uDepth.value = depth;
    this.ao.uniforms.uProj.value.set(e[0], e[5], camera.near, camera.far);
    this.ao.uniforms.uRes.value.set(this.aoA.width, this.aoA.height);
    this.pass(this.ao, this.aoA);
    this.blur.uniforms.uSrc.value = this.aoA.texture;
    this.blur.uniforms.uRes.value.set(this.aoA.width, this.aoA.height);
    this.pass(this.blur, this.aoB);

    shared.uDepth.value = depth;
    shared.uHalfRes.value.set(this.fx.width, this.fx.height);
    shared.uNearFar.value.set(camera.near, camera.far);
    r.setRenderTarget(this.fx);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(fxScene, camera);

    // bloom chain
    let src = this.main.texture, sw = this.size.x, sh = this.size.y;
    for (let i = 0; i < this.mips.length; i++) {
      const d = this.down.uniforms;
      d.uSrc.value = src;
      d.uFx.value = this.fx.texture;
      d.uFirst.value = i === 0 ? 1 : 0;
      d.uTexel.value.set(0.5 / sw, 0.5 / sh);
      this.pass(this.down, this.mips[i]);
      src = this.mips[i].texture;
      sw = this.mips[i].width;
      sh = this.mips[i].height;
    }
    r.autoClear = false;
    for (let i = this.mips.length - 2; i >= 0; i--) {
      this.up.uniforms.uSrc.value = this.mips[i + 1].texture;
      this.up.uniforms.uTexel.value.set(1 / this.mips[i + 1].width, 1 / this.mips[i + 1].height);
      this.pass(this.up, this.mips[i]);
    }
    r.autoClear = true;

    const f = this.final.uniforms;
    f.uScene.value = this.main.texture;
    f.uFx.value = this.fx.texture;
    f.uAo.value = this.aoB.texture;
    f.uBloom.value = this.mips[0].texture;
    f.uAspect.value = this.size.x / this.size.y;
    this.pass(this.final, null);
  }
}
