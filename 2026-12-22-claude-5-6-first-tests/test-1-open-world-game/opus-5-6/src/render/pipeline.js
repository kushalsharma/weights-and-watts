// Frame graph: shadows -> sky maps -> solids (HDR, MSAA) -> ambient occlusion -> water and
// particles (reading scene colour and depth) -> bloom, sun shafts -> grade -> antialias.
import * as THREE from '../../vendor/three.module.js';
import { U, COMMON } from './glsl.js';
import { FS_VERT } from './textures.js';

const hf = THREE.HalfFloatType;
export const QUALITY = {
  low: { shadow: 2048, msaa: 0, ao: false, scale: 0.75, grass: 0.45, trees: 0.7, view: 1, shafts: false, pixels: 1.3e6 },
  medium: { shadow: 3072, msaa: 2, ao: true, scale: 0.9, grass: 0.75, trees: 0.85, view: 1, shafts: true, pixels: 2.1e6 },
  high: { shadow: 4096, msaa: 4, ao: true, scale: 1, grass: 1, trees: 1, view: 1, shafts: true, pixels: 3.7e6 },
  ultra: { shadow: 6144, msaa: 4, ao: true, scale: 1, grass: 1.35, trees: 1.25, view: 1.15, shafts: true, pixels: 8.3e6 },
};

export class Pipeline {
  constructor(renderer, baker, quality) {
    this.r = renderer; this.bk = baker; this.q = quality; this.dyn = 1; this.fx = new THREE.Scene(); this.fx.matrixWorldAutoUpdate = false;
    this.u = {
      tScene: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uProjI: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uViewM: { value: new THREE.Matrix4() }, uCamM: { value: new THREE.Matrix4() }, uNF: { value: new THREE.Vector2(0.3, 14000) },
      tA: { value: null }, tB: { value: null }, tC: { value: null }, uPx: { value: new THREE.Vector2() }, uExpo: { value: 1 }, uSunS: { value: new THREE.Vector4() }, uFade: { value: 1 }, uRain: { value: 0 }, uFocus: { value: 0 }, uAO: { value: 1 }, uShaft: { value: 0 }, uWarp: { value: 0 },
    };
    const mk = (body, o) => new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, vertexShader: FS_VERT, fragmentShader: COMMON + SCENEREAD + 'in vec2 vUv; uniform sampler2D tA,tB,tC; uniform vec2 uPx;' + body, depthTest: false, depthWrite: false, ...o });
    this.mAO = mk(/* glsl */`void main(){ float z=linZ(vUv); if(z>400.){ gl_FragColor=vec4(1.,z,0.,1.); return; } vec3 P=viewPos(vUv,z); vec2 px=1./uRes;
      vec3 a=viewPos(vUv+vec2(px.x,0.),linZ(vUv+vec2(px.x,0.)))-P,b=P-viewPos(vUv-vec2(px.x,0.),linZ(vUv-vec2(px.x,0.))),c=viewPos(vUv+vec2(0.,px.y),linZ(vUv+vec2(0.,px.y)))-P,d=P-viewPos(vUv-vec2(0.,px.y),linZ(vUv-vec2(0.,px.y)));
      vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)); float R=mix(.55,2.6,sat(z/60.)); float ang=ign(gl_FragCoord.xy)*6.2832,occ=0.; float rp=min(R*uProj[1][1]*.5/z,.22);
      for(int i=0;i<12;i++){ float f=(float(i)+.5)/12.; float th=ang+f*6.2832*2.4+float(i); vec2 o=vec2(cos(th),sin(th))*rp*sqrt(f)*vec2(uRes.y/uRes.x,1.); vec2 uv=vUv+o; vec3 S=viewPos(uv,linZ(uv))-P; float l2=dot(S,S); occ+=max(0.,dot(S,N)-.02*z*.12-.015)/(l2+.05)*smoothstep(R*R*2.2,0.,l2)*R; }
      gl_FragColor=vec4(sat(1.-occ*2.4/12.),z,0.,1.); }`);
    this.mAOB = mk(`uniform vec2 uDir; void main(){ vec2 c=texture(tA,vUv).rg; float s=c.r*2.,w=2.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 q=texture(tA,vUv+uDir*float(i)*uPx).rg; float k=exp(-abs(q.g-c.g)/(c.g*.03+.02))*(1.-abs(float(i))*.2); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`); this.mAOB.uniforms.uDir = { value: new THREE.Vector2() };
    this.mCopy = mk(`uniform float uAO; void main(){ vec3 c=texture(tScene,vUv).rgb; if(uAO>.5){ float a=texture(tA,vUv).r; c*=mix(a,1.,sat(lum(c)*.35)); } gl_FragColor=vec4(c,1.); }`);
    this.mBright = mk(`void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1)*2.-1.; vec3 c=texture(tA,vUv+o*uPx).rgb; c=min(c,vec3(40.)); s+=c/(1.+lum(c)*.25)*.25; } float l=lum(s); gl_FragColor=vec4(s*smoothstep(.55,1.9,l*U_E)+s*.0,1.); }`.replace('U_E', 'uExpo').replace('void main', 'uniform float uExpo; void main'));
    this.mDown = mk(`void main(){ vec3 s=texture(tA,vUv).rgb*.25; for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1)*2.-1.; s+=texture(tA,vUv+o*uPx*1.1).rgb*.125; } for(int i=0;i<4;i++){ vec2 o=i<2?vec2(float(i)*4.-2.,0.):vec2(0.,float(i)*4.-10.); s+=texture(tA,vUv+o*uPx).rgb*.0625; } gl_FragColor=vec4(s,1.); }`);
    this.mUp = mk(`void main(){ vec3 s=texture(tA,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1)*2.-1.; s+=texture(tA,vUv+o*uPx).rgb; } for(int i=0;i<4;i++){ vec2 o=i<2?vec2(float(i)*2.-1.,0.):vec2(0.,float(i)*2.-5.); s+=texture(tA,vUv+o*uPx).rgb*2.; } gl_FragColor=vec4(s/16.*.78+texture(tB,vUv).rgb,1.); }`);
    this.mMask = mk(`uniform vec4 uSunS; void main(){ float d=texture(tDepth,vUv).r; vec2 p=(vUv-uSunS.xy)*vec2(uRes.x/uRes.y,1.); vec3 c=texture(tA,vUv).rgb; gl_FragColor=vec4(d>=.999999?min(lum(c),3.)*exp(-dot(p,p)*5.):0.); }`);
    this.mShaft = mk(`uniform vec4 uSunS; void main(){ vec2 d=(uSunS.xy-vUv)*.62/28.; vec2 p=vUv+d*ign(gl_FragCoord.xy); float s=0.,w=1.,n=0.; for(int i=0;i<28;i++){ s+=texture(tA,p).r*w; n+=w; w*=.955; p+=d; } gl_FragColor=vec4(s/n); }`);
    this.mFinal = mk(/* glsl */`uniform float uExpo,uFade,uShaft,uFocus,uWarp; uniform vec4 uSunS;
      vec3 aces(vec3 c){ const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=A*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return sat(B*c); }
      void main(){ vec2 uv=vUv; if(uWarp>.001){ vec2 q=uv-.5; uv-=q*dot(q,q)*uWarp; }
        vec3 c=texture(tScene,uv).rgb; vec3 b=texture(tB,uv).rgb; c+=b*.055;
        if(uShaft>.001) c+=texture(tC,uv).r*uShaft*uSunCol*.055;
        c*=uExpo*1.02; 
        // night vision loses colour, dusk keeps it
        float l=lum(c); c=mix(c,vec3(l)*vec3(.72,.86,1.22),uNight*.30*smoothstep(.5,.02,l));
        c=aces(c*1.12); l=lum(c); c=mix(vec3(l),c,1.13); c=mix(c,c*c*(3.-2.*c),.16);
        c=mix(c*vec3(.97,1.,1.05),c*vec3(1.035,1.005,.955),smoothstep(.12,.75,l));
        vec2 q=vUv-.5; c*=1.-dot(q,q)*(.36+uFocus*1.3); c=mix(c,vec3(lum(c))*vec3(1.05,1.,.9),uFocus*.35);
        c=pow(sat(c),vec3(1./2.2)); c+=(hash12(gl_FragCoord.xy+fract(uTime)*91.)-.5)/200.; c*=uFade; gl_FragColor=vec4(c,1.); }`);
    this.mAA = mk(/* glsl */`void main(){ vec3 m=texture(tA,vUv).rgb; vec3 W=vec3(.299,.587,.114); float a=dot(texture(tA,vUv+vec2(-1,-1)*uPx).rgb,W),b=dot(texture(tA,vUv+vec2(1,-1)*uPx).rgb,W),c=dot(texture(tA,vUv+vec2(-1,1)*uPx).rgb,W),d=dot(texture(tA,vUv+uPx).rgb,W),e=dot(m,W); float mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d)));
      if(mx-mn<max(.05,mx*.125)){ vec3 n=(texture(tA,vUv+vec2(uPx.x,0.)).rgb+texture(tA,vUv-vec2(uPx.x,0.)).rgb+texture(tA,vUv+vec2(0.,uPx.y)).rgb+texture(tA,vUv-vec2(0.,uPx.y)).rgb)*.25; gl_FragColor=vec4(sat(m+(m-n)*.35),1.); return; }
      vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float rm=1./(min(abs(dir.x),abs(dir.y))+max((a+b+c+d)*.03125,.0078)); dir=clamp(dir*rm,-8.,8.)*uPx; vec3 A=.5*(texture(tA,vUv+dir*(-.16667)).rgb+texture(tA,vUv+dir*.16667).rgb),B=A*.5+.25*(texture(tA,vUv-dir*.5).rgb+texture(tA,vUv+dir*.5).rgb); float lb=dot(B,W); gl_FragColor=vec4(lb<mn||lb>mx?A:B,1.); }`);
    // GPU timing drives the dynamic resolution where the browser allows it
    const gl = renderer.getContext(); this.gl = gl; this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.queries = []; this.gpuMs = 0;
    this.pq = []; this.prof = {}; this.stat = { t: 0, n: 0, over: 0, under: 0 };
  }
  setSize(w, h, dpr) {
    this.vw = w; this.vh = h; this.dpr = dpr; const q = this.q; let s = dpr * q.scale * this.dyn; const px = w * h * s * s; if (px > q.pixels) s *= Math.sqrt(q.pixels / px);
    const W = Math.max(320, Math.round(w * s / 8) * 8), H = Math.max(180, Math.round(h * s / 8) * 8); if (this.W === W && this.H === H && this.msaa === q.msaa) return; this.W = W; this.H = H; this.msaa = q.msaa;
    this.r.setPixelRatio(1); this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    for (const t of this.rts || []) { t.depthTexture?.dispose(); t.dispose(); }
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: hf, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    const dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.A = rt(W, H, { samples: q.msaa, depthBuffer: true, depthTexture: dt }); this.B = rt(W, H, { depthBuffer: true });
    this.ao1 = rt(W / 2, H / 2, { format: THREE.RGFormat }); this.ao2 = rt(W / 2, H / 2, { format: THREE.RGFormat });
    this.bl = []; this.bu = []; let bw = W / 2, bh = H / 2; for (let i = 0; i < 6; i++) { this.bl.push(rt(bw, bh)); if (i < 5) this.bu.push(rt(bw, bh)); bw /= 2; bh /= 2; }
    this.g1 = rt(W / 4, H / 4, { format: THREE.RedFormat }); this.g2 = rt(W / 4, H / 4, { format: THREE.RedFormat });
    this.L = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rts = [this.A, this.B, this.ao1, this.ao2, ...this.bl, ...this.bu, this.g1, this.g2, this.L]; this.u.uRes.value.set(W, H);
  }
  /** With profiling on, splits the frame into named GPU timings (this.prof). */
  mark(name) {
    if (!this.profile || !this.tq) return; const gl = this.gl; if (this.cur) { gl.endQuery(this.tq.TIME_ELAPSED_EXT); this.pq.push(this.cur); this.cur = null; }
    if (name) { const q = gl.createQuery(); gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q); this.cur = { q, name }; }
    while (this.pq.length && gl.getQueryParameter(this.pq[0].q, gl.QUERY_RESULT_AVAILABLE)) { const k = this.pq.shift(), ms = gl.getQueryParameter(k.q, gl.QUERY_RESULT) / 1e6; const o = this.prof[k.name]; this.prof[k.name] = o === undefined ? ms : o * 0.95 + ms * 0.05; gl.deleteQuery(k.q); }
  }
  pass(m, target, a, b, c) { const u = this.u; u.tA.value = a || null; u.tB.value = b || null; u.tC.value = c || null; if (a) u.uPx.value.set(1 / a.image.width, 1 / a.image.height); m.uniformsNeedUpdate = true; this.bk.draw(m, target); }

  render(scene, camera, { sky, shadows, dt }) {
    const r = this.r, u = this.u, gl = this.gl; let q = null;
    if (this.tq && !this.profile && this.queries.length < 6) { q = gl.createQuery(); gl.beginQuery(this.tq.TIME_ELAPSED_EXT, q); }
    this.mark('shadow'); shadows.render(scene, camera); r.info.shadowCalls = r.info.render.calls;
    u.uProj.value.copy(camera.projectionMatrix); u.uProjI.value.copy(camera.projectionMatrixInverse); u.uViewM.value.copy(camera.matrixWorldInverse); u.uCamM.value.copy(camera.matrixWorld); u.uNF.value.set(camera.near, camera.far); u.uExpo.value = sky.expo;
    this.mark('main'); r.setRenderTarget(this.A); r.clear(true, true, false); r.render(scene, camera); this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    u.tScene.value = this.A.texture; u.tDepth.value = this.A.depthTexture;
    this.mark('ao'); if (this.q.ao) { this.pass(this.mAO, this.ao1); this.mAOB.uniforms.uDir.value.set(1, 0); this.pass(this.mAOB, this.ao2, this.ao1.texture); this.mAOB.uniforms.uDir.value.set(0, 1); this.pass(this.mAOB, this.ao1, this.ao2.texture); }
    u.uAO.value = this.q.ao ? 1 : 0;
    r.setRenderTarget(this.B); r.clear(true, true, false); this.pass(this.mCopy, this.B, this.ao1.texture);
    this.mark('water'); const ac = r.autoClear; r.autoClear = false; r.render(this.fx, camera); r.autoClear = ac;
    this.mark('post');
    this.pass(this.mBright, this.bl[0], this.B.texture); for (let i = 1; i < 6; i++) this.pass(this.mDown, this.bl[i], this.bl[i - 1].texture);
    let up = this.bl[5]; for (let i = 4; i >= 0; i--) { this.pass(this.mUp, this.bu[i], up.texture, this.bl[i].texture); up = this.bu[i]; }
    // sun shafts
    let sh = 0; if (this.q.shafts) { const s = v.copy(U.uSunDir.value).transformDirection(camera.matrixWorldInverse), fz = -s.z; if (fz > 0.05) { u.uSunS.value.set(s.x / fz * camera.projectionMatrix.elements[0] * 0.5 + 0.5, s.y / fz * camera.projectionMatrix.elements[5] * 0.5 + 0.5, 0, 0); sh = THREE.MathUtils.smoothstep(fz, 0.3, 0.75) * (1 - U.uNight.value * 0.7); if (sh > 0.01) { this.pass(this.mMask, this.g1, this.B.texture); this.pass(this.mShaft, this.g2, this.g1.texture); } } }
    u.uShaft.value = sh;
    u.tScene.value = this.B.texture; this.pass(this.mFinal, this.L, this.A.texture, this.bu[0].texture, this.g2.texture);
    this.pass(this.mAA, null, this.L.texture); this.mark(null);
    if (q) { gl.endQuery(this.tq.TIME_ELAPSED_EXT); this.queries.push(q); }
    while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) { const k = this.queries.shift(); if (!gl.getParameter(this.tq.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6; this.gpuMs = this.gpuMs ? this.gpuMs * 0.9 + ms * 0.1 : ms; } gl.deleteQuery(k); }
    this.adapt(dt);
  }
  /** Lowers the internal resolution when frames run long and restores it when there is room. */
  adapt(dt) {
    const s = this.stat; s.t += dt; s.n++; if (s.t < 1) return; const fps = s.n / s.t; s.t = 0; s.n = 0; this.fps = fps; if (this.lockScale) return;
    const slow = this.tq && this.gpuMs ? this.gpuMs > 14.5 : fps < 52, fast = this.tq && this.gpuMs ? this.gpuMs < 9.5 : fps > 58;
    s.over = slow ? s.over + 1 : 0; s.under = fast ? s.under + 1 : 0;
    if (s.over >= 2 && this.dyn > 0.55) { this.dyn = Math.max(0.55, this.dyn - 0.1); s.over = 0; s.cool = 12; this.setSize(this.vw, this.vh, this.dpr); }
    else if (s.under >= 6 && this.dyn < 1 && !(s.cool > 0)) { this.dyn = Math.min(1, this.dyn + 0.1); s.under = 0; s.cool = 20; this.setSize(this.vw, this.vh, this.dpr); }
    if (s.cool) s.cool--;
  }
}
const v = new THREE.Vector3();
/** Reading back scene depth. Needs uniforms tDepth, uProjI, uNF, uRes. */
export const SCENEREAD = /* glsl */`
uniform sampler2D tScene,tDepth; uniform vec2 uRes,uNF; uniform mat4 uProjI,uProj,uViewM,uCamM;
float linD(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
float linZ(vec2 uv){ return linD(textureLod(tDepth,uv,0.).r); }
vec3 viewPos(vec2 uv,float z){ return vec3((uv*2.-1.)*vec2(uProjI[0][0],uProjI[1][1])*z,-z); }
`;
