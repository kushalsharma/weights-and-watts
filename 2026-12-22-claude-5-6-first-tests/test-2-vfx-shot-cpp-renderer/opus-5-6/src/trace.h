// trace.h - sea surface, shading, sky, fog and the per-ray integrator.
#pragma once
#include "solids.h"
#include "ocean.h"
DV v3 sky(v3 d){float h=sat(d.y);v3 c=mix(V(.0075f,.0105f,.016f),V(.0020f,.0034f,.0070f),powf(h,.5f));float m=dot(d,P.moonDir);
  c+=P.moonCol*(.10f*expf((m-1)*90.f)+.022f*expf((m-1)*9.f));if(m>.999945f)c+=P.moonCol*(8.f*sstep(.999945f,.999955f,m)*(.45f+.75f*t3(P.base,d*3.1f).x));
  if(d.y>0){v3 q=d*260.f;int x=(int)floorf(q.x),y=(int)floorf(q.y),z=(int)floorf(q.z);unsigned s=hash3(x,y,z);if(u01(s)>.9965f){v3 o=V(.3f+.4f*u01(pcg(s)),.3f+.4f*u01(pcg(s+1)),.3f+.4f*u01(pcg(s+2)));float r=len(q-V(x,y,z)-o);c+=V(.8f,.9f,1.f)*(sat(1-r*5.f)*.35f*u01(pcg(s+3)));}}
  return c;}
#define FOGS 1.35e-4f
#define FOGH 420.f
DV float fogTau(v3 ro,v3 rd,float t){float a=ro.y/FOGH;float dy=rd.y*t/FOGH;float k=fabsf(dy)<1e-4f?1.f:(1-expf(-dy))/dy;return FOGS*expf(-a)*t*k;}
DV v3 fogIn(v3 ro,v3 rd,float t,float jt){ // closed-form single scattering of the key light in thin haze + lamp beams
  v3 q=P.keyPos-ro;float b=dot(q,rd);float h=sqrtf(mx(0.f,dot(q,q)-b*b)+sq(P.keyRad*1.6f));float I=(atanf((t-b)/h)+atanf(b/h))/h;v3 c=ro+rd*clampf(b,0.f,t);
  v3 L=P.keyCol*(P.keyFog*FOGS*.09f*I*expf(-mx(0.f,c.y)/FOGH));
  v3 o=V(0,LAMP_Y,0);for(int i=0;i<2;i++){float a=P.beam+i*PI;v3 d=norm(V(sinf(a),-.012f,cosf(a)));v3 w=ro-o;float B=dot(rd,d),D=dot(rd,w),E=dot(d,w),den=1-B*B;float tc=den>1e-6f?(B*E-D)/den:0;float tcu=tc;tc=clampf(tc,0.f,t);float s=E+B*tc;v3 pc=ro+rd*tc;float s2=dot(pc-o,d);if(s2<=0&&den>.17f)continue;s2=mx(s2,0.f);float W=.75f+.016f*s2;v3 r=pc-o-d*s2;float rho2=dot(r,r);
      float ph=FOGS*.42f*(hg(-B,.45f)*2.6f+.08f);float wb=sstep(.08f,.17f,den);if(wb>0){float cut=(.5f+.5f*tanhf((t-tcu)*sqrtf(den)/W*1.2f))*(.5f+.5f*tanhf(tcu*sqrtf(den)/W*1.2f));float W2=.75f+.016f*mx(0.f,dot(ro+rd*tcu-o,d));v3 rr=ro+rd*tcu-o;float sa=dot(rr,d);float rh=dot(rr,rr)-sa*sa;if(sa>0)L+=P.lampCol*(wb*cut*expf(-rh/(W2*W2))/(W2*W2)*W2*1.7725f/sqrtf(den+.015f)*ph*expf(-sa/300.f));}if(wb<1){float tl=dot(o-ro,rd),h=sqrtf(mx(1.f,dot(o-ro,o-ro)-tl*tl));float a0=atanf(-tl/h),a1=atanf((t-tl)/h),I2=0;const int N=40;for(int k=0;k<N;k++){float an=a0+(a1-a0)*(k+jt)/N;float tt=h*tanf(an);v3 q=ro+rd*(tl+tt)-o;float sk=dot(q,d);if(sk<=0)continue;float w2=.75f+.016f*sk;I2+=expf(-(dot(q,q)-sk*sk)/(w2*w2))/(w2*w2)*expf(-sk/300.f)*(h*h+tt*tt)/h;}L+=P.lampCol*((1-wb)*I2*(a1-a0)/N*ph);}}
  {v3 w=o-ro;float b2=dot(w,rd);float h2=sqrtf(mx(0.f,dot(w,w)-b2*b2)+1.f);if(b2>0&&b2<t+4)L+=P.lampCol*(FOGS*.05f*(atanf((t-b2)/h2)+atanf(b2/h2))/h2);} // lamp-house glow
  return L;}
DV v3 envLook(v3 d,float lod){float el=mx(d.y,.0f);float u=atan2f(d.x,d.z)/(2*PI);float w=mx(.002f,lod);v3 c=V(0.f);float v=sqrtf(el);
  for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)c+=xyz(t2(P.env,u+i*w*.3f,clampf(v+j*w*.55f,.004f,.996f)));return c/9.f;}

// ---- impact waves on the sea ----
DV float boreH(float x,float z,float tp,float*foam){ // everything the impact does to the water height
  if(tp<=0)return 0;x-=IMPACT().x;z-=IMPACT().z;float r=sqrtf(x*x+z*z);float B=BORE_R(tp);if(r>B+60)return 0;float u=x/(r+1e-3f),w=z/(r+1e-3f);
  v4 n=t2(P.n2,u*.11f+.5f,w*.11f+.5f+tp*.004f);v4 n3=t2(P.n2,u*.53f+.2f,w*.53f+.7f+tp*.006f);float gr=sat(tp*.6f);float x0=r-B-((n.x-.5f)*58.f+(n.w-.5f)*26.f+(n3.x-.5f)*22.f)*gr;float A=12.f*expf(-tp*.17f)*sstep(0,.7f,tp)*mn(1.5f,.25f+1.3f*n.y+.9f*(n3.w-.3f))*sat(80.f/(r*.35f+50));
  float w1=x0>0?6.5f:17.f;float c=expf(-sq(x0/w1));float h=A*c;if(x0<0){float g=expf(x0/85.f);h+=A*.42f*(cosf(x0*.17f)-1)*g*sat(-x0/20.f)+A*.12f*sinf(x0*.41f+n.y*3)*g;}
  float cr=expf(-r*r/(34.f*34.f));h+=-16.f*cr*expf(-sq((tp-.5f)/.8f))+7.f*cr*sinf(tp*2.1f)*expf(-tp*.4f);
  if(foam){float a=x0;*foam=.95f*sstep(.25f,.8f,c)*(a<4?1.f:.6f)+(a<0?.75f*expf(a/70.f)+.35f*expf(a/260.f):0.f);}return h;}
DV float shockRough(float x,float z,float tp,float&wh){wh=0;if(tp<=0||tp>5)return 0;x-=IMPACT().x;z-=IMPACT().z;float r=sqrtf(x*x+z*z),a=r-SHOCK_R(tp);if(a>12)return 0;float f=a>0?expf(-sq(a/4.5f)):expf(a/38.f);wh=f*.85f*expf(-tp*.25f)+(a<0?.20f*expf(a/300.f)*expf(-tp*.3f):0);return f;}
DV void seaDisp(float qx,float qz,float lodm,float&h,float&dx,float&dz){h=dx=dz=0;for(int c=0;c<OC;c++){float L=P.ocL[c];float lod=log2f(mx(1.f,lodm*ON/L));if(lod>7.5f)continue;v4 a=tex2DLod<float4>(P.ocA[c],qx/L,qz/L,lod);h+=a.x;dx+=a.y;dz+=a.z;}}
DV float islCalm(float x,float z){return 1;}
DV float seaH(float x,float z,float lodm,v2*q){float qx=x,qz=z,h,dx,dz;for(int i=0;i<3;i++){seaDisp(qx,qz,lodm,h,dx,dz);qx=x-dx;qz=z-dz;}if(q)*q=V2(qx,qz);return h+boreH(x,z,P.tp,0);}
DV float hitSea(v3 ro,v3 rd,float tmax,v2&q){
  float hm=P.tp>0?17.f:7.5f;float t=0,t1=tmax;if(ro.y>hm){if(rd.y>=-1e-5f)return -1;t=(hm-ro.y)/rd.y;}if(t>tmax)return -1;
  if(rd.y<0){t1=mn(t1,(-9.f-ro.y)/rd.y);} if(t>5200.f){float tf=-ro.y/rd.y;if(rd.y<0&&tf<tmax){q=V2(ro.x+rd.x*tf,ro.z+rd.z*tf);return tf;}return -1;}
  t1=mn(t1,t+6500.f);float pd=1e9f,pt=t;
  for(int i=0;i<150&&t<=t1;i++){v3 p=ro+rd*t;float lodm=t*P.pix*1.2f;float d=p.y-seaH(p.x,p.z,lodm,0);
    if(d<0){float a=pt,b=t;for(int k=0;k<6;k++){float m=(a+b)*.5f;v3 pm=ro+rd*m;if(pm.y-seaH(pm.x,pm.z,lodm,0)<0)b=m;else a=m;}t=(a+b)*.5f;p=ro+rd*t;seaH(p.x,p.z,lodm,&q);return t;}
    pt=t;pd=d;t+=mx(mx(.12f,t*P.pix*1.5f),d*.62f/mx(.35f,fabsf(rd.y)*1.f+.25f));}
  if(rd.y<0){float tf=-ro.y/rd.y;if(tf<tmax){q=V2(ro.x+rd.x*tf,ro.z+rd.z*tf);return tf;}}return -1;}

DV float plumeShadow(v3 p,v3 l){if(!P.gasOn)return 1;float a,b;if(!boxHit(p,l,gasOrg(),gasOrg()+V(GX*GH,GY*GH,GZ*GH),a,b))return 1;float s=0;const int N=14;for(int i=0;i<N;i++){v3 u=toGas(p+l*(a+(b-a)*(i+.5f)/N));s+=tex3D<float>(P.plO,u.x,u.y,u.z);}return expf(-s*(b-a)/N*.7f);}

DV v3 shadeSolid(v3 p,v3 rd,float dist,int m,float t){
  float e=mx(.02f,dist*P.pix*.6f);int mm;v3 n=norm(V(mapAll(p+V(e,0,0),mm)-mapAll(p-V(e,0,0),mm),mapAll(p+V(0,e,0),mm)-mapAll(p-V(0,e,0),mm),mapAll(p+V(0,0,e),mm)-mapAll(p-V(0,0,e),mm)));
  v3 alb=V(.5f),em=V(0.f);float rough=.6f,f0=.04f;v3 g=n;v4 k=t3(P.base,p/7.f),k2=t3(P.base,p/2.1f);
  if(m==M_ROCK){float s=k.y*.6f+k2.y*.4f;v3 pn=n;float ee=.35f;auto B=[&](v3 q){return t3(P.base,q/5.f).y*.5f+t3(P.base,q/1.7f).y*.22f;};float b0=B(p);n=norm(n-(V(B(p+V(ee,0,0)),B(p+V(0,ee,0)),B(p+V(0,0,ee)))-V(b0))*1.5f);if(dot(n,rd)>0)n=pn;
    alb=mix(V(.045f,.042f,.040f),V(.16f,.145f,.125f),s*s*1.6f);float strat=t2(P.n2,p.y*.045f+k.w*.05f,.3f).x;alb*=.65f+.7f*strat;float grass=sstep(.72f,.9f,pn.y)*sstep(10.5f,13.5f,p.y+k.y*2.f);alb=mix(alb,V(.045f,.060f,.026f)*(.6f+.9f*k2.y),grass);
    float wet=1-sstep(3.f,8.5f,p.y+(k.w-.5f)*7.f);alb*=mix(1.f,.38f,wet);rough=mix(.75f,.24f,wet);}
  else if(m==M_TOWER){float y=p.y-LH_BASE;float a=atan2f(p.z,p.x);float st=t2(P.n2,a*.55f,y*.012f).x,st2=t2(P.n2,a*1.9f,y*.05f).w;alb=V(.74f,.72f,.67f)*(.72f+.4f*st);bool red=(y>8.5f&&y<15.5f)||(y>22.5f&&y<29.2f);if(red)alb=V(.42f,.040f,.030f)*(.75f+.45f*st);
    float gr=sstep(.55f,.8f,st2)*sstep(30.f,0.f,y);alb=mix(alb,V(.20f,.17f,.13f),gr*.55f);float cr=fr(y/.62f),off=floorf(y/.62f)*.5f;float bx=fr(a*4.f+off);float ln=mx(sstep(.06f,.0f,mn(cr,1-cr)),sstep(.05f,.0f,mn(bx,1-bx)));alb*=1-.22f*ln*sat(1.4f-dist/260.f);rough=.5f;}
  else if(m==M_METAL){alb=V(.045f,.048f,.052f);rough=.38f;f0=.18f;}
  else if(m==M_RED){alb=V(.34f,.030f,.024f);rough=.34f;}
  else if(m==M_ROOF){float w=fr(p.y*2.6f);alb=V(.075f,.080f,.092f)*(.6f+.5f*w)*(.7f+.6f*k2.y);rough=.42f;}
  else if(m==M_WALL){alb=V(.60f,.57f,.50f)*(.7f+.45f*k.y);}
  else if(m==M_WIN){em=V(1.f,.52f,.17f)*(.55f+.25f*k2.y)*1.1f;alb=V(.05f);rough=.1f;}
  else if(m==M_LENS){v3 v=-rd;float g0=0;for(int i=0;i<2;i++){float a=P.beam+i*PI;v3 d=norm(V(sinf(a),-.012f,cosf(a)));g0+=expf((dot(d,v)-1)*160.f)*160.f+expf((dot(d,v)-1)*9.f)*5.f;}return P.lampCol*(2.2e-4f*(1.5f+g0))*(.75f+.5f*fabsf(sinf(p.y*17.f)));}
  float ndv=mx(.03f,-dot(n,rd));v3 L=V(0.f);float a2=sq(rough*rough);
  auto lit=[&](v3 l,v3 E,float wd,float sh){float nl=dot(n,l);if(nl<=0||sh<=0)return;v3 h=norm(l-rd);float nh=sat(dot(n,h)),A=mn(1.f,a2+wd);float D=A/(PI*sq(nh*nh*(A-1)+1));float F=f0+(1-f0)*powf(1-sat(dot(h,l)),5);float Vv=.25f/(mix(ndv,1.f,rough*.5f)*mix(nl,1.f,rough*.5f)+.02f);L+=E*(nl*sh)*(alb*(1/PI)+V(mn(D*F*Vv,60.f)));};
  v3 o=p+g*mx(.06f,e*1.5f);
  {v3 l=P.keyPos+V(0,6,0)-p;float d2=dot(l,l);l=norm(l);lit(l,P.keyCol*(P.keyVis/(d2+400.f)),.004f,shadowSolid(o,l,140.f,14.f));}
  lit(P.moonDir,P.moonCol,.0005f,shadowSolid(o,P.moonDir,140.f,40.f)*plumeShadow(p,P.moonDir));
  if(P.flCol.x>0){v3 l=P.flPos-p;float d2=dot(l,l);lit(norm(l),P.flCol*.05f/d2,.05f,1.f);}
  float ao=1;{int q;ao*=sat(.25f+.75f*mapAll(p+g*.8f,q)/.8f);ao*=sat(.3f+.7f*mapAll(p+g*3.f,q)/3.f);ao*=m==M_ROCK?.6f+.6f*k.y:1.f;}
  v3 amb=mix(P.ambDn,P.ambUp,.5f+.5f*n.y);v3 rf=reflect(rd,n);v3 env=rf.y>0?envLook(norm(rf+V(0,.02f,0)),rough*.25f):P.ambDn*.4f;
  L+=(alb*(amb*1.5f+V(.004f,.0055f,.008f))*(m==M_ROCK?2.6f:1.f)+env*(f0+(1-f0)*powf(1-ndv,5)*(1-rough*.7f)))*ao;
  {v3 l=V(0,LAMP_Y,0)-p;float d2=dot(l,l);l=norm(l);if(p.y>LH_BASE+28)L+=alb*P.lampCol*(1.3e-4f*mx(0.f,dot(n,l)*.7f+.3f)/(d2+.6f));} // lantern spill on the gallery
  {v3 l=V(-10.f,17,-4.f)-p;float d2=dot(l,l);if(d2<400)L+=alb*V(1.f,.5f,.18f)*(.9f*mx(0.f,dot(n,norm(l)))/(d2+4.f));}
  return L+em;}

DV v3 shadeLite(v3 p,int m){int mm;float e=.15f;v3 n=norm(V(mapAll(p+V(e,0,0),mm)-mapAll(p-V(e,0,0),mm),mapAll(p+V(0,e,0),mm)-mapAll(p-V(0,e,0),mm),mapAll(p+V(0,0,e),mm)-mapAll(p-V(0,0,e),mm)));
  v3 alb=m==M_TOWER?V(.62f,.45f,.42f):m==M_ROCK?V(.06f,.055f,.05f):V(.2f);v3 l=P.keyPos-p;float d2=dot(l,l);l=norm(l);return alb*(mix(P.ambDn,P.ambUp,.5f+.5f*n.y)+P.keyCol*(mx(0.f,dot(n,l))/(PI*(d2+400.f)))+P.moonCol*(mx(0.f,dot(n,P.moonDir))/PI));}

DV v3 shadeSea(v3 p,v2 q,v3 rd,float dist,float t,float tm,Rng&R,float jit){
  float sx=0,sz=0,var=.0012f,foam=0;float foot=dist*P.pix/sqrtf(mx(.02f,fabsf(rd.y)));float lap=0;
  for(int c=0;c<OC;c++){float L=P.ocL[c];float lod=log2f(mx(1.f,foot*ON/L));v4 b=tex2DLod<float4>(P.ocB[c],q.x/L,q.y/L,lod);sx+=b.x;sz+=b.y;var+=mx(0.f,b.z-b.x*b.x-b.y*b.y)*.5f;foam+=tex2DLod<float4>(P.ocA[c],q.x/L,q.y/L,lod).w*(c==0?1.f:c==1?.8f:.35f);}
  float bf=0,h=0;if(P.tp>0){float e=mx(.6f,foot);h=boreH(p.x,p.z,P.tp,&bf);sx+=(boreH(p.x+e,p.z,P.tp,0)-h)/e;sz+=(boreH(p.x,p.z+e,P.tp,0)-h)/e;}
  float wh,rg=shockRough(p.x,p.z,P.tp,wh);var+=rg*.05f;
  float f1=mx(0.f,1-foot/3.f);v4 a=t2(P.n2,q.x/39.f,q.y/39.f),b=t2(P.n2,q.x/11.3f+.4f,q.y/11.3f+.2f),d=t2(P.n2,q.x/3.7f,q.y/3.7f),big=t2(P.n2,q.x/420.f,q.y/420.f);float pat=(a.z*.55f+b.z*.45f+d.z*.3f*f1)*1.15f;float br=a.x*.5f+b.w*.5f;
  // surf around the islet
  float rk=1e3f;if(fabsf(p.x)<50&&fabsf(p.z)<50){rk=rockD(V(p.x,mx(p.y,-1.f),p.z));}float surf=0;{float ri=len(V2(p.x,p.z*1.1f));if(ri<95){float sh=sat(1-rk/9.f);surf=mx(sh*1.05f,sstep(95.f,38.f,ri)*.42f)*(.72f+.28f*sinf(t*1.3f+ri*.13f+a.x*7.f));}}
  float cov=foam*1.0f+bf*1.25f+wh*.8f+surf;float fm=sstep(.32f,.95f,cov*(.45f+.75f*pat+.35f*br)+sq(sat(cov-.55f))*.8f);fm=mx(fm*.92f,sat(cov-.3f)*.25f*(.5f+br));
  v3 n=norm(V(-sx,1,-sz));float ndv=-dot(n,rd);if(ndv<.04f){n=norm(n-rd*(.05f-ndv));ndv=mx(.02f,-dot(n,rd));}
  v3 shp=p+V(0,.3f,0);v3 L=V(0.f);
  v3 lk=P.keyPos-p;float dk2=dot(lk,lk)+sq(P.keyRad*.6f);lk=norm(lk);v3 Ek=P.keyCol*(P.keyVis/dk2);if(fabsf(p.x)<150&&p.z<60&&p.z>-420)Ek*=shadowSolid(shp,lk,260.f,10.f);
  float ms=plumeShadow(p,P.moonDir);{v3 g=(p+P.moonDir*620.f/P.moonDir.y*1.f-CWIND*t-moonGOrg())/moonGExt();ms*=.12f+.88f*msT(t3(P.tauMoon,g).x,1.f)/msT(0,1.f);}
  if(fabsf(p.x)<140&&fabsf(p.z)<160)ms*=shadowSolid(shp,P.moonDir,200.f,30.f);v3 Em=P.moonCol*ms;
  // body: light scattered back up out of the water
  v3 sc=V(.0022f,.0068f,.0092f);float crest=sat((p.y+1.f)/6.f);v3 body=sc*(mix(P.cUp,P.ambUp,.4f)*3.0f+Em*mx(.0f,P.moonDir.y)*.6f+Ek*mx(.02f,lk.y+.12f)*.5f);
  body+=sc*Ek*(powf(sat(-dot(V(lk.x,0,lk.z),n)*.0f+dot(rd,lk)),3.f)*crest*2.4f);
  if(P.uw>0){v3 u=p-IMPACT();float r=len(V2(u.x,u.z));body+=mix(V(.9f,.34f,.06f),V(.05f,.45f,.42f),sat(r/120.f))*(P.uw*(expf(-r/22.f)*9.f+expf(-r/55.f)*1.4f)*(.4f+1.2f*a.x));}
  // reflection with a stochastically chosen micro-normal
  float s=sqrtf(var*.55f);v3 mn_=norm(V(-sx+R.n()*s,1,-sz+R.n()*s));if(dot(mn_,rd)>-.02f)mn_=n;v3 r=reflect(rd,mn_);if(r.y<.015f){r.y=.015f+.4f*fabsf(r.y);r=norm(r);}
  float F=.02f+.98f*powf(1-mx(.02f,-dot(mn_,rd)),5);F*=1/(1+3.5f*sqrtf(var));v3 refl=V(0.f);
  if(F>.012f){refl=envLook(r,mn(.05f,sqrtf(var)*.12f));float tmx=2600;int m;v3 so=p+V(0,.25f,0);float ts=-1;if(fabsf(p.x)<260&&p.z<140&&p.z>-420){ts=hitSolid(so,r,400.f,m);if(ts>0){refl=m==M_LENS?P.lampCol*.004f:(m==M_WIN?V(1,.5f,.17f)*.6f:shadeLite(so+r*ts,m));tmx=ts;}}
    Vol v=march(so,r,tmx,tm,jit,VTRAIL|VPLUME,dist>700?3.2f:2.4f);refl=refl*v.T+v.L*(P.tp<0?P.keyVis:1.f);
    }
  L=body*(1-F)+refl*F;
  auto spec=[&](v3 l,v3 E,float wd){v3 hv=norm(l-rd);float nh=dot(n,hv),nl=dot(n,l);if(nl<=0||nh<=0)return;float s2=(var+wd)*2.f;float tn=(1-nh*nh)/(nh*nh);float D=expf(-tn/s2)/(PI*s2*nh*nh*nh*nh);float Fr=.02f+.98f*powf(1-sat(dot(hv,l)),5);L+=E*mn(D*Fr*.25f/mx(.08f,ndv),40.f)*(1-fm*.8f);};
  spec(P.moonDir,Em*.20f,.0006f);spec(lk,Ek,sq(P.keyRad*.7f)/dk2);
  // foam: rough white scatterer
  v3 fa=V(.62f,.66f,.68f)*(.55f+.6f*br);v3 fl=P.ambUp*1.0f+Em*(mx(0.f,dot(n,P.moonDir))*.32f+.05f)+Ek*(mx(0.f,dot(n,lk))*.24f+sat(lk.y+.3f)*.05f);L=mix(L,fa*fl,sat(fm));
  if(P.flCol.x>0){v3 l=P.flPos-p;float d2=dot(l,l);spec(l/sqrtf(d2),P.flCol*(.35f/d2),.05f);L+=P.flCol*(.02f*F/d2);}
  return L;}

// condensation dome + refraction at the blast front
DV void shockDome(v3 ro,v3&rd,float tp,float tmax,v3&L,float&tau){L=V(0.f);tau=0;if(tp<=0||tp>2.6f)return;float R=SHOCK_R(tp);v3 q=ro-IMPACT();float b=dot(q,rd),c=dot(q,q)-R*R,D=b*b-c;if(D<=0)return;D=sqrtf(D);v3 rd0=rd;float w=9.f+R*.02f;float am=sstep(0,.12f,tp)*expf(-sq(tp/.60f));
  for(int i=0;i<2;i++){float t=i?-b+D:-b-D;if(t<=0||t>tmax)continue;v3 p=ro+rd0*t;if(p.y<0)continue;v3 n=(p-IMPACT())/R;float mu=fabsf(dot(n,rd0));v4 k=t3(P.base,n*1.15f+V(0,.2f,0)),k2=t3(P.base,p/70.f);float dn=(.45f+.9f*k.y)*(.6f+.7f*k2.y);dn*=dn;float ta=am*.050f*mn(1/mx(mu,.16f),6.f)*dn*sstep(0.f,30.f,p.y)*(1-.35f*sat(p.y/R));
    v3 l=norm(IMPACT()-p);v3 S=P.keyCol*(hg(dot(rd0,l),.25f)*1.0f/(R*R+600))+P.ambUp*.7f+P.moonCol*.07f;L+=S*ta*expf(-tau);tau+=ta;
    if(i==0){float bend=.008f*expf(-tp*.9f)*mn(1/mx(mu,.12f),7.f)*.35f;rd=norm(rd-(n-rd*dot(n,rd))*bend*(1/(1+t*.0004f)));}}}

DV v3 trace(v3 ro,v3 rd,float t,Rng&R,float jit,float&depth){
  v3 dL;float dT;shockDome(ro,rd,t-T_IMP,1e9f,dL,dT);
  int m;float ts=hitSolid(ro,rd,1e9f,m);v2 q;float tw=hitSea(ro,rd,ts>0?ts:1e9f,q);float th=1e9f;v3 L;
  if(tw>0){th=tw;v3 p=ro+rd*tw;L=shadeSea(p,q,rd,tw,t,t,R,jit);}
  else if(ts>0){th=ts;L=shadeSolid(ro+rd*ts,rd,ts,m,t);}
  else L=sky(rd);
  if(th>1e8f||th>3000)if(rd.y>0||th>1e8f){}
  if(t<T_IMP){v3 M=metPos(t)-ro;float b=dot(M,rd);v3 c=rd*b-M;float r=7.f+1.6f*(t3(P.base,norm(c-rd*4.f)*.35f).y);float dd=dot(c,c);if(b>0&&b<th&&dd<r*r){float tt=b-sqrtf(r*r-dd);v3 n=(ro+rd*tt-metPos(t))/r;v4 k=t3(P.base,n*.33f+V(t*.05f,0,0));float hot=sat(.35f+.9f*dot(n,METD())+(k.y-.4f)*1.2f);L=blackbody(1500+2300*hot)*(8.f+420.f*hot*hot);th=tt;}
    else if(b>0&&b<th){float sh=expf(-dd/(15.f*15.f));L+=blackbody(3500)*(24.f*sh*P.keyFog);}}
  Vol v=march(ro,rd,mn(th,17000.f),t,jit,VCLOUD|VTRAIL|VPLUME|VMIST|VISL,1.f);
  // haze: attenuate surface by its own distance and volumes by their mean depth
  float fs=expf(-fogTau(ro,rd,mn(th,30000.f))),fv=expf(-fogTau(ro,rd,mn(v.d,30000.f)));v3 fc=mix(P.cUp,P.ambUp,.32f)*.55f+V(.0010f,.0014f,.0020f);
  L=(L*fs+fc*(1-fs))*v.T+v.L*fv+fc*((1-fv)*(1-v.T));
  if(dT>0)L=L*expf(-dT)+dL;
  L+=fogIn(ro,rd,mn(mn(th,v.T<.5f?v.d:1e9f),20000.f),jit);depth=mn(th,v.T<.3f?v.d:1e9f);
  return L;}
