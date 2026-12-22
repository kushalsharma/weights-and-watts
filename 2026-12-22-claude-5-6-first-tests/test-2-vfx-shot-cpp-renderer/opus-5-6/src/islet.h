// islet.h - surf bursting on the rocks: small ballistic spray system around the islet.
#pragma once
#include "gas.h"
#define NIS 3000000
struct Islet{unsigned*g;Tex tex;};
inline void islInit(Islet&S){CK(cudaMalloc(&S.g,(size_t)IX*IY*IZ*4));S.tex=makeTex(IX,IY,IZ,cudaCreateChannelDescHalf(),cudaAddressModeBorder);}
inline void islAdvance(Islet&S,float t,float dt){}
// stateless: each droplet belongs to a burst (angle, start time, strength); position is closed-form, so any frame can be evaluated directly
__global__ void kIsl(unsigned*g,float t,float shut){int i=blockIdx.x*blockDim.x+threadIdx.x;if(i>=NIS)return;Rng r{hash3(i,888,1)};int B=i%150;Rng q{hash3(B,999,2)};
  float an=6.2831853f*q.f();float per=3.1f+3.4f*q.f();float ph=per*q.f();float str=.30f+.70f*powf(q.f(),2.2f);float a=t+ph;int cyc=(int)floorf(a/per);a-=cyc*per;Rng c{hash3(B,cyc,3)};str*=.55f+.6f*c.f();an+=.2f*(c.f()-.5f);
  // the blast front reaches the rocks: every point facing the impact throws spray at once, later the bore does it again, harder
  v3 I=IMPACT();float ts=T_IMP+(len(V2(I.x,I.z))-40)/292.f;float tb=t-ts;float face=sat(cosf(an)*(I.x/429.f)+sinf(an)*(I.z/429.f)+.35f);float wd=0;if(tb>0&&(i%3)){a=tb-.25f*q.f();if(a<0)return;str=1.1f*face+.12f;wd=1;}
  if(a<0||a>3.4f)return;a+=shut*(r.f()-.5f);a-=.35f*r.f();if(a<0)return;float sp=.10f+.22f*q.f();float th=an+r.n()*sp;float rad=0;
  // walk outward to find the shoreline along this angle
  v3 d=V(cosf(th),0,sinf(th));for(rad=62;rad>12;rad-=1.5f)if(rockD(d*rad+V(0,.6f,0))<.9f)break;if(rad<=12.5f)return;
  float f=powf(r.f(),.6f);v3 v0=(d*(-1.5f+r.n()*2.2f)+V(r.n()*1.7f,0,r.n()*1.7f))+V(0,(6+17*r.f())*f,0)*1.f;v0=v0*str*1.15f;if(wd>0)v0+=(-1.f*norm(V(I.x,0,I.z)))*(9.f*face*r.f())*expf(-0.f);
  float k=.5f+1.7f*r.f();v3 vt=V(4.5f,-9.81f/k,-3.f);float e=(1-expf(-k*a))/k;v3 p=d*(rad+.8f)+V(0,.4f,0)+(v0-vt)*e+vt*a;if(p.y<-.5f)return;
  v3 u=(p-islOrg())/IH-V(.5f);int x=(int)floorf(u.x),y=(int)floorf(u.y),z=(int)floorf(u.z);if(x<0||y<0||z<0||x>=IX-1||y>=IY-1||z>=IZ-1)return;v3 w=V(u.x-x,u.y-y,u.z-z);float A=.0016f*str*expf(-a*.8f)*FIX/(IH*IH*IH);
  for(int c=0;c<8;c++)atomicAdd(g+((size_t)(z+(c>>2))*IY+y+((c>>1)&1))*IX+x+(c&1),(unsigned)(A*((c&1)?w.x:1-w.x)*((c&2)?w.y:1-w.y)*((c&4)?w.z:1-w.z)));}
__global__ void kIslTex(const unsigned*g,cudaSurfaceObject_t s){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=IX||y>=IY)return;for(int z=blockIdx.z;z<IZ;z+=gridDim.z)surf3Dwrite(toH(mn(g[((size_t)z*IY+y)*IX+x]/FIX,3.f)),s,x*2,y,z);}
inline void islGrid(Islet&S,float t,float shut){cudaMemset(S.g,0,(size_t)IX*IY*IZ*4);kIsl<<<cdiv(NIS,256),256>>>(S.g,t,shut);kIslTex<<<dim3(IX/16,IY/8,IZ/8),dim3(16,8)>>>(S.g,S.tex.surf);}
