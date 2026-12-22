// core.h - maths, hashing, texture helpers. Everything here is hand written on top of raw CUDA C++.
#pragma once
#include <cuda_runtime.h>
#include <cuda_fp16.h>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <cstring>
#include <algorithm>
#include <string>
#define HD __host__ __device__ __forceinline__
#define DV __device__ __forceinline__
typedef float3 v3; typedef float2 v2; typedef float4 v4;
#define CK(x) do{cudaError_t e_=(x); if(e_!=cudaSuccess){fprintf(stderr,"CUDA error %s at %s:%d\n",cudaGetErrorString(e_),__FILE__,__LINE__);exit(1);}}while(0)

HD v3 V(float x,float y,float z){v3 r;r.x=x;r.y=y;r.z=z;return r;}
HD v3 V(float a){return V(a,a,a);}
HD v2 V2(float x,float y){v2 r;r.x=x;r.y=y;return r;}
HD v4 V4(float x,float y,float z,float w){v4 r;r.x=x;r.y=y;r.z=z;r.w=w;return r;}
HD v4 V4(v3 a,float w){return V4(a.x,a.y,a.z,w);}
HD v3 xyz(v4 a){return V(a.x,a.y,a.z);}
HD v3 operator+(v3 a,v3 b){return V(a.x+b.x,a.y+b.y,a.z+b.z);}
HD v3 operator-(v3 a,v3 b){return V(a.x-b.x,a.y-b.y,a.z-b.z);}
HD v3 operator*(v3 a,v3 b){return V(a.x*b.x,a.y*b.y,a.z*b.z);}
HD v3 operator/(v3 a,v3 b){return V(a.x/b.x,a.y/b.y,a.z/b.z);}
HD v3 operator*(v3 a,float s){return V(a.x*s,a.y*s,a.z*s);}
HD v3 operator*(float s,v3 a){return a*s;}
HD v3 operator/(v3 a,float s){return a*(1.f/s);}
HD v3 operator-(v3 a){return V(-a.x,-a.y,-a.z);}
HD v3 operator+(v3 a,float s){return V(a.x+s,a.y+s,a.z+s);}
HD v3 operator-(v3 a,float s){return V(a.x-s,a.y-s,a.z-s);}
HD void operator+=(v3&a,v3 b){a=a+b;} HD void operator-=(v3&a,v3 b){a=a-b;}
HD void operator*=(v3&a,float s){a=a*s;} HD void operator*=(v3&a,v3 s){a=a*s;}
HD v2 operator+(v2 a,v2 b){return V2(a.x+b.x,a.y+b.y);} HD v2 operator-(v2 a,v2 b){return V2(a.x-b.x,a.y-b.y);}
HD v2 operator*(v2 a,float s){return V2(a.x*s,a.y*s);} HD void operator+=(v2&a,v2 b){a=a+b;}
HD v4 operator+(v4 a,v4 b){return V4(a.x+b.x,a.y+b.y,a.z+b.z,a.w+b.w);} HD v4 operator*(v4 a,float s){return V4(a.x*s,a.y*s,a.z*s,a.w*s);}
HD v4 operator-(v4 a,v4 b){return V4(a.x-b.x,a.y-b.y,a.z-b.z,a.w-b.w);} HD void operator+=(v4&a,v4 b){a=a+b;}
HD float dot(v3 a,v3 b){return a.x*b.x+a.y*b.y+a.z*b.z;} HD float dot(v2 a,v2 b){return a.x*b.x+a.y*b.y;}
HD v3 cross(v3 a,v3 b){return V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
HD float len(v3 a){return sqrtf(dot(a,a));} HD float len(v2 a){return sqrtf(dot(a,a));}
HD v3 norm(v3 a){return a*(1.f/sqrtf(dot(a,a)+1e-20f));}
HD float mn(float a,float b){return a<b?a:b;} HD float mx(float a,float b){return a>b?a:b;}
HD int imn(int a,int b){return a<b?a:b;} HD int imx(int a,int b){return a>b?a:b;}
HD float clampf(float x,float a,float b){return x<a?a:(x>b?b:x);} HD float sat(float x){return clampf(x,0.f,1.f);}
HD float mix(float a,float b,float t){return a+(b-a)*t;} HD v3 mix(v3 a,v3 b,float t){return a+(b-a)*t;}
HD float sstep(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3.f-2.f*t);}
HD float remap(float x,float a,float b,float c,float d){return c+(x-a)/(b-a)*(d-c);}
HD float sq(float x){return x*x;} HD float fr(float x){return x-floorf(x);}
HD float lum(v3 c){return .2126f*c.x+.7152f*c.y+.0722f*c.z;}
HD v3 reflect(v3 d,v3 n){return d-n*(2.f*dot(d,n));}
HD v3 vexp(v3 a){return V(expf(a.x),expf(a.y),expf(a.z));}
const float PI=3.14159265f;

HD unsigned pcg(unsigned v){unsigned s=v*747796405u+2891336453u;unsigned w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
HD unsigned hash3(int x,int y,int z){return pcg(x+pcg(y+pcg(z)));}
HD float u01(unsigned h){return (h>>8)*(1.f/16777216.f);}
struct Rng{unsigned s; HD float f(){s=pcg(s);return u01(s);} HD float n(){float a=f()+1e-7f,b=f();return sqrtf(-2.f*logf(a))*cosf(6.2831853f*b);}
  HD v3 sph(){float z=2*f()-1,a=6.2831853f*f(),r=sqrtf(mx(0.f,1-z*z));return V(r*cosf(a),r*sinf(a),z);} };

// smooth 1D value noise for timeline wobble (host + device)
HD float n1(float x,int seed){int i=(int)floorf(x);float f=x-i;f=f*f*(3-2*f);return mix(u01(hash3(i,seed,77)),u01(hash3(i+1,seed,77)),f)*2-1;}

// black-body colour: Planck sampled at three wavelengths, white-balanced so 5200K is neutral, luminance-normalised
HD v3 blackbody(float K){
  auto pl=[](float um,float T){return 1.f/(um*um*um*um*um*(expf(14388.f/(um*T))-1.f));};
  float w=5200.f;v3 c=V(pl(.610f,K)/pl(.610f,w),pl(.549f,K)/pl(.549f,w),pl(.468f,K)/pl(.468f,w));
  return c/(lum(c)+1e-12f);
}
HD float hg(float mu,float g){float g2=g*g;float d=1+g2-2*g*mu;return (1-g2)/(12.5663706f*d*sqrtf(d));}

struct Tex{cudaArray_t arr=0;cudaTextureObject_t tex=0;cudaSurfaceObject_t surf=0;int nx=0,ny=0,nz=0;};
inline Tex makeTex(int nx,int ny,int nz,cudaChannelFormatDesc fd,cudaTextureAddressMode am,bool norm=true,bool normRead=false,bool linear=true){
  Tex t;t.nx=nx;t.ny=ny;t.nz=nz;
  if(nz>0) CK(cudaMalloc3DArray(&t.arr,&fd,make_cudaExtent(nx,ny,nz),cudaArraySurfaceLoadStore));
  else CK(cudaMallocArray(&t.arr,&fd,nx,ny,cudaArraySurfaceLoadStore));
  cudaResourceDesc rd={};rd.resType=cudaResourceTypeArray;rd.res.array.array=t.arr;
  cudaTextureDesc td={};td.addressMode[0]=td.addressMode[1]=td.addressMode[2]=am;td.filterMode=linear?cudaFilterModeLinear:cudaFilterModePoint;
  td.normalizedCoords=norm;td.readMode=normRead?cudaReadModeNormalizedFloat:cudaReadModeElementType;
  CK(cudaCreateTextureObject(&t.tex,&rd,&td,0));CK(cudaCreateSurfaceObject(&t.surf,&rd));return t;
}
DV ushort4 toH4(v4 a){ushort4 r;half h;h=__float2half(a.x);r.x=*(unsigned short*)&h;h=__float2half(a.y);r.y=*(unsigned short*)&h;h=__float2half(a.z);r.z=*(unsigned short*)&h;h=__float2half(a.w);r.w=*(unsigned short*)&h;return r;}
DV unsigned short toH(float a){half h=__float2half(a);return *(unsigned short*)&h;}
DV v4 t3(cudaTextureObject_t t,v3 p){return tex3D<float4>(t,p.x,p.y,p.z);}
DV v4 t2(cudaTextureObject_t t,float x,float y){return tex2D<float4>(t,x,y);}
inline int cdiv(int a,int b){return (a+b-1)/b;}
