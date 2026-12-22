// Streaming terrain: a quadtree of 64x64 grids around the traveller. Vertices morph towards the
// next coarser grid with distance, so detail never pops. The finest level also feeds a wrapping
// height map used by the grass shader and by collision.
import * as THREE from '../../vendor/three.module.js';
import { U, mat } from '../render/glsl.js';
import { clamp, hashF } from '../core/rand.js';

const N = 64, V = N + 1, LEAF = 64, LEVELS = 7, K = 2.25, HM = 512;

export const GROUND_GLSL = /* glsl */`
uniform sampler2DArray tGA,tGN;
void layerTex(vec2 uv,float l,float far,out vec4 a,out vec4 n){ a=mix(texture(tGA,vec3(uv,l)),texture(tGA,vec3(uv*.2+.37,l)),far); n=mix(texture(tGN,vec3(uv,l)),texture(tGN,vec3(uv*.2+.37,l)),far); }
/** Triplanar rock. Returns albedo multiplier in a and adds to the normal. */
void rockTex(vec3 p,vec3 N,float s,float far,out vec4 a,out vec3 nn,out float rg){
  vec3 w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z; a=vec4(0.); vec3 tn=vec3(0.); rg=0.; vec4 A,M;
  if(w.x>.03){ layerTex(p.zy*s,2.,far,A,M); a+=A*w.x; tn+=vec3(0.,M.y*2.-1.,M.x*2.-1.)*w.x; rg+=M.z*w.x; }
  if(w.y>.03){ layerTex(p.xz*s,2.,far,A,M); a+=A*w.y; tn+=vec3(M.x*2.-1.,0.,M.y*2.-1.)*w.y; rg+=M.z*w.y; }
  if(w.z>.03){ layerTex(p.xy*s,2.,far,A,M); a+=A*w.z; tn+=vec3(M.x*2.-1.,M.y*2.-1.,0.)*w.z; rg+=M.z*w.z; }
  if(far<.98){ vec3 q=p*s*5.; vec4 b=vec4(0.); vec3 u=vec3(0.); if(w.x>.2){ A=texture(tGA,vec3(q.zy,2.)); M=texture(tGN,vec3(q.zy,2.)); b+=A*w.x; u+=vec3(0.,M.y*2.-1.,M.x*2.-1.)*w.x; } if(w.y>.2){ A=texture(tGA,vec3(q.xz,2.)); M=texture(tGN,vec3(q.xz,2.)); b+=A*w.y; u+=vec3(M.x*2.-1.,0.,M.y*2.-1.)*w.y; } if(w.z>.2){ A=texture(tGA,vec3(q.xy,2.)); M=texture(tGN,vec3(q.xy,2.)); b+=A*w.z; u+=vec3(M.x*2.-1.,M.y*2.-1.,0.)*w.z; } float k=1.-far; a.rgb*=mix(vec3(1.),.35+b.rgb*.72,k); a.a=mix(a.a,a.a*.6+b.a*.4,k); tn+=u*.8*k; }
  // every horizontal scale is a multiple of 1/1024, so nothing moves when the origin does
  if(s<.15){
    float steep=1.-smoothstep(.62,.84,N.y), w1=texture(tNoise,vec2(p.x+p.z,p.x-p.z)*(9./1024.)).r, w2=texture(tNoise,vec2(p.x-p.z,p.x+p.z)*(41./1024.)+p.y*.021).r;
    float y=p.y*.55+w1*4.2+w2*.55, id=floor(y), f=y-id, fw=fwidth(p.y)*.55+.002, h1=fract(sin(id*127.1)*43758.5), h2=fract(sin(id*311.7)*24634.6);
    float vis=steep*(1.-smoothstep(.25,.9,fw)); a.rgb*=mix(1.,.70+.42*h1,vis)*mix(1.,.80,steep);
    float near=vis*(1.-smoothstep(.02,.16,fw)); if(near>.01){
      float t=(abs(N.x)>abs(N.z)?p.z:p.x)*(.22+.25*h2)+h1*7.+w2*1.3, g=abs(fract(t)-.5)*2., tw=fwidth(t)*2.+.004;
      float gap=1.-smoothstep(0.,.055+fw*1.5,f), lip=smoothstep(.80,.97,f), joint=(1.-smoothstep(.0,.035+tw,1.-g))*step(.25,h2);
      a.rgb*=1.-near*(.62*gap+.45*joint*(1.-gap)); a.rgb*=1.+near*lip*.22; a.a=mix(a.a,a.a*(1.-.6*max(gap,joint)),near);
      t=0.; nn=vec3(0.); vec3 up=normalize(vec3(0.,1.,0.)-N*N.y+1e-4); t=lip*.75-gap*.9; N=normalize(N+up*t*near);
    }
  }
  nn=normalize(N+tn*1.3);
}`;

export class Terrain {
  constructor(scene, pool, gen, tex, shadows) {
    this.scene = scene; this.pool = pool; this.gen = gen; this.shadows = shadows; this.nodes = new Map(); this.frame = 0; this.visible = []; this.leaves = new Map(); this.slots = []; this.onLeaf = []; this.scale = 1;
    // toroidal height + tint maps for the finest level
    this.hTex = new THREE.DataTexture(new Float32Array(HM * HM).fill(-999), HM, HM, THREE.RedFormat, THREE.FloatType);
    this.cTex = new THREE.DataTexture(new Uint8Array(HM * HM * 4), HM, HM, THREE.RGBAFormat, THREE.UnsignedByteType);
    for (const t of [this.hTex, this.cTex]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = t === this.cTex ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; }
    const src = (type, ch) => { const t = new THREE.DataTexture(type === 'f' ? new Float32Array(N * N) : new Uint8Array(N * N * 4), N, N, type === 'f' ? THREE.RedFormat : THREE.RGBAFormat, type === 'f' ? THREE.FloatType : THREE.UnsignedByteType); return t; };
    this.srcH = src('f'); this.srcC = src('u');
    this.buildShared();
    this.mat = mat({
      name: 'terrain', uniforms: { tGA: { value: tex.groundA }, tGN: { value: tex.groundN }, uK: { value: K } },
      vert: /* glsl */`
        attribute vec3 aG; attribute vec2 aH; attribute vec4 aN; attribute vec4 aC; attribute vec4 aM; varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vM; uniform float uK;
        void main(){ float sz=modelMatrix[0][0]; vec4 w=modelMatrix*vec4(aG.x,0.,aG.z,1.); float d=length(w.xz-uCam.xz); float R=uK*sz*2.; float m=smoothstep(.72,.97,d/R); 
          w.y=mix(aH.x,aH.y,m)-aG.y*sz*.05; vec2 n=mix(aN.xy,aN.zw,m); vN=vec3(n.x,sqrt(max(0.,1.-dot(n,n))),n.y); vP=w.xyz; vC=aC; vM=aM; gl_Position=projectionMatrix*viewMatrix*w; }`,
      frag: GROUND_GLSL + /* glsl */`
        varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vM;
        void main(){ vec3 N=normalize(vN); vec3 V=uCam-vP; float dist=length(V); V/=dist; vec2 p=vP.xz; float far=smoothstep(12.,90.,dist);
          vec3 tint=pow(vC.rgb,vec3(2.2)); float sand=vM.x,snow=vM.y,path=vM.z,fo=vM.w; float slope=length(N.xz)/max(N.y,.05);
          vec4 ns=texture(tNoise,(p+uOriginW)/61.); vec4 nl=texture(tNoise,(p+uOriginW)/512.);
          vec4 a,n; layerTex(p*.25,0.,far,a,n); vec3 alb=tint*a.rgb*.98; vec3 nn=vec3(n.xy*2.-1.,n.z); float h=a.a*.8;
          // litter under trees
          float k=smoothstep(.25,.75,fo+(ns.r-.5)*.9)*(1.-far*.5); if(k>.01&&dist<260.){ vec4 b,m; layerTex(p*.3,5.,far,b,m); alb=mix(alb,mix(b.rgb,b.rgb*tint*4.5,.45),k*.7); nn=mix(nn,vec3(m.xy*2.-1.,m.z),k); }
          { vec4 b,m; float w0=sat(path*1.25+(ns.b-.5)*.5*step(.02,path)); if(w0>.01){ layerTex(p*.3,1.,far,b,m); float w=sat((w0+b.a*.35-h*.35)*2.-.55*(1.-w0)); vec3 pc=mix(b.rgb*1.25,vec3(.50,.33,.18)*(.5+b.a),sand*.7); alb=mix(alb,pc,w); nn=mix(nn,vec3(m.xy*2.-1.,m.z),w); } }
          { float w=smoothstep(.18,.72,sand+(ns.r-.5)*.5); if(w>.01){ vec4 b,m; layerTex(p*.22,3.,far,b,m); vec3 sc=mix(vec3(.50,.385,.235),vec3(.52,.32,.16),sat(tint.r*2.2-.75)); alb=mix(alb,b.rgb*sc*(.92+nl.r*.18),w*(1.-path*.55)); nn=mix(nn,vec3(m.xy*2.-1.,m.z),w); } }
          vec3 T=normalize(vec3(N.y,-N.x,0.)),B=cross(N,T); vec3 WN=normalize(N+(T*nn.x-B*nn.y)*mix(1.,.45,far)); float rg=nn.z,ao=1.;
          float rk=smoothstep(.70,1.08,slope+(ns.r-.5)*.42+(ns.b-.5)*.22+(a.a-.5)*.18); 
          if(rk>.01){ vec4 b; vec3 rn; float rr; rockTex(vP,N,85./1024.,smoothstep(50.,260.,dist),b,rn,rr);
            float strat=texture(tNoise,vec2(vP.y*.012+nl.r*.18,nl.b*.05)).r; float red=sat(sand*1.4*step(6.,vP.y)); vec3 rc=mix(mix(vec3(.265,.255,.24),vec3(.36,.32,.27),strat),mix(vec3(.50,.235,.115),vec3(.62,.38,.21),smoothstep(.35,.65,strat)),red);
            rc=mix(rc,tint*.75,smoothstep(.45,.9,N.y+(ns.b-.5)*.7)*.5*(1.-red)); vec3 col=b.rgb*rc*1.05; float w=smoothstep(.15,.75,rk+(b.a-.5)*.5); alb=mix(alb,col,w); WN=normalize(mix(WN,rn,w)); rg=mix(rg,rr,w); ao=mix(ao,.55+.45*smoothstep(.2,.7,b.a),w); }
          float sn=max(snow,uSnowFall*.75*(1.-sand*.3)); sn=smoothstep(.22,.62,sn*(1.15-smoothstep(.55,1.15,slope)*1.1)+(ns.r-.5)*.35+(WN.y-.8)*.3); if(sn>.01){ vec4 b,m; layerTex(p*.2,4.,far,b,m); sn*=1.-path*.45; alb=mix(alb,b.rgb*vec3(.80,.85,.92),sn); vec3 s2=normalize(N+(T*(m.x*2.-1.)-B*(m.y*2.-1.))*.5); WN=normalize(mix(WN,s2,sn)); rg=mix(rg,m.z,sn); ao=mix(ao,1.,sn); }
          // distant woods read as dark canopy once individual trees are gone
          alb=mix(alb,tint*vec3(.40,.47,.36),fo*smoothstep(900.,1500.,dist)*.85*(1.-sn*.6));
          // wet ground: near the sea line and in rain
          float wl=smoothstep(.55,.05,vP.y+(ns.r-.5)*.2)*step(-1.,vP.y); float wet=max(uWet*(.65+.35*(1.-slope)),wl*sand); float pud=smoothstep(.62,.75,ns.a+path*.15)*uWet*smoothstep(.12,.02,slope); alb*=1.-wet*.42; rg=mix(rg,.38,wet*.6); rg=mix(rg,.06,pud*.9); WN=normalize(mix(WN,vec3(0,1,0),pud*.85));
          alb*=.90+nl.r*.2;
          if(vP.y<0.){ alb*=mix(1.,.55,sat(-vP.y/6.)); }
          float sh=dot(N,uSunDir)>-.1?shadowAt(vP,N):0.; sh*=cloudShadow(vP);
          vec3 c=shade(alb,WN,V,vP,rg,ao*(1.-fo*.25),sh,0.); gl_FragColor=vec4(fogged(c,vP),1.); }`,
      depthFrag: 'void main(){ gl_FragColor=vec4(1.); }',
    });
    this.mat.userData.depth.side = THREE.DoubleSide;
  }
  buildShared() {
    const nv = V * V + V * 4, g = new Float32Array(nv * 3), idx = [];
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) g.set([i / N, 0, j / N], (i + j * V) * 3);
    for (let e = 0; e < 4; e++) for (let i = 0; i < V; i++) { const s = e === 0 ? [i / N, 0] : e === 1 ? [i / N, 1] : e === 2 ? [0, i / N] : [1, i / N]; g.set([s[0], 1, s[1]], (V * V + e * V + i) * 3); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = i + j * V, b = a + 1, c = a + V, d = c + 1; idx.push(a, c, d, a, d, b); }
    for (let e = 0; e < 4; e++) for (let i = 0; i < N; i++) { const s = e === 0 ? i : e === 1 ? i + N * V : e === 2 ? i * V : N + i * V, t = e < 2 ? s + 1 : s + V, q = V * V + e * V + i, r = q + 1; if (e === 0 || e === 3) idx.push(s, t, r, s, r, q); else idx.push(s, r, t, s, q, r); }
    this.aG = new THREE.BufferAttribute(g, 3); this.idx = new THREE.BufferAttribute(new Uint16Array(idx), 1);
  }
  key(l, x, z) { return l + '_' + x + '_' + z; }
  node(l, x, z) {
    const k = this.key(l, x, z); let n = this.nodes.get(k);
    if (!n) { n = { l, x, z, k, size: LEAF << l, mesh: null, job: null, used: this.frame, mn: -50, mx: 400 }; this.nodes.set(k, n); }
    n.used = this.frame; return n;
  }
  request(n, dist) {
    if (n.mesh || n.job) return;
    n.job = this.pool.run('chunk', { x0: n.x * n.size, z0: n.z * n.size, size: n.size }, (LEVELS - n.l) * 40 + dist / n.size * 30, (r) => {
      n.job = null; const g = new THREE.BufferGeometry(); g.setIndex(this.idx); g.setAttribute('aG', this.aG);
      g.setAttribute('aH', new THREE.BufferAttribute(r.aH, 2)); g.setAttribute('aN', new THREE.BufferAttribute(r.aN, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(r.aC, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(r.aM, 4, true));
      n.mn = r.mn - n.size * 0.05; n.mx = r.mx; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.5, (n.mn + n.mx) / 2, 0.5), Math.hypot(0.7072, (n.mx - n.mn) / 2 / n.size));
      const m = new THREE.Mesh(g, this.mat); m.matrixAutoUpdate = false; m.renderOrder = 10; m.visible = false; n.mesh = m; n.aH = r.aH; n.aM = r.aM; n.aC = r.aC; this.place(n);
      this.shadows.add(m, n.l === 0 ? [0, 1, 2] : n.l === 1 ? [1, 2, 3] : n.l < 5 ? [2, 3] : []); m.userData.main = this.mat; this.scene.add(m);
      if (n.l === 0) { this.leaves.set(n.x + ',' + n.z, n); for (const f of this.onLeaf) f(n); }
    });
  }
  place(n) { n.mesh.matrixWorld.makeScale(n.size, 1, n.size).setPosition(n.x * n.size - this.ox, 0, n.z * n.size - this.oz); n.mesh.matrix.copy(n.mesh.matrixWorld); }
  setOrigin(ox, oz) { this.ox = ox; this.oz = oz; for (const n of this.nodes.values()) if (n.mesh) this.place(n); }
  /** Copies a leaf into the wrapping maps. A slot is shared by leaves 512 m apart, so ownership is tracked. */
  upload(n) {
    const r = n; this.slots[this.slot(n)] = n;
    const h = this.srcH.image.data, c = this.srcC.image.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const s = i + j * V, d = i + j * N; h[d] = r.aH[s * 2]; c[d * 4] = r.aC[s * 4]; c[d * 4 + 1] = r.aC[s * 4 + 1]; c[d * 4 + 2] = r.aC[s * 4 + 2]; c[d * 4 + 3] = r.aC[s * 4 + 3]; }
    const m = HM / N, px = ((n.x % m) + m) % m * N, pz = ((n.z % m) + m) % m * N; pos.set(px, pz, 0);
    this.renderer.copyTextureToTexture(this.srcH, this.hTex, null, pos); this.renderer.copyTextureToTexture(this.srcC, this.cTex, null, pos);
  }
  slot(n) { const m = HM / N; return ((n.x % m) + m) % m + (((n.z % m) + m) % m) * m; }
  /** True when the GPU maps hold the leaf that covers this point. */
  mapped(x, z) { const n = this.leafAt(x, z); return !!n && this.slots[this.slot(n)] === n; }
  drop(n) {
    if (n.job) { n.job.dead = true; }
    if (n.mesh) { this.scene.remove(n.mesh); this.shadows.remove(n.mesh); n.mesh.geometry.dispose(); if (n.l === 0) this.leaves.delete(n.x + ',' + n.z); }
    this.nodes.delete(n.k);
  }
  /** Chooses which nodes to draw. px,pz: camera position in world metres. */
  update(px, pz, camera) {
    this.frame++; this.visible.length = 0; const S = LEAF << (LEVELS - 1), cx = Math.floor(px / S), cz = Math.floor(pz / S); let miss = 0;
    const kk = K;
    const visit = (n, dist) => {
      const want = n.l > 0 && dist < kk * n.size;
      if (want) {
        let ok = true; const ch = [];
        for (let i = 0; i < 4; i++) { const c = this.node(n.l - 1, n.x * 2 + (i & 1), n.z * 2 + (i >> 1)); const x0 = c.x * c.size, z0 = c.z * c.size; c.d = Math.hypot(Math.max(x0 - px, 0, px - x0 - c.size), Math.max(z0 - pz, 0, pz - z0 - c.size)); if (!c.mesh) { ok = false; miss++; this.request(c, c.d); } ch.push(c); }
        if (ok) { for (const c of ch) visit(c, c.d); return; }
      }
      if (n.mesh) this.visible.push(n); else { miss++; this.request(n, dist); }
    };
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const n = this.node(LEVELS - 1, cx + i, cz + j), x0 = n.x * S, z0 = n.z * S; visit(n, Math.hypot(Math.max(x0 - px, 0, px - x0 - S), Math.max(z0 - pz, 0, pz - z0 - S))); }
    this.missing = miss; let up = 12; for (const n of this.visible) if (n.l === 0 && up > 0 && this.slots[this.slot(n)] !== n) { this.upload(n); up--; }
    // visibility: main pass is frustum culled here; shadow passes get everything nearby
    for (const n of this.nodes.values()) if (n.mesh) n.mesh.visible = false;
    for (const n of this.visible) { n.mesh.visible = true; n.inView = true; }
    this.cull(camera);
    if (this.frame % 30 === 0) for (const n of [...this.nodes.values()]) if (this.frame - n.used > 240) this.drop(n);
  }
  cull(camera) {
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    for (const n of this.visible) { const x = n.x * n.size - this.ox, z = n.z * n.size - this.oz; box.min.set(x, n.mn, z); box.max.set(x + n.size, n.mx, z + n.size); if (fr.intersectsBox(box)) n.mesh.layers.enable(0); else n.mesh.layers.disable(0); }
  }
  leafAt(x, z) { return this.leaves.get(Math.floor(x / LEAF) + ',' + Math.floor(z / LEAF)); }
  /** Exact height of the rendered finest mesh, or the world function where it is not loaded. */
  height(x, z) {
    const n = this.leafAt(x, z); if (!n) return this.gen.height(x, z);
    const fx = x - n.x * LEAF, fz = z - n.z * LEAF, i = Math.min(N - 1, fx | 0), j = Math.min(N - 1, fz | 0), u = fx - i, v = fz - j, a = n.aH, k = (i + j * V) * 2;
    const h00 = a[k], h10 = a[k + 2], h01 = a[k + V * 2], h11 = a[k + V * 2 + 2];
    return u > v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
  }
  normal(x, z, out, e = 0.6) { const l = this.height(x - e, z), r = this.height(x + e, z), d = this.height(x, z - e), u = this.height(x, z + e); return out.set(l - r, 2 * e, d - u).normalize(); }
  /** Ground material under a point: sand, snow, path, forest in 0..1. */
  material(x, z) { const n = this.leafAt(x, z); if (!n) return ZERO; const k = (Math.min(N, Math.round(x - n.x * LEAF)) + Math.min(N, Math.round(z - n.z * LEAF)) * V) * 4; m4[0] = n.aM[k] / 255; m4[1] = n.aM[k + 1] / 255; m4[2] = n.aM[k + 2] / 255; m4[3] = n.aM[k + 3] / 255; return m4; }
}
const ZERO = [0, 0, 0, 0], m4 = [0, 0, 0, 0], pos = new THREE.Vector3(), pm = new THREE.Matrix4(), fr = new THREE.Frustum(), box = new THREE.Box3();
