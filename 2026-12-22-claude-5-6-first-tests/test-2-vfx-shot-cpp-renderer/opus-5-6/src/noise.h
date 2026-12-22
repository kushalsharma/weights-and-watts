// noise.h - tileable Perlin / Worley noise baked to 3D and 2D textures at start-up.
#pragma once
#include "core.h"
DV v3 grad3(int x,int y,int z,int per,int seed){x=((x%per)+per)%per;y=((y%per)+per)%per;z=((z%per)+per)%per;
  unsigned h=hash3(x,y,z+seed*131);float a=u01(h)*2-1,b=u01(pcg(h))*6.2831853f,r=sqrtf(mx(0.f,1-a*a));return V(r*cosf(b),r*sinf(b),a);}
DV float perlin(v3 p,int per,int seed){int x=(int)floorf(p.x),y=(int)floorf(p.y),z=(int)floorf(p.z);v3 f=V(p.x-x,p.y-y,p.z-z);
  v3 u=V(f.x*f.x*f.x*(f.x*(f.x*6-15)+10),f.y*f.y*f.y*(f.y*(f.y*6-15)+10),f.z*f.z*f.z*(f.z*(f.z*6-15)+10));float r=0;
  for(int i=0;i<8;i++){int a=i&1,b=(i>>1)&1,c=i>>2;float w=(a?u.x:1-u.x)*(b?u.y:1-u.y)*(c?u.z:1-u.z);r+=w*dot(grad3(x+a,y+b,z+c,per,seed),f-V(a,b,c));}
  return r*1.5f;}
DV float pfbm(v3 p,int per,int oct,int seed){float s=0,a=.5f,n=0;for(int i=0;i<oct;i++){s+=a*perlin(p*per,per,seed+i);n+=a;a*=.5f;per*=2;}return s/n;} // ~[-1,1]
DV v2 worley(v3 p,int per,int seed){int x=(int)floorf(p.x),y=(int)floorf(p.y),z=(int)floorf(p.z);float d1=9,d2=9;
  for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){int a=((x+i)%per+per)%per,b=((y+j)%per+per)%per,c=((z+k)%per+per)%per;unsigned h=hash3(a,b,c+seed*177);
    v3 q=V(x+i+u01(h),y+j+u01(pcg(h)),z+k+u01(pcg(pcg(h)+5)));float d=dot(q-p,q-p);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
  return V2(sqrtf(d1),sqrtf(d2));}
DV float wfbm(v3 p,int per,int seed){return sat(1-worley(p*per,per,seed).x)*.625f+sat(1-worley(p*(2*per),2*per,seed+1).x)*.25f+sat(1-worley(p*(4*per),4*per,seed+2).x)*.125f;}
// x: perlin-worley (big billows) y: worley fbm mid z: worley fbm fine w: perlin fbm in [0,1]
__global__ void kBase(cudaSurfaceObject_t s,int n){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=n||y>=n)return;
  for(int z=blockIdx.z;z<n;z+=gridDim.z){v3 p=V((x+.5f)/n,(y+.5f)/n,(z+.5f)/n);
    float pf=sat(pfbm(p,4,6,1)*.75f+.5f);float w=wfbm(p,4,11);float pw=sat(remap(pf,0,1,w,1));pw=sat(remap(pf,-(1-w)*.9f+0.f,1,0,1))*.5f+pw*.5f;
    v4 o=V4(pw,wfbm(p,6,21),wfbm(p,12,31),pf);surf3Dwrite(toH4(o),s,x*8,y,z);}}
__global__ void kCurl(cudaSurfaceObject_t s,int n){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=n||y>=n)return;
  for(int z=blockIdx.z;z<n;z+=gridDim.z){v3 p=V((x+.5f)/n,(y+.5f)/n,(z+.5f)/n);float e=1.f/n;
    auto A=[&](v3 q){return V(pfbm(q,4,3,41),pfbm(q,4,3,51),pfbm(q,4,3,61));};
    v3 dx=(A(p+V(e,0,0))-A(p-V(e,0,0)))/(2*e),dy=(A(p+V(0,e,0))-A(p-V(0,e,0)))/(2*e),dz=(A(p+V(0,0,e))-A(p-V(0,0,e)))/(2*e);
    v3 c=V(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x)*.06f;surf3Dwrite(toH4(V4(c,pfbm(p,5,4,71))),s,x*8,y,z);}}
// 2D: x fbm[0,1] y ridged z foam filaments w: second fbm
__global__ void k2D(cudaSurfaceObject_t s,int n){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=n||y>=n)return;
  v3 p=V((x+.5f)/n,(y+.5f)/n,.37f);float a=pfbm(p,6,7,81)*.8f+.5f;float r=0,am=.5f;int per=6;for(int i=0;i<6;i++){r+=am*sq(1-fabsf(perlin(p*per,per,91+i))*1.6f);am*=.5f;per*=2;}
  v3 w=p+V(pfbm(p,8,4,101),pfbm(p,8,4,111),0)*.035f;float f=0;{v2 q=worley(w*20,20,121);v2 q2=worley(w*44,44,131);v2 q3=worley(w*90,90,141);
    f=.5f*sq(sat(1-(q.y-q.x)*2.4f))+.33f*sq(sat(1-(q2.y-q2.x)*2.2f))+.25f*sq(sat(1-(q3.y-q3.x)*2.f));}
  surf2Dwrite(toH4(V4(sat(a),sat(r),sat(f),sat(pfbm(p+V(.3f,.6f,.2f),10,6,151)*.8f+.5f))),s,x*8,y);}
struct Noise{Tex base,curl,n2;};
inline Noise makeNoise(){Noise N;auto h4=cudaCreateChannelDescHalf4();
  N.base=makeTex(160,160,160,h4,cudaAddressModeWrap);N.curl=makeTex(80,80,80,h4,cudaAddressModeWrap);N.n2=makeTex(2048,2048,0,h4,cudaAddressModeWrap);
  kBase<<<dim3(20,20,16),dim3(8,8,1)>>>(N.base.surf,160);kCurl<<<dim3(10,10,16),dim3(8,8,1)>>>(N.curl.surf,80);k2D<<<dim3(128,128,1),dim3(16,16,1)>>>(N.n2.surf,2048);CK(cudaDeviceSynchronize());return N;}
