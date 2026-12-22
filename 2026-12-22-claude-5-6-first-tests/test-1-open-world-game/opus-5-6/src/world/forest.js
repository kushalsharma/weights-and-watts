// Draws vegetation: full trees close by, lighter ones further out, and lit impostors to the horizon.
import * as THREE from '../../vendor/three.module.js';
import { U, mat, WIND, COMMON } from '../render/glsl.js';
import { TREE_NAMES, TREE_TRUNK, TREE_H, ROCK0, TILE, STILE } from './flora.js';
import { treeGeo, scatterGeo, rockGeo } from '../render/treegeo.js';
import { GROUND_GLSL } from './terrain.js';

const NT = TREE_NAMES.length, FR = 6, FPX = 128, D0 = 58, D1 = 165;
const FADE = /* glsl */`float lodFade(float d,float a,float b){ return sat((d-a)/(b-a)); }`;
const PLANT_VERT = /* glsl */`
attribute vec3 color; attribute vec3 aE; attribute vec4 iA; attribute vec4 iB; varying vec3 vP,vN,vC; varying vec2 vUv; varying vec4 vE; uniform vec4 uRange; uniform float uSway;
void main(){ float c=cos(iB.x),s=sin(iB.x); mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c); vec3 lp=R*position*iA.w; vec3 wp=iA.xyz+lp; 
  vec3 w=windAt(iA.xz+lp.xz*.35); float hh=max(position.y,0.); wp.xz+=w.xy*(uSway*hh*hh*.0016+aE.z*.10*min(1.,hh)*uSway)*iA.w; if(aE.y>.5) wp+=vec3(sin(uTime*2.7+wp.x*1.7+wp.y),sin(uTime*3.3+wp.z*1.9),cos(uTime*2.9+wp.y*1.3))*.022*(.3+uWind.z)*aE.z*uSway;
  vP=wp; vN=R*normal; vUv=uv; vE=vec4(aE,distance(uCam.xz,iA.xz)); vC=color.r>-.01?color*(aE.y>.5?iB.yzw:vec3(1.)):color.r>-.75?vec3(.13,.07,.035):color.r>-1.5?vec3(.10,.19,.045):vec3(.62,.57,.46); 
#ifdef TINTALL
  if(color.r>-.01) vC=color*iB.yzw;
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`;
const ALPHA = `uniform sampler2DArray tFlora; vec4 leafTex(vec2 uv,float l){ vec4 t=texture(tFlora,vec3(uv,l)); vec2 dx=dFdx(uv*512.),dy=dFdy(uv*512.); float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); t.a*=1.+lod*.28; return t; }`;

class Pool {
  /** One geometry drawn many times from a CPU list that is refiltered every frame. */
  constructor(geo, material, cap) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.a.usage = this.b.usage = THREE.DynamicDrawUsage; g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.cap = cap; this.n = 0; this.list = []; this.R = geo.boundingSphere.radius + geo.boundingSphere.center.length() * 0.5; this.cy = geo.boundingSphere.center.y;
  }
  begin() { this.n = 0; }
  push(t, ox, oz) { if (this.n >= this.cap) return; const i = this.n++ * 4, a = this.a.array, b = this.b.array; a[i] = t.x - ox; a[i + 1] = t.y; a[i + 2] = t.z - oz; a[i + 3] = t.s; b[i] = t.r; b[i + 1] = t.cr; b[i + 2] = t.cg; b[i + 3] = t.cb; }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const q of [this.a, this.b]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * 4); q.needsUpdate = true; } }
}

export class Forest {
  constructor(renderer, scene, pool, tex, shadows, quality) {
    this.scene = scene; this.pool = pool; this.shadows = shadows; this.r = renderer; this.tiles = new Map(); this.stiles = new Map(); this.view = 1700; this.q = quality; this.lx = 1e9; this.lz = 1e9; this.near = []; this.nearS = []; this.lists = {};
    const uT = { tFlora: { value: tex.flora } };
    const plant = (defs, range, sway, name) => mat({ name, wind: true, a2c: true, side: THREE.DoubleSide, defines: { FRES: '.25', ...defs }, uniforms: { ...uT, uRange: { value: new THREE.Vector4(...range) }, uSway: { value: sway } }, vert: FADE + PLANT_VERT,
      frag: ALPHA + FADE + /* glsl */`varying vec3 vP,vN,vC; varying vec2 vUv; varying vec4 vE; uniform vec4 uRange;
        void main(){ float dn=ign(gl_FragCoord.xy); if(uRange.y>0.&&lodFade(vE.w,uRange.x,uRange.y)>dn) discard; if(uRange.w>0.&&lodFade(vE.w,uRange.z,uRange.w)<=dn) discard;
          vec4 t=leafTex(vUv,vE.x); float a=1.; vec3 V=normalize(uCam-vP),N=normalize(vN); float leaf=vE.y; if(leaf>.5){ a=sat((t.a-.42)/max(fwidth(t.a),.0001)+.5); if(a<.1) discard; } else if(dot(N,V)<0.) N=-N;
          vec3 alb=vC*t.rgb*(leaf>.5?1.15:1.); if(leaf<.5&&vE.x>.5&&vE.x<1.5) alb=vC*t.rgb;
          float sn=max(uSnowFall,0.)*smoothstep(.1,.6,N.y); 
          alb=mix(alb,vec3(.8,.85,.92),sn*.85); alb*=1.-uWet*.25;
          float sh=shadowAt(vP+V*(leaf>.5?.25:0.),N)*cloudShadow(vP); 
          gl_FragColor=vec4(fogged(shade(alb,N,V,vP,mix(.8,.5,uWet),1.,sh,leaf*.55),vP),a); }`,
      depthFrag: ALPHA + `varying vec3 vP,vN,vC; varying vec2 vUv; varying vec4 vE; void main(){ if(vE.y>.5&&leafTex(vUv,vE.x).a<.45) discard; gl_FragColor=vec4(1.); }` });
    this.m0 = plant({}, [D0 - 6, D0, 0, 0], 1, 'tree0'); this.m1 = plant({}, [D1 - 14, D1, D0 - 6, D0], 1, 'tree1'); this.mS = plant({ TINTALL: 1, SHADOW_LOW: 1 }, [80, 95, 0, 0], 0.8, 'scatter');
    this.L0 = []; this.L1 = []; this.LS = []; this.geoms = [];
    const cap = Math.round(700 * quality.trees);
    for (let k = 0; k < NT; k++) {
      const g0 = treeGeo(k, 0), g1 = treeGeo(k, 1); this.geoms.push(g0);
      const a = new Pool(g0, this.m0, 420), b = new Pool(g1, this.m1, cap * 3), s = new Pool(g1, this.m1, 900); a.mesh.renderOrder = b.mesh.renderOrder = 2;
      this.shadows.add(a.mesh, []); this.shadows.add(b.mesh, []); this.shadows.add(s.mesh, [0, 1], false); scene.add(a.mesh, b.mesh, s.mesh); this.L0.push(a); this.L1.push(b); this.LS.push(s);
    }
    this.SC = []; for (let k = 0; k < 9; k++) { const p = new Pool(scatterGeo(k), this.mS, 2600); p.mesh.renderOrder = 3; this.shadows.add(p.mesh, k === 0 || k === 1 ? [0] : []); scene.add(p.mesh); this.SC.push(p); }
    // boulders share the terrain's rock shader
    this.mR = mat({ name: 'rock', uniforms: { tGA: { value: tex.groundA }, tGN: { value: tex.groundN } }, vert: /* glsl */`attribute vec4 iA; attribute vec4 iB; varying vec3 vP,vN,vC,vL; void main(){ float c=cos(iB.x),s=sin(iB.x); mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c); vec3 wp=iA.xyz+R*position*iA.w; vP=wp; vN=R*normal; vC=iB.yzw; vL=vec3(iA.w,iB.x,iA.y); gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      frag: GROUND_GLSL + /* glsl */`varying vec3 vP,vN,vC,vL; void main(){ vec3 N=normalize(vN),V=uCam-vP; float d=length(V); V/=d; vec4 a; vec3 n; float rg; rockTex(vP+vL.y*3.,N,235./1024.,smoothstep(20.,140.,d),a,n,rg); vec4 ns=texture(tNoise,(vP.xz+uOriginW)/9.); vec3 alb=a.rgb*vC*1.05; float hot=step(.40,vC.r); float ms=smoothstep(.45,.85,n.y+(ns.r-.5)*1.1)*(1.-hot); alb=mix(alb,vec3(.10,.145,.035)*(.6+a.a),ms*.8); float sn=smoothstep(.35,.7,n.y)*max(uSnowFall,0.); alb=mix(alb,vec3(.8,.85,.92),sn); alb*=1.-uWet*.35;
        float sh=shadowAt(vP,N)*cloudShadow(vP); gl_FragColor=vec4(fogged(shade(alb,n,V,vP,mix(rg,.35,uWet*.7),.6+.4*a.a,sh,0.),vP),1.); }` });
    this.R0 = []; this.R1 = []; this.half = []; for (let k = 0; k < 4; k++) { const g = rockGeo(k, 0); this.half.push(g.userData.half); const a = new Pool(g, this.mR, 500), b = new Pool(rockGeo(k, 1), this.mR, 2500); a.mesh.renderOrder = b.mesh.renderOrder = 4; this.shadows.add(a.mesh, [0, 1]); this.shadows.add(b.mesh, [2]); scene.add(a.mesh, b.mesh); this.R0.push(a); this.R1.push(b); }
    this.bakeImpostors(tex);
  }
  bakeImpostors(tex) {
    const S = FR * FPX, r = this.r, mk = () => { const t = new THREE.WebGLArrayRenderTarget(S, S, NT, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.texture.anisotropy = 2; return t; };
    this.iA = mk(); this.iN = mk(); this.info = [];
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tFlora: { value: tex.flora }, uPart: { value: 0 } }, vertexShader: COMMON + `attribute vec3 color; attribute vec3 aE; varying vec3 vN,vC,vE; varying vec2 vUv; void main(){ vN=normal; vE=aE; vUv=uv; vC=color; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: COMMON + ALPHA + `uniform int uPart; varying vec3 vN,vC,vE; varying vec2 vUv; void main(){ vec4 t=leafTex(vUv,vE.x); if(vE.y>.5&&t.a<.4) discard; vec3 c=max(vC,vec3(0.))*t.rgb*(vE.y>.5?1.15:1.); vec3 N=normalize(vN); gl_FragColor=uPart==0?vec4(sqrt(sat(c.r)),sqrt(sat(c.g)),sqrt(sat(c.b)),1.):vec4(N*.5+.5,vE.y>.5?1.:.5); }` });
    const sc = new THREE.Scene(), mesh = new THREE.Mesh(this.geoms[0], m); mesh.frustumCulled = false; sc.add(mesh); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100); cam.matrixAutoUpdate = false; const cc = r.getClearColor(new THREE.Color()).clone(), ca = r.getClearAlpha(); const ac = r.autoClear; r.autoClear = false;
    for (let k = 0; k < NT; k++) {
      const g = this.geoms[k]; g.computeBoundingBox(); const bb = g.boundingBox, cy = (Math.max(0, bb.min.y) + bb.max.y) / 2, p = g.attributes.position; let R = 0; for (let i = 0; i < p.count; i++) R = Math.max(R, Math.hypot(p.getX(i), p.getY(i) - cy, p.getZ(i))); R = Math.min(R * 1.01, Math.hypot(Math.max(bb.max.x, -bb.min.x), bb.max.y - cy) * 1.05); this.info.push([cy, R]);
      mesh.geometry = g; cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 0.1; cam.far = R * 4; cam.updateProjectionMatrix();
      for (let part = 0; part < 2; part++) { m.uniforms.uPart.value = part; m.uniformsNeedUpdate = true; const rt = part ? this.iN : this.iA; r.setClearColor(part ? 0x8080ff : 0x000000, 0); rt.scissorTest = false; rt.viewport.set(0, 0, S, S); r.setRenderTarget(rt, k); r.clear(true, true, false);
        for (let j = 0; j < FR; j++) for (let i = 0; i < FR; i++) {
          const ex = i / (FR - 1) * 2 - 1, ey = j / (FR - 1) * 2 - 1, d = new THREE.Vector3((ex + ey) / 2, 0, (ex - ey) / 2); d.y = 1 - Math.abs(d.x) - Math.abs(d.z); d.normalize(); const rt3 = new THREE.Vector3(0, 1, 0).cross(d); if (rt3.lengthSq() < 1e-4) rt3.set(1, 0, 0); rt3.normalize(); const up = d.clone().cross(rt3);
          cam.matrixWorld.makeBasis(rt3, up, d).setPosition(d.x * R * 2, cy + d.y * R * 2, d.z * R * 2); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldAutoUpdate = false;
          rt.viewport.set(i * FPX, j * FPX, FPX, FPX); r.setRenderTarget(rt, k); const gm = rt.texture.generateMipmaps; rt.texture.generateMipmaps = i === FR - 1 && j === FR - 1; r.render(sc, cam); rt.texture.generateMipmaps = gm;
        } }
    }
    r.setClearColor(cc, ca); r.autoClear = ac; r.setRenderTarget(null); m.dispose();
    this.mI = mat({ name: 'impostor', a2c: true, side: THREE.DoubleSide, uniforms: { tIA: { value: this.iA.texture }, tIN: { value: this.iN.texture }, uInfo: { value: this.info.map((i) => new THREE.Vector2(...i)) }, uCut: { value: new THREE.Vector2(D1 - 14, D1) }, uView: { value: 1700 } }, vert: /* glsl */`
      attribute vec4 iA,iB; attribute float iV; varying vec3 vP,vT; varying vec4 vU; varying vec3 vR; uniform vec2 uInfo[${NT}]; uniform vec2 uCut; uniform float uView;
      void main(){ int k=int(iV+.5); vec2 inf=uInfo[k]*iA.w; vec3 c=vec3(modelMatrix[3].x,0.,modelMatrix[3].z)+iA.xyz+vec3(0.,inf.x,0.); float co=cos(iB.x),si=sin(iB.x);
#ifdef DEPTH
        vec3 v=uSunDir;
#else
        vec3 v=normalize(uCam-c);
#endif
        vec3 l=vec3(co*v.x-si*v.z,max(v.y,0.),si*v.x+co*v.z); l/=abs(l.x)+l.y+abs(l.z); vec2 e=vec2(l.x+l.z,l.x-l.z); vec2 f=floor((e*.5+.5)*${FR - 1}.+.5); e=f/${FR - 1}.*2.-1.; vec3 d=vec3((e.x+e.y)*.5,0.,(e.x-e.y)*.5); d.y=1.-abs(d.x)-abs(d.z); d=normalize(d);
        vec3 r=cross(vec3(0,1,0),d); r=dot(r,r)<1e-4?vec3(1,0,0):normalize(r); vec3 u=cross(d,r); vec3 q=(r*position.x+u*position.y)*inf.y; vec3 w=vec3(co*q.x+si*q.z,q.y,-si*q.x+co*q.z); vP=c+w; float dist=distance(uCam.xz,c.xz); vT=iB.yzw; vU=vec4((f+position.xy*.5+.5)/${FR}.,iV,dist); vR=vec3(co,si,inf.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
#ifndef DEPTH
        if(dist<uCut.x-1.||dist>uView) gl_Position=vec4(2.,2.,2.,1.);
#endif
      }`,
      frag: /* glsl */`uniform sampler2DArray tIA,tIN; uniform vec2 uCut; uniform float uView; varying vec3 vP,vT; varying vec4 vU; varying vec3 vR; void main(){ float dn=ign(gl_FragCoord.xy); if(sat((vU.w-uCut.x)/(uCut.y-uCut.x))<=dn) discard; if(sat((vU.w-uView*.86)/(uView*.14))>dn) discard; vec4 a=texture(tIA,vU.xyz); float al=sat((a.a-.35)/max(fwidth(a.a),.001)+.5); if(al<.1) discard; vec4 n=texture(tIN,vU.xyz); vec3 alb=a.rgb*a.rgb/max(a.a*a.a,.3); float leaf=smoothstep(.6,.9,n.a/max(a.a,.01)); alb*=mix(vec3(1.),vT,leaf); vec3 m=n.xyz*2.-1.; vec3 N=normalize(vec3(vR.x*m.x+vR.y*m.z,m.y,-vR.y*m.x+vR.x*m.z)); vec3 V=normalize(uCam-vP); alb=mix(alb,vec3(.8,.85,.92),uSnowFall*smoothstep(.1,.6,N.y)*.8);
        float sh=shadowAt(vP+N*vR.z*.55+V*vR.z*.3,N)*cloudShadow(vP); gl_FragColor=vec4(fogged(shade(alb,N,V,vP,.85,1.,sh,leaf*.45),vP),al); }`,
      depthFrag: `uniform sampler2DArray tIA; varying vec4 vU; void main(){ if(texture(tIA,vU.xyz).a<.4) discard; gl_FragColor=vec4(1.); }` });
    this.quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3); this.qidx = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
  }
  addTile(T, data) {
    const n = data.length / 9; T.items = new Array(n); const A = [], B = [], C = []; let mn = 1e9, mx = -1e9;
    for (let i = 0; i < n; i++) { const o = i * 9, t = { k: data[o], x: data[o + 1] + T.x0, y: data[o + 2], z: data[o + 3] + T.z0, s: data[o + 4], r: data[o + 5], cr: data[o + 6], cg: data[o + 7], cb: data[o + 8] }; T.items[i] = t; if (t.k < ROCK0) { A.push(data[o + 1], t.y, data[o + 3], t.s); B.push(t.r, t.cr, t.cg, t.cb); C.push(t.k); mn = Math.min(mn, t.y); mx = Math.max(mx, t.y + 20); } }
    if (C.length) { const g = new THREE.InstancedBufferGeometry(); g.setIndex(this.qidx); g.setAttribute('position', this.quad); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iV', new THREE.InstancedBufferAttribute(new Float32Array(C), 1)); g.instanceCount = C.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(TILE / 2, (mn + mx) / 2, TILE / 2), Math.hypot(TILE * 0.72, (mx - mn) / 2) + 6);
      const m = T.mesh = new THREE.Mesh(g, this.mI); m.matrixAutoUpdate = false; m.renderOrder = 6; this.placeTile(T); this.shadows.add(m, [2, 3]); this.scene.add(m); }
    this.lx = 1e9;
  }
  placeTile(T) { if (T.mesh) { T.mesh.matrixWorld.makeTranslation(T.x0 - this.ox, 0, T.z0 - this.oz); T.mesh.matrix.copy(T.mesh.matrixWorld); } }
  setOrigin(ox, oz) { this.ox = ox; this.oz = oz; for (const T of this.tiles.values()) this.placeTile(T); this.lx = 1e9; }
  update(px, pz, camera) {
    this.mI.uniforms.uView.value = this.view; this.missing = 0;
    const tx = Math.floor(px / TILE), tz = Math.floor(pz / TILE), key0 = tx + ',' + tz;
    if (key0 !== this.lastT || this.fresh) {
      this.lastT = key0; this.fresh = false; const R = Math.ceil(this.view / TILE);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j) * TILE; if (d > this.view + TILE) continue; const X = tx + i, Z = tz + j, k = X + ',' + Z; let T = this.tiles.get(k); if (!T) { T = { X, Z, x0: X * TILE, z0: Z * TILE, items: null }; this.tiles.set(k, T); T.job = this.pool.run('veg', { tx: X, tz: Z }, 60 + d * 0.35, (r) => { T.job = null; this.addTile(T, r.data); }); } }
      for (const [k, T] of this.tiles) if (Math.hypot(T.X - tx, T.Z - tz) * TILE > this.view + TILE * 3) { if (T.job) T.job.dead = true; if (T.mesh) { this.scene.remove(T.mesh); this.shadows.remove(T.mesh); T.mesh.geometry.dispose(); } this.tiles.delete(k); }
      for (const T of this.tiles.values()) if (T.job && Math.hypot(T.X - tx, T.Z - tz) < 3) T.job.pri = Math.min(T.job.pri, 40);
    }
    const sx = Math.floor(px / STILE), sz = Math.floor(pz / STILE), k1 = sx + ',' + sz;
    if (k1 !== this.lastS) { this.lastS = k1; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = sx + i, Z = sz + j, k = X + ',' + Z; if (this.stiles.has(k)) continue; const T = { X, Z, x0: X * STILE, z0: Z * STILE, items: null }; this.stiles.set(k, T); T.job = this.pool.run('scatter', { tx: X, tz: Z }, 90 + Math.hypot(i, j) * 40, (r) => { T.job = null; const d = r.data, n = d.length / 9; T.items = []; for (let q = 0; q < n; q++) { const o = q * 9; T.items.push({ k: d[o], x: d[o + 1] + T.x0, y: d[o + 2], z: d[o + 3] + T.z0, s: d[o + 4], r: d[o + 5], cr: d[o + 6], cg: d[o + 7], cb: d[o + 8] }); } this.lx = 1e9; }); }
      for (const [k, T] of this.stiles) if (Math.max(Math.abs(T.X - sx), Math.abs(T.Z - sz)) > 3) { if (T.job) T.job.dead = true; this.stiles.delete(k); } }
    const ox = this.ox, oz = this.oz;
    // the neighbourhood list is rebuilt only after moving a few metres
    if (Math.hypot(px - this.lx, pz - this.lz) > 5) {
      this.lx = px; this.lz = pz; this.near.length = 0; this.rocks = []; this.nearS.length = 0; const R = Math.ceil((D1 + 8) / TILE);
      for (const s of this.LS) s.begin(); for (const s of this.R0) s.begin(); const Rr = 3;
      for (let j = -Rr; j <= Rr; j++) for (let i = -Rr; i <= Rr; i++) { const T = this.tiles.get((tx + i) + ',' + (tz + j)); if (!T || !T.items) continue; const inT = Math.max(Math.abs(i), Math.abs(j)) <= R; for (const t of T.items) { const d = Math.hypot(t.x - px, t.z - pz); if (t.k >= ROCK0) { if (d < 130 + t.s * 90) this.rocks.push(t); if (d < 75) this.R0[t.k - ROCK0].push(t, ox, oz); continue; } if (inT && d < D1 + 8) { this.near.push(t); if (d < 78) this.LS[t.k].push(t, ox, oz); } } }
      for (const T of this.stiles.values()) if (T.items) for (const t of T.items) if ((t.x - px) ** 2 + (t.z - pz) ** 2 < 10000) this.nearS.push(t);
      for (const s of this.LS) s.end(); for (const s of this.R0) s.end();
    }
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); const P = fr.planes;
    const see = (x, y, z, R) => { for (let i = 0; i < 5; i++) { const p = P[i], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -R) return false; } return true; };
    for (const p of this.L0) p.begin(); for (const p of this.L1) p.begin(); for (const p of this.SC) p.begin(); for (const p of this.R1) p.begin();
    for (const t of this.near) { const a = this.L0[t.k]; if (!see(t.x - ox, t.y + a.cy * t.s, t.z - oz, a.R * t.s)) continue; const d = Math.hypot(t.x - px, t.z - pz); if (d < D0) a.push(t, ox, oz); if (d > D0 - 6 && d < D1) this.L1[t.k].push(t, ox, oz); }
    for (const t of this.nearS) if (see(t.x - ox, t.y + 0.5, t.z - oz, 1.6 * t.s)) this.SC[t.k].push(t, ox, oz);
    for (const t of this.rocks || []) { const d = Math.hypot(t.x - px, t.z - pz); if (d >= 75) this.R1[t.k - ROCK0].push(t, ox, oz); }
    for (const p of this.L0) p.end(); for (const p of this.L1) p.end(); for (const p of this.SC) p.end(); for (const p of this.R1) p.end();
  }
  /** Calls fn(item) for trees and rocks whose tile is near (x,z). */
  query(x, z, r, fn) { const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE), z0 = Math.floor((z - r) / TILE), z1 = Math.floor((z + r) / TILE); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const T = this.tiles.get(i + ',' + j); if (T && T.items) for (const t of T.items) if (Math.abs(t.x - x) < r + 4 && Math.abs(t.z - z) < r + 4) fn(t); } }
}
const pm = new THREE.Matrix4(), fr = new THREE.Frustum();
export { TREE_TRUNK, TREE_H };
