// Meteor rock, targeting reticle and ground shockwave rings.
import * as THREE from '../../vendor/three.module.js';
import { NOISE, SKY, LIGHT } from './shaders.js';
import { WX0, WZ0, WSIZE, SEA } from '../layout.js';

const ROCK_VERT = /* glsl */ `
out vec3 vWorld; out vec3 vN; out vec3 vObj;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz; vObj = position;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const ROCK_FRAG = /* glsl */ `
in vec3 vWorld; in vec3 vN; in vec3 vObj;
uniform float uPTime;
out vec4 outColor;
${NOISE}
${SKY}
${LIGHT}
void main(){
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float c = fbm(vObj.xy * 3.1 + vObj.z * 2.3 + uPTime * 0.7);
  float lava = smoothstep(0.42, 0.62, c);
  vec3 col = shade(vec3(0.045, 0.03, 0.025), n, vWorld, 1.0);
  col += vec3(9.0, 2.6, 0.35) * lava + vec3(1.4, 0.28, 0.04);
  outColor = vec4(col, 1.0);
}
`;

const DECAL_VERT = /* glsl */ `
uniform highp sampler2D uHeight;
uniform vec3 uCentre;
uniform float uRadius;
out vec2 vP;
void main(){
  vec2 p = position.xz * uRadius;
  vec2 w = uCentre.xz + p;
  float g = texture(uHeight, (w - vec2(${WX0.toFixed(2)}, ${WZ0.toFixed(2)})) / ${WSIZE.toFixed(2)}).r;
  vP = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(w.x, max(max(g, ${SEA.toFixed(2)}) + 0.35, uCentre.y * 0.0), w.y, 1.0);
}
`;
const RETICLE_FRAG = /* glsl */ `
in vec2 vP;
uniform vec3 uColor;
uniform float uPTime;
uniform float uRadius;
uniform float uMode;
uniform float uAlpha;
out vec4 outColor;
void main(){
  float r = length(vP);
  float px = 1.4 / uRadius;
  float ring = 1.0 - smoothstep(px * 0.35, px, abs(r - 0.95));
  float ang = atan(vP.y, vP.x);
  ring *= 0.55 + 0.45 * step(0.35, fract(ang * 3.8197 + uPTime * 0.6));
  float dotc = 1.0 - smoothstep(px * 0.7, px * 1.2, r);
  float a = ring + dotc;
  if (uMode > 0.5 && uMode < 1.5) a += (1.0 - smoothstep(0.02, 0.05, abs(fract(r * 3.0 - uPTime) - 0.5))) * 0.35 * step(r, 0.95);
  if (uMode > 1.5 && uMode < 2.5) a += smoothstep(0.82, 1.0, sin(ang * 3.0 + r * 9.0 - uPTime * 7.0)) * 0.4 * step(r, 0.95) * step(0.12, r);
  if (uMode > 2.5) {
    // chevrons rolling in from the sea
    float z = fract(vP.y * 2.2 + uPTime * 1.4);
    float chev = 1.0 - smoothstep(0.06, 0.14, abs(z - 0.5 + abs(vP.x) * 1.1));
    a += chev * step(abs(vP.x), 0.32) * step(0.05, vP.y) * step(vP.y, 0.92) * 0.9;
  }
  a *= uAlpha * step(r, 1.0);
  if (a < 0.01) discard;
  a = min(a, 1.0);
  outColor = vec4(uColor * a, a * 0.85);
}
`;
const WAVE_FRAG = /* glsl */ `
in vec2 vP;
uniform float uAlpha;
uniform float uPTime;
out vec4 outColor;
${NOISE}
void main(){
  float r = length(vP);
  float band = smoothstep(0.55, 0.96, r) * (1.0 - smoothstep(0.96, 1.0, r));
  float n = vnoise(vec2(atan(vP.y, vP.x) * 24.0, r * 9.0));
  float a = band * band * (0.45 + 0.8 * n) * uAlpha;
  if (a < 0.004) discard;
  outColor = vec4(vec3(2.6, 1.9, 1.25) * a, a * 0.3);
}
`;

const PREMULT = {
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
};

function decalGeo() {
  const g = new THREE.PlaneGeometry(2, 2, 96, 96);
  g.rotateX(-Math.PI / 2);
  return g;
}

export class Effects {
  constructor(uniforms, scene, fxScene) {
    const rock = new THREE.IcosahedronGeometry(1, 3);
    const p = rock.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + Math.sin(v.x * 4.1) * Math.sin(v.y * 5.3 + 1) * Math.sin(v.z * 4.7 + 2) * 0.45 + Math.sin(v.x * 11 + v.z * 9) * 0.07);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    const rockMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG });
    this.meteors = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(rock, rockMat);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    });

    const geo = decalGeo();
    const decal = (frag, extra, order) => {
      const own = { uCentre: { value: new THREE.Vector3() }, uRadius: { value: 10 }, uAlpha: { value: 1 }, ...extra };
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms: { uHeight: uniforms.uHeight, uPTime: uniforms.uPTime, ...own },
        vertexShader: DECAL_VERT, fragmentShader: frag, side: THREE.DoubleSide, ...PREMULT,
      }));
      m.frustumCulled = false;
      m.renderOrder = order;
      m.visible = false;
      fxScene.add(m);
      return { mesh: m, u: own };
    };
    this.reticle = decal(RETICLE_FRAG, { uColor: { value: new THREE.Color(2.4, 0.8, 0.2) }, uMode: { value: 0 } }, 5);
    this.waves = Array.from({ length: 4 }, () => ({ ...decal(WAVE_FRAG, {}, 3), t: 0, life: 0, rmax: 0 }));
  }

  setReticle(tool, x, z, power, visible) {
    const r = this.reticle;
    r.mesh.visible = visible;
    if (!visible) return;
    const radius = [9 + 8 * power, 18 + 8 * power, 30 * power, 20 + 6 * power][tool];
    r.u.uCentre.value.set(x, 0, z);
    r.u.uRadius.value = radius;
    r.u.uMode.value = tool;
    r.u.uColor.value.setRGB(...[[3.0, 0.9, 0.2], [2.6, 1.8, 0.4], [1.6, 2.0, 2.6], [0.3, 1.8, 2.8]][tool]);
  }

  shockwave(x, z, rmax, life = 1.1) {
    const w = this.waves.find((s) => !s.mesh.visible) || this.waves[0];
    w.t = 0;
    w.life = life;
    w.rmax = rmax;
    w.u.uCentre.value.set(x, 0, z);
    w.mesh.visible = true;
  }

  update(dt) {
    for (const w of this.waves) {
      if (!w.mesh.visible) continue;
      w.t += dt;
      const k = w.t / w.life;
      if (k >= 1) {
        w.mesh.visible = false;
        continue;
      }
      w.u.uRadius.value = Math.max(1, w.rmax * (1 - Math.pow(1 - k, 2.2)));
      w.u.uAlpha.value = (1 - k) * (1 - k);
    }
  }

  clear() {
    for (const w of this.waves) w.mesh.visible = false;
    for (const m of this.meteors) m.visible = false;
  }
}
