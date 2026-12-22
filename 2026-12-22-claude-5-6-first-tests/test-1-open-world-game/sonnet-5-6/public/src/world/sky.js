// Day and night: sky dome, sun and moon light, fog colour, and the constellations you restore.
import * as THREE from 'three';
import { U } from '../render/shared.js';
import { clamp, smoothstep, saturate, damp, TAU } from '../core/math.js';
import { constellationFor, STARS_PER } from '../game/constellations.js';

const C = (hex) => new THREE.Color(hex);

// keyframes by sun height
const KEYS = [
  { y: -0.22, zen: C(0x050b1f), hor: C(0x142846), sun: C(0x8db0ff), int: 0.85, sky: C(0x5878bc), gnd: C(0x223040), amb: 1.7, glow: C(0x000000) },
  { y: -0.07, zen: C(0x14235a), hor: C(0x5a4a80), sun: C(0x8a8ad0), int: 0.05, sky: C(0x6c76b8), gnd: C(0x332e42), amb: 1.8, glow: C(0x3a1830) },
  { y: 0.03, zen: C(0x2c4a94), hor: C(0xe8849a), sun: C(0xff7a3c), int: 1.5, sky: C(0x9c9cd4), gnd: C(0x5a4646), amb: 1.9, glow: C(0xd8582a) },
  { y: 0.18, zen: C(0x3a72c0), hor: C(0xf7c39a), sun: C(0xffb868), int: 3.4, sky: C(0xb4c8ee), gnd: C(0x8a7658), amb: 2.2, glow: C(0x80481c) },
  { y: 0.48, zen: C(0x2566c4), hor: C(0xa6d0ee), sun: C(0xfff0d8), int: 3.7, sky: C(0xc6deff), gnd: C(0x96a070), amb: 2.5, glow: C(0x2a241a) },
];

const skyVs = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 );
  gl_Position = p.xyww;
}`;

const skyFs = /* glsl */`
uniform vec3 uZenith, uHorizon, uSunDir, uMoonDir, uSunColor, uGlow, uCloudLit, uCloudDark;
uniform float uStars, uCloudCover, uTime, uAurora, uFlash, uHaze;
uniform vec2 uCloudOffset;
uniform sampler2D uNoise;
varying vec3 vDir;

float hash3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }

void main() {
  vec3 d = normalize( vDir );
  float e = d.y;
  vec3 col = mix( uHorizon, uZenith, pow( clamp( e, 0.0, 1.0 ), 0.52 ) );
  col = mix( col, uHorizon * 0.62, smoothstep( 0.0, -0.35, e ) );
  float s = max( dot( d, uSunDir ), 0.0 );
  col += uGlow * ( pow( s, 6.0 ) * 0.55 + pow( s, 2.0 ) * 0.2 * ( 1.0 - clamp( e * 2.0, 0.0, 1.0 ) ) );
  float clearness = 1.0 - smoothstep( 0.55, 0.95, uCloudCover );

  if ( uStars > 0.01 && e > -0.05 ) {
    vec3 q = d * 260.0;
    vec3 cell = floor( q );
    float h = hash3( cell );
    if ( h > 0.985 ) {
      vec3 centre = cell + 0.5 + ( vec3( hash3( cell + 1.3 ), hash3( cell + 2.1 ), hash3( cell + 4.7 ) ) - 0.5 ) * 0.6;
      float dd = length( q - centre );
      float twinkle = 0.75 + 0.25 * sin( uTime * ( 1.0 + h * 3.0 ) + h * 400.0 );
      col += vec3( 0.8, 0.88, 1.0 ) * smoothstep( 0.45, 0.0, dd ) * ( h - 0.985 ) * 130.0 * twinkle * uStars;
    }
    float band = exp( -pow( dot( d, normalize( vec3( 0.45, 0.5, -0.74 ) ) ) * 4.2, 2.0 ) );
    float neb = texture2D( uNoise, d.xz * 0.9 + d.y * 0.6 ).r * texture2D( uNoise, d.zy * 2.3 ).g;
    col += vec3( 0.09, 0.11, 0.2 ) * band * neb * uStars * 0.9;
  }

  // sun and moon
  col += uSunColor * smoothstep( 0.99925, 0.99962, dot( d, uSunDir ) ) * 14.0 * clearness * step( -0.03, e );
  float md = dot( d, uMoonDir );
  if ( md > 0.99 && uMoonDir.y > -0.1 ) {
    float disc = smoothstep( 0.99935, 0.99955, md );
    float bite = smoothstep( 0.9993, 0.9996, dot( d, normalize( uMoonDir + vec3( 0.022, 0.012, 0.0 ) ) ) );
    float tex = 0.8 + 0.3 * texture2D( uNoise, d.xy * 9.0 ).g;
    col += vec3( 0.75, 0.82, 1.0 ) * disc * ( 1.0 - bite * 0.86 ) * tex * 2.6 * uStars * clearness;
    col += vec3( 0.06, 0.09, 0.18 ) * pow( clamp( md, 0.0, 1.0 ), 700.0 ) * uStars * clearness;
  }

  if ( uAurora > 0.01 && e > 0.04 ) {
    vec2 p = d.xz / ( e + 0.45 );
    float wob = texture2D( uNoise, p * 0.11 + vec2( uTime * 0.004, 0.0 ) ).r;
    float curtain = exp( -pow( ( p.y + 0.9 + ( wob - 0.5 ) * 2.4 ) * 3.2, 2.0 ) ) + 0.6 * exp( -pow( ( p.y - 0.2 + ( wob - 0.5 ) * 1.8 ) * 4.0, 2.0 ) );
    float rays = texture2D( uNoise, vec2( p.x * 0.9 + wob * 0.3, uTime * 0.011 ) ).g;
    vec3 ac = mix( vec3( 0.05, 0.55, 0.36 ), vec3( 0.28, 0.14, 0.55 ), smoothstep( 0.12, 0.55, e ) );
    col += ac * curtain * ( 0.25 + rays * rays * 1.6 ) * uAurora * smoothstep( 0.04, 0.2, e ) * 0.55;
  }

  if ( e > 0.0 && uCloudCover > 0.02 ) {
    vec2 uv = d.xz / ( e + 0.14 ) * 0.085 + uCloudOffset * 0.9;
    float n = texture2D( uNoise, uv ).r * 0.66 + texture2D( uNoise, uv * 2.9 + uCloudOffset ).g * 0.26 + texture2D( uNoise, uv * 7.7 ).b * 0.12;
    float lo = 0.82 - uCloudCover * 0.6;
    float dens = smoothstep( lo, lo + 0.2, n );
    vec2 sunStep = uSunDir.xz * 0.018;
    float n2 = texture2D( uNoise, uv + sunStep ).r * 0.66 + texture2D( uNoise, ( uv + sunStep ) * 2.9 + uCloudOffset ).g * 0.26;
    float thick = smoothstep( lo, lo + 0.45, n2 + 0.06 );
    vec3 cc = mix( uCloudLit, uCloudDark, clamp( thick * 0.85 + uCloudCover * 0.25, 0.0, 1.0 ) );
    cc += uSunColor * pow( s, 12.0 ) * ( 1.0 - dens ) * 0.7 * clearness;
    col = mix( col, cc, dens * smoothstep( 0.0, 0.16, e ) * 0.96 );
  }
  // mist swallows the lower sky in the same colour it swallows the hills
  if ( uHaze > 0.0 ) col = mix( col, uHorizon + uGlow * 0.55 * pow( s, 5.0 ), uHaze * ( 1.0 - smoothstep( 0.03, 0.55, e ) ) );
  col += uFlash * vec3( 0.55, 0.6, 0.85 ) * ( 0.4 + 0.6 * texture2D( uNoise, d.xz * 0.7 ).r );
  gl_FragColor = vec4( col, 1.0 );
}`;

const starVs = /* glsl */`
attribute float size; attribute float alpha;
uniform float uVis, uTime, uScale;
varying float vA;
void main() {
  vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 100.0, 1.0 );
  gl_Position = p.xyww;
  gl_PointSize = size * uScale * ( 0.92 + 0.08 * sin( uTime * 2.3 + position.x * 40.0 ) );
  vA = alpha * uVis;
}`;
const starFs = /* glsl */`
varying float vA;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length( p );
  float core = smoothstep( 0.16, 0.05, r );
  float halo = pow( max( 0.0, 1.0 - r * 2.0 ), 2.6 ) * 0.6;
  float spikes = max( 0.0, 1.0 - abs( p.x ) * 26.0 ) * max( 0.0, 1.0 - abs( p.y ) * 2.2 )
               + max( 0.0, 1.0 - abs( p.y ) * 26.0 ) * max( 0.0, 1.0 - abs( p.x ) * 2.2 );
  float a = ( core * 3.5 + halo + spikes * 0.6 ) * vA;
  gl_FragColor = vec4( vec3( 1.0, 0.93, 0.74 ) * a, 1.0 );
}`;
const lineVs = /* glsl */`
void main() {
  vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 100.0, 1.0 );
  gl_Position = p.xyww;
}`;

export function constellationDirs(index) {
  const def = constellationFor(index);
  const az = index * 2.39996 + 0.6;
  const el = 0.55 + ((index * 0.37) % 1) * 0.45;
  const fwd = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  const right = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();
  const up = fwd.clone().cross(right).normalize();
  return def.stars.map(([x, y]) => fwd.clone().addScaledVector(right, x * 0.11).addScaledVector(up, y * 0.11).normalize());
}

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.time = 8.2;
    this.dayLength = 1200; // seconds of real time per day
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3(0.3, 0.8, 0.4);
    this.night = 0;

    this.uniforms = {
      uZenith: U.uZenith, uHorizon: U.uHorizon, uHaze: { value: 0 }, uSunDir: { value: this.sunDir }, uMoonDir: { value: this.moonDir },
      uSunColor: U.uSunColor, uGlow: { value: new THREE.Color() }, uCloudLit: { value: new THREE.Color() },
      uCloudDark: { value: new THREE.Color() }, uStars: { value: 0 }, uCloudCover: U.uCloudCover, uTime: U.uTime,
      uAurora: { value: 0 }, uFlash: { value: 0 }, uCloudOffset: U.uCloudOffset, uNoise: U.uNoise,
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 20),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: skyVs, fragmentShader: skyFs, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 50;
    scene.add(this.dome);

    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.06;
    this.shadowSize = 62;
    this.setShadowBox();
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcd8ff, 0x72784c, 1.1);
    scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xa6d0ee, 0.00062);

    this.starMat = new THREE.ShaderMaterial({
      uniforms: { uVis: { value: 0 }, uTime: U.uTime, uScale: { value: 1 } },
      vertexShader: starVs, fragmentShader: starFs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.lineMat = new THREE.ShaderMaterial({
      uniforms: { uVis: { value: 0 } },
      vertexShader: lineVs,
      fragmentShader: 'uniform float uVis; void main() { gl_FragColor = vec4( vec3( 0.55, 0.65, 1.0 ) * uVis, 1.0 ); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.stars = null;
    this.lines = null;
    this.starCount = 0;
    this.tmpA = new THREE.Color();
    this.tmpB = new THREE.Color();
    this.shadowCentre = new THREE.Vector3();
  }

  setShadowBox() {
    const c = this.sun.shadow.camera;
    const s = this.shadowSize;
    c.left = -s; c.right = s; c.top = s; c.bottom = -s;
    c.near = 10; c.far = 520;
    c.updateProjectionMatrix();
  }

  setShadowQuality(mapSize, box) {
    this.sun.shadow.mapSize.set(mapSize, mapSize);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.shadowSize = box;
    this.setShadowBox();
  }

  // Rebuild the sky drawing for `count` relit stars.
  setStars(count) {
    this.starCount = count;
    for (const o of [this.stars, this.lines]) {
      if (o) { this.scene.remove(o); o.geometry.dispose(); }
    }
    const pos = [], size = [], alpha = [], lines = [];
    const groups = Math.floor(count / STARS_PER) + 1;
    for (let g = 0; g < groups; g++) {
      const dirs = constellationDirs(g);
      const lit = Math.min(STARS_PER, count - g * STARS_PER);
      const def = constellationFor(g);
      dirs.forEach((d, i) => {
        pos.push(d.x, d.y, d.z);
        size.push(i < lit ? 26 + (i % 3) * 5 : 9);
        alpha.push(i < lit ? 1 : 0.12);
      });
      for (const [a, b] of def.edges) {
        if (a < lit && b < lit) lines.push(dirs[a].x, dirs[a].y, dirs[a].z, dirs[b].x, dirs[b].y, dirs[b].z);
      }
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    pg.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
    pg.setAttribute('alpha', new THREE.Float32BufferAttribute(alpha, 1));
    this.stars = new THREE.Points(pg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 3;
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.lines = new THREE.LineSegments(lg, this.lineMat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 2;
    this.scene.add(this.stars, this.lines);
  }

  update(dt, focus, weather, coldness) {
    this.time = (this.time + (dt * 24) / this.dayLength) % 24;
    const theta = ((this.time - 6) / 24) * TAU;
    this.sunDir.set(Math.cos(theta), Math.sin(theta) * 0.86, 0.24 + Math.sin(theta) * 0.22).normalize();
    this.moonDir.set(-Math.cos(theta) * 0.8, -Math.sin(theta) * 0.8 + 0.12, -0.42).normalize();
    const y = this.sunDir.y;
    let i = 0;
    while (i < KEYS.length - 2 && y > KEYS[i + 1].y) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = saturate((y - a.y) / (b.y - a.y));
    this.night = 1 - smoothstep(-0.14, 0.08, y);

    const overcast = smoothstep(0.5, 0.95, weather.cover);
    const gloom = weather.dark;
    const zen = U.uZenith.value.copy(a.zen).lerp(b.zen, t);
    const hor = U.uHorizon.value.copy(a.hor).lerp(b.hor, t);
    const grey = (c, k) => {
      const l = c.r * 0.25 + c.g * 0.6 + c.b * 0.15;
      this.tmpA.setRGB(l * 0.92, l * 0.98, l * 1.08);
      c.lerp(this.tmpA, k).multiplyScalar(1 - gloom * 0.45);
    };
    grey(zen, overcast * 0.85);
    grey(hor, overcast * 0.75);

    const sunCol = U.uSunColor.value.copy(a.sun).lerp(b.sun, t);
    let intensity = a.int + (b.int - a.int) * t;
    intensity *= 1 - overcast * 0.72 - gloom * 0.12;
    const useSun = y > -0.07;
    const dir = useSun ? this.sunDir : this.moonDir;
    this.lightDir.copy(dir);
    this.lightDir.y = Math.max(this.lightDir.y, 0.16);
    this.lightDir.normalize();
    this.sun.color.copy(sunCol);
    this.sun.intensity = Math.max(0.02, intensity);
    U.uSunDir.value.copy(useSun ? this.sunDir : this.moonDir);

    this.hemi.color.copy(a.sky).lerp(b.sky, t);
    this.hemi.groundColor.copy(a.gnd).lerp(b.gnd, t);
    grey(this.hemi.color, overcast * 0.6);
    this.hemi.intensity = (a.amb + (b.amb - a.amb) * t) * (1 + overcast * 0.12) + weather.flash * 2.5;

    const glow = this.uniforms.uGlow.value.copy(a.glow).lerp(b.glow, t).multiplyScalar(1 - overcast);
    U.uSunFog.value.copy(glow).multiplyScalar(0.55);
    this.scene.fog.color.copy(hor);
    this.scene.fog.density = 0.00058 + weather.fog;
    this.uniforms.uHaze.value = saturate((weather.fog - 0.0006) / 0.0042);

    // clouds take their light from the sun and the sky
    const lit = this.uniforms.uCloudLit.value.copy(sunCol).multiplyScalar(Math.max(0.05, intensity) * 0.34 + 0.04);
    lit.add(this.tmpB.copy(hor).multiplyScalar(0.55));
    const dark = this.uniforms.uCloudDark.value.copy(zen).lerp(hor, 0.55).multiplyScalar(0.8 - gloom * 0.4);
    lit.lerp(dark, gloom * 0.7);

    const starVis = this.night * (1 - smoothstep(0.45, 0.85, weather.cover));
    this.uniforms.uStars.value = this.night;
    this.uniforms.uFlash.value = weather.flash;
    this.uniforms.uAurora.value = damp(this.uniforms.uAurora.value, this.night * saturate(coldness * 1.6) * (1 - overcast), 0.5, dt);
    this.starMat.uniforms.uVis.value = starVis * 1.0 + smoothstep(0.16, -0.02, y) * 0.3 * (1 - overcast);
    this.lineMat.uniforms.uVis.value = starVis * 0.34;
    U.uCloudShadow.value = clamp(0.45 * (1 - overcast) * smoothstep(0.02, 0.2, y), 0, 1);
    U.uLeafGlow.value = smoothstep(-0.05, 0.15, y) * (1 - overcast * 0.7);

    // shadow frustum follows the traveller, snapped to whole texels so edges do not crawl
    const texel = (this.shadowSize * 2) / this.sun.shadow.mapSize.x;
    const fwd = this.lightDir;
    const right = this.tmpV || (this.tmpV = new THREE.Vector3());
    right.set(0, 1, 0).cross(fwd).normalize();
    const up = this.tmpW || (this.tmpW = new THREE.Vector3());
    up.copy(fwd).cross(right);
    const u = Math.round(focus.dot(right) / texel) * texel;
    const v = Math.round(focus.dot(up) / texel) * texel;
    const w = focus.dot(fwd);
    this.shadowCentre.set(0, 0, 0).addScaledVector(right, u).addScaledVector(up, v).addScaledVector(fwd, w);
    this.sun.target.position.copy(this.shadowCentre);
    this.sun.position.copy(this.shadowCentre).addScaledVector(fwd, 260);
  }
}
