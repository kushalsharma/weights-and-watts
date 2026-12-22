// gas.h - Eulerian fire/steam solver (MAC grid, MacCormack advection, vorticity confinement, multigrid projection)
//         + ballistic spray particles dragged by that gas and splatted to a fine density grid.
#pragma once
#include "volumes.h"
struct GP{float dt,tp;cudaTextureObject_t vel,sca,tmp;};
DV v3 velAt(cudaTextureObject_t v,v3 p){return V(tex3D<float4>(v,p.x+.5f,p.y,p.z).x,tex3D<float4>(v,p.x,p.y+.5f,p.z).y,tex3D<float4>(v,p.x,p.y,p.z+.5f).z);}
#define GK int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=GX||y>=GY)return;for(int z=blockIdx.z;z<GZ;z+=gridDim.z)
#define GD dim3(GX/16,GY/8,40),dim3(16,8,1)
DV float comp(v4 a,int c){return c==0?a.x:c==1?a.y:a.z;}
__global__ void kAdvVel(GP g,cudaSurfaceObject_t out,float s){GK{v4 o=V4(0,0,0,0);float r[3];for(int c=0;c<3;c++){v3 p=V(x+(c==0?0.f:.5f),y+(c==1?0.f:.5f),z+(c==2?0.f:.5f));v3 v=velAt(g.vel,p);v3 m=p-v*(.5f*s);v3 b=p-velAt(g.vel,m)*s;v3 of=V(c==0?.5f:0,c==1?.5f:0,c==2?.5f:0);b+=of;r[c]=comp(tex3D<float4>(g.vel,b.x,b.y,b.z),c);}
  o=V4(r[0],r[1],r[2],0);surf3Dwrite(toH4(o),out,x*8,y,z);}}
__global__ void kMacVel(GP g,cudaSurfaceObject_t out,float s){GK{float r[3];for(int c=0;c<3;c++){v3 p=V(x+(c==0?0.f:.5f),y+(c==1?0.f:.5f),z+(c==2?0.f:.5f));v3 of=V(c==0?.5f:0,c==1?.5f:0,c==2?.5f:0);v3 v=velAt(g.vel,p);v3 b=p-velAt(g.vel,p-v*(.5f*s))*s,f=p+velAt(g.vel,p+v*(.5f*s))*s;b+=of;f+=of;v3 q=p+of;
  float a1=comp(tex3D<float4>(g.tmp,q.x,q.y,q.z),c),a0=comp(tex3D<float4>(g.tmp,f.x,f.y,f.z),c),o=comp(tex3D<float4>(g.vel,q.x,q.y,q.z),c);float w=a1+.5f*(o-a0);
  float lo=1e9f,hi=-1e9f;v3 bf=V(floorf(b.x-.5f)+.5f,floorf(b.y-.5f)+.5f,floorf(b.z-.5f)+.5f);for(int i=0;i<8;i++){float e=comp(tex3D<float4>(g.vel,bf.x+(i&1),bf.y+((i>>1)&1),bf.z+(i>>2)),c);lo=mn(lo,e);hi=mx(hi,e);}r[c]=(w<lo||w>hi)?a1:w;}
  surf3Dwrite(toH4(V4(r[0],r[1],r[2],0)),out,x*8,y,z);}}
__global__ void kAdvSca(GP g,cudaSurfaceObject_t out,float s){GK{v3 p=V(x+.5f,y+.5f,z+.5f);v3 b=p-velAt(g.vel,p-velAt(g.vel,p)*(.5f*s))*s;surf3Dwrite(toH4(t3(g.sca,b)),out,x*8,y,z);}}
__global__ void kMacSca(GP g,cudaSurfaceObject_t out,float s){GK{v3 p=V(x+.5f,y+.5f,z+.5f);v3 v=velAt(g.vel,p);v3 b=p-velAt(g.vel,p-v*(.5f*s))*s,f=p+velAt(g.vel,p+v*(.5f*s))*s;v4 a1=t3(g.tmp,p),a0=t3(g.tmp,f),o=t3(g.sca,p),w=a1+(o-a0)*.5f;
  v4 lo=V4(1e9f,1e9f,0,0),hi=V4(-1e9f,-1e9f,0,0);v3 bf=V(floorf(b.x-.5f)+.5f,floorf(b.y-.5f)+.5f,floorf(b.z-.5f)+.5f);for(int i=0;i<8;i++){v4 e=t3(g.sca,bf+V(i&1,(i>>1)&1,i>>2));lo.x=mn(lo.x,e.x);hi.x=mx(hi.x,e.x);lo.y=mn(lo.y,e.y);hi.y=mx(hi.y,e.y);}
  if(w.x<lo.x||w.x>hi.x)w.x=a1.x;if(w.y<lo.y||w.y>hi.y)w.y=a1.y;
  float T=mx(0.f,w.x),S=mx(0.f,w.y);T-=g.dt*(.26f*T+.62f*T*T*T);T=mx(0.f,T-.07f*g.dt);S*=expf(-g.dt*(.05f+.10f*sstep(30.f,4.f,(y+.5f)*GH)));
  // sources: superheated steam ball, then a pulsing jet, then a base surge fed by falling spray
  v3 wp=gasOrg()+p*GH;v3 q=wp-IMPACT();float tp=g.tp,r=len(q),rh=len(V2(q.x,q.z));v4 n=t3(P.base,wp/52.f+V(0,-tp*.6f,0)),n2=t3(P.base,wp/19.f+V(0,-tp*1.1f,0));float nn=n.y*.6f+n2.y*.4f;
  if(tp<.30f){float m=sstep(27.f,17.f,r+(nn-.5f)*22.f);T=mx(T,m*(.75f+.5f*n2.y));S=mx(S,m*1.3f);}
  if(tp>.2f&&tp<2.6f){float a=sat((2.6f-tp)/1.6f);float m=sstep(20.f,9.f,rh+(nn-.5f)*16.f)*sstep(16.f,7.f,q.y);float pu=.55f+.45f*sinf(tp*17.f)*sinf(tp*7.3f+1);T=mx(T,m*a*pu*.95f);S=mx(S,m*1.0f);}
  if(tp>.35f&&tp<5.5f){float an=atan2f(q.z,q.x)/6.2831853f;float R=(26+44.f*powf(tp,.72f))*(.62f+.75f*t2(P.n2,an*.5f,.83f).x+.35f*(t2(P.n2,an*2.f,.13f).x-.5f));float m=sstep(R,R-26,rh)*sstep(R-75,R-35,rh)*sstep(9.f,3.f,q.y);S+=m*g.dt*1.5f*sat(nn*3.6f-1.45f)*expf(-tp*.28f);}
  float ed=mn(mn(x,GX-1-x),mn(z,GZ-1-z));S*=sstep(0,10,ed)*.05f+.95f;if(ed<2||y>GY-3)S=T=0;
  surf3Dwrite(toH4(V4(T,S,0,0)),out,x*8,y,z);}}
__global__ void kCurlF(GP g,cudaSurfaceObject_t out){GK{v3 p=V(x+.5f,y+.5f,z+.5f);v3 a=velAt(g.vel,p+V(1,0,0)),b=velAt(g.vel,p-V(1,0,0)),c=velAt(g.vel,p+V(0,1,0)),d=velAt(g.vel,p-V(0,1,0)),e=velAt(g.vel,p+V(0,0,1)),f=velAt(g.vel,p-V(0,0,1));
  v3 w=V((c.z-d.z)-(e.y-f.y),(e.x-f.x)-(a.z-b.z),(a.y-b.y)-(c.x-d.x))*(.5f/GH);surf3Dwrite(toH4(V4(w,len(w))),out,x*8,y,z);}}
__global__ void kForce(GP g,cudaSurfaceObject_t out){GK{v4 v=t3(g.vel,V(x+.5f,y+.5f,z+.5f));v3 o=xyz(v);float r[3]={0,0,0};
  for(int c=0;c<3;c++){v3 p=V(x+(c==0?0.f:.5f),y+(c==1?0.f:.5f),z+(c==2?0.f:.5f));v4 w=t3(g.tmp,p);v4 s=t3(g.sca,p);
    v3 eta=V(t3(g.tmp,p+V(1,0,0)).w-t3(g.tmp,p-V(1,0,0)).w,t3(g.tmp,p+V(0,1,0)).w-t3(g.tmp,p-V(0,1,0)).w,t3(g.tmp,p+V(0,0,1)).w-t3(g.tmp,p-V(0,0,1)).w);float l=len(eta);v3 f=V(0.f);
    if(l>1e-4f)f=cross(eta/l,xyz(w))*(GH*.48f*sat(s.y*3.f));f.y+=38.f*s.x-1.1f*mn(s.y,2.f);
    v3 wp=gasOrg()+p*GH;v3 q=wp-IMPACT();if(s.y>.01f){v3 k=xyz(t3(P.curl,wp/58.f+V(.13f*g.tp,-.21f*g.tp,.07f*g.tp)))+xyz(t3(P.curl,wp/23.f+V(-.2f*g.tp,-.4f*g.tp,.2f)))*.6f;f+=k*(34.f*sat(s.x*2.f+.30f));}
    r[c]=c==0?f.x:c==1?f.y:f.z;float vv=comp(v,c)+r[c]*g.dt;
    float rh=len(V2(q.x,q.z));
    if(g.tp>.12f&&g.tp<2.8f){float a=sat((2.8f-g.tp)/2.2f);float nn=t3(P.base,wp/33.f+V(0,-g.tp,0)).y;float m=sstep(19.f,8.f,rh+(nn-.5f)*14.f)*sstep(20.f,6.f,q.y);v3 tv=V(q.x*.5f+6,98.f*a*(.6f+.8f*nn),q.z*.5f-6);vv=mix(vv,comp(V4(tv,0),c),m*.6f);}
    if(g.tp>.3f&&g.tp<5.f){float nn2=t3(P.base,wp/47.f+V(0,-g.tp*.3f,0)).y;float an=atan2f(q.z,q.x)/6.2831853f;float R=(26+44.f*powf(g.tp,.72f))*(.62f+.75f*t2(P.n2,an*.5f,.83f).x+.35f*(t2(P.n2,an*2.f,.13f).x-.5f));float m=sstep(R+14,R-6,rh)*sstep(R-60,R-25,rh)*sstep(9.f,2.f,q.y);v3 d=V(q.x,0,q.z)/(rh+1);v3 tv=d*(30.f*powf(g.tp,-.28f))+V(0,2.f+22.f*sat(nn2*3.f-1.3f),0);vv=mix(vv,comp(V4(tv,0),c),m*.18f);}
    vv=clampf(vv,-190.f,190.f);r[c]=vv;}
  if(y==0)r[1]=0;surf3Dwrite(toH4(V4(r[0],r[1],r[2],0)),out,x*8,y,z);}}
__global__ void kDiv(GP g,float*d){GK{v4 a=t3(g.vel,V(x+.5f,y+.5f,z+.5f));float xp=t3(g.vel,V(x+1.5f,y+.5f,z+.5f)).x,yp=t3(g.vel,V(x+.5f,y+1.5f,z+.5f)).y,zp=t3(g.vel,V(x+.5f,y+.5f,z+1.5f)).z;float dv=xp-a.x+yp-a.y+zp-a.z;
  v4 s=t3(g.sca,V(x+.5f,y+.5f,z+.5f));float e=0;if(g.tp<.34f)e=13.f*sat(s.x*1.4f)*sstep(.34f,.12f,g.tp);else e=1.0f*s.x*s.x;dv-=e*GH;d[((size_t)z*GY+y)*GX+x]=dv;}}
struct Lv{int x,y,z;float*p,*r;};
__global__ void kRB(Lv l,float h2,int col){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=l.x||y>=l.y)return;size_t sx=l.x,sxy=(size_t)l.x*l.y;
  for(int z=blockIdx.z;z<l.z;z+=gridDim.z){if(((x+y+z)&1)!=col)continue;size_t i=z*sxy+y*sx+x;float s=0,n=6;if(x>0)s+=l.p[i-1];if(x<l.x-1)s+=l.p[i+1];if(y>0)s+=l.p[i-sx];else n=5;if(y<l.y-1)s+=l.p[i+sx];if(z>0)s+=l.p[i-sxy];if(z<l.z-1)s+=l.p[i+sxy];l.p[i]=(s-h2*l.r[i])/n;}}
__global__ void kRest(Lv f,Lv c,float h2){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=c.x||y>=c.y)return;size_t sx=f.x,sxy=(size_t)f.x*f.y;
  for(int z=blockIdx.z;z<c.z;z+=gridDim.z){float R=0;for(int k=0;k<8;k++){int a=2*x+(k&1),b=2*y+((k>>1)&1),d=2*z+(k>>2);size_t i=d*sxy+b*sx+a;float s=0,n=6;if(a>0)s+=f.p[i-1];if(a<f.x-1)s+=f.p[i+1];if(b>0)s+=f.p[i-sx];else n=5;if(b<f.y-1)s+=f.p[i+sx];if(d>0)s+=f.p[i-sxy];if(d<f.z-1)s+=f.p[i+sxy];R+=f.r[i]-(s-n*f.p[i])/h2;}
    size_t j=((size_t)z*c.y+y)*c.x+x;c.r[j]=R*.125f;c.p[j]=0;}}
__global__ void kProl(Lv f,Lv c){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=f.x||y>=f.y)return;
  for(int z=blockIdx.z;z<f.z;z+=gridDim.z){int a=x>>1,b=y>>1,d=z>>1,sa=(x&1)?1:-1,sb=(y&1)?1:-1,sd=(z&1)?1:-1;float s=0;for(int k=0;k<8;k++){int i=a+((k&1)?sa:0),j=b+((k&2)?sb:0),l=d+((k&4)?sd:0);float w=((k&1)?.25f:.75f)*((k&2)?.25f:.75f)*((k&4)?.25f:.75f);if(j<0)j=0;if(i<0||l<0||i>=c.x||j>=c.y||l>=c.z)continue;s+=w*c.p[((size_t)l*c.y+j)*c.x+i];}
    f.p[((size_t)z*f.y+y)*f.x+x]+=s;}}
__global__ void kProj(GP g,Lv l,cudaSurfaceObject_t out){GK{v4 v=t3(g.vel,V(x+.5f,y+.5f,z+.5f));size_t i=((size_t)z*GY+y)*GX+x;float p=l.p[i];v.x-=p-(x>0?l.p[i-1]:0);if(y>0)v.y-=p-l.p[i-GX];else v.y=0;v.z-=p-(z>0?l.p[i-(size_t)GX*GY]:0);surf3Dwrite(toH4(v),out,x*8,y,z);}}

// molten fragments: closed-form ballistic path with linear drag
#define NCH 52
HD v3 chunkV(int i){Rng r{hash3(i,17,4242)};float az=6.2831853f*r.f(),el=.30f+1.05f*sqrtf(r.f());float s=72.f+88.f*powf(r.f(),1.5f);v3 d=V(cosf(el)*cosf(az),sinf(el),cosf(el)*sinf(az));return d*s+V(16.f,0,-14.f);}
HD v3 balPos(v3 x0,v3 v0,float k,float a){v3 vt=V(3.f/k*.0f+2.f,-9.81f/k,-1.5f);float e=(1-expf(-k*a))/k;return x0+(v0-vt)*e+vt*a;}
__global__ void kChunks(cudaSurfaceObject_t sca,cudaTextureObject_t sc,float tp,float dt){int i=threadIdx.x+blockIdx.x*blockDim.x;if(i>=NCH)return;if(tp>4.2f)return;v3 v=chunkV(i);float k=.22f+.25f*u01(hash3(i,5,5));
  for(int s=0;s<3;s++){v3 p=balPos(IMPACT()+V(0,4,0),v,k,tp+dt*s/3);if(p.y<2)return;v3 g=(p-gasOrg())/GH;int cx=(int)floorf(g.x),cy=(int)floorf(g.y),cz=(int)floorf(g.z);float rad=1.6f;
    for(int c=-2;c<=2;c++)for(int b=-2;b<=2;b++)for(int a=-2;a<=2;a++){int x=cx+a,y=cy+b,z=cz+c;if(x<3||y<1||z<3||x>=GX-3||y>=GY-3||z>=GZ-3)continue;float d=len(V(x+.5f,y+.5f,z+.5f)-g);float w=sat(1.3f-d/rad);if(w<=0)continue;ushort4 h=surf3Dread<ushort4>(sca,x*8,y,z);half hh;*(unsigned short*)&hh=h.x;float T=__half2float(hh);*(unsigned short*)&hh=h.y;float S=__half2float(hh);
      T=mx(T,w*.62f*expf(-tp*.75f));S=mx(S,w*.62f*expf(-tp*.35f));surf3Dwrite(toH4(V4(T,S,0,0)),sca,x*8,y,z);}}}

// ---- spray ----
struct Spray{v4*x,*v;int n;};
DV bool sprayBirth(int i,int N,float&tb,v3&x,v3&v,float&k,float&w){Rng r{hash3(i,1234,99)};float u=r.f();v3 I=IMPACT();v3 fw=V(.42f,0,-.36f);w=1;float cls=r.f();k=cls<.30f?mix(.55f,1.7f,r.f()):cls<.8f?mix(.14f,.50f,r.f()):mix(.03f,.13f,r.f());w=cls<.30f?.7f:cls<.8f?1.f:1.35f;
  if(u<.36f){ // crown: ligament jets
    int J=(int)(r.f()*230);Rng q{hash3(J,77,5)};float th=6.2831853f*(J+q.f()*.9f)/230.f*7.f;float el=mix(.62f,1.22f,q.f());float s=mix(56.f,138.f,powf(q.f(),1.6f));float sp=.018f+.05f*q.f();float f=powf(r.f(),.55f);tb=.02f+.24f*q.f()+.16f*r.f();th+=r.n()*sp*1.3f;el+=r.n()*sp;s*=mix(.22f,1.f,f);float rr=19.f+7*r.f()+30*tb;
    x=I+V(cosf(th)*rr,1.f,sinf(th)*rr);v=V(cosf(el)*cosf(th),sinf(el),cosf(el)*sinf(th))*s+fw*(s*.22f);}
  else if(u<.50f){ // continuous sheet between the jets
    float th=6.2831853f*r.f();float nn=t2(P.n2,th/6.2831853f*.9f,.61f).x,n2=t2(P.n2,th/6.2831853f*2.f,.31f).x;float el=.95f+.25f*(n2-.5f)*2+.07f*r.n();float s=(30+95.f*nn*nn)*powf(r.f(),.4f);tb=.30f*r.f();float rr=22+4*r.f()+35*tb;x=I+V(cosf(th)*rr,1.f,sinf(th)*rr);v=V(cosf(el)*cosf(th),sinf(el),cosf(el)*sinf(th))*s+fw*(s*.2f);}
  else if(u<.88f){ // central column
    int J=(int)(r.f()*150);Rng q{hash3(J,79,6)};float th=6.2831853f*q.f(),tl=.03f+.26f*powf(q.f(),1.2f);float t0=q.f()*1.5f;tb=.10f+t0+.32f*r.f();float s=mix(74.f,128.f,q.f())*(1-.20f*t0);th+=r.n()*.10f;tl+=r.n()*.024f;s*=mix(.35f,1.f,powf(r.f(),.6f));float rr=13*sqrtf(r.f());float a=6.28f*r.f();x=I+V(cosf(a)*rr,1.f,sinf(a)*rr);v=V(sinf(tl)*cosf(th),cosf(tl),sinf(tl)*sinf(th))*s+fw*(s*.12f);}
  else{ // heavy skirt
    float th=6.2831853f*r.f();float nn=t2(P.n2,th/6.2831853f*3.f,.17f).x;float el=.35f+.7f*r.f();float s=(18+46*nn)*sqrtf(r.f());tb=.1f+2.2f*r.f();float rr=24+16*tb*r.f();x=I+V(cosf(th)*rr,1.f,sinf(th)*rr);v=V(cosf(el)*cosf(th),sinf(el),cosf(el)*sinf(th))*s;}
  return true;}
__global__ void kSprayStep(Spray s,GP g,float dt){int i=blockIdx.x*blockDim.x+threadIdx.x;if(i>=s.n)return;float t0=g.tp;float tb,k,w;v3 x,v;sprayBirth(i,s.n,tb,x,v,k,w);if(tb>=t0+dt)return;float d=dt;v4 X,Vv;if(tb>=t0){d=t0+dt-tb;X=V4(x,k);Vv=V4(v,w);}else{X=s.x[i];Vv=s.v[i];if(Vv.w<=0)return;}
  x=xyz(X);v=xyz(Vv);v3 u=(x-gasOrg())/GH;v3 ug=(u.x>1&&u.z>1&&u.x<GX-1&&u.z<GZ-1&&u.y<GY-1)?velAt(g.vel,V(u.x,mx(u.y,.5f),u.z)):V(4,0,-3);float sp=len(ug-v);float kk=k*(.30f+sp/130.f);v+=(ug-v)*(1-expf(-kk*d));v.y-=17.f*d;x+=v*d;Vv.w=w*expf(-.05f*(t0-tb))*sstep(0.f,.25f,t0-tb+.12f);if(x.y<-.3f)Vv.w=0;s.x[i]=V4(x,k);s.v[i]=V4(v,Vv.w);}
#define FIX 262144.f
__global__ void kSplat(Spray s,unsigned*grid,float tp,float shut){int i=blockIdx.x*blockDim.x+threadIdx.x;if(i>=s.n)return;Rng r{hash3(i,1234,99)};float tb,k,w;v3 x0,v0;sprayBirth(i,s.n,tb,x0,v0,k,w);if(tb>=tp)return;v4 X=s.x[i],W=s.v[i];if(W.w<=0)return;Rng q{hash3(i,(int)(tp*1000),3)};
  v3 p=xyz(X)+xyz(W)*(shut*(q.f()-.5f));v3 g=(p-sprOrg())/SH-V(.5f);int x=(int)floorf(g.x),y=(int)floorf(g.y),z=(int)floorf(g.z);if(x<1||y<0||z<1||x>=SX-2||y>=SY-2||z>=SZ-2)return;v3 f=V(g.x-x,g.y-y,g.z-z);float A=.0165f*W.w*FIX/(SH*SH*SH)*(16777216.f/s.n);
  for(int c=0;c<8;c++){float ww=((c&1)?f.x:1-f.x)*((c&2)?f.y:1-f.y)*((c&4)?f.z:1-f.z);atomicAdd(grid+((size_t)(z+(c>>2))*SY+y+((c>>1)&1))*SX+x+(c&1),(unsigned)(ww*A));}}
__global__ void kSprTex(const unsigned*g,cudaSurfaceObject_t s){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=SX||y>=SY)return;for(int z=blockIdx.z;z<SZ;z+=gridDim.z)surf3Dwrite(toH(mn(g[((size_t)z*SY+y)*SX+x]/FIX,4.f)),s,x*2,y,z);}
// emission clustering for virtual point lights
#define VCX 32
#define VCY 20
#define VCZ 32
__global__ void kEmis(cudaTextureObject_t sc,float*o){GK{v4 s=t3(sc,V(x+.5f,y+.5f,z+.5f));if(s.x<.08f)continue;float g=mn(s.y,2.f)*.16f;v3 e=fireEmit(s.x)*mn(g*6.f+.02f,1.f)*.55f*(GH*GH*GH)/(1+g*26.f);int c=((z*VCZ/GZ)*VCY+y*VCY/GY)*VCX+x*VCX/GX;float l=lum(e);atomicAdd(o+c*8,e.x);atomicAdd(o+c*8+1,e.y);atomicAdd(o+c*8+2,e.z);atomicAdd(o+c*8+3,l*x);atomicAdd(o+c*8+4,l*y);atomicAdd(o+c*8+5,l*z);atomicAdd(o+c*8+6,l);}}

struct Gas{Tex v[2],s[2],tmp;cudaTextureObject_t rs[2];cudaTextureObject_t rtmp;int cv=0,cs=0;std::vector<Lv>L;Spray sp;unsigned*grid;Tex spr,plL,plT,plO;float*em;VPL*vd;std::vector<VPL>vh;double tp=0;bool init=false;v3 power=V(0.f),cen=V(0.f);};
inline void gasInit(Gas&G,int np){auto h4=cudaCreateChannelDescHalf4(),h1=cudaCreateChannelDescHalf();
  auto rt=[&](Tex&t){cudaResourceDesc rd={};rd.resType=cudaResourceTypeArray;rd.res.array.array=t.arr;cudaTextureDesc td={};td.addressMode[0]=td.addressMode[1]=td.addressMode[2]=cudaAddressModeBorder;td.filterMode=cudaFilterModeLinear;td.normalizedCoords=1;cudaTextureObject_t o;CK(cudaCreateTextureObject(&o,&rd,&td,0));return o;};
  for(int i=0;i<2;i++){G.v[i]=makeTex(GX,GY,GZ,h4,cudaAddressModeClamp,false);G.s[i]=makeTex(GX,GY,GZ,h4,cudaAddressModeClamp,false);G.rs[i]=rt(G.s[i]);}G.tmp=makeTex(GX,GY,GZ,h4,cudaAddressModeClamp,false);
  int x=GX,y=GY,z=GZ;for(int l=0;l<5;l++){Lv v{x,y,z,0,0};size_t n=(size_t)x*y*z*4;CK(cudaMalloc(&v.p,n));CK(cudaMalloc(&v.r,n));cudaMemset(v.p,0,n);G.L.push_back(v);x/=2;y/=2;z/=2;}
  G.sp.n=np;CK(cudaMalloc(&G.sp.x,(size_t)np*16));CK(cudaMalloc(&G.sp.v,(size_t)np*16));CK(cudaMalloc(&G.grid,(size_t)SX*SY*SZ*4));G.spr=makeTex(SX,SY,SZ,h1,cudaAddressModeBorder);
  G.plL=makeTex(LX,LY,LZ,h4,cudaAddressModeClamp);G.plT=makeTex(LX,LY,LZ,h4,cudaAddressModeClamp);G.plO=makeTex(LX,LY,LZ,h1,cudaAddressModeBorder);CK(cudaMalloc(&G.em,VCX*VCY*VCZ*32));CK(cudaMalloc(&G.vd,sizeof(VPL)*NVPL));}
__global__ void kZero(cudaSurfaceObject_t a){GK surf3Dwrite(make_ushort4(0,0,0,0),a,x*8,y,z);}
inline void relax(Lv l,float h2,int n){dim3 g(cdiv(l.x,16),cdiv(l.y,8),imn(40,l.z)),b(16,8,1);for(int i=0;i<n;i++){kRB<<<g,b>>>(l,h2,0);kRB<<<g,b>>>(l,h2,1);}}
inline void vcycle(Gas&G,int l){float h2=(float)(1<<(2*l));if(l==(int)G.L.size()-1){relax(G.L[l],h2,24);return;}relax(G.L[l],h2,2);Lv c=G.L[l+1],f=G.L[l];kRest<<<dim3(cdiv(c.x,16),cdiv(c.y,8),imn(40,c.z)),dim3(16,8,1)>>>(f,c,h2);vcycle(G,l+1);kProl<<<dim3(cdiv(f.x,16),cdiv(f.y,8),imn(40,f.z)),dim3(16,8,1)>>>(f,c);relax(f,h2,2);}
inline void gasSub(Gas&G,float dt){GP g;g.dt=dt;g.tp=G.tp;g.tmp=G.tmp.tex;float s=dt/GH;
  g.vel=G.v[G.cv].tex;g.sca=G.s[G.cs].tex;
  kAdvSca<<<GD>>>(g,G.tmp.surf,s);kMacSca<<<GD>>>(g,G.s[1-G.cs].surf,s);
  kAdvVel<<<GD>>>(g,G.tmp.surf,s);kMacVel<<<GD>>>(g,G.v[1-G.cv].surf,s);G.cs^=1;G.cv^=1;
  kChunks<<<1,NCH>>>(G.s[G.cs].surf,0,g.tp,dt);
  g.vel=G.v[G.cv].tex;g.sca=G.s[G.cs].tex;kCurlF<<<GD>>>(g,G.tmp.surf);kForce<<<GD>>>(g,G.v[1-G.cv].surf);G.cv^=1;g.vel=G.v[G.cv].tex;
  kDiv<<<GD>>>(g,G.L[0].r);for(int i=0;i<2;i++)vcycle(G,0);kProj<<<GD>>>(g,G.L[0],G.v[1-G.cv].surf);G.cv^=1;g.vel=G.v[G.cv].tex;
  kSprayStep<<<cdiv(G.sp.n,256),256>>>(G.sp,g,dt);CK(cudaDeviceSynchronize());G.tp+=dt;}
inline void gasIO(Gas&G,float*foam,const char*fn,bool save){size_t nb=(size_t)GX*GY*GZ*8,ns=(size_t)G.sp.n*16,nf=(size_t)512*512*3*4;std::vector<char>b(mx((float)nb,(float)ns)+1024);FILE*f=fopen(fn,save?"wb":"rb");if(!f){perror(fn);exit(1);}
  auto R=[&](void*p,size_t n){size_t k=save?fwrite(p,1,n,f):fread(p,1,n,f);if(k!=n){perror(fn);exit(1);}};R(&G.tp,8);R(&G.cv,4);R(&G.cs,4);
  for(cudaArray_t a:{G.v[G.cv].arr,G.s[G.cs].arr}){cudaMemcpy3DParms c={};c.extent=make_cudaExtent(GX,GY,GZ);cudaPitchedPtr h=make_cudaPitchedPtr(b.data(),GX*8,GX,GY);if(save){c.srcArray=a;c.dstPtr=h;c.kind=cudaMemcpyDeviceToHost;CK(cudaMemcpy3D(&c));R(b.data(),nb);}else{R(b.data(),nb);c.srcPtr=h;c.dstArray=a;c.kind=cudaMemcpyHostToDevice;CK(cudaMemcpy3D(&c));}}
  auto L=[&](void*d,size_t n){if(save){CK(cudaMemcpy(b.data(),d,n,cudaMemcpyDeviceToHost));R(b.data(),n);}else{R(b.data(),n);CK(cudaMemcpy(d,b.data(),n,cudaMemcpyHostToDevice));}};L(G.sp.x,ns);L(G.sp.v,ns);L(foam,nf);fclose(f);G.init=true;}
inline void gasAdvance(Gas&G,double tpTarget){if(!G.init){for(int i=0;i<2;i++){kZero<<<GD>>>(G.v[i].surf);kZero<<<GD>>>(G.s[i].surf);}cudaMemset(G.sp.v,0,(size_t)G.sp.n*16);G.tp=0;G.init=true;}
  while(G.tp<tpTarget-1e-5){double r=tpTarget-G.tp;double m=G.tp<.5?1/96.:1/48.;gasSub(G,(float)(r<m*1.3?r:m));}}
inline void gasGrids(Gas&G,float shut){size_t n=(size_t)SX*SY*SZ;CK(cudaMemset(G.grid,0,n*4));kSplat<<<cdiv(G.sp.n,256),256>>>(G.sp,G.grid,G.tp,shut);kSprTex<<<dim3(SX/16,SY/8,56),dim3(16,8,1)>>>(G.grid,G.spr.surf);
  if(getenv("DBG")){std::vector<v4>X(G.sp.n),W(G.sp.n);cudaMemcpy(X.data(),G.sp.x,(size_t)G.sp.n*16,cudaMemcpyDeviceToHost);cudaMemcpy(W.data(),G.sp.v,(size_t)G.sp.n*16,cudaMemcpyDeviceToHost);long al=0;long h[9]={0};double vy=0;for(int i=0;i<G.sp.n;i++)if(W[i].w>0){al++;h[imn(8,imx(0,(int)(X[i].y/30)))]++;vy+=W[i].y;}
    fprintf(stderr,"spray tp %.2f alive %ld vy %.1f h/30m:",G.tp,al,vy/(al+1));for(int i=0;i<9;i++)fprintf(stderr," %ld",h[i]);fprintf(stderr,"\n");}
  int nc=VCX*VCY*VCZ;cudaMemset(G.em,0,nc*32);kEmis<<<GD>>>(G.s[G.cs].tex,G.em);std::vector<float>h(nc*8);CK(cudaMemcpy(h.data(),G.em,nc*32,cudaMemcpyDeviceToHost));
  std::vector<int>id;v3 tot=V(0.f),cen=V(0.f);float tl=0;for(int i=0;i<nc;i++)if(h[i*8+6]>0){id.push_back(i);tot+=V(h[i*8],h[i*8+1],h[i*8+2]);float l=h[i*8+6];tl+=l;cen+=V(h[i*8+3],h[i*8+4],h[i*8+5]);}
  std::sort(id.begin(),id.end(),[&](int a,int b){return h[a*8+6]>h[b*8+6];});G.vh.clear();float got=0;for(int k=0;k<(int)id.size()&&k<NVPL;k++){float*e=&h[id[k]*8];VPL v;v.p=V4(gasOrg()+V(e[3]/e[6]+.5f,e[4]/e[6]+.5f,e[5]/e[6]+.5f)*GH,7.f);v.c=V4(e[0],e[1],e[2],0)*8.f;got+=e[6];G.vh.push_back(v);}
  if(got>0)for(auto&v:G.vh)v.c=v.c*(tl/got);
  {while(G.vh.size()>NVPL-2)G.vh.pop_back();float tp=G.tp;VPL v;v.p=V4(IMPACT()+V(0,9,0),16.f);v.c=V4(V(1.f,.40f,.12f)*(1.7e6f*expf(-tp/2.15f)*sstep(.3f,3.4f,tp+.6f)*sstep(0.f,.4f,tp)*(1+.12f*n1(tp*6,55))),0);G.vh.push_back(v);v.p=V4(IMPACT()+V(-4+tp*1.5f,mn(88.f,34+13.f*tp),2-tp),26.f);v.c=v.c*mix(.35f,.55f,sat((tp-1.5f)/3.f));G.vh.push_back(v);}G.power=tot;if(tl>0)G.cen=gasOrg()+cen/tl*GH;if(!G.vh.empty())CK(cudaMemcpy(G.vd,G.vh.data(),G.vh.size()*sizeof(VPL),cudaMemcpyHostToDevice));}
