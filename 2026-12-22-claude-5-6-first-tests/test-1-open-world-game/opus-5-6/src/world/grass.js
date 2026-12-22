// Endless grass. Patches of blades are instanced over visible tiles and find their height, colour
// and density in the wrapping terrain maps, so nothing is computed per blade on the CPU.
import * as THREE from '../../vendor/three.module.js';
import { U, mat } from '../render/glsl.js';
import { RNG } from '../core/rand.js';

export const HEIGHT_GLSL = /* glsl */`
uniform highp sampler2D tH; uniform sampler2D tHC;
float hAt(ivec2 p){ return texelFetch(tH,p&511,0).r; }
/** Height of the finest terrain mesh; n receives the slope normal. */
float terrainH(vec2 p,out vec3 n){ vec2 f=floor(p); ivec2 i=ivec2(f); f=p-f; float a=hAt(i),b=hAt(i+ivec2(1,0)),c=hAt(i+ivec2(0,1)),d=hAt(i+1); n=normalize(vec3((a-b+c-d)*.5,1.,(a-c+b-d)*.5)); if(min(min(a,b),min(c,d))<-900.) return -999.; return f.x>f.y?a+(b-a)*f.x+(d-b)*f.y:a+(d-c)*f.x+(c-a)*f.y; }`;

export class Grass {
  constructor(scene, terrain, shadows, density) {
    this.t = terrain; this.tiers = [];
    //            tile  blades/m2 segs  r0  r1   width
    const T = [[4, 120, 3, -9, 22, 0.030], [8, 34, 2, 18, 62, 0.052], [16, 9, 1, 54, 138, 0.105]];
    T.forEach(([size, dens, seg, r0, r1, wid], ti) => {
      const n = Math.round(size * size * dens * density), rng = new RNG(50 + ti), vp = seg * 2 + 1, aP = new Float32Array(n * vp * 4), aT = new Float32Array(n * vp * 2), idx = [];
      for (let i = 0; i < n; i++) { const x = rng.next(), z = rng.next(), r = rng.next(), q = rng.next(), b = i * vp; for (let k = 0; k < vp; k++) { const o = b + k; aP.set([x, z, r, q], o * 4); aT.set(k === vp - 1 ? [1, 0] : [Math.floor(k / 2) / seg, k % 2 ? 1 : -1], o * 2); } for (let s = 0; s < seg - 1; s++) { const a = b + s * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } const a = b + (seg - 1) * 2; idx.push(a, a + 1, a + 2); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * vp * 3), 3)); g.setAttribute('aP', new THREE.BufferAttribute(aP, 4)); g.setAttribute('aT', new THREE.BufferAttribute(aT, 2)); g.setIndex(idx); const cap = 420, off = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); off.usage = THREE.DynamicDrawUsage; g.setAttribute('iO', off); g.instanceCount = 0;
      const m = mat({ name: 'grass' + ti, wind: true, depth: false, side: THREE.DoubleSide, defines: { SHADOW_LOW: 1, FRES: '.12' }, uniforms: { tH: { value: terrain.hTex }, tHC: { value: terrain.cTex }, uG: { value: new THREE.Vector4(size, r0, r1, wid) } },
        vert: HEIGHT_GLSL + /* glsl */`
          attribute vec4 aP; attribute vec2 aT,iO; uniform vec4 uG; uniform vec4 uPlayer; varying vec3 vP,vN,vC; varying vec2 vT;
          void main(){ vec2 h2=hash22(mod(iO/uG.x,97.)+3.); vec2 q=aP.xy; if(h2.x>.5) q=q.yx; if(h2.y>.5) q.x=1.-q.x; vec2 p=iO+q*uG.x; gl_Position=vec4(2.,2.,2.,1.);
            float d=distance(p,uCam.xz); float fr=uG.z*(.72+.28*aP.z); if(d>fr||d<uG.y+3.*aP.w) return;
            vec4 c=texture(tHC,(p+.5)/512.); if(c.a<.06+aP.z*.30) return; vec3 n; float y=terrainH(p,n); if(y<-900.) return;
            float r=fract(aP.z*7.31+h2.x),ht=(.26+.50*c.a)*(.55+.75*r)*(1.-.35*smoothstep(fr*.7,fr,d))*mix(1.,.12+.88*smoothstep(.5,3.2,d),smoothstep(2.6,1.2,uCam.y-y)); float a=aP.w*6.2832+h2.y*6.; vec2 f=vec2(cos(a),sin(a)); 
            vec3 w=windAt(p); float t=aT.x; vec2 ln=f*(.18+.42*aP.w)*ht+w.xy*ht*(.55+.35*r); 
            vec3 pd=vec3(p.x,y,p.y)-uPlayer.xyz; float pl=length(pd.xz); float push=smoothstep(.95,.15,pl)*step(abs(pd.y),1.2)*uPlayer.w; ln+=normalize(pd.xz+1e-4)*push*ht*1.3; float hs=1.-push*.55; 
            float l2=length(ln)/ht; vec3 b=vec3(ln.x*t*t,ht*hs*t*(1.-.22*t*min(l2,1.4)),ln.y*t*t);
            vec2 sd=vec2(-f.y,f.x); vec2 tc=normalize(uCam.xz-p); vec2 fc=vec2(-tc.y,tc.x); sd=normalize(mix(sd,fc*sign(dot(sd,fc)+1e-4),.45)); b.xz+=sd*aT.y*uG.w*(1.-t*.75)*(.7+.6*aP.w); 
            vP=vec3(p.x,y,p.y)+b; vec3 bn=normalize(vec3(-ln.x*t,ht*.9,-ln.y*t)+vec3(sd.x,0.,sd.y)*aT.y*.35*ht); vN=normalize(mix(n,bn,.45)); vec3 tint=pow(c.rgb,vec3(2.2)); float dry=smoothstep(.72,.98,r); 
            vC=mix(tint,tint*vec3(1.55,1.22,.72),dry*.55)*(.86+.3*aP.w); vC*=1.+(w.z-.45)*.5*t; vT=vec2(t,d); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
        frag: /* glsl */`varying vec3 vP,vN,vC; varying vec2 vT; void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN); float t=vT.x; vec3 alb=vC*mix(.26,.86,t*.85+.1); alb=mix(alb,vC*.72,smoothstep(40.,120.,vT.y)); alb=mix(alb,vec3(.8,.85,.92),sat(uSnowFall*(.35+t*1.1))); 
            float sh=shadowAt(vP+vec3(0.,.12,0.),N)*cloudShadow(vP); vec3 c=shade(alb,N,V,vP,mix(.80,.5,uWet),mix(.5,1.,t),sh,.27*t); gl_FragColor=vec4(fogged(c,vP),1.); }` });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 8; mesh.layers.set(0); scene.add(mesh); this.tiers.push({ mesh, size, r0, r1, off, cap });
    });
    this.box = new THREE.Box3(); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4();
  }
  update(camera, ox, oz) {
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm); const cx = camera.position.x, cz = camera.position.z;
    const cy = camera.position.y;
    for (const T of this.tiers) {
      const s = T.size, R = Math.ceil(T.r1 / s), i0 = Math.floor(cx / s), j0 = Math.floor(cz / s); let n = 0; const a = T.off.array;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const x = (i0 + i) * s, z = (j0 + j) * s, dx = Math.max(x - cx, 0, cx - x - s), dz = Math.max(z - cz, 0, cz - z - s), d = Math.hypot(dx, dz); if (d > T.r1 || Math.hypot(Math.max(Math.abs(x - cx), Math.abs(x + s - cx)), Math.max(Math.abs(z - cz), Math.abs(z + s - cz))) < T.r0) continue;
        if (!this.t.mapped(x + s / 2 + ox, z + s / 2 + oz)) continue; const h = this.t.height(x + s / 2 + ox, z + s / 2 + oz), v = s * 0.9; if (Math.hypot(d, Math.max(0, Math.abs(cy - h) - v)) > T.r1) continue; /* measured to the patch itself: the camera may hang over a cliff */ this.box.min.set(x, h - v, z); this.box.max.set(x + s, h + v + 0.8, z + s); if (!this.fr.intersectsBox(this.box)) continue; if (n >= T.cap) break; a[n * 2] = x; a[n * 2 + 1] = z; n++;
      }
      T.mesh.geometry.instanceCount = n; T.mesh.visible = n > 0; T.off.clearUpdateRanges(); T.off.addUpdateRange(0, n * 2); T.off.needsUpdate = true;
    }
  }
}
