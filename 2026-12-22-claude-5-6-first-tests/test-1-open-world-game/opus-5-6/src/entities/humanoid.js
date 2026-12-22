// People: the traveller and the villagers share one skeleton and one IK pose system.
import * as THREE from '../../vendor/three.module.js';
import { makeSkeleton } from './sculpt.js';
import { BONES } from './bodies.js';
import { mat, U } from '../render/glsl.js';

export { BONES, SLOT } from './bodies.js';
const B = BONES;
/** Skinned material: palette slots, fabric weave in bind space, a soft rim. */
export function peopleMat(tex, palette, name = 'people') {
  return mat({ name, uniforms: { uPal: { value: palette }, tBA: { value: tex.buildA }, uGlow: { value: 0 } }, vert: /* glsl */`
      #include <skinning_pars_vertex>
      attribute float aSlot; varying vec3 vP,vN,vB,vBN; varying float vS;
      void main(){ mat4 s=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w); vec4 p=bindMatrixInverse*(s*(bindMatrix*vec4(position,1.))); vec4 w=modelMatrix*p; vP=w.xyz; vN=mat3(modelMatrix)*(mat3(bindMatrixInverse)*(mat3(s)*(mat3(bindMatrix)*normal))); vB=position; vBN=normal; vS=aSlot; gl_Position=projectionMatrix*viewMatrix*w; }`,
    frag: /* glsl */`uniform vec3 uPal[11]; uniform float uGlow; uniform sampler2DArray tBA; varying vec3 vP,vN,vB,vBN; varying float vS;
      void main(){ int s=int(vS+.5); vec3 N=normalize(vN),V=normalize(uCam-vP); if(!gl_FrontFacing) N=-N; vec3 alb=uPal[s]; float ro=.85,ao=1.; if(s==10){ gl_FragColor=vec4(fogged(alb*(.6+uGlow*7.),vP),1.); return; }
        if(s>=2&&s<=6||s==9){ vec3 w=abs(vBN); vec2 q=w.x>w.z?vB.zy:vB.xy; float l=s==6?1.:7.; float t=texture(tBA,vec3(q*(s==6?2.2:3.4),l)).r; alb*=s==6?.55+t*.75:.35+t*.70; ro=s==6?.6:.95; } if(s==1){ float st=texture(tNoise,vec2(atan(vB.x,vB.z)*2.4,vB.y*.8)).b; alb*=.7+.6*st; ro=.55; } if(s==7) ro=.3; if(s==0) ro=.62; if(s==8) ro=.25;
        float sh=shadowAt(vP,N)*cloudShadow(vP); alb*=1.-uWet*.2; vec3 c=shade(alb,N,V,vP,ro,ao,sh,s==0?.12:.04); c+=alb*pow(1.-sat(dot(N,V)),3.)*(uAmbUp*.45+uSunCol*sh*.05*sat(dot(-V,uSunDir)+.6)); if(s==7) c+=skyLUT(reflect(-V,N))*alb*.8; gl_FragColor=vec4(fogged(c,vP),1.); }` });
}
export const hex = (h) => { const c = [16, 8, 0].map((s) => Math.pow(((h >> s) & 255) / 255, 2.2)); return new THREE.Vector3(...c); };
export const palette = (o) => [o.skin ?? 0xc98f6b, o.hair ?? 0x3a2418, o.cloak ?? 0xa8402c, o.trim ?? 0xd9a441, o.tunic ?? 0x5b6f7c, o.trousers ?? 0x4a3d33, o.leather ?? 0x7a4f2e, o.metal ?? 0xb08d4f, 0x120d0b, o.white ?? 0xe6ddc8, 0xffc470].map(hex);

const len = (a, b) => Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
const L_ARM = len(B.armL, B.foreL), L_FORE = len(B.foreL, B.handL), L_TH = len(B.thighL, B.shinL), L_SH = len(B.shinL, B.footL);
const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion(), t1 = v(), t2 = v(), t3 = v(), t4 = v(), t5 = v(), q1 = q(), q2 = q(), q3 = q(), q4 = q(), eu = new THREE.Euler();

/** Pose channels; every movement style writes these numbers and styles are blended as numbers. */
export const CH = ['hx', 'hy', 'hz', 'hrx', 'hry', 'hrz', 'sx', 'sy', 'sz', 'nx', 'ny', 'nz', 'flx', 'fly', 'flz', 'flp', 'frx', 'fry', 'frz', 'frp', 'alx', 'aly', 'alz', 'arx', 'ary', 'arz', 'klx', 'krx', 'elx', 'ely', 'elz', 'erx', 'ery', 'erz', 'hdl', 'hdr'];
export const pose = () => { const o = {}; for (const c of CH) o[c] = 0; o.hy = 0.93; o.flx = 0.1; o.frx = -0.1; o.fly = o.fry = 0.1; o.alx = 0.3; o.arx = -0.3; o.aly = o.ary = 0.95; o.ely = o.ery = -0.2; o.elz = o.erz = -1; o.elx = 0.6; o.erx = -0.6; return o; };
export const blendPose = (out, a, b, t) => { for (const c of CH) out[c] = a[c] + (b[c] - a[c]) * t; return out; };

export class Rig {
  constructor(geo, material, shadows, cascades = [0, 1]) {
    const { map, list } = makeSkeleton(BONES); this.b = map; this.group = new THREE.Group(); this.mesh = new THREE.SkinnedMesh(geo, material); this.mesh.frustumCulled = false; this.group.add(this.mesh); this.mesh.add(map.hips); this.group.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(list)); this.hips0 = map.hips.position.clone(); shadows.add(this.mesh, cascades); this.mesh.renderOrder = 0;
  }
  /** Rotates bone so its bind direction dir points along `to` (both in the parent's frame after pr). */
  apply(P) {
    const b = this.b; b.hips.position.set(P.hx, P.hy, P.hz); b.hips.quaternion.setFromEuler(eu.set(P.hrx, P.hry, P.hrz, 'YXZ')); q1.setFromEuler(eu.set(P.sx * 0.5, P.sy * 0.5, P.sz * 0.5, 'YXZ')); b.spine.quaternion.copy(q1); b.chest.quaternion.copy(q1); q1.setFromEuler(eu.set(P.nx * 0.4, P.ny * 0.4, P.nz * 0.4, 'YXZ')); b.neck.quaternion.copy(q1); b.head.quaternion.setFromEuler(eu.set(P.nx * 0.6, P.ny * 0.6, P.nz * 0.6, 'YXZ'));
    // chest frame in model space
    const cp = t1.copy(b.spine.position).applyQuaternion(b.hips.quaternion).add(b.hips.position), cq = q2.copy(b.hips.quaternion).multiply(b.spine.quaternion); cp.add(t2.copy(b.chest.position).applyQuaternion(cq)); cq.multiply(b.chest.quaternion);
    this.limb('arm', 'fore', 'hand', 'L', cp, cq, t5.set(P.alx, P.aly, P.alz), t4.set(P.elx, P.ely, P.elz), L_ARM, L_FORE, P.hdl); this.limb('arm', 'fore', 'hand', 'R', cp, cq, t5.set(P.arx, P.ary, P.arz), t4.set(P.erx, P.ery, P.erz), L_ARM, L_FORE, P.hdr);
    const hq = q2.copy(b.hips.quaternion); cp.copy(b.hips.position); this.limb('thigh', 'shin', 'foot', 'L', cp, hq, t5.set(P.flx, P.fly, P.flz), t4.set(P.klx, 0, 1), L_TH, L_SH, P.flp); this.limb('thigh', 'shin', 'foot', 'R', cp, hq, t5.set(P.frx, P.fry, P.frz), t4.set(P.krx, 0, 1), L_TH, L_SH, P.frp);
  }
  limb(A, C, E, s, rp, rq, target, pole, l1, l2, end) {
    const a = this.b[A + s], c = this.b[C + s], e = this.b[E + s], inv = q3.copy(rq).invert(); const to = target.sub(rp).applyQuaternion(inv).sub(a.position), pl = pole.applyQuaternion(inv); let d = to.length(); const mx = (l1 + l2) * 0.999; if (d > mx) { to.multiplyScalar(mx / d); d = mx; } d = Math.max(d, Math.abs(l1 - l2) + 0.02); const dir = to.normalize(); pl.addScaledVector(dir, -pl.dot(dir)); if (pl.lengthSq() < 1e-6) pl.set(0, 0, 1); pl.normalize();
    const ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), mid = t2.copy(dir).multiplyScalar(ca * l1).addScaledVector(pl, sa * l1), end2 = t3.copy(dir).multiplyScalar(d).sub(mid);
    const ref = REFN[A === 'arm' ? A + s : A], n = t4.crossVectors(mid, end2); frame(q4, c.position, ref, mid, n.lengthSq() < 1e-8 ? t4.crossVectors(dir, pl) : n); a.quaternion.copy(q4); q1.copy(q4).invert(); end2.applyQuaternion(q1); n.applyQuaternion(q1); frame(q4, e.position, ref, end2, n); c.quaternion.copy(q4);
    if (A === 'thigh') { // keep the sole level in model space, then pitch it
      q1.copy(rq).multiply(a.quaternion).multiply(c.quaternion).invert(); e.quaternion.copy(q1).multiply(q4.setFromEuler(eu.set(end, 0, 0))); } else e.quaternion.setFromEuler(eu.set(0, 0, (s === 'L' ? -1 : 1) * end));
  }
}
// hinge axes in the bind pose: elbows bend so the forearm comes forward
const REFN = { armL: new THREE.Vector3(-0.77, -0.64, 0), armR: new THREE.Vector3(-0.77, 0.64, 0), thigh: new THREE.Vector3(1, 0, 0) }, m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), fx = v(), fy = v(), fz = v();
/** Quaternion taking direction d0 (with hinge axis n0) to d1 with hinge axis n1. */
function frame(out, d0, n0, d1, n1) {
  fx.copy(d0).normalize(); fy.copy(n0).addScaledVector(fx, -n0.dot(fx)).normalize(); fz.crossVectors(fx, fy); m1.makeBasis(fx, fy, fz); fx.copy(d1).normalize(); fy.copy(n1); fy.addScaledVector(fx, -fy.dot(fx)).normalize(); fz.crossVectors(fx, fy); m2.makeBasis(fx, fy, fz); m2.multiply(m1.transpose()); return out.setFromRotationMatrix(m2);
}
