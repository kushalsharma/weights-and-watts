import * as THREE from '../../vendor/three.module.js';
const v3 = () => ({ value: new THREE.Vector3() }), v4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) });

/** Uniforms shared (by reference) by every material in the world. */
export const U = {
  uSunDir: v3(), uSunCol: v3(), uAmbUp: v3(), uAmbDn: v3(), uTime: { value: 0 }, uWind: v4(1, 0, 0.5, 0), uCam: v3(),
  uOriginW: { value: new THREE.Vector2() }, uFog: v4(0.00011, 0.004, 0, 0), uFogCol: v3(), uWet: { value: 0 }, uSnowFall: { value: 0 },
  tSkyLUT: { value: null }, tNoise: { value: null }, tCloudSh: { value: null }, uCloudOff: { value: new THREE.Vector2() }, uCloudShK: { value: 1 },
  tShadow: { value: null }, uShadowM: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) }, uShadowT: v4(), uShadowOn: { value: 1 },
  uNumLights: { value: 0 }, uLightPos: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uLightCol: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
  uPlayer: v4(0, -999, 0, 0), uNight: { value: 0 }, uFade: { value: 1 },
};

export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp sampler3D;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
uniform vec3 uSunDir,uSunCol,uAmbUp,uAmbDn,uCam,uFogCol; uniform float uTime,uWet,uSnowFall,uNight,uCloudShK; uniform vec4 uWind,uFog; uniform vec2 uOriginW,uCloudOff;
uniform sampler2D tSkyLUT,tNoise,tCloudSh;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 hash22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec2 lutUV(vec3 d){ float e=asin(clamp(d.y,-1.,1.))/(PI*.5); return vec2(atan(d.z,d.x)/(2.*PI)+.5,.5+.5*sign(e)*sqrt(abs(e))); }
vec3 skyLUT(vec3 d){ return textureLod(tSkyLUT,lutUV(d),0.).rgb; }
`;

/** Lighting, shadows and air. Included by fragment shaders of anything solid. */
export const LIGHT = /* glsl */`
uniform sampler2DShadow tShadow; uniform mat4 uShadowM[4]; uniform vec4 uShadowT; uniform float uShadowOn;
uniform int uNumLights; uniform vec4 uLightPos[8]; uniform vec3 uLightCol[8];
float cloudShadow(vec3 p){
  vec2 uv=(p.xz+uOriginW+uSunDir.xz/max(uSunDir.y,.12)*(1100.-p.y)+uCloudOff)/16384.;
  return mix(1.,texture(tCloudSh,uv).r,uCloudShK);
}
float shTap(vec3 s,int c,float tx){
  vec2 q=vec2(float(c&1),float(c>>1))*.5; vec2 lo=q+tx*2.5,hi=q+.5-tx*2.5; float r=0.;
#ifdef SHADOW_LOW
  return texture(tShadow,vec3(clamp(s.xy*.5+q,lo,hi),s.z));
#else
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ float w=(i==0?2.:1.)*(j==0?2.:1.); r+=w*texture(tShadow,vec3(clamp(s.xy*.5+q+vec2(i,j)*tx*1.15,lo,hi),s.z)); }
  return r/16.;
#endif
}
float shadowAt(vec3 p,vec3 n){
  if(uShadowOn<.5) return 1.;
  float tx=uShadowT.w; 
  for(int c=0;c<4;c++){
    float ts=c==0?uShadowT.x:c==1?uShadowT.y:c==2?uShadowT.z:uShadowT.z*5.;
    float k=1.-sat(dot(n,uSunDir));
    vec3 s=(uShadowM[c]*vec4(p+n*ts*(1.2+2.6*k)+uSunDir*ts*.8,1.)).xyz;
    vec2 e=min(s.xy,1.-s.xy); float m=min(e.x,e.y);
    if(m>.012&&s.z<1.){
      float r=shTap(s,c,tx);
      float f=sat((m-.012)/.05);
      if(c==3) return mix(1.,r,f);
      if(f<1.){ vec3 s2=(uShadowM[c+1]*vec4(p+n*ts*5.,1.)).xyz; r=mix(shTap(s2,c+1,tx),r,f); }
      return r;
    }
  }
  return 1.;
}
vec3 pointLights(vec3 alb,vec3 N,vec3 P,float wrap){
  vec3 o=vec3(0.);
  for(int i=0;i<uNumLights;i++){ vec3 d=uLightPos[i].xyz-P; float r=uLightPos[i].w,l2=dot(d,d); if(l2>r*r) continue;
    float l=sqrt(l2),a=sat(1.-l/r); a*=a; o+=uLightCol[i]*a/(1.+l2*.18)*sat((dot(N,d/max(l,.01))+wrap)/(1.+wrap)); }
  return o*alb;
}
#ifndef FRES
#define FRES 1.
#endif
vec3 shade(vec3 alb,vec3 N,vec3 V,vec3 P,float rough,float ao,float sh,float trans){
  float nl=dot(N,uSunDir);
  vec3 amb=mix(uAmbDn,uAmbUp,N.y*.5+.5)*ao;
  vec3 bounce=uSunCol*.045*sat(-N.y*.5+.55)*ao*vec3(.8,.75,.55);
  vec3 c=alb*(uSunCol*sat(nl)*sh+amb+bounce);
  c+=alb*uSunCol*sh*trans*(sat(-nl*.7+.3)*.5+pow(sat(dot(-V,uSunDir)),5.)*.9);
  vec3 H=normalize(V+uSunDir); float nh=sat(dot(N,H)),a=rough*rough,a2=a*a,dd=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*dd*dd+1e-5),F=.04+.96*pow(1.-sat(dot(V,H)),5.);
  c+=uSunCol*sh*sat(nl)*min(D*F*.25/max(.15,sat(dot(N,V))),6.);
  float fr=pow(1.-sat(dot(N,V)),5.)*(1.-rough)*FRES; if(fr>.004) c+=skyLUT(vec3(reflect(-V,N)*vec3(1,0,1)+vec3(0,abs(reflect(-V,N).y),0)))*fr*ao;
  c+=pointLights(alb,N,P,.15);
  return c;
}
vec3 fogged(vec3 c,vec3 P){
  vec3 d=P-uCam; float l=length(d); vec3 v=d/max(l,1e-3);
  // analytic integral of an exponential height fog on top of clear-air haze
  float k=uFog.y,h0=uCam.y-uFog.z; float dy=v.y*l*k; float g=abs(dy)>1e-3?(1.-exp(-dy))/dy:1.;
  float dens=uFog.x*.35*l+uFog.x*.65*l*min(exp(-max(h0,-60.)*k)*g,8.)+uFog.w*l*l;
  vec3 T=exp(-dens*vec3(.82,1.,1.28));
  vec3 vv=normalize(vec3(v.x,max(v.y,.0)*.6+.035,v.z));
  vec3 fc=mix(skyLUT(vv),uFogCol,uCloudShK*.0+sat(uFog.x*420.-.12)*.75);
  return c*T+fc*(1.-T);
}
`;

/** Wind sway shared by leaves, grass and cloth. p is a world-ish position. */
export const WIND = /* glsl */`
vec3 windAt(vec2 p){
  vec2 w=uWind.xy; float t=uTime;
  float g=texture(tNoise,(p+uOriginW)/170.-w*t*.045).r; float g2=texture(tNoise,(p+uOriginW)/37.-w*t*.16).b;
  float a=(g*1.5-.35)*(0.35+uWind.z); return vec3(w*(a+ (g2-.5)*.45*(.3+uWind.z)),g);
}
`;

export function mat(o) {
  const defs = o.defines || {}, head = COMMON;
  const make = (extra) => new THREE.ShaderMaterial({
    uniforms: { ...U, ...(o.uniforms || {}) }, defines: { ...defs, ...extra },
    vertexShader: head + (o.wind ? WIND : '') + o.vert, fragmentShader: head + (extra.DEPTH ? '' : LIGHT) + (extra.DEPTH ? (o.depthFrag || 'void main(){ gl_FragColor=vec4(1.); }') : o.frag),
    side: o.side ?? THREE.FrontSide, transparent: false, blending: THREE.NoBlending, alphaToCoverage: !extra.DEPTH && !!o.a2c, toneMapped: false, fog: false, lights: false,
    depthWrite: o.depthWrite ?? true, depthTest: true,
  });
  const m = make({}); m.name = o.name || '';
  if (o.depth !== false) { m.userData.depth = make({ DEPTH: 1 }); m.userData.depth.side = o.depthSide ?? m.side; m.userData.depth.name = (o.name || '') + '-depth'; }
  return m;
}
