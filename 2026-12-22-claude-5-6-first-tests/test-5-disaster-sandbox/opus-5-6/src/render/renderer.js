// Frame pipeline: shadow map, HDR scene (MSAA), ambient occlusion, water with screen-space reflections,
// half-resolution smoke and funnels, bloom, tone mapping, FXAA.
import * as THREE from 'three';
import { DOM, HALF, HN, WN, SHARD_ROW, Ring } from '../core/config.js';
import { baseHeight } from '../core/terrain.js';
import * as G from './glsl.js';
import * as S from './surfaces.glsl.js';
import * as F from './fx.glsl.js';
import { noiseTexture, volumeNoise, splatTexture } from './textures.js';

const V3 = THREE.Vector3, V2 = THREE.Vector2, V4 = THREE.Vector4, C = (r, g, b) => new V3(r, g, b);
export const TIMES = {
  day: { sun: [-0.52, 0.56, 0.6], col: [3.5, 3.0, 2.45], zen: [0.12, 0.3, 0.66], hor: [0.56, 0.72, 0.9], glow: [1.0, 0.78, 0.5], bounce: [0.34, 0.31, 0.27], fog: [0.6, 0.72, 0.85], den: 0.00062, night: 0, exp: 0.86, amb: 0.86, sat: 1.1, ts: [0.0, 0.002, 0.008], th: [0.008, 0.003, -0.006] },
  sunset: { sun: [-0.86, 0.2, 0.3], col: [4.3, 2.15, 0.95], zen: [0.13, 0.2, 0.42], hor: [0.86, 0.52, 0.36], glow: [2.1, 0.95, 0.32], bounce: [0.26, 0.19, 0.17], fog: [0.8, 0.5, 0.38], den: 0.00085, night: 0.42, exp: 0.9, amb: 0.8, sat: 1.12, ts: [-0.004, 0.0, 0.014], th: [0.016, 0.004, -0.01] },
  night: { sun: [0.42, 0.6, 0.55], col: [0.2, 0.28, 0.44], zen: [0.006, 0.012, 0.034], hor: [0.026, 0.04, 0.075], glow: [0.05, 0.07, 0.11], bounce: [0.02, 0.022, 0.03], fog: [0.02, 0.031, 0.058], den: 0.0008, night: 1, exp: 1.5, amb: 1.25, sat: 1.05, ts: [0.0, 0.003, 0.014], th: [0.01, 0.004, -0.004] },
};
const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };

export class Renderer {
  constructor(canvas, city, height) {
    this.canvas = canvas; this.city = city; this.height = height; this.scale = 1; this.quality = 1;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false }); r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; this.gl = r.getContext(); this.gl.getExtension('EXT_color_buffer_float'); this.gl.getExtension('OES_texture_float_linear');
    this.cam = new THREE.PerspectiveCamera(48, 1, 0.6, 5200); this.time = 'day'; this.cur = structuredClone(TIMES.day); this.storm = 0; this.flash = 0; this.pl = []; this.ripples = [];
    const u = this.u = { uSun: { value: C(0, 1, 0) }, uSunCol: { value: C(1, 1, 1) }, uZen: { value: C(0, 0, 0) }, uHor: { value: C(0, 0, 0) }, uGlow: { value: C(0, 0, 0) }, uBounce: { value: C(0, 0, 0) }, uFogCol: { value: C(0, 0, 0) }, uCam: { value: C(0, 0, 0) }, uFog: { value: 0.001 }, uTime: { value: 0 }, uNight: { value: 0 }, uStorm: { value: 0 }, uFlash: { value: 0 }, uExpAmb: { value: 1 }, uNoise: { value: noiseTexture() }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uPL: { value: Array.from({ length: 8 }, () => new V4()) }, uPC: { value: Array.from({ length: 8 }, () => C(0, 0, 0)) }, uPN: { value: 0 }, uWind: { value: new V2(1, 0.3) }, uRes: { value: new V2(1, 1) }, uVP: { value: new THREE.Matrix4() }, uInvVP: { value: new THREE.Matrix4() }, uInvP: { value: new THREE.Matrix4() }, uNF: { value: new V2(0.6, 5200) } };
    this.vol = volumeNoise(); this.quad = tri(); this.scene = new THREE.Scene(); this.wscene = new THREE.Scene(); this.sscene = new THREE.Scene(); this.fxscene = new THREE.Scene(); for (const s of [this.scene, this.wscene, this.sscene, this.fxscene]) s.matrixWorldAutoUpdate = false;
    this.shadowSetup(); this.citySetup(); this.groundSetup(); this.waterSetup(); this.passes(); this.applyTime(1); this.bakePuffs();
    const ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.tq = ext ? { ext, q: [], ms: 0 } : null;
  }
  mat(vs, fs, uniforms = {}, o = {}) { return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...this.u, ...uniforms }, ...o }); }
  add(scene, geo, mat, order = 0) { const m = new THREE.Mesh(geo, mat); geo.boundingSphere ||= new THREE.Sphere(new V3(), 1e4); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; scene.add(m); return m; }

  shadowSetup() {
    const N = 4096, rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat, type: THREE.UnsignedByteType }), d = new THREE.DepthTexture(N, N, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; rt.depthTexture = d; this.shadowRT = rt; this.u.uShadow.value = d; this.scam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
  }
  fitShadow() { // light-space box around the town
    const s = this.u.uSun.value, c = this.scam, ctr = C(0, 6, -28); c.position.copy(ctr).addScaledVector(s, 420); c.up.set(0, 1, 0); c.lookAt(ctr); c.updateMatrixWorld(); const inv = c.matrixWorld.clone().invert(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const p = new V3();
    for (const [x, z] of [[-138, -138], [138, -138], [138, 118], [-138, 118]]) for (const y of [-4, 78]) { p.set(x, y, z).applyMatrix4(inv); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); z0 = Math.min(z0, -p.z); z1 = Math.max(z1, -p.z); }
    c.left = x0; c.right = x1; c.bottom = y0; c.top = y1; c.near = Math.max(1, z0 - 90); c.far = z1 + 30; c.updateProjectionMatrix(); this.u.uShadowM.value.multiplyMatrices(c.projectionMatrix, inv);
  }
  citySetup() {
    const g = this.city.geo, ns = this.city.data.ns, rows = Math.ceil(ns / SHARD_ROW), W = SHARD_ROW * 2, geo = this.geo = new THREE.BufferGeometry(); this.rows = rows;
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); geo.setAttribute('aNor', new THREE.BufferAttribute(g.nor, 4, true)); geo.setAttribute('aUv', new THREE.BufferAttribute(g.uv, 2)); geo.setAttribute('aCol', new THREE.BufferAttribute(g.col, 4, true)); const m = new THREE.BufferAttribute(g.mat, 4); m.gpuType = THREE.IntType; geo.setAttribute('aMat', m); const s = new THREE.BufferAttribute(g.sid, 1); s.gpuType = THREE.IntType; geo.setAttribute('aShard', s); geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
    const ft = () => { const t = new THREE.DataTexture(new Float32Array(W * rows * 4), W, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }; this.pose = [ft(), ft()]; this.poseT = [0, 0]; this.state = new THREE.DataTexture(new Uint8Array(SHARD_ROW * rows * 4), SHARD_ROW, rows, THREE.RGBAFormat);
    this.shardU = { uPrev: { value: this.pose[0] }, uCurr: { value: this.pose[1] }, uState: { value: this.state }, uMix: { value: 1 }, uRebuild: { value: -1 } };
    this.add(this.scene, geo, this.mat(G.CITY_VS, G.CITY_FS, this.shardU, { side: THREE.DoubleSide }), 1); this.add(this.sscene, geo, this.mat(G.SHADOW_VS, G.DEPTH_FS, this.shardU, { side: THREE.DoubleSide, colorWrite: false }));
  }
  groundSetup() {
    const t = this.hTex = new THREE.DataTexture(new Float32Array(this.height), HN, HN, THREE.RedFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.fxRT = new THREE.WebGLRenderTarget(1536, 1536, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.stamps = [];
    this.stampM = this.mat(`precision highp float; in vec3 position; uniform vec4 uR; out vec2 q; void main(){ q=position.xy; gl_Position=vec4((uR.xy+position.xy*uR.z)/192.,0.,1.); }`, `precision highp float; in vec2 q; out vec4 o; uniform vec4 uV; uniform vec4 uR; uniform sampler2D uNoise; void main(){ float r=length(q),n=texture(uNoise,q*.31+uR.xy*.013).r,m=texture(uNoise,q*1.1+uR.xy*.031).g; float a=smoothstep(1.,.25,r+(n-.5)*.75+(m-.5)*.35); if(uR.w>0.){ float t=atan(q.y,q.x),ray=smoothstep(.35,.9,texture(uNoise,vec2(t*.9,uR.x*.1)).g)*smoothstep(1.,.2,r); a=max(a*smoothstep(.75,.3,r),ray*.8); } o=uV*a; }`, { uR: { value: new V4() }, uV: { value: new V4() } }, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.coolM = this.mat(G.FULL_VS, `precision highp float; out vec4 o; void main(){ o=vec4(1.,.975,1.,1.); }`, {}, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor });
    const sq = new THREE.BufferGeometry(); sq.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); sq.setIndex([0, 1, 2, 0, 2, 3]); this.square = sq;
    const lamps = this.city.lamps, uL = Array.from({ length: 48 }, (_, i) => new V4(lamps[i]?.[0] || 0, lamps[i]?.[2] || 0, 0, lamps[i] ? 1 : 0)); this.wt = this.waterTextures();
    const tu = this.tu = { uHeight: { value: t }, uSplat: { value: splatTexture() }, uFx: { value: this.fxRT.texture }, uWaterA: { value: this.wt[1].a }, uLamps: { value: uL }, uLampN: { value: Math.min(48, lamps.length) } };
    const inner = new THREE.PlaneGeometry(DOM, DOM, 384, 384); inner.rotateX(-Math.PI / 2); this.add(this.scene, inner, this.mat(S.TERRAIN_VS, S.TERRAIN_FS, { ...tu, uFar: { value: 0 } }), 2); this.add(this.sscene, inner, this.mat(S.TERRAIN_VS, G.DEPTH_FS, { ...tu, uFar: { value: 0 } }, { colorWrite: false }));
    this.add(this.scene, this.ringGeo(3400, 60, true), this.mat(S.TERRAIN_VS, S.TERRAIN_FS, { ...tu, uFar: { value: 1 } }, { side: THREE.DoubleSide }), 3); this.add(this.scene, this.quad, this.mat(G.FULL_VS.replace('0.,1.); }', '1.,1.); }'), G.SKY_FS, {}, { depthWrite: false, depthFunc: THREE.LessEqualDepth }), 9);
  }
  // Square rings around the simulated area, growing outwards.
  ringGeo(R, n, land) {
    const per = 96, pos = [], idx = []; for (let k = 0; k <= n; k++) { const e = HALF + (land && k === 0 ? 0 : 0) + (R - HALF) * Math.pow(k / n, 2.7); for (let s = 0; s < 4; s++) for (let i = 0; i < per; i++) { const t = -1 + 2 * i / per, [x, z] = s === 0 ? [t, 1] : s === 1 ? [1, -t] : s === 2 ? [-t, -1] : [-1, t]; const X = x * e, Z = z * e; pos.push(X, land ? baseHeight(X, Z) - (k === 0 ? 0 : 0) : 0, Z); } }
    const m = per * 4; for (let k = 0; k < n; k++) for (let i = 0; i < m; i++) { const a = k * m + i, b = k * m + (i + 1) % m; idx.push(a, a + m, b + m, a, b + m, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); if (land) { const nn = new Float32Array(pos.length), e = 5; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], z = pos[i + 2], a = baseHeight(x - e, z) - baseHeight(x + e, z), b = baseHeight(x, z - e) - baseHeight(x, z + e), l = Math.hypot(a, 2 * e, b); nn[i] = a / l; nn[i + 1] = 2 * e / l; nn[i + 2] = b / l; } g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); } return g;
  }
  waterTextures() { const mk = (ch) => { const t = new THREE.DataTexture(new Float32Array(WN * WN * ch), WN, WN, ch === 4 ? THREE.RGBAFormat : THREE.RGFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; return [0, 1].map(() => ({ a: mk(4), v: mk(2), t: 0 })); }
  waterSetup() {
    const w = this.wt; this.wu = { uWA0: { value: w[0].a }, uWA1: { value: w[1].a }, uWV0: { value: w[0].v }, uWV1: { value: w[1].v }, uWMix: { value: 1 }, uHeight: { value: this.hTex }, uTs: { value: Array.from({ length: 4 }, () => new V4()) }, uTsB: { value: Array.from({ length: 4 }, () => new V4()) }, uTsN: { value: 0 }, uSceneC: { value: null }, uSceneD: { value: null } };
    const g = new THREE.PlaneGeometry(DOM, DOM, 420, 420); g.rotateX(-Math.PI / 2); this.add(this.wscene, g, this.mat(S.WATER_VS, S.WATER_FS, { ...this.wu, uFar: { value: 0 } })); this.add(this.wscene, this.ringGeo(4200, 90, false), this.mat(S.WATER_VS, S.WATER_FS, { ...this.wu, uFar: { value: 1 } }, { side: THREE.DoubleSide }));
  }
  passes() {
    const P = (fs, u, o) => ({ m: this.mat(G.FULL_VS, fs, u, { depthTest: false, depthWrite: false, ...o }), u }); this.fs = new THREE.Mesh(this.quad); this.fs.frustumCulled = false; this.fsScene = new THREE.Scene(); this.fsScene.add(this.fs); this.pao = P(F.AO_FS, { uDepth: { value: null }, uRes: { value: new V2() }, uProj: { value: 1 } }); this.pblur = P(F.AOBLUR_FS, { uT: { value: null }, uD: { value: new V2() } }); this.pcomp = P(F.COMPOSE_FS, { uC: { value: null }, uD: { value: null }, uAO: { value: null } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.pmerge = P(F.MERGE_FS, { uC: { value: null }, uFx: { value: null }, uD: { value: null }, uHalf: { value: new V2() }, uRip: { value: Array.from({ length: 3 }, () => new V4()) }, uAsp: { value: new V2() } }); this.pdown = P(F.DOWN_FS, { uT: { value: null }, uE: { value: new V2() }, uFirst: { value: 0 } }); this.pup = P(F.UP_FS, { uT: { value: null }, uE: { value: new V2() }, uK: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.pfinal = P(F.FINAL_FS, { uC: { value: null }, uB: { value: null }, uExp: { value: 1 }, uT: { value: 0 }, uSat: { value: 1 }, uFlashW: { value: 0 }, uTintS: { value: C(0, 0, 0) }, uTintH: { value: C(0, 0, 0) } }); this.pfxaa = P(F.FXAA_FS, { uT: { value: null }, uE: { value: new V2() } }); this.fu = { uDepth: { value: null }, uVol: { value: this.vol }, uTor: { value: Array.from({ length: 3 }, () => new V4()) }, uTorB: { value: Array.from({ length: 3 }, () => new V4()) }, uTorN: { value: 0 }, uSim: { value: 0 } };
    this.funnel = this.add(this.fxscene, this.quad, this.mat(G.FULL_VS, F.FUNNEL_FS, this.fu, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 0); this.funnel.visible = false;
  }
  bakePuffs() {
    const n = 16, sz = 256; this.puff = new THREE.WebGLRenderTarget(sz * 4, sz * 4, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); const u = { uVol: { value: this.vol }, uSeed: { value: 0 } }, m = this.mat(G.FULL_VS, F.PUFF_FS, u, { depthTest: false, depthWrite: false }), r = this.r;
    for (let i = 0; i < n; i++) { this.puff.viewport.set((i % 4) * sz, (i >> 2) * sz, sz, sz); u.uSeed.value = i * 1.37 + 0.3; this.pass({ m }, this.puff); } this.puff.viewport.set(0, 0, sz * 4, sz * 4); r.setRenderTarget(null);
  }
  resize(w, h, dpr) {
    this.vw = w; this.vh = h; this.dpr = dpr; this.r.setPixelRatio(1); const W = Math.max(320, Math.round(w * dpr)), H = Math.max(200, Math.round(h * dpr)); this.r.setSize(W, H, false); this.targets(Math.round(W * this.scale), Math.round(H * this.scale)); this.OW = W; this.OH = H; this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  setScale(s) { this.scale = s; this.targets(Math.round(this.OW * s), Math.round(this.OH * s)); }
  targets(W, H) {
    W &= ~1; H &= ~1; if (this.W === W && this.H === H) return; this.W = W; this.H = H; for (const t of this.rts || []) { t.depthTexture?.dispose(); t.dispose(); } const hf = THREE.HalfFloatType, L = THREE.LinearFilter, mk = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: hf, minFilter: L, magFilter: L, depthBuffer: false, ...o }), dt = () => { const d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    this.main = mk(W, H, { depthBuffer: true, samples: 4, depthTexture: dt() }); this.comp = mk(W, H, { depthBuffer: true, depthTexture: dt() }); this.fxT = mk(W >> 1, H >> 1); this.ao = [mk(W >> 1, H >> 1), mk(W >> 1, H >> 1)]; this.merge = mk(W, H); this.ldr = mk(W, H, { type: THREE.UnsignedByteType }); this.bloom = []; for (let k = 0, w = W >> 1, h = H >> 1; k < 6 && w > 8 && h > 8; k++, w >>= 1, h >>= 1) this.bloom.push(mk(w, h)); this.rts = [this.main, this.comp, this.fxT, ...this.ao, this.merge, this.ldr, ...this.bloom];
  }
  pass(p, rt) { this.fs.material = p.m; this.r.setRenderTarget(rt); this.r.render(this.fsScene, this.cam); }

  // --- state coming from the workers ---
  takePose(ring) { const seq = ring.seq(); if (seq === this.poseSeq) return false; this.poseSeq = seq; const p = this.pose; [p[0], p[1]] = [p[1], p[0]]; this.poseT[0] = this.poseT[1]; this.poseT[1] = ring.read(this.poseView(p[1])); p[1].needsUpdate = true; this.shardU.uPrev.value = p[0]; this.shardU.uCurr.value = p[1]; return true; }
  poseView(t) { return t.view || (t.view = t.image.data.subarray(0, this.city.data.ns * 8)); }
  takeWater(ring) { const seq = ring.seq(); if (seq === this.waterSeq) return; this.waterSeq = seq; const w = this.wt; [w[0], w[1]] = [w[1], w[0]]; const O = ring.latest(), S4 = WN * WN * 4; w[1].a.image.data.set(O.subarray(0, S4)); w[1].v.image.data.set(O.subarray(S4, S4 + WN * WN * 2)); w[1].t = ring.latestTime(); w[1].a.needsUpdate = w[1].v.needsUpdate = true; const u = this.wu; u.uWA0.value = w[0].a; u.uWA1.value = w[1].a; u.uWV0.value = w[0].v; u.uWV1.value = w[1].v; this.tu.uWaterA.value = w[1].a; }
  takeState(sab) { this.state.image.data.set(sab.subarray(0, this.state.image.data.length)); this.state.needsUpdate = true; }
  terrainChanged() { this.hTex.image.data.set(this.height); this.hTex.needsUpdate = true; }
  stamp(x, z, r, v, rays = 0) { this.stamps.push([x, z, r, v, rays]); }
  clearGround() { this.r.setRenderTarget(this.fxRT); this.r.setClearColor(0, 0); this.r.clear(true, false, false); this.stamps.length = 0; }

  setTime(n) { this.time = n; }
  applyTime(k) {
    const T = TIMES[this.time], c = this.cur, mix = (a, b) => a + (b - a) * k; for (const f in T) if (Array.isArray(T[f])) T[f].forEach((v, i) => { c[f][i] = mix(c[f][i], v); }); else c[f] = mix(c[f], T[f]); const u = this.u, set = (v, a, m = 1) => v.value.set(a[0] * m, a[1] * m, a[2] * m), st = this.storm; const old = u.uSun.value.clone(); set(u.uSun, c.sun); u.uSun.value.normalize(); const dim = 1 - 0.72 * st; set(u.uSunCol, c.col, dim); set(u.uZen, c.zen, 1 - 0.45 * st); set(u.uHor, c.hor, 1 - 0.5 * st); set(u.uGlow, c.glow, 1 - 0.8 * st); set(u.uBounce, c.bounce, 1 - 0.4 * st); set(u.uFogCol, c.fog, 1 - 0.48 * st); u.uFog.value = c.den * (1 + st * 0.9); u.uNight.value = Math.min(1, c.night + st * 0.32); u.uStorm.value = st; u.uExpAmb.value = c.amb; if (!this.fitted || old.distanceTo(u.uSun.value) > 1e-4) { this.fitShadow(); this.fitted = true; }
  }
  render(dt, info) {
    const r = this.r, u = this.u, cam = this.cam, gl = this.gl; r.info.reset(); this.applyTime(1 - Math.exp(-dt * 2.4)); u.uFlash.value = this.flash; cam.updateMatrixWorld(); u.uCam.value.setFromMatrixPosition(cam.matrixWorld); u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uInvVP.value.copy(u.uVP.value).invert(); u.uInvP.value.copy(cam.projectionMatrixInverse); u.uRes.value.set(this.W, this.H);
    const L = this.pl.sort((a, b) => b.w - a.w).slice(0, 8); u.uPN.value = L.length; L.forEach((l, i) => { u.uPL.value[i].set(l.x, l.y, l.z, l.r); u.uPC.value[i].set(l.c[0], l.c[1], l.c[2]); });
    const tq = this.tq; let q = null; if (tq && tq.q.length < 4) { q = gl.createQuery(); gl.beginQuery(tq.ext.TIME_ELAPSED_EXT, q); }
    if (this.stamps.length || (this.coolN = (this.coolN || 0) + 1) % 12 === 0) { r.setRenderTarget(this.fxRT); if (this.coolN % 12 === 0) this.pass({ m: this.coolM }, this.fxRT); const s = this.stampM.uniforms, g = this.fs.geometry; this.fs.geometry = this.square; for (const [x, z, rad, v, ray] of this.stamps.splice(0, 40)) { s.uR.value.set(x, z, rad, ray); s.uV.value.set(...v); this.pass({ m: this.stampM }, this.fxRT); } this.fs.geometry = g; }
    r.setRenderTarget(this.shadowRT); r.clear(true, true, false); r.render(this.sscene, this.scam);
    r.setRenderTarget(this.main); r.clear(true, true, false); r.render(this.scene, cam);
    const hw = this.fxT.width, hh = this.fxT.height, D = this.main.depthTexture; this.pao.u.uDepth.value = D; this.pao.u.uRes.value.set(hw, hh); this.pao.u.uProj.value = cam.projectionMatrix.elements[5] * 0.5; this.pass(this.pao, this.ao[0]); this.pblur.u.uT.value = this.ao[0].texture; this.pblur.u.uD.value.set(1 / hw, 0); this.pass(this.pblur, this.ao[1]); this.pblur.u.uT.value = this.ao[1].texture; this.pblur.u.uD.value.set(0, 1 / hh); this.pass(this.pblur, this.ao[0]);
    this.pcomp.u.uC.value = this.main.texture; this.pcomp.u.uD.value = D; this.pcomp.u.uAO.value = this.ao[0].texture; r.setRenderTarget(this.comp); r.clear(true, true, false); this.pass(this.pcomp, this.comp); this.wu.uSceneC.value = this.main.texture; this.wu.uSceneD.value = D; r.setRenderTarget(this.comp); r.render(this.wscene, cam);
    this.fu.uDepth.value = this.comp.depthTexture; u.uRes.value.set(hw, hh); r.setRenderTarget(this.fxT); r.setClearColor(0, 0); r.clear(true, false, false); r.render(this.fxscene, cam); u.uRes.value.set(this.W, this.H);
    const mu = this.pmerge.u; mu.uC.value = this.comp.texture; mu.uFx.value = this.fxT.texture; mu.uD.value = this.comp.depthTexture; mu.uHalf.value.set(hw, hh); mu.uAsp.value.set(this.W / this.H, 1); for (let i = 0; i < 3; i++) { const p = this.ripples[i]; if (p) mu.uRip.value[i].set(...p); else mu.uRip.value[i].w = 0; } this.pass(this.pmerge, this.merge);
    let src = this.merge; const B = this.bloom; for (let i = 0; i < B.length; i++) { this.pdown.u.uT.value = src.texture; this.pdown.u.uE.value.set(0.5 / B[i].width, 0.5 / B[i].height); this.pdown.u.uFirst.value = i ? 0 : 1; this.pass(this.pdown, B[i]); src = B[i]; } for (let i = B.length - 1; i > 0; i--) { this.pup.u.uT.value = B[i].texture; this.pup.u.uE.value.set(0.5 / B[i].width, 0.5 / B[i].height); this.pup.u.uK.value = 1; this.pass(this.pup, B[i - 1]); }
    const f = this.pfinal.u, c = this.cur; f.uC.value = this.merge.texture; f.uB.value = B[0].texture; f.uExp.value = c.exp * (1 + this.storm * 0.35); f.uT.value = (u.uTime.value * 7) % 13; f.uSat.value = c.sat * (1 - this.storm * 0.22); f.uFlashW.value = info.white || 0; f.uTintS.value.set(...c.ts); f.uTintH.value.set(...c.th); this.pass(this.pfinal, this.ldr); this.pfxaa.u.uT.value = this.ldr.texture; this.pfxaa.u.uE.value.set(1 / this.W, 1 / this.H); this.pass(this.pfxaa, null);
    if (q) { gl.endQuery(tq.ext.TIME_ELAPSED_EXT); tq.q.push(q); } if (tq?.q.length && gl.getQueryParameter(tq.q[0], gl.QUERY_RESULT_AVAILABLE)) { const o = tq.q.shift(); if (!gl.getParameter(tq.ext.GPU_DISJOINT_EXT)) tq.ms += (gl.getQueryParameter(o, gl.QUERY_RESULT) / 1e6 - tq.ms) * 0.12; gl.deleteQuery(o); }
  }
}
void Ring;
