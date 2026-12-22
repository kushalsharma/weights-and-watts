// Atmosphere, sun, moon, volumetric clouds, stars and the constellations the player brings back.
import * as THREE from '../../vendor/three.module.js';
import { U, COMMON } from './glsl.js';
import { FS_VERT } from './textures.js';
import { clamp, lerp, sat, smooth, damp, RNG, hashI } from '../core/rand.js';

const RE = 6360e3, RA = 6420e3, BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = 4e-6, BO = [0.65e-6, 1.881e-6, 0.085e-6], HR = 8000, HM = 1200;

/** Transmittance from the ground towards a direction with elevation sine mu. */
function transmit(mu, out) {
  if (mu < -0.12) { out[0] = out[1] = out[2] = 0; return out; }
  const r0 = RE + 300, b = r0 * mu, d = b * b - r0 * r0 + RA * RA, L = -b + Math.sqrt(d); let or = 0, om = 0, oo = 0; const n = 24;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * L, h = Math.max(0, Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * mu) - RE), ds = L / n; or += Math.exp(-h / HR) * ds; om += Math.exp(-h / HM) * ds; oo += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds; }
  const shade = smooth(-0.075, 0.01, mu);
  for (let k = 0; k < 3; k++) out[k] = Math.exp(-(BR[k] * or + BM * 1.1 * om + BO[k] * oo)) * shade;
  return out;
}

const ATMOS = /* glsl */`
uniform vec3 uSunA,uMoonA; uniform float uMoonI,uHazeSky,uGrey; uniform vec3 uGreyCol;
const float RE=6360e3,RA=6420e3; const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6),BO=vec3(.65e-6,1.881e-6,.085e-6);
vec3 dens(float h){ return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.)); }
vec3 scatter(vec3 d,vec3 s,float I){
  vec3 o=vec3(0.,RE+300.,0.); d.y=max(d.y,-.02); d=normalize(d); float b=dot(o,d),L=-b+sqrt(max(0.,b*b-dot(o,o)+RA*RA)); 
  float g0=b*b-dot(o,o)+RE*RE; if(g0>0.&&b<0.){ L=min(L,-b-sqrt(g0)+2000.); }
  float mu=dot(d,s),pr=3./(16.*PI)*(1.+mu*mu),g=.78,pm=3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)); float bm=4e-6*uHazeSky;
  vec3 od=vec3(0.),R=vec3(0.),M=vec3(0.),MS=vec3(0.); const int N=20; float pt=0.;
  for(int i=0;i<N;i++){ float f=(float(i)+1.)/float(N); float t1=L*f*f,t=(pt+t1)*.5,ds=t1-pt; pt=t1; vec3 p=o+d*t; float r=length(p),h=max(0.,r-RE); vec3 dn=dens(h)*ds; od+=dn;
    float ms=dot(p,s)/r; float b2=r*ms,L2=-b2+sqrt(max(0.,b2*b2-r*r+RA*RA)); vec3 o2=vec3(0.); for(int j=0;j<6;j++){ float u=(float(j)+.5)/6.*L2; o2+=dens(max(0.,sqrt(r*r+u*u+2.*b2*u)-RE))*L2/6.; }
    float sh=smoothstep(-.02,.03,ms+sqrt(max(0.,2.*h/RE)));
    vec3 T=exp(-(BR*(od.x+o2.x)+bm*1.1*(od.y+o2.y)+BO*(od.z+o2.z))); R+=dn.x*T*sh; M+=dn.y*T*sh; MS+=(dn.x*BR+dn.y*bm)*exp(-(BR*od.x+bm*od.y+BO*(od.z+o2.z*.7)))*exp(-BR*o2.x*.35)*smoothstep(-.16,.12,ms); }
  return I*(R*BR*pr+M*bm*pm+MS*.030);
}
vec3 skyRad(vec3 d){
  vec3 c=scatter(d,uSunA,22.)+scatter(d,uMoonA,uMoonI)+vec3(.0052,.0088,.0185)*(1.-.5*d.y)*smoothstep(.05,-.18,uSunA.y);
  float l=lum(c); return mix(c,uGreyCol*(.75+.35*sat(d.y)),uGrey);
}`;

const CLOUD = /* glsl */`
uniform sampler3D tCloud3; uniform float uCover,uCloudDens,uStormy; 
float covAt(vec2 p){ vec2 u=(p+uOriginW+uCloudOff)/16384.; float a=texture(tNoise,u).a*.62+texture(tNoise,u*3.).r*.38; return a; }
float cloudD(vec3 p,float hf,bool detail){
  float a=covAt(p.xz); float c=smoothstep(1.-uCover-.02,1.-uCover+.30,a); if(c<=0.) return 0.;
  float prof=smoothstep(0.,.10,hf)*smoothstep(1.,.25+.35*c,hf); vec3 q=vec3(p.xz+mod(uOriginW+uCloudOff,2048.),p.y*1.).xzy;
  float b=texture(tCloud3,q/2048.).r; float d=sat((b*prof-(1.-c)*.62)/(1.-(1.-c)*.62)-.18)*1.3;
  if(detail&&d>0.){ float e=texture(tCloud3,q/512.).g; d=sat(d-(1.-e)*.30*(1.-d*.6)); }
  return d*uCloudDens*(1.+hf);
}`;

export class Sky {
  constructor(renderer, tex) {
    this.r = renderer; this.bk = tex.baker;
    const hf = THREE.HalfFloatType;
    this.lut = new THREE.WebGLRenderTarget(256, 160, { type: hf, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.CS = 1280;
    this.cloudRT = new THREE.WebGLRenderTarget(this.CS, this.CS, { type: hf, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.shRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    U.tSkyLUT.value = this.lut.texture; U.tNoise.value = tex.noise; U.tCloudSh.value = this.shRT.texture;
    this.u = {
      uSunA: { value: new THREE.Vector3(0, 1, 0) }, uMoonA: { value: new THREE.Vector3(0, -1, 0) }, uMoonI: { value: 0.12 }, uHazeSky: { value: 1 }, uGrey: { value: 0 }, uGreyCol: { value: new THREE.Vector3() },
      uCover: { value: 0.45 }, uCloudDens: { value: 1 }, uStormy: { value: 0 }, tCloud3: { value: tex.cloud3 }, tCloud: { value: this.cloudRT.texture }, uSunTop: { value: new THREE.Vector3() }, uFrame: { value: 0 }, uFlash: { value: 0 },
      uInv: { value: new THREE.Matrix4() }, uRainbow: { value: 0 }, uAurora: { value: 0 }, uStarK: { value: 0 }, uSunDisk: { value: new THREE.Vector3() }, uFresh: { value: 1 },
    };
    const uni = { ...U, ...this.u };
    const mk = (body, o = {}) => new THREE.ShaderMaterial({ uniforms: uni, vertexShader: FS_VERT, fragmentShader: COMMON + 'in vec2 vUv;' + body, depthTest: false, depthWrite: false, ...o });
    this.mLut = mk(ATMOS + `void main(){ float a=(vUv.x-.5)*2.*PI,v=vUv.y*2.-1.; float e=sign(v)*v*v*PI*.5; gl_FragColor=vec4(skyRad(vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a))),1.); }`);
    this.mSh = mk(CLOUD + `void main(){ vec2 p=vUv*16384.-uOriginW-uCloudOff; float d=0.; for(int i=0;i<5;i++){ float hf=.1+float(i)*.16; d+=cloudD(vec3(p.x,900.+hf*1100.,p.y),hf,false); } gl_FragColor=vec4(exp(-d*1.5)); }`);
    // Clouds are marched into a hemi-octahedral map a few tiles at a time and blended in place.
    this.mCloud = mk(CLOUD + /* glsl */`
      uniform vec3 uSunTop; uniform float uFrame,uFresh; const float RC=700e3,H0=900.,H1=2100.;
      float hit(float y,float h){ float b=RC*y; return -b+sqrt(b*b+2.*RC*h+h*h); }
      float hg(float m,float g){ return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*m,1.5)); }
      void main(){
        vec2 q=vUv*2.-1.; vec2 e=vec2(q.x+q.y,q.x-q.y)*.5; vec3 d=normalize(vec3(e.x,1.-abs(e.x)-abs(e.y),e.y)); if(d.y<.004){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        float cy=min(uCam.y,600.); float t0=hit(d.y,H0-cy),t1=min(hit(d.y,H1-cy),t0+9000.); const int N=44; float ds=(t1-t0)/float(N);
        float jit=fract(ign(gl_FragCoord.xy)+uFrame*.61803); float T=1.; vec3 L=vec3(0.); float mu=dot(d,uSunDir); float ph=mix(hg(mu,.72),hg(mu,-.15),.42)+.02; float avgT=0.,wT=0.;
        vec3 ambT=uAmbUp*.42,ambB=uAmbUp*.17+uAmbDn*.12;
        for(int i=0;i<N;i++){ float t=t0+(float(i)+jit)*ds; vec3 p=d*t; float h=cy+p.y+dot(p.xz,p.xz)/(2.*RC); float hf=sat((h-H0)/(H1-H0)); vec3 wp=vec3(uCam.x+p.x,h,uCam.z+p.z); float dn=cloudD(wp,hf,true);
          if(dn>.004){ float od=0.,st=55.; for(int j=1;j<=5;j++){ vec3 lp=wp+uSunDir*st*float(j)*(.6+.25*float(j)); float lh=sat((lp.y-H0)/(H1-H0)); od+=cloudD(lp,lh,j<2)*st*(.6+.4*float(j)); }
            float a=dn*.020; float lt=max(exp(-od*.020),exp(-od*.0052)*.36)*(1.-exp(-dn*9.)*.45); vec3 S=uSunTop*lt*ph*9.+mix(ambB,ambT,hf)+uAmbUp*.0;
            float tr=exp(-a*ds); L+=T*S*(1.-tr); avgT+=t*T*(1.-tr); wT+=T*(1.-tr); T*=tr; if(T<.01) break; } }
        float dist=wT>0.?avgT/wT:0.; float hz=exp(-dist*(4.2e-5+uFog.x*.09)); vec3 hc=skyLUT(vec3(d.x,max(d.y*.8,.03),d.z)); L=L*hz+hc*(1.-T)*(1.-hz); 
        gl_FragColor=vec4(L,T);
      }`, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor, transparent: true });
    this.mCloud.blendAlpha = 1;
    // Visible dome: a full-screen triangle at the far plane.
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: uni, depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth,
      vertexShader: `uniform mat4 uInv; varying vec3 vD; void main(){ vec4 a=uInv*vec4(position.xy,1.,1.); vD=a.xyz/a.w; gl_Position=vec4(position.xy,1.,1.); }`,
      fragmentShader: COMMON + SKYSAMPLE + /* glsl */`varying vec3 vD; uniform vec3 uSunA,uMoonA,uSunDisk; uniform float uStarK,uRainbow,uAurora,uFlash;
        void main(){ vec3 d=normalize(vD); vec3 c=skyLUT(d); vec4 cl=cloudMap(d); float up=smoothstep(-.02,.03,d.y);
          float m=dot(d,uSunA); float disk=smoothstep(.99985,.99991,m); c+=uSunDisk*(disk*60.+pow(sat(m),1800.)*3.5+pow(sat(m),220.)*.35)*up;
          // moon with maria and phase
          float mm=dot(d,uMoonA); if(mm>.9995){ vec3 r=normalize(cross(vec3(0,1,0),uMoonA)),u2=cross(uMoonA,r); vec2 p=vec2(dot(d,r),dot(d,u2))/.0225; float l=length(p); if(l<1.){ vec3 n=vec3(p,sqrt(1.-l*l)); vec3 ld=normalize(vec3(.55,.18,.8)); float t=texture(tNoise,p*.16+.3).r*.6+texture(tNoise,p*.4+.1).g*.5; c=mix(c,vec3(.95,.93,.86)*(.25+t)*sat(dot(n,ld)*1.4+.05)*(.25+1.1*uStarK)+c*.3,smoothstep(1.,.96,l)*up); } }
          c+=vec3(.5,.62,.9)*pow(sat(mm),260.)*.05*uStarK*up;
          // milky way
          if(uStarK>.01){ vec3 ax=normalize(vec3(.35,.45,.82)); float b=1.-abs(dot(d,ax)); vec2 mu=vec2(atan(d.z,d.x)*1.2,d.y*2.); float n=texture(tNoise,mu*.21).r*texture(tNoise,mu*.6+.4).b*2.; c+=vec3(.34,.38,.56)*pow(b,7.)*n*.032*uStarK*up; }
          if(uAurora>.01&&d.y>.03){ vec3 a=vec3(0.); for(int i=0;i<18;i++){ float h=1.+float(i)*.055; vec2 p=d.xz/(d.y+.12)*h; float n=texture(tNoise,p*.05+vec2(uTime*.0011,0.)).r; float n2=texture(tNoise,p*vec2(.24,.09)+vec2(uTime*.004,n)).b; float band=smoothstep(.07,.0,abs(n-.5+.04*sin(uTime*.05)))*n2; a+=mix(vec3(.1,.95,.45),vec3(.45,.2,.95),float(i)/17.)*band*exp(-float(i)*.12); } c+=a*.055*uAurora*smoothstep(.03,.25,d.y); }
          if(uRainbow>.01){ float an=acos(clamp(dot(d,-uSunA),-1.,1.))*57.2958; float x=(an-40.2)/2.6; if(x>-.2&&x<1.2){ vec3 rb=sat(vec3(1.-abs(x-.95)*2.6,1.-abs(x-.5)*2.6,1.-abs(x-.12)*2.8)); c+=rb*rb*.16*uRainbow*smoothstep(0.,.1,d.y)*lum(uSunCol)*.25; } }
          c=mix(c,c*cl.a+cl.rgb*(1.+uFlash*2.),up)+uFlash*vec3(.30,.36,.52)*(1.-cl.a*.7);
          vec3 vv=normalize(vec3(d.x,max(d.y,0.)*.6+.035,d.z)); float fk=sat(uFog.x*420.-.12)*.75; c=mix(c,uFogCol,fk*exp(-max(d.y,0.)*3.)*1.2>1.?1.:fk*exp(-max(d.y,0.)*3.)*1.2);
          gl_FragColor=vec4(c,1.); }`,
    });
    const g = this.bk.mesh.geometry; this.dome = new THREE.Mesh(g, this.domeMat); this.dome.frustumCulled = false; this.dome.renderOrder = 50;
    this.tile = 0; this.frame = 0; this.sunT = [0, 0, 0]; this.warm = 12; this.expo = 1;
    this.buildStars();
  }

  buildStars() {
    // Before the beacons are lit only a thin scatter of nameless stars remains.
    this.stars = new THREE.Group(); this.stars.renderOrder = 51;
    const rng = new RNG(4242), n = 420, pos = [], dat = [];
    for (let i = 0; i < n; i++) { const y = rng.range(-0.3, 1), a = rng.range(0, 6.283), r = Math.sqrt(1 - y * y); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); dat.push(0.16 + rng.next() ** 4 * 0.5, rng.range(0, 6.28), rng.next()); }
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...this.u, uPx: { value: 1 } }, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      vertexShader: COMMON + SKYSAMPLE + `attribute vec3 aD; attribute vec2 aQ; uniform float uStarK,uPx; varying vec2 vQ; varying vec3 vC; void main(){ vec3 d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*d*1000.,1.); float tw=.75+.25*sin(uTime*(1.5+aD.z*2.)+aD.y); float s=(2.4+aD.x*5.2)*uPx; p.xy+=aQ*s*p.w*vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.)*.00185; p.z=p.w*.999999; gl_Position=p; vQ=aQ; float cl=cloudMap(d).a; vC=mix(vec3(.72,.82,1.),vec3(1.,.86,.66),aD.z)*aD.x*tw*uStarK*cl*cl*smoothstep(.0,.12,d.y); }`,
      fragmentShader: COMMON + `varying vec2 vQ; varying vec3 vC; void main(){ float l=length(vQ); float g=exp(-l*l*9.)*1.6+max(0.,1.-abs(vQ.x)*14.)*max(0.,1.-abs(vQ.y)*1.1)*.35+max(0.,1.-abs(vQ.y)*14.)*max(0.,1.-abs(vQ.x)*1.1)*.35; gl_FragColor=vec4(vC*g*1.3,1.); }`,
    });
    this.starMesh = new THREE.Mesh(starGeo(pos, dat), this.starMat); this.starMesh.frustumCulled = false; this.starMesh.renderOrder = 51; this.stars.add(this.starMesh);
    this.conMesh = new THREE.Mesh(starGeo([], []), this.starMat); this.conMesh.frustumCulled = false; this.conMesh.renderOrder = 52; this.stars.add(this.conMesh);
    this.lineMat = new THREE.ShaderMaterial({ uniforms: { ...U, ...this.u }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: COMMON + SKYSAMPLE + `attribute float aB; uniform float uStarK; varying float vA; void main(){ vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*1000.,1.); p.z=p.w*.999999; gl_Position=p; vA=uStarK*cloudMap(position).a*smoothstep(0.,.12,position.y)*aB; }`, fragmentShader: COMMON + `varying float vA; void main(){ gl_FragColor=vec4(vec3(.42,.6,1.)*.11*vA,1.); }` });
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), this.lineMat); this.lines.frustumCulled = false; this.lines.renderOrder = 51; this.stars.add(this.lines);
    this.cons = [];
  }
  /** Rebuilds the relit constellations. fresh = index of one that should flare as it appears. */
  setConstellations(list, fresh = -1) {
    const pos = [], dat = [], ln = [], lb = [];
    list.forEach((c, ci) => { const f = ci === fresh ? 2.2 : 1; c.stars.forEach((s) => { pos.push(...s.d); dat.push((0.75 + s.m * 0.6) * f, s.m * 9, s.m); }); for (const [a, b] of c.links) { ln.push(...c.stars[a].d, ...c.stars[b].d); lb.push(f, f); } });
    // each constellation also restores a dusting of faint stars around it
    list.forEach((c) => { const r = new RNG(c.seed + 9); for (let i = 0; i < 70; i++) { const b = c.stars[r.int(0, c.stars.length - 1)].d, v = new THREE.Vector3(b[0] + r.range(-0.3, 0.3), b[1] + r.range(-0.3, 0.3), b[2] + r.range(-0.3, 0.3)).normalize(); pos.push(v.x, v.y, v.z); dat.push(0.14 + r.next() ** 3 * 0.4, r.range(0, 6), r.next()); } });
    this.conMesh.geometry.dispose(); this.conMesh.geometry = starGeo(pos, dat);
    this.lines.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ln, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(lb, 1)); this.lines.geometry = g; this.lines.visible = ln.length > 0; this.conMesh.visible = pos.length > 0;
  }

  /** hour: 0..24; w: blended weather parameters. */
  update(hour, w, dt, camera, wind) {
    const a = (hour - 6) / 24 * Math.PI * 2, tilt = 0.55, ua = this.u;
    const s = ua.uSunA.value.set(Math.cos(a), Math.sin(a) * Math.cos(tilt), Math.sin(a) * Math.sin(tilt) * 0.9 + 0.12).normalize();
    const m = ua.uMoonA.value.set(-Math.cos(a) * 0.9 + 0.1, -Math.sin(a) * 0.8 + 0.06, Math.sin(a) * 0.45 + 0.2).normalize();
    const T = transmit(s.y, this.sunT), sunUp = smooth(-0.05, 0.02, s.y), moonUp = smooth(-0.02, 0.18, m.y) * smooth(-0.02, -0.13, s.y);
    const night = smooth(0.0, -0.2, s.y); U.uNight.value = night; ua.uStarK.value = smooth(-0.06, -0.2, s.y);
    const useSun = sunUp > 0.001; U.uSunDir.value.copy(useSun ? s : m); if (U.uSunDir.value.y < 0.03) { U.uSunDir.value.y = 0.03; U.uSunDir.value.normalize(); }
    const cov = w.cover, grey = sat((cov - 0.62) / 0.3), direct = (1 - grey * 0.93) * (1 - w.fog * 0.75);
    const sc = U.uSunCol.value;
    if (useSun) sc.set(T[0], T[1], T[2]).multiplyScalar(5.0 * direct * sunUp); else sc.set(0.36, 0.50, 0.82).multiplyScalar(0.52 * moonUp * direct);
    ua.uSunTop.value.copy(sc).multiplyScalar(1 / Math.max(0.12, direct) * (1 - grey * 0.72)); ua.uSunDisk.value.set(T[0], T[1], T[2]).multiplyScalar(sunUp);
    // Ambient light follows the sun's height; overcast turns it flat and grey.
    const day = smooth(-0.16, 0.3, s.y), dusk = Math.exp(-((s.y - 0.02) ** 2) / 0.018);
    const up = U.uAmbUp.value, dn = U.uAmbDn.value;
    up.set(lerp(0.026, 0.54, day) + dusk * 0.17, lerp(0.045, 0.74, day) + dusk * 0.12, lerp(0.100, 1.02, day) + dusk * 0.20); dn.set(lerp(0.016, 0.27, day) + dusk * 0.09, lerp(0.022, 0.27, day) + dusk * 0.06, lerp(0.040, 0.25, day) + dusk * 0.06);
    const gl = lerp(0.03, 0.92, day) + dusk * 0.06, gk = grey * 0.85; up.lerp(tmp.set(gl * 0.94, gl, gl * 1.07), gk); dn.lerp(tmp.set(gl * 0.42, gl * 0.44, gl * 0.45), gk); const dk = 1 - grey * 0.32 * w.storm; up.multiplyScalar(dk); dn.multiplyScalar(dk);
    const fl = ua.uFlash.value;
    ua.uGrey.value = grey * 0.82; ua.uGreyCol.value.set(up.x, up.y, up.z).multiplyScalar(0.46);
    U.uFogCol.value.set(up.x * 0.5, up.y * 0.5, up.z * 0.5).addScaledVector(sc, 0.035);
    ua.uCover.value = cov; ua.uCloudDens.value = 0.85 + grey * 0.9; ua.uHazeSky.value = 1 + w.haze * 3; ua.uMoonI.value = 0.16 * moonUp;
    ua.uAurora.value = damp(ua.uAurora.value, night * w.aurora * (1 - grey), 0.3, dt); ua.uRainbow.value = damp(ua.uRainbow.value, w.rainbow * sunUp * smooth(0.75, 0.4, s.y), 0.25, dt);
    ua.uFlash.value = damp(fl, 0, 7, dt);
    const off = U.uCloudOff.value; const v = 7 + wind * 16; off.x = (off.x + U.uWind.value.x * v * dt * -1 + 16384) % 16384; off.y = (off.y + U.uWind.value.y * v * dt * -1 + 16384) % 16384;
    this.sunElev = s.y; this.day = day;
    // eye adaptation
    const target = lerp(3.5, 0.86, smooth(-0.22, 0.12, s.y)) * (1 + grey * 0.22); this.expo = dt > 1 ? target : damp(this.expo, target, 1.2, dt);
    // GPU maps
    const r = this.r, bk = this.bk;
    bk.draw(this.mLut, this.lut); if (this.frame % 6 === 0) bk.draw(this.mSh, this.shRT);
    const K = 4, S = this.CS / K, rt = this.cloudRT; let n = 1; if (this.warm > 0) { this.warm--; n = 16; }
    const cyc = this.warm > 0 ? 12 - this.warm : 99; this.mCloud.blendAlpha = cyc < 12 ? Math.max(0.16, 1 / (cyc + 1)) : 0.16;
    for (let i = 0; i < n; i++) { const t = TILES[this.tile++ % 16]; rt.viewport.set(0, 0, this.CS, this.CS); rt.scissor.set((t % K) * S, Math.floor(t / K) * S, S, S); rt.scissorTest = true; ua.uFrame.value = Math.floor(this.tile / 16) % 256; bk.draw(this.mCloud, rt); }
    this.frame++; if (fl > 0.001) { up.addScalar(fl * 1.6); dn.addScalar(fl * 0.7); } // after the cloud map, which refreshes in tiles and must not keep the flash
    this.r.setRenderTarget(null);
    camera.updateMatrixWorld(); // the dome needs a rotation-only inverse
    tmpM.copy(camera.matrixWorld).setPosition(0, 0, 0); ua.uInv.value.copy(tmpM).multiply(camera.projectionMatrixInverse);
  }
  refresh() { this.warm = 12; }
  flash(k) { this.u.uFlash.value = k; }
}
const TILES = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12];
const tmp = new THREE.Vector3(), tmpM = new THREE.Matrix4();
function starGeo(pos, dat) {
  const n = pos.length / 3, P = new Float32Array(n * 12), D = new Float32Array(n * 12), Q = new Float32Array(n * 8), I = new Uint32Array(n * 6), q = [-1, -1, 1, -1, 1, 1, -1, 1];
  for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) { for (let c = 0; c < 3; c++) { P[i * 12 + k * 3 + c] = pos[i * 3 + c]; D[i * 12 + k * 3 + c] = dat[i * 3 + c]; } Q[i * 8 + k * 2] = q[k * 2]; Q[i * 8 + k * 2 + 1] = q[k * 2 + 1]; } I.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aD', new THREE.BufferAttribute(D, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(Q, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
export const SKYSAMPLE = /* glsl */`
uniform sampler2D tCloud;
vec4 cloudMap(vec3 d){ d.y=max(d.y,.002); d/=abs(d.x)+abs(d.y)+abs(d.z); vec2 u=vec2(d.x+d.z,d.x-d.z)*.5+.5; const float e=.55/1280.; return (textureLod(tCloud,u,0.)*2.+textureLod(tCloud,u+vec2(e,e),0.)+textureLod(tCloud,u+vec2(-e,e),0.)+textureLod(tCloud,u+vec2(e,-e),0.)+textureLod(tCloud,u-vec2(e,e),0.))/6.; }
`;
/** A constellation: a small wandering graph of stars placed on its own patch of sky. */
export function makeConstellation(i, seed) {
  const r = new RNG(hashI(i, 77, seed)), ga = i * 2.39996 + r.range(-0.2, 0.2), y = 0.28 + 0.62 * ((i * 0.618034 + 0.35) % 1), c = new THREE.Vector3(Math.cos(ga) * Math.sqrt(1 - y * y), y, Math.sin(ga) * Math.sqrt(1 - y * y));
  const right = new THREE.Vector3(0, 1, 0).cross(c).normalize(), up = c.clone().cross(right), n = r.int(5, 8), pts = [[0, 0]]; let a = r.range(0, 6.28);
  const links = [];
  for (let k = 1; k < n; k++) { const from = r.chance(0.72) ? k - 1 : r.int(0, k - 1); a += r.range(-1.1, 1.1); const l = r.range(0.07, 0.13); pts.push([pts[from][0] + Math.cos(a) * l, pts[from][1] + Math.sin(a) * l]); links.push([from, k]); }
  if (r.chance(0.5) && n > 5) links.push([n - 1, r.int(0, 2)]);
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  return { seed: r.int(1, 1e9), links, flat: pts.map((p) => [p[0] - mx, p[1] - my]), dir: [c.x, c.y, c.z], stars: pts.map((p) => ({ d: c.clone().addScaledVector(right, p[0] - mx).addScaledVector(up, p[1] - my).normalize().toArray(), m: r.next() })) };
}
