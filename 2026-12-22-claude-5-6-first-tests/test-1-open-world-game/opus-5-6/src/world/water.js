// Sea, rivers and lakes. Drawn after the solids so it can refract, absorb and reflect the scene.
import * as THREE from '../../vendor/three.module.js';
import { U, COMMON, LIGHT } from '../render/glsl.js';
import { SCENEREAD } from '../render/pipeline.js';
import { SKYSAMPLE } from '../render/sky.js';
import { LAKE_CELL } from './gen.js';

export class Water {
  constructor(pipe, sky, tex, gen) {
    this.gen = gen; this.scene = pipe.fx; this.lakes = new Map();
    const nrm = tex.baker.flat(512, 512, `void main(){ const float e=1./512.; float r[3]; for(int k=0;k<3;k++){ vec2 u=vUv+vec2(k==1?e:0.,k==2?e:0.); float h=0.,a=1.; for(int o=0;o<5;o++){ float p=4.*pow(2.,float(o)); h+=a*(1.-abs(gn(u*p,p,200.+float(o))))*.6+a*gn(u*p,p,220.+float(o))*.5; a*=.5; } r[k]=h; } vec3 n=normalize(vec3((r[0]-r[1])*9.,(r[0]-r[2])*9.,1.)); gl_FragColor=vec4(n.xy*.5+.5,r[0]*.4,1.); }`);
    const make = (sea) => new THREE.ShaderMaterial({
      uniforms: { ...U, ...pipe.u, tCloud: sky.u.tCloud, tWN: { value: nrm }, uSea: { value: sea } }, transparent: true, depthWrite: true, depthTest: true, blending: THREE.NoBlending, side: THREE.DoubleSide,
      vertexShader: COMMON + /* glsl */`varying vec3 vP; varying float vZ; uniform float uSea; void main(){ vec4 w=modelMatrix*vec4(position,1.); float d=distance(w.xz,uCam.xz); vec2 p=w.xz+uOriginW; float k=smoothstep(500.,60.,d)*uSea; w.y+=(sin(p.x*.21+uTime*1.1)*.05+sin(p.y*.17-uTime*.9+p.x*.08)*.06+sin((p.x+p.y)*.43+uTime*1.7)*.025)*k*(.7+uWind.z); vP=w.xyz; vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v; }`,
      fragmentShader: COMMON + SCENEREAD + SKYSAMPLE + LIGHT + /* glsl */`
        varying vec3 vP; varying float vZ; uniform sampler2D tWN; uniform float uSea,uFoamK;
        vec3 worldAt(vec2 uv,float z){ return (uCamM*vec4(viewPos(uv,z),1.)).xyz; }
        vec3 wn(vec2 p,float d){ float t=uTime; vec2 q=p+uOriginW; vec2 w=uWind.xy; float s=.55+uWind.z*.7;
          vec2 a=texture(tWN,q/23.+w*t*.021).xy*2.-1.,b=texture(tWN,q.yx/11.3-w.yx*t*.032).yx*2.-1.,c=texture(tWN,q/64.+vec2(-w.y,w.x)*t*.010).xy*2.-1.,e=texture(tWN,q/4.1+w*t*.075).xy*2.-1.;
          vec2 n=(c*.55+a*.5*smoothstep(900.,60.,d)+b*.34*smoothstep(260.,20.,d)+e*.22*smoothstep(60.,6.,d))*s;
          if(uWet>.05&&d<70.){ for(int i=0;i<2;i++){ vec2 g=q*(1.6+float(i)*.9),id=floor(g); vec2 r=hash22(id+float(i)*7.); float ph=fract(t*(.9+r.x*.5)+r.y); vec2 o=fract(g)-.5-(r-.5)*.5; float l=length(o); float rg=sin((l-ph*.45)*48.)*smoothstep(.10,.0,abs(l-ph*.45))*(1.-ph); n+=normalize(o+1e-4)*rg*.9*uWet*smoothstep(70.,20.,d); } }
          return normalize(vec3(n.x*.32,1.,n.y*.32)); }
        void main(){ vec2 uv=gl_FragCoord.xy/uRes; float sz=linZ(uv); if(sz<vZ-.02) discard;
          vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=wn(vP.xz,d); float g0=max(dot(N,V),.02); N=normalize(mix(vec3(0,1,0),N,mix(1.,.35,smoothstep(200.,2500.,d))));
          vec3 S0=worldAt(uv,sz); float dep0=vP.y-S0.y;
          vec2 off=N.xz*vec2(.055,.055)*sat(dep0*.7)*min(1.,9./max(vZ,1.)+.12); vec2 ruv=clamp(uv+off,vec2(.001),vec2(.999)); float rz=linZ(ruv); if(rz<vZ+.05){ ruv=uv; rz=sz; }
          vec3 S=worldAt(ruv,rz); vec3 col=texture(tScene,ruv).rgb; float thick=length(S-vP),dep=max(vP.y-S.y,0.); if(rz>9000.){ thick=80.; dep=40.; }
          float sh=shadowAt(vP,vec3(0,1,0))*cloudShadow(vP);
          vec3 ext=vec3(.42,.105,.085); vec3 sc=(uAmbUp*.75+uSunCol*sh*.30*max(uSunDir.y,.0))*vec3(.018,.092,.105); float cz=1.+.9*sat(1.-dep*.25);
          float caus=0.; if(dep<5.&&d<70.){ vec2 cq=S.xz+uOriginW; float c1=texture(tWN,cq/6.3+uTime*.03).b,c2=texture(tWN,cq.yx/5.1-uTime*.027).b; caus=pow(sat(1.-abs(c1-c2)*5.5),5.)*smoothstep(0.,.5,dep)*smoothstep(5.,1.,dep)*smoothstep(70.,25.,d); }
          col*=1.+caus*1.6*sh*sat(uSunDir.y*2.); vec3 T=exp(-ext*(thick*.55+dep*.45)); col=col*T+sc*cz*(1.-exp(-(thick*.35+dep*.3)*.30))*2.3;
          // reflections: march the depth buffer, fall back to the sky
          vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; R=normalize(R); vec4 cl=cloudMap(R); vec3 ref=skyLUT(vec3(R.x,max(R.y,.02),R.z)); ref=ref*cl.a+cl.rgb; float hitA=0.;
          { vec3 o=(uViewM*vec4(vP,1.)).xyz,r=mat3(uViewM)*R; float t=.4+vZ*.012,pz=0.; float jit=.7+.6*ign(gl_FragCoord.xy); vec3 rc=vec3(0.); float st=max(.5,vZ*.06)*jit;
            for(int i=0;i<26;i++){ vec3 p=o+r*t; if(p.z>-.3) break; vec2 q=vec2(p.x*uProj[0][0],p.y*uProj[1][1])/-p.z*.5+.5; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) break; float zz=linZ(q); float df=-p.z-zz; if(df>0.&&df<st*2.2+.3&&zz<9000.){ float a=t-st,b=t; for(int k=0;k<4;k++){ float m=(a+b)*.5; vec3 pm=o+r*m; vec2 qm=vec2(pm.x*uProj[0][0],pm.y*uProj[1][1])/-pm.z*.5+.5; if(-pm.z>linZ(qm)) b=m; else a=m; q=qm; } vec2 ed=smoothstep(vec2(0.),vec2(.10),q)*smoothstep(vec2(0.),vec2(.06),1.-q); hitA=ed.x*ed.y; rc=texture(tScene,q).rgb; break; } t+=st; st*=1.17; }
            ref=mix(ref,min(rc,vec3(6.)),hitA); }
          float F=.02+.98*pow(1.-sat(dot(N,V)),5.); F*=mix(1.,.82,smoothstep(300.,3000.,d)); col=mix(col,ref,F);
          vec3 H=normalize(V+uSunDir); float nh=sat(dot(N,H)); float ro=mix(.045,.13,smoothstep(20.,600.,d)); float a2=ro*ro,dd=nh*nh*(a2*a2-1.)+1.; col+=uSunCol*sh*min(a2*a2/(PI*dd*dd+1e-6),260.)*(.02+.98*pow(1.-sat(dot(V,H)),5.))*sat(uSunDir.y*6.)*.35*(1.-hitA);
          // foam where the water is thin, breathing in and out along the shore
          vec4 fn=texture(tNoise,(vP.xz+uOriginW)/7.+N.xz*.05),f2=texture(tNoise,(vP.xz+uOriginW)/2.3-uTime*.02); float ph=dep*3.1-uTime*.55+fn.r*2.5; float ln=smoothstep(.72,.98,sin(ph)*.5+.5)*smoothstep(1.5*uSea+.3,.15,dep); float ed=smoothstep(.13,.01,dep+(fn.b-.5)*.10)*(.45+.55*uSea); float fo=sat((ln*.75*uSea+ed*.9)*smoothstep(.38,.62,f2.b+f2.g*.35+ed*.2)); float crest=uSea*smoothstep(.62,.85,fn.r*.5+f2.b*.5)*sat(uWind.z*1.5-.9)*smoothstep(3.,8.,dep)*smoothstep(500.,60.,d); fo=max(fo,crest*.6); fo*=smoothstep(260.,60.,d); vec3 fc=vec3(.86,.92,.95)*(uAmbUp*.8+uSunCol*sh*max(uSunDir.y,0.)*.8); col=mix(col,fc,fo*.8);
          col+=pointLights(vec3(.10,.13,.15),N,vP,.6);
          float so=smoothstep(0.,.05,dep0); vec3 fogc=fogged(col,vP); gl_FragColor=vec4(mix(texture(tScene,uv).rgb,fogc,max(so,.0)),1.); }`,
    });
    this.mat = make(1); this.lmat = make(0.12);
    // polar grid: dense near the camera, reaching past the far terrain
    const rings = 96, seg = 128, pos = [0, 0, 0], idx = []; for (let i = 1; i <= rings; i++) { const r = 1.2 * Math.pow(9500 / 1.2, (i - 1) / (rings - 1)); for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } } for (let s = 0; s < seg; s++) idx.push(0, 1 + (s + 1) % seg, 1 + s); for (let i = 0; i < rings - 1; i++) for (let s = 0; s < seg; s++) { const a = 1 + i * seg + s, b = 1 + i * seg + (s + 1) % seg; idx.push(a, b, b + seg, a, b + seg, a + seg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.sea = new THREE.Mesh(g, this.mat); this.sea.frustumCulled = false; this.sea.matrixAutoUpdate = false; this.sea.renderOrder = 1; pipe.fx.add(this.sea);
    this.disc = new THREE.CircleGeometry(1, 72); this.disc.rotateX(-Math.PI / 2);
  }
  setOrigin(ox, oz) { this.ox = ox; this.oz = oz; for (const l of this.lakes.values()) if (l) this.place(l); }
  place(l) { l.mesh.matrixWorld.makeScale(l.L.R * 1.38, 1, l.L.R * 1.38).setPosition(l.L.x - this.ox, l.L.level, l.L.z - this.oz); l.mesh.matrix.copy(l.mesh.matrixWorld); }
  update(px, pz) {
    this.sea.matrixWorld.makeTranslation(px - this.ox, 0, pz - this.oz); const k = Math.floor(px / LAKE_CELL) + ',' + Math.floor(pz / LAKE_CELL); if (k === this.k) return; this.k = k; const cx = Math.floor(px / LAKE_CELL), cz = Math.floor(pz / LAKE_CELL), R = 4;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const q = (cx + i) + ',' + (cz + j); if (this.lakes.has(q)) continue; const L = this.gen.lakeAt(cx + i, cz + j); if (!L) { this.lakes.set(q, null); continue; } const mesh = new THREE.Mesh(this.disc, this.lmat); mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; const l = { L, mesh, X: cx + i, Z: cz + j }; this.lakes.set(q, l); this.place(l); this.scene.add(mesh); }
    for (const [q, l] of this.lakes) { const [a, b] = q.split(',').map(Number); if (Math.max(Math.abs(a - cx), Math.abs(b - cz)) > R + 1) { if (l) this.scene.remove(l.mesh); this.lakes.delete(q); } }
  }
}
