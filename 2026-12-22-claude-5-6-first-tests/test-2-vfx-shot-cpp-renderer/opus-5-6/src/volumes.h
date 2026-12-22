// volumes.h - procedural storm clouds, meteor trail, simulated plume, sea mist; and one marcher that composites them all in depth order.
#pragma once
#include "scene.h"
#include "noise.h"
#define CB0 500.f
#define CB1 2050.f
#define CWIND V(9.f,0.f,-4.f)
DV float holeMask(v3 p,float t,float&rim){ // the meteor tears a tunnel through the cloud; returns multiplicative density
  rim=0;v3 q=p-IMPACT();v3 d=METD();float s=-dot(q,d);float a=t-(T_IMP-s/SPD());if(a<0.f)return 1.f;v3 r=q+d*s;float rr=len(r);if(rr>230)return 1.f;
  v3 w=xyz(t3(P.curl,p/260.f))*26.f;rr=len(r+w);float R=14.f+74.f*(1-expf(-1.15f*a));float m=sstep(R*.55f,R*1.12f,rr);rim=expf(-sq((rr-R*1.25f)/(8.f+R*.22f)))*sat(a*3.f);return m;}
// returns extinction (1/m)
DV float cloud(v3 p,float t,int lod){
  if(p.y<CB0||p.y>CB1)return 0;float rim=0,hm=lod>=0?holeMask(p,t,rim):1.f;if(hm<=0.f)return 0;
  p=p-CWIND*t;v4 c=t2(P.n2,p.x/15000.f+.13f,p.z/15000.f+.41f),c2=t2(P.n2,p.x/5200.f+.37f,p.z/5200.f+.11f);
  float cov=sat((c.x-.30f)*1.5f+(c2.w-.5f)*.75f);
  // a break in the overcast on the right where the moon sits
  {float gx=(p.x-1500.f)/900.f,gz=(p.z-2300.f)/1500.f;cov*=1.f-.80f*expf(-(gx*gx+gz*gz));}
  cov=mx(cov,.62f*expf(-(sq((p.x+500)/1100.f)+sq((p.z-1000)/900.f)))); // make sure there is storm where the meteor arrives
  if(cov<.02f)return 0;
  float base=640.f+(c2.x-.5f)*260.f-90.f*cov;float th=260.f+1150.f*cov*cov;float h=(p.y-base)/th;if(h<-.12f||h>1.f)return 0;
  float prof=sstep(-.10f,.10f,h)*(1-sstep(.45f,1.f,h));
  v4 n=t3(P.base,p/1650.f+V(.1f,.3f,.7f));float d=n.x*.62f+n.y*.38f;
  d=sat((d-(1.f-cov*1.02f)*.72f)*2.6f)*prof;if(d<=.001f)return 0;
  if(lod<2){v3 w=xyz(t3(P.curl,p/620.f));v3 q=p+w*70.f;v4 m=t3(P.base,q/470.f+V(0,t*.004f,0));float e=1-(m.y*.75f+m.z*.25f);
    float under=1-sstep(.0f,.25f,h);d=sat(remap(d,e*mix(.62f,.40f,under),1.f,0.f,1.f));
    if(lod<1&&d>0.f){v4 k=t3(P.base,(q+w*14.f)/128.f+V(0,t*.012f,0));float e2=1-(k.y*.6f+k.z*.4f);d=sat(remap(d,e2*.34f*(1-d*.6f),1.f,0.f,1.f));}}
  else d*=.62f;
  d=sat(d*2.2f);d=d*hm+d*rim*1.1f;return d*.050f;}
DV float msT(float tau,float mu){ // Wrenninge-style multiple-scattering octaves folded with a two-lobe phase function
  float r=0,a=1,b=1,g=.72f;for(int i=0;i<4;i++){r+=a*expf(-b*tau)*(.75f*hg(mu,g)+.25f*hg(mu,-.25f*g));a*=.62f;b*=.30f;g*=.5f;}return r;}
DV v3 cloudLight(v3 p,v3 rd,float t,float sg,int lod){
  v3 L=V(0.f);
  {v3 l=P.moonDir;float loc=0,off=0;if(lod==0){loc=cloud(p+l*18.f,t,1)*26.f+cloud(p+l*48.f,t,1)*38.f;off=66.f;}
   v3 g=(p+l*off-CWIND*t-moonGOrg())/moonGExt();float tau=loc+t3(P.tauMoon,g).x;L+=P.moonCol*msT(tau,dot(rd,l));}
  {v3 l=P.keyPos-p;float d2=dot(l,l),d=sqrtf(d2);l=l/d;v3 g=(p-keyGOrg())/keyGExt();float w=sstep(0,.06f,g.x)*sstep(1,.94f,g.x)*sstep(0,.06f,g.z)*sstep(1,.94f,g.z);
   float tau=mix(d*.012f,t3(P.tauKey,g).x,w);if(lod==0&&d>60&&d<1500)tau+=cloud(p+l*14.f,t,1)*22.f;
   L+=P.keyCol*(msT(tau,dot(rd,l))/(d2+sq(P.keyRad)*2.f));}
  if(P.flCol.x>0){v3 l=P.flPos-p;float d2=dot(l,l),d=sqrtf(d2);v3 g=(p-keyGOrg())/keyGExt();float tau=d*.006f;(void)g;L+=P.flCol*(msT(tau,dot(rd,l/d))/(d2+90.f*90.f));}
  float h=sat((p.y-600)/1100.f);L+=mix(P.cDn,P.cUp,h)*(.35f+.65f*expf(-sg*22.f));
  return L;}

// ------- meteor trail: gas laid down along the flight path, then left to billow --------
#define TRAIL_L 1500.f
DV bool trail(v3 p,float t,float px,float&sig,float&em,float&age){
  sig=em=0;v3 D=METD(),I=IMPACT();v3 q=p-I;float s=-dot(q,D);if(s<-4)return false;float a=t-(T_IMP-s/SPD());age=a;if(a<-.02f)return false;a=mx(a,0.f);
  v3 W=WIND*a+V(0,1,0)*(7.f*a/(1+.25f*a));q-=W;q+=D*(-SPD()*.055f*(1-expf(-7.f*a)));s=-dot(q,D);v3 r=q+D*s;
  float R=8.5f+15.f*(1-expf(-3.2f*a))+8.5f*powf(a+1e-4f,.75f);float yb=I.y+s*(-D.y);float col=expf(-sq((yb-585.f)/75.f))*(1-expf(-2.2f*a));R*=1+.75f*col;float r0=len(r);if(r0>R*2.1f+6)return false;
  float am=17.f*(1-expf(-.9f*a));v3 w1=xyz(t3(P.curl,q/210.f+V(0,-.015f*a,0)))*am*1.4f;v3 w2=xyz(t3(P.curl,q/62.f+V(.02f*a,0,0)))*am*.55f+xyz(t3(P.curl,q/27.f))*3.6f*(1-expf(-7.f*a));
  v3 qq=q+w1+w2;s=-dot(qq,D);r=qq+D*s;float rr=len(r)/R;if(rr>1.45f)return false;
  float st=expf(-a*3.f);v3 nq=qq+D*(s*.62f*st);                               // flames are drawn out along the path near the head
  v4 n=t3(P.base,nq/118.f),m=t3(P.base,nq/37.f+V(0,a*.02f,0));float f=n.y*.62f+n.z*.18f+m.y*.32f;if(px<.9f){v4 k=t3(P.base,nq/12.5f);f+=(k.y-.5f)*.16f;}
  float dn=sat((1.12f-rr*rr-(1-f)*1.55f)*2.4f);float thin=powf(9.f/R,1.55f)*3.0f*(1+1.6f*col);
  float brk=sstep(.18f,.42f,t2(P.n2,s/1400.f,.23f).x+.18f*expf(-a));             // uneven burn: gaps and knots along the trail
  sig=dn*mn(.32f,thin*.17f)*mix(1.f,.35f+.65f*brk,sat(a*.8f));sig*=1.7f*expf(-mx(0.f,a-4.f)*.07f);
  em=dn*expf(-a*5.2f)*(1.35f-.8f*rr)*(.5f+f);
  return sig>1e-5f;}
DV v3 trailEmit(float em){if(em<.012f)return V(0.f);float e=sat(em);float K=1050.f+2500.f*powf(e,.55f);return blackbody(K)*(260.f*e*e+14.f*e*e*0+3.0f*powf(e,.9f));}

// ------- simulated plume --------
DV v3 toGas(v3 p){return (p-gasOrg())/V(GX*GH,GY*GH,GZ*GH);} DV v3 toSpr(v3 p){return (p-sprOrg())/V(SX*SH,SY*SH,SZ*SH);}
DV void plume(v3 p,float&gas,float&T,float&spr,bool hi=true){spr=tex3D<float>(P.spray,toSpr(p).x,toSpr(p).y,toSpr(p).z);v3 q=p-V(0,P.tp*7.f,0);float gw=sat(P.tp*.9f)*mix(.38f,1.f,sstep(12.f,65.f,p.y));q=p+(xyz(t3(P.curl,q/126.f))*(15.f+4.5f*P.tp)+xyz(t3(P.curl,(q+V(0,P.tp*2.f,0))/47.f))*(7.f+1.6f*P.tp))*gw;v3 g=toGas(q);v4 s=t3(P.gas,g);
  T=s.x;gas=s.y;if(gas>.004f&&hi){v4 k=t3(P.base,(q-V(0,P.tp*2.f,0))/64.f),k2=t3(P.base,(q-V(0,P.tp*3.f,0))/21.f);float e=1-(k.y*.62f+k2.y*.38f);float g0=gas;gas=mx(0.f,gas-(e*1.05f-.12f)*mn(.62f,.25f+g0))*1.75f;T*=.55f+.9f*sat(1.35f-e*1.3f);}
  gas=mn(gas,2.f)*.16f;}
DV v3 fireEmit(float T){if(T<.105f)return V(0.f);float e=sat((T-.10f)*1.15f);float K=1000.f+1850.f*powf(e,.85f);return blackbody(K)*(7.5f*e*e*e+1.0f*e*e);} // per metre at full density
// lamp beam intensity at p (two opposed gaussian pencils)
DV float beamAt(v3 p){v3 o=V(0,LAMP_Y,0);v3 q=p-o;float r=0;for(int i=0;i<2;i++){float a=P.beam+i*PI;v3 d=norm(V(sinf(a),-.012f,cosf(a)));float s=dot(q,d);if(s<=0)continue;float w=.75f+.016f*s;float rho2=dot(q,q)-s*s;r+=expf(-rho2/(w*w)-s/170.f)/(w*w);}return r;}
// airborne mist: shock-front spray wall and wind-torn bore crest
DV float mistDens(v3 p,float tp,float&ds){float x=p.x-IMPACT().x,z=p.z-IMPACT().z,r=sqrtf(x*x+z*z);float R=SHOCK_R(tp),B=BORE_R(tp);
  float a=r-R,b=r-B;ds=mx(2.2f,mn(fabsf(a+8.f)-22.f,fabsf(b)-24.f)*.6f);float d=0;
  if(a<14&&a>-170){v4 n=t3(P.base,V(p.x,p.y*1.5f,p.z)/34.f);float f=a>0?expf(-sq(a/5.f)):expf(a/24.f)+.10f*expf(a/90.f);float hh=2.5f+9.f*sat(-a/22.f)+4.f*n.x;v4 n4=t3(P.base,V(p.x,p.y,p.z)/12.5f+V(.3f,0,0));float tx=n.y*.55f+n4.y*.45f;d+=f*expf(-p.y/hh)*sat(tx*3.f-1.05f)*.070f*expf(-tp*.35f)*sstep(0,.12f,tp);}
  if(fabsf(b)<45){v4 n=t3(P.base,V(p.x,p.y,p.z)/21.f-V(0,0,0));float f=b>0?expf(-sq(b/5.f)):expf(b/16.f);d+=f*expf(-mx(0.f,p.y-2.f)/4.5f)*sat(n.y*2.f-.62f)*.16f*expf(-tp*.12f)*sstep(.3f,.9f,tp);}
  return d;}

DV bool boxHit(v3 o,v3 d,v3 a,v3 b,float&t0,float&t1){v3 i=V(1/(fabsf(d.x)<1e-8f?1e-8f:d.x),1/(fabsf(d.y)<1e-8f?1e-8f:d.y),1/(fabsf(d.z)<1e-8f?1e-8f:d.z));v3 u=(a-o)*i,v=(b-o)*i;
  t0=mx(mx(mn(u.x,v.x),mn(u.y,v.y)),mx(mn(u.z,v.z),0.f));t1=mn(mn(mx(u.x,v.x),mx(u.y,v.y)),mx(u.z,v.z));return t1>t0;}
DV bool cylHit(v3 o,v3 d,v3 c,v3 ax,float R,float&t0,float&t1){v3 oc=o-c;v3 a=d-ax*dot(d,ax),b=oc-ax*dot(oc,ax);float A=dot(a,a),B=dot(a,b),C=dot(b,b)-R*R;float D=B*B-A*C;if(D<=0||A<1e-9f)return false;D=sqrtf(D);t0=mx(0.f,(-B-D)/A);t1=(-B+D)/A;return t1>t0;}
#define VCLOUD 1
#define VTRAIL 2
#define VPLUME 4
#define VMIST 8
#define VISL 16
struct Vol{v3 L;float T,d;};
DV float rockD(v3 p);
DV Vol march(v3 ro,v3 rd,float tmax,float t,float jit,int fl,float q){
  fl&=~P.vmask;Vol o;o.L=V(0.f);o.T=1;float dw=0,ds_=0;float a[5],b[5];for(int i=0;i<5;i++){a[i]=1e9f;b[i]=-1;}
  if(fl&VCLOUD){float t0,t1;if(fabsf(rd.y)<1e-5f)rd.y=1e-5f;t0=(CB0-ro.y)/rd.y;t1=(CB1-ro.y)/rd.y;if(t0>t1){float s=t0;t0=t1;t1=s;}t0=mx(t0,0.f);t1=mn(t1,mn(tmax,17000.f));if(t1>t0){a[0]=t0;b[0]=t1;}}
  if(fl&VTRAIL){float t0,t1;if(cylHit(ro,rd,IMPACT()+WIND*mn(t*.5f,3.f)+V(0,8,0),METD(),150.f,t0,t1)){t1=mn(t1,tmax);if(rd.y<-1e-4f)t1=mn(t1,-ro.y/rd.y);if(t1>t0){a[1]=t0;b[1]=t1;}}}
  if((fl&VPLUME)&&P.gasOn){float t0,t1;if(boxHit(ro,rd,gasOrg(),gasOrg()+V(GX*GH,GY*GH,GZ*GH),t0,t1)){t1=mn(t1,tmax);if(t1>t0){a[2]=t0;b[2]=t1;}}}
  if((fl&VMIST)&&P.tp>0&&P.tp<9.f){float t0=0,t1=tmax;float yt=26.f;if(ro.y>yt){if(rd.y<-1e-4f)t0=(yt-ro.y)/rd.y;else t0=1e9f;}else if(rd.y>1e-4f)t1=mn(t1,(yt-ro.y)/rd.y);t1=mn(t1,1600.f);if(t1>t0){a[3]=t0;b[3]=t1;}}
  if((fl&VISL)&&P.islOn){float t0,t1;if(boxHit(ro,rd,islOrg(),islOrg()+V(IX*IH,IY*IH,IZ*IH),t0,t1)){t1=mn(t1,tmax);if(t1>t0){a[4]=t0;b[4]=t1;}}}
  float x=1e9f;for(int i=0;i<5;i++)if(b[i]>a[i])x=mn(x,a[i]);if(x>=tmax)return o;
  float muM=dot(rd,P.moonDir);bool dense=false;int miss=0,im=0,pm=0;
  for(int it=0;it<1400&&x<tmax;it++){
    float ds=1e9f;bool act[5];float nxt=1e9f;for(int i=0;i<5;i++){act[i]=x>=a[i]-1e-3f&&x<b[i];if(!act[i]&&a[i]>x)nxt=mn(nxt,a[i]);}
    if(!(act[0]||act[1]||act[2]||act[3]||act[4])){if(nxt>=tmax)break;x=nxt+1e-3f;continue;}
    v3 pc=ro+rd*x;float px=x*P.pix;
    if(act[0])ds=mn(ds,mx(10.f,x*.0062f)*q*(dense?1.f:3.f));
    if(act[1]){v3 qq=pc-IMPACT();float s=-dot(qq,METD());float ag=mx(0.f,t-(T_IMP-s/SPD()));v3 r=qq-WIND*ag-V(0,1,0)*(7.f*ag/(1+.25f*ag));r=r-METD()*dot(r,METD());float R=8.5f+15.f*(1-expf(-3.2f*ag))+8.5f*powf(ag+1e-4f,.75f);float yb=IMPACT().y-s*METD().y;R*=1+.75f*expf(-sq((yb-585.f)/75.f))*(1-expf(-2.2f*ag));float e=len(r)-R*1.7f-5;
      if(s<-60||t-(T_IMP-s/SPD())<-.12f){ds=mn(ds,mx(6.f,e*.5f));}else if(e>4)ds=mn(ds,mx(4.f,e*.8f));else ds=mn(ds,mx(1.3f,mn(.075f*R,4.2f))*q);}
    if(act[2]){v3 g=toGas(pc);float oc=tex3D<float>(P.plO,g.x,g.y,g.z);ds=mn(ds,oc>1e-4f?(pm>3?3.2f:oc<.006f?2.5f:1.6f)*(o.T<.35f?1.5f:1.f)*q:7.f);}
    if(act[3]){float d;mistDens(pc,P.tp,d);ds=mn(ds,d*q);}
    if(act[4])ds=mn(ds,(im>2?2.4f:.75f)*q);
    ds=mn(ds,mx(nxt-x,.05f));ds=mn(ds,tmax-x+.01f);float xs=x+ds*jit;v3 p=ro+rd*xs;float sT=0;v3 S=V(0.f); // S = sigma_s*L + emission
    if(act[0]){int lod=q>1.5f?1:(xs>7500?1:0);float s=cloud(p,t,lod);if(s>0&&!dense){dense=true;miss=0;continue;}if(s<=0&&dense&&++miss>5)dense=false;if(s>0){miss=0;sT+=s;S+=cloudLight(p,rd,t,s,q>1.5f?1:0)*(s*.995f);}}
    if(act[1]){float s,e,ag;if(trail(p,t,px,s,e,ag)){sT+=s;v3 l=P.keyPos-p;float d2=dot(l,l),d=sqrtf(d2);l=l/d;
        float s2,e2,a2;v3 L=P.ambUp*.55f;float occ=0;if(trail(p+P.moonDir*7.f,t,1.f,s2,e2,a2))occ+=s2*12.f;if(q<1.5f&&trail(p+P.moonDir*20.f,t,1.f,s2,e2,a2))occ+=s2*20.f;L+=P.moonCol*msT(occ,muM);
        float ok=s*4.f;if(trail(p+l*6.f,t,1.f,s2,e2,a2))ok+=s2*10.f;if(trail(p+l*20.f,t,1.f,s2,e2,a2))ok+=s2*20.f;L+=P.keyCol*((P.tp<0?.34f:1.f)*msT(ok+d*.0012f,dot(rd,l))/(d2+900.f));
        if(t<T_IMP+.2f&&ag>0&&ag<2.5f)L+=V(1.f,.36f,.09f)*(1.7f*expf(-ag*3.0f)*expf(-s*6.f)); // glow of the burning column itself
        S+=L*(s*.72f)+trailEmit(e)*mn(s*3.f,.20f);}}
    if(act[2]){float g,T,w;plume(p,g,T,w);float s=g+w;if(s<=2e-4f)pm++;else pm=0;if(s>1e-5f){sT+=s;v3 u=toGas(p);v4 lt=t3(P.plL,u),tu=t3(P.plT,u);
        v3 lk=norm(P.keyPos+V(0,10,0)-p);float g2,T2,w2,locM=0,locK=0;if(s>.008f){plume(p+P.moonDir*3.f,g2,T2,w2,false);locM=(g2+w2)*4.f;plume(p+lk*3.f,g2,T2,w2,false);locK=(g2+w2)*3.2f;if(q<1.5f){plume(p+lk*10.f,g2,T2,w2);locK+=(g2+w2*.6f)*7.f;}}
        v3 L=xyz(lt)*(.13f+1.35f*expf(-locK*1.1f))+P.moonCol*msT(tu.x*.8f+locM,muM)+P.ambUp*(.55f+.55f*expf(-tu.y*.30f));
        L+=P.lampCol*(beamAt(p)*.0075f*expf(-tu.z*.6f)*(.4f+.6f*expf(-s*4.f)));
        if(P.flCol.x>0){v3 l=P.flPos-p;L+=P.flCol*(.08f/(dot(l,l)));}
        S+=L*(g*mix(.975f,.86f,sat(T*2.5f))+w*.985f)+fireEmit(T)*mn(g*6.f+.02f*sat(T*4.f),1.f)*.55f;}}
    if(act[3]){float d;float s=mistDens(p,P.tp,d);if(s>1e-5f){sT+=s;v3 l=P.keyPos-p;float d2=dot(l,l);l=norm(l);S+=(P.ambUp*.8f+P.moonCol*msT(s*8.f,muM)*1.2f+P.keyCol*(msT(s*8.f,dot(rd,l))/(d2+400.f)))*s;}}
    if(act[4]){v3 u=(p-islOrg())/V(IX*IH,IY*IH,IZ*IH);float s=tex3D<float>(P.isl,u.x,u.y,u.z);if(s<=1e-5f)im++;else{if(im>2){im=0;continue;}im=0;v3 lq=norm(P.keyPos-p);float sh=1;for(int k=0;k<7;k++)sh=mn(sh,sat(.35f+rockD(p+lq*(1.2f+2.6f*k*(1+.25f*k)))*.8f));sT+=s;v3 l=P.keyPos-p;float d2=dot(l,l);l=norm(l);S+=(P.ambUp*.9f+P.moonCol*msT(s*5.f,muM)+P.keyCol*(sh*P.keyVis*msT(s*5.f,dot(rd,l))/(d2+400.f)))*s;}}
    if(sT>1e-6f){float Tr=expf(-sT*ds);v3 dL=S*((1-Tr)/sT);o.L+=dL*o.T;float w=o.T*(1-Tr);dw+=w*xs;ds_+=w;o.T*=Tr;if(o.T<.006f){o.T=0;break;}}
    x+=ds;}
  o.d=ds_>1e-5f?dw/ds_:tmax;return o;}

// ------- light-transport caches --------
__global__ void kTauMoon(cudaSurfaceObject_t s){int x=blockIdx.x*blockDim.x+threadIdx.x,z=blockIdx.y*blockDim.y+threadIdx.y;if(x>=MX_||z>=MZ_)return;
  for(int y=0;y<MY_;y++){v3 p=moonGOrg()+moonGExt()*V((x+.5f)/MX_,(y+.5f)/MY_,(z+.5f)/MZ_);float tau=0,st=14.f,d=0;for(int i=0;i<40;i++){float s=st*.5f+d;v3 q=p+P.moonDir*s;if(q.y>CB1)break;tau+=cloud(q,0,-1+2*0)*st;d+=st;st*=1.09f;}surf3Dwrite(toH(tau),s,x*2,y,z);}}
__global__ void kTauKey(cudaSurfaceObject_t s,float t){int x=blockIdx.x*blockDim.x+threadIdx.x,z=blockIdx.y*blockDim.y+threadIdx.y;if(x>=KX||z>=KZ)return;
  for(int y=blockIdx.z;y<KY;y+=gridDim.z){v3 p=keyGOrg()+keyGExt()*V((x+.5f)/KX,(y+.5f)/KY,(z+.5f)/KZ);v3 l=P.keyPos-p;float d=len(l);float tau=0;const int N=36;for(int i=0;i<N;i++){float a=(i+.5f)/N;tau+=cloud(p+l*a,t,1);}surf3Dwrite(toH(tau*d/N),s,x*2,y,z);}}

struct VPL{v4 p,c;};
#define NVPL 40
// density of everything in the plume, averaged, for occupancy and lighting
__global__ void kPlumeOcc(cudaSurfaceObject_t s){int x=blockIdx.x*blockDim.x+threadIdx.x,z=blockIdx.y*blockDim.y+threadIdx.y;if(x>=LX||z>=LZ)return;
  for(int y=0;y<LY;y++){float a=0,m=0;for(int k=0;k<4;k++)for(int j=0;j<4;j++)for(int i=0;i<4;i++){v3 u=V((x+(i+.5f)/4)/LX,(y+(j+.5f)/4)/LY,(z+(k+.5f)/4)/LZ);v3 p=gasOrg()+u*V(GX*GH,GY*GH,GZ*GH);v4 g=t3(P.gas,u);v3 w=toSpr(p);float d=mn(g.y,2.f)*.16f*.85f+tex3D<float>(P.spray,w.x,w.y,w.z)+(g.x>.05f?1e-3f:0);a+=d;m=mx(m,d);}
    surf3Dwrite(toH(m>1e-5f?mx(a/64.f,2e-4f):0.f),s,x*2,y,z);}}
__global__ void kPlumeLight(cudaSurfaceObject_t sL,cudaSurfaceObject_t sT,const VPL*vp,int nv){int x=blockIdx.x*blockDim.x+threadIdx.x,z=blockIdx.y*blockDim.y+threadIdx.y;if(x>=LX||z>=LZ)return;
  v3 E=V(GX*GH,GY*GH,GZ*GH);auto occ=[&](v3 p){v3 u=(p-gasOrg())/E;return tex3D<float>(P.plO,u.x,u.y,u.z);};
  for(int y=blockIdx.z;y<LY;y+=gridDim.z){v3 p=gasOrg()+E*V((x+.5f)/LX,(y+.5f)/LY,(z+.5f)/LZ);
    float near=0;for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++)near+=occ(p+V(i,j,k)*4.f);v3 L=V(0.f);v4 T=V4(0,0,0,0);
    if(near>0){for(int v=0;v<nv;v++){v3 l=xyz(vp[v].p)-p;float d2=dot(l,l),d=sqrtf(d2);int N=imn(20,2+(int)(d/7.f));float tau=0;for(int i=0;i<N;i++)tau+=occ(p+l*((i+.5f)/N));tau*=d/N;
        float ms=.50f*expf(-tau)+.30f*expf(-.28f*tau)+.20f*expf(-.06f*tau);L+=xyz(vp[v].c)*(ms*.0796f/(d2+sq(vp[v].p.w)));}
      float st=5,d=0;for(int i=0;i<18;i++){T.x+=occ(p+P.moonDir*(d+st*.5f))*st;T.y+=occ(p+V(0,d+st*.5f,0))*st;d+=st;st*=1.14f;}
      v3 l=V(0,LAMP_Y,0)-p;float t0,t1;v3 ld=norm(l);boxHit(p,ld,gasOrg(),gasOrg()+E,t0,t1);t1=mn(t1,len(l));for(int i=0;i<20;i++)T.z+=occ(p+ld*(t1*(i+.5f)/20))*t1/20;}
    surf3Dwrite(toH4(V4(L,0)),sL,x*8,y,z);surf3Dwrite(toH4(T),sT,x*8,y,z);}}
