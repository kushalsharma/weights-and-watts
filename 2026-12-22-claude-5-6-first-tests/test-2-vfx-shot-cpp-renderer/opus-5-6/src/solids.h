// solids.h - islet (baked noise SDF) and lighthouse (analytic SDF).
#pragma once
#include "volumes.h"
DV float islandH(float x,float z){ // height of the rock before overhang displacement
  float r=sqrtf(x*x*1.0f+z*z*1.25f);v3 p=V(x,0,z);float an=pfbm(p/64.f+V(.31f,.2f,.77f),4,4,201);float a2=pfbm(p/64.f+V(.71f,.6f,.17f),8,5,211);
  float rr=r*(1+.30f*an)+a2*7.f;float h=-9.f+24.f*(1-sstep(17.f,43.f,rr));h+=a2*5.f*sstep(9.f,22.f,r)+an*2.f*sstep(9,22,r);
  float terr=2.7f;float k=h/terr,f=k-floorf(k);h=mix(h,(floorf(k)+sstep(.25f,.75f,f))*terr,.55f*sstep(8.f,16.f,r));
  h=mix(LH_BASE-.15f+.1f*a2,h,sstep(7.f,15.f,len(V2(x*.62f+2.8f,z))));
  // outlying stacks
  const float st[7][4]={{34,-24,7,6},{-41,-17,8,8},{43,9,6,5},{-30,-34,5,3.5f},{22,-39,5,2.6f},{-46,14,7,5},{12,-44,3,1.4f}};
  for(int i=0;i<7;i++){float d=len(V2(x-st[i][0],z-st[i][1]))*(1+.5f*a2);h=mx(h,-9+(9+st[i][3])*(1-sstep(st[i][2]*.25f,st[i][2]*1.5f,d)));}
  return h;}
__global__ void kRock(cudaSurfaceObject_t s){int x=blockIdx.x*blockDim.x+threadIdx.x,z=blockIdx.y*blockDim.y+threadIdx.y;if(x>=RX||z>=RZ)return;v3 p=rockOrg()+V((x+.5f)*RH,0,(z+.5f)*RH);
  float h=islandH(p.x,p.z),e=.8f;float gx=(islandH(p.x+e,p.z)-islandH(p.x-e,p.z))/(2*e),gz=(islandH(p.x,p.z+e)-islandH(p.x,p.z-e))/(2*e);float inv=1/sqrtf(1+mn(gx*gx+gz*gz,9.f));
  for(int y=0;y<RY;y++){p.y=rockOrg().y+(y+.5f)*RH;float d=(p.y-h)*inv;float ed=sstep(7.f,14.f,len(V2(p.x*.62f+2.8f,p.z)));
    if(fabsf(d)<6){v3 q=V(p.x,p.y*1.6f,p.z);float n=1-fabsf(perlin(q/9.f,1000,221))*2.f;float n2=1-fabsf(perlin(q/3.6f,1000,222))*2.f;float n3=perlin(q/1.5f,1000,223);d-=(n*.95f+n2*.42f+n3*.18f-.45f)*ed;}
    surf3Dwrite(toH(d),s,x*2,y,z);}}
DV float rockD(v3 p){v3 u=(p-rockOrg())/V(RX*RH,RY*RH,RZ*RH);if(u.x<.004f||u.y<.004f||u.z<.004f||u.x>.996f||u.y>.996f||u.z>.996f)return 3.f;return tex3D<float>(P.rock,u.x,u.y,u.z);}
DV float sdBox(v3 p,v3 b){v3 q=V(fabsf(p.x)-b.x,fabsf(p.y)-b.y,fabsf(p.z)-b.z);return len(V(mx(q.x,0.f),mx(q.y,0.f),mx(q.z,0.f)))+mn(mx(q.x,mx(q.y,q.z)),0.f);}
DV float sdCyl(v3 p,float r,float h){float dx=len(V2(p.x,p.z))-r,dy=fabsf(p.y)-h;return mn(mx(dx,dy),0.f)+len(V2(mx(dx,0.f),mx(dy,0.f)));}
DV float towerR(float y){float h=sat(y/31.f);return mix(4.3f,2.75f,h)+.75f*sq(1-sat(y/6.f));}
#define M_ROCK 1
#define M_TOWER 2
#define M_METAL 3
#define M_LENS 4
#define M_WIN 5
#define M_ROOF 6
#define M_WALL 7
#define M_RED 8
DV void U(float&d,int&m,float d2,int m2){if(d2<d){d=d2;m=m2;}}
DV float mapHouse(v3 w,int&m){ // lighthouse + keeper's cottage
  float d=1e9f;m=0;v3 p=w-V(0,LH_BASE,0);float r=len(V2(p.x,p.z));float bound=mx(r-19.f,p.y-44.f);if(bound>3.f)return bound;
  if(r<9.f||p.y>9.f){
    float tr=(r-towerR(p.y))*.96f;float t=mx(tr,mx(p.y-31.f,-p.y-2.f));U(d,m,t,M_TOWER);
    if(p.y<12.f||p.y>0){ // windows, door
      float a[4]={5.5f,12.f,18.5f,25.f};for(int i=0;i<4;i++){float an=-.55f+.28f*i;float c=cosf(an),s=sinf(an);v3 q=V(p.x*c-p.z*s*-1.f,p.y-a[i],0);q=V(p.x*c+p.z*s,p.y-a[i],-p.x*s+p.z*c);float R=towerR(a[i]);
        float fr_=sdBox(q-V(0,0,-R),V(.62f,.95f,.22f));float in=sdBox(q-V(0,0,-R-.05f),V(.42f,.74f,.22f));float mul=mn(sdBox(q-V(0,0,-R-.2f),V(.04f,.74f,.1f)),sdBox(q-V(0,0,-R-.2f),V(.42f,.04f,.1f)));U(d,m,mx(fr_,-in),M_WALL);U(d,m,mul,M_METAL);U(d,m,sdBox(q-V(0,0,-R+.06f),V(.42f,.74f,.12f)),M_WIN);}
      {float c=cosf(-.2f),s=sinf(-.2f);v3 q=V(p.x*c+p.z*s,p.y-1.3f,-p.x*s+p.z*c);float R=towerR(1.f);U(d,m,sdBox(q-V(0,0,-R),V(1.05f,1.6f,.5f)),M_WALL);U(d,m,sdBox(q-V(0,-.15f,-R-.5f),V(.7f,1.35f,.1f)),M_METAL);}}
    v3 g=p-V(0,31.f,0);
    U(d,m,mx(r-mix(2.8f,4.05f,sat((g.y+1.6f)/1.6f)),mx(-g.y-1.6f,g.y))*.75f,M_TOWER);
    U(d,m,sdCyl(g-V(0,.18f,0),4.25f,.2f),M_METAL);
    {float an=atan2f(p.z,p.x);float k=2*PI/20;float a2=(floorf(an/k)+.5f)*k;v3 q=V(p.x-4.05f*cosf(a2),g.y-.95f,p.z-4.05f*sinf(a2));U(d,m,sdCyl(q,.045f,.62f),M_METAL);
      float rq=r-4.05f;for(int i=0;i<3;i++)U(d,m,len(V2(rq,g.y-.65f-.45f*i))-.045f,M_METAL);}
    U(d,m,sdCyl(g-V(0,1.3f,0),1.95f,1.1f),M_TOWER);U(d,m,sdCyl(g-V(0,2.42f,0),2.15f,.09f),M_METAL);
    {float an=atan2f(p.z,p.x);float k=2*PI/10;float a2=(floorf(an/k)+.5f)*k;v3 q=V(p.x-1.9f*cosf(a2),g.y-4.4f,p.z-1.9f*sinf(a2));U(d,m,sdCyl(q,.05f,2.f),M_METAL);U(d,m,len(V2(r-1.9f,g.y-4.4f))-.045f,M_METAL);}
    {v3 q=g-V(0,LAMP_Y-LH_BASE-31.f,0);float e=len(V(q.x/.85f,q.y/1.25f,q.z/.85f));U(d,m,(e-1)*.8f,M_LENS);}
    U(d,m,sdCyl(g-V(0,6.42f,0),2.35f,.12f),M_RED);
    {float y=g.y-6.5f;float rr=2.25f*sqrtf(mx(0.f,1-sq(clampf(y,0.f,1.9f)/1.95f)));U(d,m,mx((r-rr)*.6f,mx(-y,y-1.9f)),M_RED);}
    U(d,m,len(g-V(0,8.6f,0))-.38f,M_RED);U(d,m,sdCyl(g-V(0,9.9f,0),.05f,1.2f),M_METAL);}
  {float c=cosf(.32f),s=sinf(.32f);v3 q=p-V(-10.8f,0,2.f);q=V(q.x*c+q.z*s,q.y,-q.x*s+q.z*c); // cottage
    float b=sdBox(q-V(0,1.5f,0),V(4.2f,1.9f,2.6f));if(b<4.f){U(d,m,b,M_WALL);float ry=q.y-3.3f;float roof=mx(mx(fabsf(q.z)*.62f+ry*.785f-1.95f,-ry),fabsf(q.x)-4.6f);U(d,m,roof*.9f,M_ROOF);U(d,m,sdBox(q-V(2.9f,5.2f,.2f),V(.45f,1.3f,.45f)),M_WALL);
      for(int i=0;i<2;i++){v3 w2=q-V(-1.9f+3.4f*i,1.9f,-2.6f);U(d,m,sdBox(w2,V(.55f,.6f,.05f)),M_WIN);U(d,m,sdBox(w2,V(.04f,.6f,.09f)),M_METAL);U(d,m,sdBox(w2-V(0,-.68f,0),V(.7f,.07f,.14f)),M_METAL);}
      U(d,m,sdBox(q-V(-.2f,1.1f,-2.6f),V(.5f,1.1f,.07f)),M_METAL);}else U(d,m,b,M_WALL);}
  return d;}
DV float mapAll(v3 p,int&m){float d=rockD(p)*.62f;m=M_ROCK;int m2;float h=mapHouse(p,m2);if(h<d){d=h;m=m2;}return d;}
DV bool solidBox(v3 ro,v3 rd,float&t0,float&t1){float a0,a1,b0,b1;bool A=boxHit(ro,rd,V(-51,-9,-51),V(51,20,51),a0,a1),B=boxHit(ro,rd,V(-17,10,-8),V(7,60,8),b0,b1);if(!A&&!B)return false;t0=1e9f;t1=-1;if(A){t0=a0;t1=a1;}if(B){t0=mn(t0,b0);t1=mx(t1,b1);}return true;}
DV float hitSolid(v3 ro,v3 rd,float tmax,int&m){float t0,t1;if(!solidBox(ro,rd,t0,t1))return -1;t1=mn(t1,tmax);float t=t0+.01f;for(int i=0;i<220&&t<t1;i++){float d=mapAll(ro+rd*t,m);float e=mx(.012f,t*P.pix*.35f);if(d<e)return t;t+=mx(d,e*.7f);}return -1;}
DV float shadowSolid(v3 p,v3 l,float tmax,float k){float t0,t1;if(!solidBox(p,l,t0,t1))return 1;t1=mn(t1,tmax);float s=1,t=mx(t0,.15f);for(int i=0;i<70&&t<t1;i++){int m;float d=mapAll(p+l*t,m);s=mn(s,.5f+.5f*d*k/t);if(s<=0.f)return 0;t+=mx(d,.10f);}return sat(s)*sat(s)*(3-2*sat(s));}
