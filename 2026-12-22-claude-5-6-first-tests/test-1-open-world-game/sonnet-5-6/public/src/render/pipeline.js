// HDR rendering: MSAA scene target, bloom, sun shafts, then tone mapping and grading.
import * as THREE from 'three';

const vs = /* glsl */`
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const prefilterFs = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
void main() {
  vec3 c = vec3( 0.0 );
  c += texture2D( tSrc, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2(  1.0, -1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2( -1.0,  1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2(  1.0,  1.0 ) ).rgb;
  c *= 0.25;
  c = min( max( c, 0.0 ), vec3( 24.0 ) );
  float l = max( c.r, max( c.g, c.b ) );
  gl_FragColor = vec4( c * max( l - uThreshold, 0.0 ) / max( l, 0.0001 ), 1.0 );
}`;

const downFs = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D( tSrc, vUv ).rgb * 4.0;
  c += texture2D( tSrc, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2(  1.0, -1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2( -1.0,  1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2(  1.0,  1.0 ) ).rgb;
  gl_FragColor = vec4( c / 8.0, 1.0 );
}`;

const upFs = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D( tSrc, vUv ).rgb * 4.0;
  c += texture2D( tSrc, vUv + uTexel * vec2( -1.0, 0.0 ) ).rgb * 2.0;
  c += texture2D( tSrc, vUv + uTexel * vec2(  1.0, 0.0 ) ).rgb * 2.0;
  c += texture2D( tSrc, vUv + uTexel * vec2(  0.0, -1.0 ) ).rgb * 2.0;
  c += texture2D( tSrc, vUv + uTexel * vec2(  0.0, 1.0 ) ).rgb * 2.0;
  c += texture2D( tSrc, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2(  1.0, -1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2( -1.0,  1.0 ) ).rgb;
  c += texture2D( tSrc, vUv + uTexel * vec2(  1.0,  1.0 ) ).rgb;
  gl_FragColor = vec4( c / 16.0, 1.0 );
}`;

const raysFs = /* glsl */`
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
void main() {
  vec2 delta = ( uSun - vUv ) / 28.0;
  float jitter = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  vec2 p = vUv + delta * jitter;
  float w = 1.0;
  vec3 sum = vec3( 0.0 );
  for ( int i = 0; i < 28; i ++ ) {
    if ( p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0 ) {
      float sky = step( 0.999999, texture2D( tDepth, p ).x );
      vec2 d = ( p - uSun ) * vec2( uAspect, 1.0 );
      float near = exp( -dot( d, d ) * 14.0 );
      sum += min( texture2D( tColor, p ).rgb, vec3( 4.0 ) ) * sky * near * w;
    }
    w *= 0.94;
    p += delta;
  }
  gl_FragColor = vec4( sum / 16.0, 1.0 );
}`;

const compositeFs = /* glsl */`
uniform sampler2D tColor, tBloom, tRays;
uniform float uBloom, uRays, uExposure, uSaturation, uUnder, uTime, uFade, uFlash, uContrast, uHurt;
uniform vec3 uTint;
varying vec2 vUv;

vec3 neutral( vec3 color ) {
  const float start = 0.76;
  const float desat = 0.15;
  float x = min( color.r, min( color.g, color.b ) );
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak < start ) return color;
  float d = 1.0 - start;
  float newPeak = 1.0 - d * d / ( peak + d - start );
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / ( desat * ( peak - newPeak ) + 1.0 );
  return mix( color, vec3( newPeak ), g );
}

void main() {
  vec2 uv = vUv;
  if ( uUnder > 0.0 ) uv += vec2( sin( uv.y * 22.0 + uTime * 2.1 ), cos( uv.x * 19.0 + uTime * 1.7 ) ) * 0.0035 * uUnder;
  vec3 c = texture2D( tColor, uv ).rgb;
  c += texture2D( tBloom, uv ).rgb * uBloom;
  c += texture2D( tRays, uv ).rgb * uRays;
  c = mix( c, c * vec3( 0.35, 0.75, 0.85 ) + vec3( 0.002, 0.03, 0.045 ), uUnder );
  c *= uExposure * uTint;
  c += uFlash * vec3( 0.5, 0.55, 0.7 );
  c = neutral( max( c, 0.0 ) );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = max( mix( vec3( l ), c, uSaturation ), 0.0 );
  c = pow( c, vec3( 1.0 / 2.2 ) );
  c = clamp( ( c - 0.5 ) * uContrast + 0.5, 0.0, 1.0 );
  vec2 q = vUv - 0.5;
  float vig = smoothstep( 0.85, 0.28, dot( q, q ) * 1.6 );
  c *= mix( 0.76, 1.0, vig );
  c *= 1.0 - uFade;
  c += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) / 255.0;
  gl_FragColor = vec4( c, 1.0 );
}`;

const shader = (fragmentShader, uniforms, extra = {}) =>
  new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });

export class Pipeline {
  constructor(renderer) {
    this.renderer = renderer;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(tri);
    this.quad.frustumCulled = false;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.mips = [rt(), rt(), rt(), rt(), rt()];
    this.rays = rt();
    this.bloomOn = true;
    this.raysOn = true;

    this.prefilter = shader(prefilterFs, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.05 } });
    this.down = shader(downFs, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.up = shader(upFs, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
      { blending: THREE.AdditiveBlending, transparent: true });
    this.raysMat = shader(raysFs, {
      tColor: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 },
    });
    this.composite = shader(compositeFs, {
      tColor: { value: null }, tBloom: { value: null }, tRays: { value: null },
      uBloom: { value: 0.32 }, uRays: { value: 0 }, uExposure: { value: 1 }, uSaturation: { value: 1.08 },
      uUnder: { value: 0 }, uTime: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 },
      uContrast: { value: 1.06 }, uHurt: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) },
    });
    this.sunScreen = new THREE.Vector3();
    this.size = new THREE.Vector2();
  }

  setSize(width, height) {
    const w = Math.max(4, Math.floor(width)), h = Math.max(4, Math.floor(height));
    if (w === this.size.x && h === this.size.y) return;
    this.size.set(w, h);
    this.scene.setSize(w, h);
    let mw = w, mh = h;
    for (const m of this.mips) {
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
      m.setSize(mw, mh);
    }
    this.rays.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }

  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.camera);
  }

  render(scene, camera, sunDir, raysStrength) {
    const r = this.renderer;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    r.autoClear = false;

    const u = this.composite.uniforms;
    if (this.bloomOn) {
      this.prefilter.uniforms.tSrc.value = this.scene.texture;
      this.prefilter.uniforms.uTexel.value.set(0.5 / this.size.x, 0.5 / this.size.y);
      this.pass(this.prefilter, this.mips[0]);
      for (let i = 1; i < this.mips.length; i++) {
        const src = this.mips[i - 1];
        this.down.uniforms.tSrc.value = src.texture;
        this.down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        this.pass(this.down, this.mips[i]);
      }
      for (let i = this.mips.length - 2; i >= 0; i--) {
        const src = this.mips[i + 1];
        this.up.uniforms.tSrc.value = src.texture;
        this.up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        this.pass(this.up, this.mips[i]);
      }
    }
    u.tColor.value = this.scene.texture;
    u.tBloom.value = this.mips[0].texture;
    u.uBloom.value = this.bloomOn ? 0.22 : 0;

    let rays = 0;
    if (this.raysOn && raysStrength > 0.01) {
      const s = this.sunScreen.copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
      if (s.z < 1 && Math.abs(s.x) < 1.5 && Math.abs(s.y) < 1.5) {
        const edge = 1 - Math.max(0, Math.max(Math.abs(s.x), Math.abs(s.y)) - 0.9) / 0.6;
        rays = raysStrength * Math.max(0, edge);
        this.raysMat.uniforms.tColor.value = this.scene.texture;
        this.raysMat.uniforms.tDepth.value = this.scene.depthTexture;
        this.raysMat.uniforms.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
        this.raysMat.uniforms.uAspect.value = camera.aspect;
        this.pass(this.raysMat, this.rays);
      }
    }
    u.tRays.value = this.rays.texture;
    u.uRays.value = rays;
    this.pass(this.composite, null);
    r.autoClear = true;
  }
}
