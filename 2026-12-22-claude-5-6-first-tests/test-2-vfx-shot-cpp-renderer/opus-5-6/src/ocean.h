// ocean.h - Tessendorf ocean: JONSWAP spectrum, three cascades, own Stockham FFT on the GPU.
#pragma once
#include "scene.h"
#define ON 512
#define OC 3
struct Ocean{
  v2 *h0,*a,*b;float*foam;Tex A[OC],B[OC];cudaMipmappedArray_t mA[OC],mB[OC];cudaTextureObject_t tA[OC],tB[OC];int lv;float L[OC]={997.f,173.f,29.f};
};
// field order per cascade: 0:(h,Dx) 1:(Dz,Sx) 2:(Sz,Jxx) 3:(Jzz,Jxz)
__global__ void kOceanInit(v2*h0,int c,float L,float kmin,float kmax,float wind,float wx,float wz,float amp){
  int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;
  int nx=x<ON/2?x:x-ON,ny=y<ON/2?y:y-ON;float dk=2*PI/L;float kx=nx*dk,kz=ny*dk,k=sqrtf(kx*kx+kz*kz);v2 o=V2(0,0);
  if(k>=kmin&&k<kmax&&k>1e-6f){float g=9.81f,w=sqrtf(g*k),F=140000.f;float wp=22.f*powf(g*g/(wind*F),.3333f);float al=.076f*powf(wind*wind/(F*g),.22f);
    float sg=w<=wp?.07f:.09f,r=expf(-sq(w-wp)/(2*sg*sg*wp*wp));float S=al*g*g/powf(w,5)*expf(-1.25f*powf(wp/w,4))*powf(3.3f,r);
    float th=(kx*wx+kz*wz)/k;float D=th>0?(2/PI)*th*th:(2/PI)*th*th*.08f;D=mix(D,1/(2*PI),sat((k-.6f)/8.f)*.5f);
    float Sk=S*D*(g/(2*w))/k*dk*dk;Rng R{hash3(x,y,900+c)};float A=.5f*sqrtf(Sk)*amp*expf(-sq(k*.012f));o=V2(R.n()*A,R.n()*A);}
  h0[(c*ON+y)*ON+x]=o;}
__global__ void kOceanSpec(const v2*h0,v2*o,int c,float L,float t){
  int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;int nx=x<ON/2?x:x-ON,ny=y<ON/2?y:y-ON;float dk=2*PI/L;
  float kx=nx*dk,kz=ny*dk,k=sqrtf(kx*kx+kz*kz);v2 p=h0[(c*ON+y)*ON+x],q=h0[(c*ON+((ON-y)&(ON-1)))*ON+((ON-x)&(ON-1))];q.y=-q.y;
  float w=sqrtf(9.81f*k)*t,cs=cosf(w),sn=sinf(w);v2 h=V2(p.x*cs-p.y*sn+q.x*cs+q.y*sn,p.x*sn+p.y*cs-q.x*sn+q.y*cs);if(k<1e-6f)h=V2(0,0);
  float ik=k>1e-6f?1.f/k:0;auto I=[](v2 a,float s){return V2(-a.y*s,a.x*s);}; // i*s*a
  v2 f[8];f[0]=h;f[1]=I(h,-kx*ik);f[2]=I(h,-kz*ik);f[3]=I(h,kx);f[4]=I(h,kz);f[5]=h*(kx*kx*ik);f[6]=h*(kz*kz*ik);f[7]=h*(kx*kz*ik);
  for(int i=0;i<4;i++){v2 a=f[2*i],b=f[2*i+1];o[((c*4+i)*ON+y)*ON+x]=V2(a.x-b.y,a.y+b.x);}}
// one Stockham radix-2 stage for every line of every field at once
__global__ void kFFT(const v2*in,v2*out,int Ns,int vert){int j=blockIdx.x*blockDim.x+threadIdx.x,l=blockIdx.y*blockDim.y+threadIdx.y,f=blockIdx.z;if(j>=ON/2)return;
  int k=j&(Ns-1);float an=PI*k/Ns;float c=cosf(an),s=sinf(an);int st=vert?ON:1,ls=vert?1:ON;const v2*I=in+(size_t)f*ON*ON+l*ls;v2*O=out+(size_t)f*ON*ON+l*ls;
  v2 a=I[j*st],b=I[(j+ON/2)*st];b=V2(b.x*c-b.y*s,b.x*s+b.y*c);int e=((j-k)<<1)+k;O[e*st]=a+b;O[(e+Ns)*st]=a-b;}
__global__ void kOceanTex(const v2*in,float*foam,int c,cudaSurfaceObject_t A,cudaSurfaceObject_t B,float chop,float dt){
  int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;auto F=[&](int i){return in[((c*4+i)*ON+y)*ON+x];};
  v2 f0=F(0),f1=F(1),f2=F(2),f3=F(3);float jx=1+chop*f2.y,jz=1+chop*f3.x,jc=chop*f3.y;float J=jx*jz-jc*jc;
  float&fo=foam[(c*ON+y)*ON+x];float add=sat((.62f-J)*2.2f);fo=mx(fo*expf(-dt*.55f),add);
  surf2Dwrite(V4(f0.x,chop*f0.y,chop*f1.x,fo),A,x*16,y);float sx=f1.y/mx(.35f,jx),sz=f2.x/mx(.35f,jz);surf2Dwrite(V4(sx,sz,sx*sx+sz*sz,J),B,x*16,y);}
__global__ void kMip(cudaSurfaceObject_t src,cudaSurfaceObject_t dst,int n){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=n||y>=n)return;
  v4 s=V4(0,0,0,0);for(int i=0;i<4;i++)s+=surf2Dread<float4>(src,(2*x+(i&1))*16,2*y+(i>>1));surf2Dwrite(s*.25f,dst,x*16,y);}
inline void oceanInit(Ocean&O){
  size_t n=(size_t)ON*ON;CK(cudaMalloc(&O.h0,n*OC*8));CK(cudaMalloc(&O.a,n*OC*4*8));CK(cudaMalloc(&O.b,n*OC*4*8));CK(cudaMalloc(&O.foam,n*OC*4));cudaMemset(O.foam,0,n*OC*4);O.lv=10;
  float cut[4]={0.f,2*PI*6/O.L[1],2*PI*6/O.L[2],1e9f};v3 w=norm(V(.55f,0,-.8f));
  for(int c=0;c<OC;c++){kOceanInit<<<dim3(64,64),dim3(8,8)>>>(O.h0,c,O.L[c],cut[c],cut[c+1],15.f,w.x,w.z,c==0?1.05f:1.0f);
    for(int m=0;m<2;m++){auto&arr=m?O.mB[c]:O.mA[c];auto fd=cudaCreateChannelDesc<float4>();CK(cudaMallocMipmappedArray(&arr,&fd,make_cudaExtent(ON,ON,0),O.lv,cudaArraySurfaceLoadStore));
      cudaResourceDesc rd={};rd.resType=cudaResourceTypeMipmappedArray;rd.res.mipmap.mipmap=arr;cudaTextureDesc td={};td.addressMode[0]=td.addressMode[1]=cudaAddressModeWrap;td.filterMode=cudaFilterModeLinear;td.mipmapFilterMode=cudaFilterModeLinear;td.normalizedCoords=1;td.maxMipmapLevelClamp=9;td.maxAnisotropy=8;
      CK(cudaCreateTextureObject(m?&O.tB[c]:&O.tA[c],&rd,&td,0));}}}
inline void oceanStep(Ocean&O,float t,float dt){
  for(int c=0;c<OC;c++)kOceanSpec<<<dim3(64,64),dim3(8,8)>>>(O.h0,O.a,c,O.L[c],t+40.f);
  v2*a=O.a,*b=O.b;for(int v=0;v<2;v++)for(int Ns=1;Ns<ON;Ns*=2){kFFT<<<dim3(ON/2/16,ON/16,OC*4),dim3(16,16)>>>(a,b,Ns,v);std::swap(a,b);}
  for(int c=0;c<OC;c++){cudaSurfaceObject_t s[2][12];for(int m=0;m<2;m++)for(int l=0;l<O.lv;l++){cudaArray_t ar;CK(cudaGetMipmappedArrayLevel(&ar,m?O.mB[c]:O.mA[c],l));cudaResourceDesc rd={};rd.resType=cudaResourceTypeArray;rd.res.array.array=ar;CK(cudaCreateSurfaceObject(&s[m][l],&rd));}
    kOceanTex<<<dim3(64,64),dim3(8,8)>>>(a,O.foam,c,s[0][0],s[1][0],c==0?1.15f:1.05f,dt);
    for(int m=0;m<2;m++)for(int l=1;l<O.lv;l++){int n=ON>>l;kMip<<<dim3(cdiv(n,8),cdiv(n,8)),dim3(8,8)>>>(s[m][l-1],s[m][l],n);}
    CK(cudaDeviceSynchronize());for(int m=0;m<2;m++)for(int l=0;l<O.lv;l++)cudaDestroySurfaceObject(s[m][l]);}}
