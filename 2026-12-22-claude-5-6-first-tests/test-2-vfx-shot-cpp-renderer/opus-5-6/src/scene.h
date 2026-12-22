// scene.h - world layout, timeline, per-frame parameters shared by host and device.
#pragma once
#include "core.h"
// World: metres, y up, sea level y=0. Lighthouse at the origin, camera travels along +z.
#define FPS 24.f
#define T_BREAK 1.95f
#define T_IMP 5.25f
HD v3 IMPACT(){return V(108,0,415);}
HD v3 BREAKP(){return V(-400,690,800);}
HD v3 METV(){return (IMPACT()-BREAKP())/(T_IMP-T_BREAK);}
HD float SPD(){return len(METV());}
HD v3 METD(){return norm(METV());}
HD v3 metPos(float t){return IMPACT()-METV()*(T_IMP-t);}
#define WIND V(5.f,0.f,-3.5f)
#define SHOCK_R(tp) (300.f*(tp)-9.f*(tp)*(tp))
#define BORE_R(tp) (24.f+54.f*(tp)-1.6f*(tp)*(tp))
#define LH_BASE 15.0f            // tower foot height on the islet
#define LAMP_Y 51.0f             // height of the lamp above the sea

struct Cam{v3 o,f,r,u;float th;};
#define GX 384
#define GY 240
#define GZ 384
#define GH 1.3333333f            // gas cell (m) -> 512 x 320 x 512 m
#define SX 672
#define SY 432
#define SZ 672
#define SH 0.76f                 // spray cell (m)
#define LX 128
#define LY 80
#define LZ 128                   // plume light grid, 4 m
HD v3 gasOrg(){return IMPACT()-V(GX*GH*.5f,0,GZ*GH*.5f);}
HD v3 sprOrg(){return IMPACT()-V(SX*SH*.5f,0,SZ*SH*.5f);}
// islet spray grid
#define IX 288
#define IY 160
#define IZ 288
#define IH 0.42f
HD v3 islOrg(){return V(-IX*IH*.5f,-1,-IZ*IH*.5f);}
// cloud light grids
#define KX 176
#define KY 56
#define KZ 176
HD v3 keyGOrg(){return V(-2100,440,-1000);} HD v3 keyGExt(){return V(3700,1700,3700);}
#define MX_ 400
#define MY_ 48
#define MZ_ 400
HD v3 moonGOrg(){return V(-9000,440,-4000);} HD v3 moonGExt(){return V(18000,1700,18000);}
// rock sdf
#define RX 256
#define RY 104
#define RZ 256
#define RH 0.4f
HD v3 rockOrg(){return V(-RX*RH*.5f,-9.f,-RZ*RH*.5f);}

struct Params{
  int W,H,frame,spp; float t,tp,shut,pix; Cam ca,cb;
  v3 keyPos,keyCol;float keyRad,keyFog;     // meteor, then fireball
  v3 moonDir,moonCol; v3 flPos,flCol; float beam; v3 ambUp,ambDn,cUp,cDn; v3 lampCol;
  float uw,keyVis;                                  // underwater glow after impact
  cudaTextureObject_t base,curl,n2,tauKey,tauMoon,tauFl,ocA[3],ocB[3],gas,spray,plL,plT,plO,rock,env,isl; float ocL[3];
  int gasOn,islOn,vmask; float expo;
};
__constant__ Params P;

// ------- timeline (host) -------
struct Spline{std::vector<float>t,y,m; // natural cubic
  Spline(std::vector<float>T,std::vector<float>Y):t(T),y(Y){int n=t.size();std::vector<float>a(n),b(n),c(n),d(n);m.assign(n,0);b[0]=b[n-1]=1;
    for(int i=1;i<n-1;i++){float h0=t[i]-t[i-1],h1=t[i+1]-t[i];a[i]=h0;b[i]=2*(h0+h1);c[i]=h1;d[i]=6*((y[i+1]-y[i])/h1-(y[i]-y[i-1])/h0);}
    for(int i=1;i<n;i++){float w=a[i]/b[i-1];b[i]-=w*c[i-1];d[i]-=w*d[i-1];}m[n-1]=d[n-1]/b[n-1];for(int i=n-2;i>=0;i--)m[i]=(d[i]-c[i]*m[i+1])/b[i];}
  float operator()(float x)const{int n=t.size(),i=0;while(i<n-2&&x>t[i+1])i++;float h=t[i+1]-t[i],A=(t[i+1]-x)/h,B=(x-t[i])/h;return A*y[i]+B*y[i+1]+((A*A*A-A)*m[i]+(B*B*B-B)*m[i+1])*h*h/6;}};
