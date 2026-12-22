// Every texture in the game is computed here (or in trees.js) when it starts. Nothing is loaded.
import * as THREE from '../../vendor/three.module.js';

const NOISE = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DArray;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
uint uh(uvec3 p){ p=p*uvec3(1597334677u,3812015801u,2798796415u); uint h=(p.x^p.y^p.z)*1597334677u; h^=h>>15; h*=2246822519u; return h^(h>>13); }
float h1(vec2 p,float s){ return float(uh(uvec3(ivec3(int(p.x)+4096,int(p.y)+4096,int(s)))))/4294967295.; }
vec2 h2(vec2 p,float s){ return vec2(h1(p,s),h1(p,s+57.)); }
float gn(vec2 p,vec2 per,float s){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); float r[4];
  for(int k=0;k<4;k++){ vec2 o=vec2(k&1,k>>1),c=mod(i+o,per); float a=h1(c,s)*6.2831853; r[k]=dot(vec2(cos(a),sin(a)),f-o); }
  return mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y)*1.41; }
float gn(vec2 p,float per,float s){ return gn(p,vec2(per),s); }
float fbm(vec2 uv,float per,int o,float s){ float a=.5,t=0.,n=0.; for(int i=0;i<o;i++){ t+=a*gn(uv*per,per,s+float(i)*13.); n+=a; a*=.5; per*=2.; } return t/n; }
// F1, F2, cell hash
vec3 vor(vec2 p,vec2 per,float s,float jit){ vec2 i=floor(p),f=p-i; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y),c=mod(i+o,per); vec2 q=o+.5+(h2(c,s)-.5)*jit-f; float d=dot(q,q); if(d<a){b=a;a=d;id=h1(c,s+9.);}else if(d<b)b=d; } return vec3(sqrt(a),sqrt(b),id); }
`;
const VERT = 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export class Baker {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  draw(material, target, layer = 0) { this.mesh.material = material; this.r.setRenderTarget(target, layer); this.r.render(this.scene, this.cam); }
  /** Bakes a set of tiling surfaces: albedo+height and normal+roughness arrays. `body` defines ground(). */
  surfaces(size, layers, body, bump) {
    const mk = () => { const rt = new THREE.WebGLArrayRenderTarget(size, size, layers, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.anisotropy = 8; rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; return rt; };
    const A = mk(), N = mk(), tmp = [0, 1].map(() => new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    const src = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: NOISE + 'uniform int uL,uPart; in vec2 vUv;' + body + 'void main(){ vec3 c; float h,r; ground(uL,vUv,c,h,r); gl_FragColor=uPart==0?vec4(clamp(c,0.,1.),h):vec4(r); }', uniforms: { uL: { value: 0 }, uPart: { value: 0 } }, depthTest: false, depthWrite: false });
    const out = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `precision highp float; uniform sampler2D tA,tB; uniform int uPart; in vec2 vUv; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(tA,p,0); if(uPart==0){ gl_FragColor=clamp(a,0.,1.); return; } int S=${size}; float x=texelFetch(tA,ivec2((p.x+1)%S,p.y),0).a,y=texelFetch(tA,ivec2(p.x,(p.y+1)%S),0).a; vec3 N=normalize(vec3(vec2(a.a-x,a.a-y)*${bump.toFixed(1)},1.)); gl_FragColor=vec4(N.xy*.5+.5,texelFetch(tB,p,0).r,clamp(a.a,0.,1.)); }`, uniforms: { tA: { value: tmp[0].texture }, tB: { value: tmp[1].texture }, uPart: { value: 0 } }, depthTest: false, depthWrite: false });
    for (let i = 0; i < layers; i++) {
      src.uniforms.uL.value = i;
      for (let k = 0; k < 2; k++) { src.uniforms.uPart.value = k; src.uniformsNeedUpdate = true; this.draw(src, tmp[k]); }
      out.uniforms.uPart.value = 0; out.uniformsNeedUpdate = true; this.draw(out, A, i); out.uniforms.uPart.value = 1; out.uniformsNeedUpdate = true; this.draw(out, N, i);
    }
    src.dispose(); out.dispose(); tmp.forEach((t) => t.dispose()); return [A.texture, N.texture];
  }
  flat(w, h, body, opt = {}) {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: opt.mip ?? true, minFilter: (opt.mip ?? true) ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, type: opt.type || THREE.UnsignedByteType, format: opt.format || THREE.RGBAFormat });
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: NOISE + 'in vec2 vUv;' + body, depthTest: false, depthWrite: false });
    this.draw(m, rt); m.dispose(); return rt.texture;
  }
}

// ---- ground: albedo multiplier + height, then normal + roughness --------------------------
const GROUND = /* glsl */`
void ground(int L,vec2 u,out vec3 c,out float h,out float r){
  if(L==0){ // turf: overlapping strokes
    float s=0.; vec2 w=u+vec2(fbm(u,6.,3,1.),fbm(u,6.,3,2.))*.03; 
    float a=gn(vec2(w.x*64.,w.y*18.),vec2(64.,18.),3.),b=gn(vec2(w.x*20.,w.y*72.),vec2(20.,72.),4.),d=gn(w*48.,48.,5.);
    s=max(a,b)*.55+d*.3+fbm(u,8.,4,6.)*.6; h=s*.5+.5; c=vec3(.80+s*.42)*mix(vec3(1.06,1.,.86),vec3(.93,1.02,1.),sat(fbm(u,5.,4,8.)+.5)); r=.92;
  } else if(L==1){ // packed earth with pebbles
    vec3 v=vor(u*26.,vec2(26.),11.,.9),v2=vor(u*11.,vec2(11.),12.,.8); float p=smoothstep(.42,.22,v.x)*step(.55,v.z),p2=smoothstep(.36,.2,v2.x)*step(.8,v2.z); float f=fbm(u,6.,6,13.);
    h=.4+f*.35+p*.22+p2*.4; c=mix(vec3(.27,.185,.11)*(1.+f*.7),vec3(.36,.32,.27)*(.75+v.z*.4),max(p,p2)*.8); r=mix(.95,.75,p);
  } else if(L==2){ // rock: bedding planes, a few long fractures, chipped faces
    vec2 w=u+vec2(fbm(u,3.,5,21.),fbm(u,3.,5,22.))*.11; float f=fbm(w,5.,7,25.),rg=1.-abs(gn(w*vec2(3.,7.),vec2(3.,7.),26.)),r2=1.-abs(gn(w*vec2(9.,15.),vec2(9.,15.),27.)); 
    float bed=sin((u.y*6.+fbm(u,2.,4,28.)*2.2)*6.2832)*.5+.5; vec3 v=vor(w*vec2(7.,10.),vec2(7.,10.),23.,1.); float fr=smoothstep(.93,.995,rg),f2=smoothstep(.94,1.,r2)*.5; float chip=v.z*.5+(v.y-v.x)*.18;
    h=.40+f*.50+chip*.26+bed*.09-f2*.05; c=vec3(.90+f*.55+(v.z-.5)*.10+bed*.05)*(1.-f2*.10)*(.92+.16*smoothstep(.0,.25,v.y-v.x))*mix(vec3(1.05,1.,.93),vec3(.95,1.,1.05),sat(f+.5)); r=.84;
  } else if(L==3){ // sand ripples
    float f=fbm(u,5.,4,31.),rp=sin((u.y*14.+f*1.5+sin(u.x*12.566)*.12)*6.2832)*.5+.5; float g=h1(floor(u*512.),32.);
    h=.4+rp*.22*(0.6+f)+f*.25; c=vec3(.93+rp*.05+f*.16+(g-.5)*.13); r=.9-.2*step(.985,g);
  } else if(L==4){ // snow
    float f=fbm(u,4.,5,41.),g=h1(floor(u*512.),42.); h=.5+f*.5; c=vec3(.93+f*.07)*mix(vec3(.93,.97,1.05),vec3(1.),sat(f+.6)); r=mix(.75,.25,step(.99,g));
  } else { // forest floor: leaves and twigs
    float f=fbm(u,6.,5,51.); h=.3+f*.3; c=vec3(.17,.115,.06)*(1.+f*.6); 
    for(int k=0;k<3;k++){ float n=17.+float(k)*7.; vec2 q=u*n; vec2 i=floor(q); vec2 o=h2(mod(i,n),52.+float(k)); float a=o.x*6.28,z=h1(mod(i,n),60.+float(k)); vec2 d=q-i-.5-(o-.5)*.4; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d; float l=length(d*vec2(1.,2.1)); float m=smoothstep(.36,.30,l)*step(.35,z); c=mix(c,mix(vec3(.30,.17,.06),vec3(.20,.19,.06),o.y)*(.6+z*.7),m); h=mix(h,.6+z*.2-abs(d.y)*.5,m); }
    r=.95;
  }
}`;
const BUILD = /* glsl */`
void ground(int L,vec2 u,out vec3 c,out float h,out float r){
  if(L==0){ // coursed stone blocks
    float rows=6.; float y=u.y*rows,ry=floor(y); float n=3.; float x=u.x*n+(mod(ry,2.)*.5)+(h1(vec2(ry,1.),71.)-.5)*.3; vec2 id=vec2(mod(floor(x),n),ry); vec2 f=vec2(fract(x),fract(y));
    vec2 wob=vec2(fbm(u,9.,4,72.),fbm(u,9.,4,73.))*.05; f+=wob; vec2 e=min(f,1.-f)*vec2(1./n,1./rows)*6.; float ed=smoothstep(.02,.16,min(e.x,e.y)); float f1=fbm(u,10.,5,74.),z=h1(id,75.);
    h=ed*.55+f1*.22+z*.12; c=vec3(.60,.565,.50)*(.80+z*.34+f1*.4)*mix(.45,1.,ed)*mix(vec3(1.05,1.,.92),vec3(.94,1.,1.04),h1(id,76.)); r=.88;
  } else if(L==1){ // weathered stone
    float f=fbm(u,5.,6,81.); vec3 v=vor(u*vec2(4.)+fbm(u,6.,3,82.)*.4,vec2(4.),83.,1.); float cr=smoothstep(0.,.05,v.y-v.x); float pit=smoothstep(.2,.32,vor(u*22.,vec2(22.),84.,1.).x); h=.4+f*.4+cr*.1+pit*.1; c=vec3(.62,.59,.53)*(.88+f*.5)*mix(.75,1.,cr)*mix(.82,1.,pit); r=.9;
  } else if(L==2||L==3){ // planks / beam grain
    float n=L==2?5.:1.; float x=u.x*n,id=floor(x),fx=fract(x); float z=h1(vec2(id,2.),91.); vec2 g=vec2(u.x*n,u.y+z*7.); float gr=gn(vec2(u.x*46.,u.y*4.)+vec2(0.,floor(z*4.)),vec2(46.,4.),92.)*.5+gn(vec2(u.x*110.,u.y*8.),vec2(110.,8.),93.)*.35+fbm(u,5.,3,94.)*.4; float ed=L==2?smoothstep(0.,.05,min(fx,1.-fx)):1.;
    float kn=smoothstep(.10,.04,length((vec2(fx,fract(u.y*1.+z))-vec2(.5,.5))*vec2(1./n*2.,1.)))*step(.5,z); h=ed*.5+gr*.25-kn*.15; c=vec3(.42,.275,.16)*(.85+z*.3+gr*.45)*mix(.3,1.,ed)*mix(1.,.55,kn); r=.8;
  } else if(L==4){ // lime plaster
    float f=fbm(u,4.,6,101.),t=fbm(u,16.,3,102.); vec3 v=vor(u*3.+f*.5,vec2(3.),103.,1.); float cr=smoothstep(0.,.018,v.y-v.x); h=.5+f*.25+t*.12-(1.-cr)*.1; c=vec3(.84,.79,.69)*(.93+f*.22+t*.06)*mix(.86,1.,cr); r=.93;
  } else if(L==5){ // shingles
    float rows=8.,y=u.y*rows,ry=floor(y),fy=fract(y); float n=8.,x=u.x*n+mod(ry,2.)*.5,fx=fract(x); vec2 id=vec2(mod(floor(x),n),ry); float z=h1(id,111.); float bott=.12+z*.1; float sh=smoothstep(0.,.06,min(fx,1.-fx))*smoothstep(0.,.05,fy-bott*pow(abs(fx-.5)*2.,2.)); float f=fbm(u,12.,4,112.);
    h=(1.-fy)*.55*sh+f*.12+z*.1; c=vec3(.62)*(.72+z*.5+f*.4)*mix(.35,1.,sh)*(.72+.28*(1.-fy)+.1); r=.85;
  } else if(L==6){ // thatch
    float g=gn(vec2(u.x*70.,u.y*5.),vec2(70.,5.),121.)*.5+gn(vec2(u.x*130.,u.y*9.),vec2(130.,9.),122.)*.4; float y=u.y*3.+gn(vec2(u.x*24.,0.),24.,123.)*.14,fy=fract(y); h=.4+g*.4+(1.-fy)*.35; c=vec3(.62,.50,.29)*(.82+g*.55)*(.62+.38*smoothstep(0.,.25,fy)); r=.95;
  } else if(L==7){ // woven cloth
    vec2 q=u*64.; float w=sin(q.x*3.14159)*sin(q.y*3.14159); float f=fbm(u,5.,4,131.); h=.5+w*.2; c=vec3(.93+w*.09+f*.12); r=.95;
  } else if(L==8){ // old bronze
    float f=fbm(u,5.,6,141.),p=smoothstep(.0,.35,f); h=.5+f*.2; c=mix(vec3(.55,.36,.16),vec3(.20,.42,.35),p*.7)*(.9+f*.3); r=mix(.35,.8,p);
  } else if(L==9){ // paving
    vec3 v=vor(u*5.,vec2(5.),151.,.75); float ed=smoothstep(.03,.14,v.y-v.x),f=fbm(u,9.,5,152.); h=ed*.6+f*.2+v.z*.08; c=vec3(.56,.53,.47)*(.8+v.z*.36+f*.3)*mix(vec3(.38,.36,.27),vec3(1.),ed); r=.86;
  } else if(L==10){ // adobe
    float f=fbm(u,4.,6,161.),s=gn(vec2(u.x*60.,u.y*8.),vec2(60.,8.),162.); h=.5+f*.3+s*.06; c=vec3(.74,.52,.34)*(.9+f*.3+s*.05); r=.95;
  } else { // carved stone with a star motif
    vec2 q=fract(u*2.)-.5; float a=atan(q.y,q.x),l=length(q),st=.27+.10*cos(a*8.); float ring=smoothstep(.012,.0,abs(l-.42)-.012)+smoothstep(.012,.0,abs(l-st)-.012); float f=fbm(u,6.,6,171.); h=.6+f*.25-ring*.3; c=vec3(.66,.63,.56)*(.9+f*.35)*mix(1.,.55,sat(ring)); r=.85;
  }
}`;
export function makeTextures(renderer) {
  const bk = new Baker(renderer);
  const T = { baker: bk };
  [T.groundA, T.groundN] = bk.surfaces(1024, 6, GROUND, 14);
  [T.buildA, T.buildN] = bk.surfaces(1024, 12, BUILD, 16);
  // R: soft fbm, G: worley, B: finer fbm, A: large fbm
  T.noise = bk.flat(512, 512, `void main(){ vec3 v=vor(vUv*8.,vec2(8.),5.,1.); gl_FragColor=vec4(sat(fbm(vUv,4.,5,1.)*.75+.5),sat(v.x),sat(fbm(vUv,9.,4,2.)*.75+.5),sat(fbm(vUv,3.,6,3.)*.8+.5)); }`);
  // cloud shape: R perlin-worley, G high-frequency worley
  const n3 = 96, rt3 = new THREE.WebGL3DRenderTarget(n3, n3, n3, { depthBuffer: false, format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  for (const k of ['wrapS', 'wrapT', 'wrapR']) rt3.texture[k] = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, depthTest: false, depthWrite: false, uniforms: { uZ: { value: 0 } }, fragmentShader: NOISE + `in vec2 vUv; uniform float uZ;
    vec3 h3(vec3 p){ uint a=uh(uvec3(ivec3(p))+7u); return vec3(a&1023u,(a>>10)&1023u,(a>>20)&1023u)/1023.; }
    float w3(vec3 p,float per){ vec3 i=floor(p),f=p-i; float d=9.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 o=vec3(x,y,z); vec3 q=o+h3(mod(i+o,per))-f; d=min(d,dot(q,q)); } return 1.-sqrt(d); }
    float g3(vec3 p,float per){ vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); float r=0.; for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,k>>2); vec3 g=h3(mod(i+o,per)+per*3.)*2.-1.; vec3 w=mix(1.-u,u,o); r+=w.x*w.y*w.z*dot(normalize(g+1e-4),f-o); } return r; }
    void main(){ vec3 p=vec3(vUv,uZ); float pf=0.,a=.5; for(int i=0;i<4;i++){ float per=4.*pow(2.,float(i)); pf+=a*g3(p*per,per); a*=.5; } pf=sat(pf*.95+.5);
      float w=w3(p*4.,4.)*.625+w3(p*8.,8.)*.25+w3(p*16.,16.)*.125; float hf=w3(p*8.,8.)*.6+w3(p*16.,16.)*.27+w3(p*32.,32.)*.13;
      gl_FragColor=vec4(sat((pf-(1.-w)*.62)/(1.-(1.-w)*.62)*.75+w*.32),sat(hf),0.,1.); }` });
  for (let i = 0; i < n3; i++) { m.uniforms.uZ.value = (i + 0.5) / n3; m.uniformsNeedUpdate = true; bk.draw(m, rt3, i); }
  m.dispose(); T.cloud3 = rt3.texture;
  renderer.setRenderTarget(null);
  return T;
}
export { VERT as FS_VERT, NOISE as NOISE_GLSL };
