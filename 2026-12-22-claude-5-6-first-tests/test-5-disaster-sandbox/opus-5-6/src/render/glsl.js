// Shared GLSL: noise, sky, shadows, lighting, fog.
export const HEAD = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
#define PI 3.14159265
`;
export const COMMON = /* glsl */`
uniform vec3 uSun, uSunCol, uZen, uHor, uGlow, uBounce, uCam; uniform vec3 uFogCol; uniform float uFog, uTime, uNight, uStorm, uFlash, uExpAmb;
uniform sampler2D uNoise; uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform vec4 uPL[8]; uniform vec3 uPC[8]; uniform int uPN;
float hash1(float n){return fract(sin(n)*43758.5453);} float hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 skyBase(vec3 d){
  float h=max(d.y,0.); float s=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uZen,1.-pow(1.-min(h*1.05,1.),2.6));
  c+=uGlow*(pow(s,6.)*.22+pow(s,48.)*.55)*(1.-uStorm*.9);
  c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.42,.45,.5),uStorm*.85); c+=uFlash*vec3(.55,.6,.8);
  return d.y<0.?mix(c,uFogCol,clamp(-d.y*6.,0.,1.)):c;
}
float cloudAt(vec2 p){ float n=texture(uNoise,p*.021+uTime*.0004).r*.55+texture(uNoise,p*.057-uTime*.0007).g*.3+texture(uNoise,p*.16+uTime*.001).r*.15; return n; }
vec4 clouds(vec3 d){
  if(d.y<.015) return vec4(0.); vec2 p=d.xz/(d.y+.09)*1.7; float cov=mix(.57,.36,uStorm), n=cloudAt(p), a=smoothstep(cov,cov+.2,n)*smoothstep(.015,.2,d.y);
  float l=clamp((n-cloudAt(p+uSun.xz*.35))*5.+.55,0.,1.); vec3 lit=uSunCol*.36+uHor*.5, dark=mix(uHor,uZen,.35)*.62; vec3 c=mix(dark,lit,l)*(1.-uStorm*.66); float s=max(dot(d,uSun),0.); c+=uGlow*pow(s,10.)*.4*(1.-a*.6)*(1.-uStorm);
  c+=uFlash*vec3(.8,.85,1.)*(.3+n); return vec4(c,a*.92);
}
vec3 skyRefl(vec3 d){ vec3 c=skyBase(d); vec4 k=clouds(d); return mix(c,k.rgb,k.a*.8); }
const vec2 PD[8]=vec2[](vec2(-.326,-.406),vec2(-.84,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.48),vec2(.519,.767),vec2(.185,-.893));
float shadowAt(vec3 wp,vec3 n,float px){
  float ndl=dot(n,uSun); vec4 s=uShadowM*vec4(wp+n*(.1+.16*(1.-max(ndl,0.))),1.); vec3 q=s.xyz/s.w*.5+.5; if(q.x<.002||q.x>.998||q.y<.002||q.y>.998||q.z>1.) return 1.;
  float a=hash2(gl_FragCoord.xy)*6.283,c=cos(a),d=sin(a),t=0.; mat2 r=mat2(c,d,-d,c); for(int i=0;i<8;i++) t+=texture(uShadow,vec3(q.xy+r*PD[i]*px/4096.,q.z-.00035)); return t*.125;
}
vec3 ambient(vec3 n){ float k=n.y*.5+.5; vec3 up=mix(uHor,uZen,.55)*1.05+vec3(.01), side=uHor*.8; vec3 c=mix(uBounce,mix(side,up,smoothstep(.45,1.,k)),smoothstep(0.,.62,k)); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.66,.7,.76),uStorm*.7); return (c+uFlash*vec3(.7,.75,1.))*uExpAmb; }
vec3 pointLights(vec3 wp,vec3 n){ vec3 c=vec3(0.); for(int i=0;i<uPN;i++){ vec3 l=uPL[i].xyz-wp; float d2=dot(l,l),r=uPL[i].w; float f=max(0.,1.-d2/(r*r)); if(f<=0.) continue; float inv=inversesqrt(d2+1e-3); c+=uPC[i]*f*f*(.3+.7*max(dot(n,l*inv),0.))/(1.+d2*.02); } return c; }
vec3 shade(vec3 alb,vec3 n,vec3 v,vec3 wp,float rough,float f0,float ao,float sh){
  float ndl=max(dot(n,uSun),0.); vec3 h=normalize(uSun+v); float a=max(rough*rough,.004),a2=a*a,nh=max(dot(n,h),0.),nv=max(dot(n,v),.03),dn=nh*nh*(a2-1.)+1.,D=a2/(PI*dn*dn),k=(rough+1.);k=k*k/8.;float G=1./((nv*(1.-k)+k)*(max(ndl,.02)*(1.-k)+k)); float F=f0+(1.-f0)*pow(1.-max(dot(h,v),0.),5.);
  vec3 c=alb*(uSunCol*ndl*sh+ambient(n)*ao+pointLights(wp,n)); c+=uSunCol*min(D*G*F*.25,5.)*ndl*sh; float fr=f0+(max(1.-rough,f0)-f0)*pow(1.-nv,5.); if(rough<.62) c+=skyBase(reflect(-v,n))*fr*ao*(1.-rough*.7)*uExpAmb; return c;
}
vec3 fog(vec3 c,vec3 wp){ vec3 d=wp-uCam; float l=length(d),h=max(wp.y,0.); float f=1.-exp(-pow(l*uFog,1.35)*exp(-h*.0035)); vec3 dir=d/max(l,.01); vec3 fc=mix(uFogCol,skyBase(vec3(dir.x,.02,dir.z)),.6); float s=max(dot(dir,uSun),0.); fc+=uGlow*pow(s,8.)*.12*(1.-uStorm); return mix(c,fc,clamp(f,0.,1.)); }
`;
export const FULL_VS = `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

export const SHARD_VS = /* glsl */`
uniform highp sampler2D uPrev,uCurr,uState; uniform float uMix,uRebuild; uniform vec2 uWind;
in vec3 position; in vec4 aNor; in vec2 aUv; in vec4 aCol; in uvec4 aMat; in uint aShard;
vec3 qr(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
vec4 shardState; vec4 gQ; vec3 gC;
// World position of this vertex; blends the two newest physics states, or flies pieces home while rebuilding.
vec3 shardPos(){
  int s=int(aShard); ivec2 t=ivec2((s&255)*2,s>>8); vec4 a0=texelFetch(uPrev,t,0),a1=texelFetch(uPrev,t+ivec2(1,0),0),b0=texelFetch(uCurr,t,0),b1=texelFetch(uCurr,t+ivec2(1,0),0); shardState=texelFetch(uState,ivec2(s&255,s>>8),0);
  float m=uMix,k=b0.w; vec3 lift=vec3(0.);
  if(uRebuild>=0.){ float r=fract(float(s)*.6180339); float t0=clamp(b0.y/75.,0.,1.)*.5+r*.12; m=clamp((uRebuild-t0)/.36,0.,1.); m=m*m*(3.-2.*m); float moved=min(length(a0.xyz-b0.xyz),40.); lift=vec3(0.,moved*.28*m*(1.-m)*4.,0.); k=mix(a0.w,b0.w,m); if(a0.w<.5){ k=m; } shardState.g=max(shardState.g,step(.98,m)); shardState.r*=1.-m; }
  else if(a0.w<.01&&b0.w>.5) m=1.;
  gC=mix(a0.xyz,b0.xyz,m)+lift; vec4 q=dot(a1,b1)<0.?mix(a1,-b1,m):mix(a1,b1,m); gQ=normalize(q); vec3 p=position*k; uint mt=aMat.x; if(mt==2u&&shardState.g<.5) p*=0.;
  vec3 w=gC+qr(gQ,p);
  if(mt==10u){ float g=dot(w.xz,vec2(.13,.17)); w.xz+=uWind*(.045+.05*sin(uTime*1.7+g)+.03*sin(uTime*4.3+g*3.+w.y))*min(length(position)*.6,1.2); }
  return w;
}
`;
export const CITY_VS = HEAD + /* glsl */`uniform mat4 viewMatrix,projectionMatrix; uniform float uTime;` + SHARD_VS + /* glsl */`
out vec3 vW,vN; out vec2 vUv; flat out vec4 vC; flat out uvec4 vM; out vec3 vL; flat out vec3 vUp; flat out vec2 vS;
void main(){ vec3 w=shardPos(); vW=w; vN=qr(gQ,aNor.xyz); vUp=qr(gQ,vec3(0.,1.,0.)); vUv=aUv; vC=aCol; vM=aMat; vL=position; vS=vec2(shardState.r,shardState.b); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
export const SHADOW_VS = HEAD + /* glsl */`uniform mat4 viewMatrix,projectionMatrix; uniform float uTime;` + SHARD_VS + `void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(shardPos(),1.); }`;
export const DEPTH_FS = `precision mediump float; void main(){}`;

export const CITY_FS = HEAD + COMMON + /* glsl */`
in vec3 vW,vN; in vec2 vUv; flat in vec4 vC; flat in uvec4 vM; in vec3 vL; flat in vec3 vUp; flat in vec2 vS; out vec4 o;
vec3 bump(vec3 n,float h,float s){ vec3 dx=dFdx(vW),dy=dFdy(vW); float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(dy,n),r2=cross(n,dx); float d=dot(dx,r1); vec3 g=sign(d)*(hx*r1+hy*r2); return normalize(abs(d)*n-s*g); }
float n2(vec2 p){return texture(uNoise,p).r;}
void main(){
  vec3 v=normalize(uCam-vW),n=normalize(vN); if(!gl_FrontFacing) n=-n; int m=int(vM.x); float seed=float(vM.w)/255.; vec3 alb=pow(vC.rgb,vec3(2.2)); float rough=.85,f0=.04,ao=1.; vec3 em=vec3(0.); float fw=max(fwidth(vUv.x),fwidth(vUv.y)); vec2 u=vUv;
  float dn=n2(vL.xz*.13+vL.y*.09+seed),dirt=n2(vec2(u.x*.09,u.y*.035)+seed*.1);
  if(m==0){ alb*=.86+.28*dirt; float st=n2(vec2(u.x*.6,u.y*.03)); alb*=mix(1.,.72,smoothstep(.55,.85,st)*.6); if(vM.y==1u) alb*=mix(.7,1.,smoothstep(0.,1.4,u.y)); }
  else if(m==1){ vec2 b=vec2(.25,.085),q=u/b; float r=floor(q.y); q.x+=.5*mod(r,2.); vec2 f=fract(q),id=floor(q); float e=clamp(fw/.085,0.,1.),w=.09; float mo=1.-smoothstep(0.,.03+e,min(f.x*b.x,(1.-f.x)*b.x)/.085-w)*smoothstep(0.,.05+e,min(f.y,1.-f.y)-w); vec3 br=alb*(.74+.52*hash2(id+seed*7.)); alb=mix(mix(br,alb*1.35+.05,mo*.75),alb*1.04,smoothstep(.25,1.1,e)); if(e<.6) n=bump(n,-mo*.012*(1.-e),1.); alb*=.84+.32*dirt; }
  else if(m==15){ vec2 b=vec2(1.1,.55),q=u/b; float r=floor(q.y); q.x+=.5*mod(r,2.); vec2 f=fract(q),id=floor(q); float e=clamp(fw/.3,0.,1.); float mo=1.-smoothstep(.0,.03+e*.3,min(f.x*b.x,(1.-f.x)*b.x)-.012)*smoothstep(0.,.03+e*.3,min(f.y*b.y,(1.-f.y)*b.y)-.012); alb*=(.86+.22*hash2(id))*(1.-mo*.42*(1.-e))*(.86+.28*dirt); if(e<.6) n=bump(n,-mo*.02*(1.-e),1.); }
  else if(m==2){
    // Window: painted frame, glass reflection, and a small room traced behind the pane.
    vec2 sz=vec2(vC.r*255./32.,vC.g*255./48.); float tint=floor(vC.a*255.+.5); vec3 N=n,B=normalize(vUp-N*dot(vUp,N)),T=cross(B,N); vec2 f=u; float curtain=step(.5,tint);
    float bd=curtain>.5?.03:.065, ed=min(min(f.x,sz.x-f.x),min(f.y,sz.y-f.y)); float mu=curtain>.5?1.:min(abs(f.x-sz.x*.5),abs(f.y-sz.y*.68)); float a=max(fw,.004); float fr=max(1.-smoothstep(bd-a,bd+a,ed),1.-smoothstep(.028-a,.028+a,mu)); if(sz.x<.8||sz.x>2.6) fr=1.-smoothstep(bd-a,bd+a,ed);
    vec3 rd=-v; vec3 d=vec3(dot(rd,T),dot(rd,B),-dot(rd,N)); d.z=max(d.z,.02); d.x=abs(d.x)<1e-3?(d.x<0.?-1e-3:1e-3):d.x; d.y=abs(d.y)<1e-3?(d.y<0.?-1e-3:1e-3):d.y; vec3 rm=vec3(sz.x+1.4,3.,3.6+seed*2.5),p=vec3(f.x+.7,f.y+(curtain>.5?.6:.85),0.); vec3 t3=vec3((d.x>0.?rm.x-p.x:-p.x)/d.x,(d.y>0.?rm.y-p.y:-p.y)/d.y,(rm.z-p.z)/d.z); float t=min(t3.x,min(t3.y,t3.z)); vec3 hp=p+d*t;
    vec3 wall=mix(vec3(.55,.47,.38),vec3(.42,.5,.52),hash1(seed*91.)); vec3 rc=t==t3.y?(d.y>0.?vec3(.72):vec3(.26,.17,.1)):wall; if(t==t3.z){ vec2 q=hp.xy/rm.xy; if(abs(q.x-.3-.4*seed)<.12&&abs(q.y-.55)<.12) rc=vec3(.5,.24,.16)*(.6+seed); if(q.y<.3&&abs(q.x-.5)<.33) rc=vec3(.2,.14,.12); }
    float lt=exp(-hp.z*.42); float on=step(hash1(seed*37.+3.),.42*uNight+.04); vec3 room=rc*(uSunCol*.055+uHor*.32)*lt+rc*on*vec3(1.,.72,.4)*mix(.35,2.1,uNight)*(1.1-.5*hp.z/rm.z);
    float cu=step(.62,hash1(seed*17.)); if(curtain<.5&&cu>.5){ float hang=smoothstep(.0,.02,abs(f.x-sz.x*.5)-sz.x*(.12+.3*hash1(seed*5.))); vec3 cc=mix(vec3(.75,.7,.62),vec3(.6,.4,.34),hash1(seed*71.)); room=mix(room,cc*(uHor*.4+uSunCol*.06+on*uNight*vec3(1.,.7,.4)*.8)*(.8+.2*sin(f.x*42.)),hang*.92); }
    vec3 tc=tint<.5?vec3(1.):tint<1.5?vec3(.5,.78,.92):tint<2.5?vec3(.7,.86,.88):vec3(.95,.66,.38); vec3 wn=normalize(N+(vec3(hash1(seed*13.),hash1(seed*29.),hash1(seed*43.))-.5)*.035+(n2(vW.xy*.05)-.5)*.03*T); vec3 R=reflect(-v,wn); float nv=max(dot(wn,v),0.); float F=(curtain>.5?.3:.09)+(curtain>.5?.7:.91)*pow(1.-nv,5.);
    vec3 env=R.y>-.02?skyRefl(normalize(vec3(R.x,max(R.y,.02),R.z))):uBounce*1.2; float skyline=smoothstep(.0,.16,R.y+.05*n2(vec2(atan(R.x,R.z)*.7,.3))-.03); env=mix(uBounce*.9+uHor*.12,env,skyline);
    float sh=shadowAt(vW,N,1.5); vec3 h=normalize(uSun+v); float sp=pow(max(dot(wn,h),0.),900.)*60.*sh; vec3 g=room*(1.-F)*tc*(curtain>.5?.55:.85)+env*F*mix(vec3(1.),tc,.45)+uSunCol*sp*F*2.; g+=pointLights(vW,N)*.06;
    vec3 fc=pow(vec3(vC.b),vec3(2.2)); vec3 frc=shade(fc,N,v,vW,.6,.04,1.,sh); vec3 c=mix(g,frc,fr); c*=1.-vS.x*.8; o=vec4(fog(c,vW),1.); return;
  }
  else if(m==3){ float a=n2(vL.xy*.9+vL.z*.7+seed),b=n2(vL.zy*2.3+vL.x*1.9); alb=mix(vec3(.36,.335,.3),vec3(.52,.49,.44),a)*(.72+.5*b); n=bump(n,a*.05+b*.02,1.); rough=.95; }
  else if(m==4){ vec2 q=u/vec2(.28,.36); float r=floor(q.y); vec2 f=fract(q),id=floor(q); float e=clamp(fw/.3,0.,1.); float hh=(sin(f.x*6.283)*.5+.5)*.035+f.y*.03; alb*=(.7+.55*hash2(id+3.))*(1.-.45*(1.-smoothstep(0.,.18+e,f.y))*(1.-e))*(.82+.36*dn); if(e<.7) n=bump(n,hh*(1.-e),1.); rough=.8; }
  else if(m==5){ float e=clamp(fw/.12,0.,1.); if(vM.y==1u||fw<.08){ float r=sin(u.x*24.); n=bump(n,r*.012*(1.-e),vM.y==1u?1.6:.25); alb*=1.+.1*r*(1.-e); } alb*=.85+.3*dirt; rough=.46; f0=.22; float ru=smoothstep(.62,.8,n2(u*.21+seed)); alb=mix(alb,vec3(.2,.09,.05),ru*.35); }
  else if(m==6){ vec2 q=u/vec2(1.7,.16); q.x+=hash1(floor(q.y))*3.; vec2 f=fract(q); float e=clamp(fw/.16,0.,1.); alb*=(.8+.35*hash2(floor(q)))*(1.-.5*(1.-smoothstep(0.,.08+e,min(f.y,1.-f.y)))*(1.-e))*(.86+.28*n2(vec2(u.x*.3,u.y*2.))); rough=.72; }
  else if(m==7){ float g=n2(u*1.7)*.5+n2(u*.23)*.5; alb*=.68+.62*g; rough=.95; }
  else if(m==8){ alb*=.7; rough=.7; }
  else if(m==9){ float fl=.92+.08*sin(uTime*9.+seed*40.); em=alb*(vM.y==1u?mix(.55,7.5,uNight):mix(1.1,3.6,uNight))*fl; rough=.4; }
  else if(m==10){ float k=n2(vL.xz*.8+vL.y*.6+seed); alb*=(.62+.76*k)*1.75; float sh=shadowAt(vW+n*.25,n,2.5); float wrap=max(dot(n,uSun)*.6+.4,0.),back=pow(max(dot(-v,uSun),0.),3.)*.7; vec3 c=alb*(uSunCol*sh*(wrap+back*vec3(1.2,1.3,.5))*.92+ambient(n)*.9+pointLights(vW,n)); c=mix(c,vec3(.012),vS.x*.92); o=vec4(fog(c,vW),1.); return; }
  else if(m==11){ rough=.3; f0=.06; alb*=.92+.14*dirt; }
  else if(m==12){ alb*=.9+.16*dn; ao=.72; rough=.9; }
  else if(m==13){ rough=.7; f0=.12; }
  else if(m==14){ float s=step(.5,fract(u.x/.62)); alb=mix(alb,vec3(.86,.83,.76),s); rough=.95; }
  else if(m==16){ if(vM.y==1u) em=vec3(1.,.9,.68)*mix(.15,6.,uNight); else if(vM.y==2u) em=vec3(1.,.05,.03)*mix(.1,2.6,uNight); rough=.12; f0=.09; }
  // Fire damage
  if(vS.x>0.){ float q=n2(vL.xz*.45+vL.y*.33+seed),k=smoothstep(0.,.6,vS.x*1.5-q*.6); alb=mix(alb,vec3(.017,.015,.014),k); em*=1.-k; float gl=smoothstep(.52,.6,q)*smoothstep(.78,.62,q)*smoothstep(.1,.5,vS.x)*(1.-smoothstep(.93,1.,vS.x)*.7); em+=vec3(2.6,.55,.08)*gl*(.6+.4*sin(uTime*3.+seed*30.+q*20.)); }
  float sh=shadowAt(vW,n,1.7); vec3 c=shade(alb,n,v,vW,rough,f0,ao,sh)+em; o=vec4(fog(c,vW),1.);
}`;

export const SKY_FS = HEAD + COMMON + /* glsl */`in vec2 vUv; out vec4 o; uniform mat4 uInvVP;
void main(){ vec4 p=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(p.xyz/p.w-uCam); vec3 c=skyBase(d); float s=dot(d,uSun); c+=uSunCol*smoothstep(.99965,.9999,s)*14.*(1.-uStorm)*(1.-uNight*.8); 
  if(uNight>.1&&d.y>0.){ vec3 q=floor(d*260.); float h=hash2(q.xy+q.z*7.1); c+=vec3(.8,.9,1.)*step(.9975,h)*uNight*.5*smoothstep(0.,.3,d.y)*(1.-uStorm); }
  vec4 k=clouds(d); c=mix(c,k.rgb,k.a); o=vec4(c,1.); }`;
