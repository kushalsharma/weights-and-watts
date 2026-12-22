// main.cu - frame loop: advance simulations, rebuild light caches, trace, post-process, pipe to ffmpeg.
#include "scene.h"
#include <algorithm>
#include <chrono>
#include <sys/stat.h>
#include "trace.h"
#include "gas.h"
#include "islet.h"
static double now(){return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count();}

DV float ign(float x,float y){return fr(52.9829189f*fr(.06711056f*x+.00583715f*y));}
__global__ void kRender(v4*acc,float*dep,int s,int y0){int x=blockIdx.x*blockDim.x+threadIdx.x,y=y0+blockIdx.y*blockDim.y+threadIdx.y;if(x>=P.W||y>=P.H)return;
  Rng R{hash3(x+y*P.W,s,P.frame)};float jit=fr(ign(x+5.588238f*(P.frame%64),y+3.1f*(P.frame%64))+s*.61803399f);float tj=(s+R.f())/P.spp;float t=P.t+(tj-.5f)*P.shut;
  auto tri=[&](){float u=R.f()*2;return (u<1?sqrtf(u)-1:1-sqrtf(2-u))*.95f;};float fx=x+.5f+tri(),fy=y+.5f+tri();
  v3 o=mix(P.ca.o,P.cb.o,tj),f=mix(P.ca.f,P.cb.f,tj),r=mix(P.ca.r,P.cb.r,tj),u=mix(P.ca.u,P.cb.u,tj);float sx=(2*fx/P.W-1)*P.ca.th*P.W/P.H,sy=(1-2*fy/P.H)*P.ca.th;
  {float r2=(sx*sx+sy*sy);float k=1-.035f*r2;sx*=k;sy*=k;} // slight barrel, like a real wide lens
  v3 rd=norm(f+r*sx+u*sy);float d;v3 c=trace(o,rd,t,R,jit,d);if(!(c.x==c.x&&c.y==c.y&&c.z==c.z))c=V(0.f);float m=mx(c.x,mx(c.y,c.z));if(m>900.f)c*=900.f/m;
  v4&a=acc[y*P.W+x];if(s==0){a=V4(0,0,0,0);dep[y*P.W+x]=d;}a+=V4(c,1);}
#define EW 1024
#define EH 256
__global__ void kEnv(cudaSurfaceObject_t s,v4*o){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=EW||y>=EH)return;v3 L=V(0.f);Rng R{hash3(x,y,P.frame)};v3 ro=V(60,6,40);
  for(int i=0;i<5;i++){float u=(x+R.f())/EW,v=(y+R.f())/EH;float el=v*v;float c=sqrtf(mx(0.f,1-el*el));v3 rd=V(c*sinf(u*2*PI),mx(el,.0015f),c*cosf(u*2*PI));Vol k=march(ro,rd,17000.f,P.t,(i+R.f())/5,VCLOUD,1.9f);v3 S=sky(rd);float m=lum(S);if(m>2)S*=2/m;
    float fv=expf(-fogTau(ro,rd,mn(k.d,30000.f)));float fs=expf(-fogTau(ro,rd,30000.f));v3 fc=P.cUp*.55f+V(.0010f,.0014f,.0020f);v3 l=(S*fs+fc*(1-fs))*k.T+k.L*fv+fc*((1-fv)*(1-k.T))+fogIn(ro,rd,mn(k.d,17000.f),R.f())*.6f;if(lum(l)<1e6f)L+=l;}
  v4 r=V4(L/5,1);surf2Dwrite(r,s,x*16,y);o[y*EW+x]=r;}

// ---- embers: point emitters drawn as motion-blurred streaks, attenuated by whatever smoke is in front ----
DV float transTo(v3 a,v3 b,float t){v3 d=b-a;float l=len(d);d=d/l;float tau=0;const int N=36;for(int i=0;i<N;i++){float u=(i+.5f)/N;v3 p=a+d*(l*u);float s,e,g;if(P.gasOn){v3 q=toGas(p);tau+=tex3D<float>(P.plO,q.x,q.y,q.z)*l/N;}if(trail(p,t,2.f,s,e,g))tau+=s*l/N*.6f;}if(b.y>CB0-40)for(int i=0;i<16;i++)tau+=cloud(a+d*(l*(1-(i+.5f)/16*.4f)),t,1)*l*.4f/16;return expf(-tau);}
#define NSP 46000
#define NIE 11000
__global__ void kEmber(v4*acc,const float*dep){int i=blockIdx.x*blockDim.x+threadIdx.x;if(i>=NSP+NIE+NCH)return;float t0=P.t-P.shut*.5f,t1=P.t+P.shut*.5f;Rng r{hash3(i,31337,7)};v3 x0,v0;float k,life,I,K,tb;
  if(i<NSP){tb=-.4f+(T_IMP+.4f)*(i+r.f())/NSP;v3 D=METD();v3 s=r.sph();s=s-D*dot(s,D);x0=metPos(tb)+s*7.f+D*4.f;float q=r.f();v0=METV()*(.10f+.80f*q*q)+r.sph()*(8+34*r.f());k=1.1f+2.6f*r.f();life=.25f+1.9f*powf(r.f(),2.2f);I=420.f*powf(r.f(),4.f)+14;K=2900;}
  else if(i<NSP+NIE){tb=T_IMP+.30f*powf(r.f(),2.f);int c=r.f()*NCH;bool fol=r.f()<.18f;float az=6.2831853f*r.f(),el=.12f+1.3f*r.f();v0=V(cosf(el)*cosf(az),sinf(el),cosf(el)*sinf(az))*(26+135*powf(r.f(),1.6f))+V(12,0,-10);x0=IMPACT()+V(0,5,0)+r.sph()*8;k=.25f+.9f*r.f();
    if(fol){v3 cv=chunkV(c);float ck=.22f+.25f*u01(hash3(c,5,5));float a=2.2f*r.f();tb=T_IMP+a;x0=balPos(IMPACT()+V(0,4,0),cv,ck,a);v0=(balPos(IMPACT()+V(0,4,0),cv,ck,a+.02f)-x0)/.02f*.75f+r.sph()*26;k=.8f+r.f();}life=.5f+2.6f*powf(r.f(),1.7f);I=150*powf(r.f(),5.f)+4;K=2700;}
  else{int c=i-NSP-NIE;tb=T_IMP;x0=IMPACT()+V(0,4,0);v0=chunkV(c);k=.22f+.25f*u01(hash3(c,5,5));life=3.6f;I=260.f;K=2900;}
  float a0=t0-tb,a1=t1-tb;if(a1<=0||a0>life)return;a0=mx(a0,0.f);v3 p0=balPos(x0,v0,k,a0),p1=balPos(x0,v0,k,a1);if(p1.y<0)return;float u=a1/life;if(u>1)return;float T=mix(K,1150.f,powf(u,.7f));I*=powf(T/K,5.f)*sstep(1.f,.75f,u)*(a1-a0)/P.shut*(.75f+.5f*r.f());
  auto pr=[&](v3 p,const Cam&c,float&x,float&y,float&z){v3 d=p-c.o;z=dot(d,c.f);if(z<1)return false;float a=dot(d,c.r)/z,b=dot(d,c.u)/z;float r2=a*a+b*b;float kk=1+.035f*r2;a*=kk;b*=kk;x=(a/(c.th*P.W/P.H)*.5f+.5f)*P.W;y=(.5f-.5f*b/c.th)*P.H;return true;};
  float xa,ya,za,xb,yb,zb;if(!pr(p0,P.ca,xa,ya,za)||!pr(p1,P.cb,xb,yb,zb))return;if(mx(xa,xb)<-20||mn(xa,xb)>P.W+20||mx(ya,yb)<-20||mn(ya,yb)>P.H+20)return;
  float Tr=transTo(P.ca.o,p1,P.t);if(Tr<.01f)return;v3 c=blackbody(T)*(I*Tr/(za*za*P.pix*P.pix));float L=sqrtf(sq(xb-xa)+sq(yb-ya));int n=imn(240,imx(2,(int)(L*1.6f)));float ds=len(p0-P.ca.o);
  for(int s=0;s<n;s++){float w=(s+.5f)/n;float x=mix(xa,xb,w)-.5f,y=mix(ya,yb,w)-.5f;int ix=(int)floorf(x),iy=(int)floorf(y);float fx=x-ix,fy=y-iy;for(int q=0;q<4;q++){int X=ix+(q&1),Y=iy+(q>>1);if(X<0||Y<0||X>=P.W||Y>=P.H)continue;if(dep[Y*P.W+X]<ds-8)continue;float ww=((q&1)?fx:1-fx)*((q>>1)?fy:1-fy)/n;v4*o=acc+Y*P.W+X;atomicAdd(&o->x,c.x*ww);atomicAdd(&o->y,c.y*ww);atomicAdd(&o->z,c.z*ww);}}}

// ---- post ----
struct Img{v4*p;int w,h;};
DV v4 smp(Img a,float u,float v){float x=u*a.w-.5f,y=v*a.h-.5f;int ix=(int)floorf(x),iy=(int)floorf(y);float fx=x-ix,fy=y-iy;auto g=[&](int i,int j){return a.p[(size_t)(j<0?0:j>=a.h?a.h-1:j)*a.w+(i<0?0:i>=a.w?a.w-1:i)];};return (g(ix,iy)*(1-fx)+g(ix+1,iy)*fx)*(1-fy)+(g(ix,iy+1)*(1-fx)+g(ix+1,iy+1)*fx)*fy;}
__global__ void kNorm(v4*a,int n,float s){int i=blockIdx.x*blockDim.x+threadIdx.x;if(i<n)a[i]=a[i]*s;}
__global__ void kDown(Img a,Img b){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=b.w||y>=b.h)return;float u=(x+.5f)/b.w,v=(y+.5f)/b.h,du=1.f/a.w,dv=1.f/a.h;v4 s=V4(0,0,0,0);float W=0;
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){float w=expf(-(i*i+j*j)*.30f);v4 c=smp(a,u+i*du,v+j*dv);s+=c*w;W+=w;}b.p[y*b.w+x]=s*(1/W);}
__global__ void kUp(Img lo,Img hi,float wl){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=hi.w||y>=hi.h)return;float u=(x+.5f)/hi.w,v=(y+.5f)/hi.h,du=1.f/lo.w,dv=1.f/lo.h;v4 s=V4(0,0,0,0);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)s+=smp(lo,u+i*du,v+j*dv)*((i?1.f:2.f)*(j?1.f:2.f)/16);v4&o=hi.p[y*hi.w+x];o=o*(1-wl)+s*wl;}
__global__ void kStreak(Img a,Img b,float st,int first,float thr){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=b.w||y>=b.h)return;v4 s=V4(0,0,0,0);float W=0;for(int i=-4;i<=4;i++){float w=expf(-i*i*.16f);v4 c=smp(a,(x+.5f+i*st)/b.w,(y+.5f)/b.h);if(first){float l=lum(xyz(c));c=c*(mx(0.f,l-thr)/(l+1e-4f));}s+=c*w;W+=w;}b.p[y*b.w+x]=s*(1/W);}
DV v3 aces(v3 c){v3 a=V(.59719f*c.x+.35458f*c.y+.04823f*c.z,.07600f*c.x+.90834f*c.y+.01566f*c.z,.02840f*c.x+.13383f*c.y+.83777f*c.z);auto f=[](float v){return (v*(v+.0245786f)-.000090537f)/(v*(.983729f*v+.4329510f)+.238081f);};a=V(f(a.x),f(a.y),f(a.z));
  return V(1.60475f*a.x-.53108f*a.y-.07367f*a.z,-.10208f*a.x+1.10813f*a.y-.00605f*a.z,-.00327f*a.x-.07276f*a.y+1.07602f*a.z);}
__global__ void kFinal(Img h,Img bl,Img st,uchar3*out,float fade){int x=blockIdx.x*blockDim.x+threadIdx.x,y=blockIdx.y*blockDim.y+threadIdx.y;if(x>=h.w||y>=h.h)return;float u=(x+.5f)/h.w,v=(y+.5f)/h.h;float cx=u-.5f,cy=(v-.5f)*h.h/h.w;float r2=cx*cx+cy*cy;
  float ca=.0011f*r2*4;v3 c;c.x=smp(h,u+cx*ca,v+(v-.5f)*ca).x;c.y=h.p[y*h.w+x].y;c.z=smp(h,u-cx*ca,v-(v-.5f)*ca).z;v3 b=xyz(smp(bl,u,v)),s=xyz(smp(st,u,v));
  c=mix(c,b,.105f)+s*V(.75f,.80f,1.0f)*.012f;c*=P.expo;c*=1-1.15f*r2*(.55f+.8f*r2);
  // grade: cool toe, protect warm highlights
  float l=lum(c);v3 tint=mix(V(.92f,.965f,1.15f),V(1.02f,1.f,.97f),sat(l*3.2f));c=c*tint;c=aces(c*1.65f);c=V(sat(c.x),sat(c.y),sat(c.z));l=lum(c);c=mix(V(l),c,1.06f);
  Rng R{hash3(x,y,P.frame*3+1)};float g=R.n();Rng Q{hash3(x/2,y/2,P.frame*3+2)};g=g*.75f+Q.n()*.45f;float am=.0105f*(1-.65f*l)+.002f;auto oe=[](float v){v=sat(v);return v<=.0031308f?12.92f*v:1.055f*powf(v,1/2.4f)-.055f;};
  float d=R.f()+R.f()-1;c=V(oe(c.x),oe(c.y),oe(c.z))*fade;auto q=[&](float v,float k){return (unsigned char)clampf((v+g*am*k*fade)*255.f+.5f+d*.5f,0.f,255.f);};out[y*h.w+x]=make_uchar3(q(c.x,1),q(c.y,.9f),q(c.z,1.15f));}

// ---- timeline ----
static Cam camAt(float t,float th){
  static Spline X({0,2,3.6f,5.25f,7,9,12},{205,178,150,112,82,60,44}),Y({0,2,3.6f,5.25f,7,9,12},{190,196,184,150,102,60,31}),Z({0,2,3.6f,5.25f,7,9,12},{-900,-760,-610,-450,-318,-225,-156}),
    Yaw({0,1.9f,3.2f,4.4f,5.6f,7.5f,9.5f,12},{-14.5f,-14,-9.5f,-3.2f,0.2f,.8f,1.2f,2.0f}),Pit({0,1.9f,3.2f,4.4f,5.6f,7.5f,9.5f,12},{4.0f,3.9f,1.7f,-1.1f,-1.3f,2.2f,5.4f,7.4f});
  Cam c;c.th=th;c.o=V(X(t),Y(t),Z(t));float ya=Yaw(t),pi=Pit(t),ro=0;
  ya+=.16f*n1(t*.9f,1)+.05f*n1(t*2.7f,2);pi+=.13f*n1(t*.8f,3)+.05f*n1(t*2.9f,4);ro+=.35f*n1(t*.5f,5)-1.1f*sstep(1.f,4.f,t)*sstep(6.5f,5.f,t);
  static float ts=0;if(ts==0){for(ts=T_IMP;ts<11;ts+=.005f)if(SHOCK_R(ts-T_IMP)>=len(V(X(ts),Y(ts),Z(ts))-IMPACT()))break;fprintf(stderr,"blast reaches camera at %.2fs\n",ts);}float a=t-ts;if(t>T_IMP){float e=.10f*expf(-(t-T_IMP)*2.2f);ya+=e*n1(t*13,6);pi+=e*n1(t*13,7);}
  if(a>0){float e=1.5f*expf(-a*2.1f)+.22f*expf(-a*.45f);ya+=e*n1(t*11.f,8)*.8f;pi+=e*(n1(t*12.f,9)+.7f*expf(-a*8));ro+=e*n1(t*9.f,10)*1.1f;c.o.y+=e*.5f*n1(t*10,11);}
  float y=ya*PI/180,p=pi*PI/180,r=ro*PI/180;c.f=V(sinf(y)*cosf(p),sinf(p),cosf(y)*cosf(p));v3 R=V(cosf(y),0,-sinf(y)),U=cross(c.f,R);c.r=R*cosf(r)+U*sinf(r);c.u=U*cosf(r)-R*sinf(r);return c;}
static float flash(float t){auto p=[&](float a,float s){float x=t-a;return x<0?0.f:expf(-x/s);};float f=.9f*p(.42f,.07f)+.55f*p(.60f,.05f)+1.0f*p(.72f,.16f);float g=.7f*p(9.55f,.06f)+1.f*p(9.72f,.15f);return f+g;}

int main(int ac,char**av){
  int W=1920,H=1080,spp=16,f0=0,f1=287,np=16777216;std::string out="frames",list;bool pipe=false;std::string vid,ck;bool cksave=false;double tStart=now();
  for(int i=1;i<ac;i++){std::string a=av[i];auto nx=[&]{return std::string(av[++i]);};if(a=="--scale"){float s=std::stof(nx());W=(int)(1920*s)/2*2;H=(int)(1080*s)/2*2;}else if(a=="--spp")spp=std::stoi(nx());else if(a=="--range"){f0=std::stoi(nx());f1=std::stoi(nx());}else if(a=="--frames")list=nx();else if(a=="--out")out=nx();else if(a=="--video"){pipe=true;vid=nx();}else if(a=="--cks"){ck=nx();cksave=true;}else if(a=="--ck")ck=nx();else if(a=="--np")np=std::stoi(nx());}
  std::vector<char>want(288,0);if(!list.empty()){size_t p=0;while(p<list.size()){want[std::stoi(list.substr(p))]=1;p=list.find(',',p);if(p==std::string::npos)break;p++;}}else for(int f=f0;f<=f1;f++)want[f]=1;
  if(!pipe)mkdir(out.c_str(),0755);
  Noise N=makeNoise();Ocean O;oceanInit(O);auto h1=cudaCreateChannelDescHalf();
  Tex tk=makeTex(KX,KY,KZ,h1,cudaAddressModeClamp),tm=makeTex(MX_,MY_,MZ_,h1,cudaAddressModeClamp),rock=makeTex(RX,RY,RZ,h1,cudaAddressModeClamp),env=makeTex(EW,EH,0,cudaCreateChannelDesc<float4>(),cudaAddressModeWrap);
  Gas G;gasInit(G,np);Islet S;islInit(S);
  v4*acc,*envb;float*dep;uchar3*rgb;CK(cudaMalloc(&acc,(size_t)W*H*16));CK(cudaMalloc(&dep,(size_t)W*H*4));CK(cudaMalloc(&rgb,(size_t)W*H*3));CK(cudaMalloc(&envb,EW*EH*16));std::vector<unsigned char>hb((size_t)W*H*3);std::vector<v4>he(EW*EH);
  std::vector<Img>py;{int w=W,h=H;for(int i=0;i<8;i++){w=imx(2,w/2);h=imx(2,h/2);Img m{0,w,h};CK(cudaMalloc(&m.p,(size_t)w*h*16));py.push_back(m);}}Img sa{0,W/4,H/4},sb{0,W/4,H/4};CK(cudaMalloc(&sa.p,(size_t)sa.w*sa.h*16));CK(cudaMalloc(&sb.p,(size_t)sb.w*sb.h*16));
  {size_t f,t;cudaMemGetInfo(&f,&t);fprintf(stderr,"init %.1fs, VRAM free %zu MB\n",now()-tStart,f>>20);}
  Params p;memset(&p,0,sizeof p);p.W=W;p.H=H;p.spp=spp;p.shut=.5f/FPS;p.base=N.base.tex;p.curl=N.curl.tex;p.n2=N.n2.tex;p.tauKey=tk.tex;p.tauMoon=tm.tex;p.rock=rock.tex;p.env=env.tex;for(int c=0;c<OC;c++){p.ocA[c]=O.tA[c];p.ocB[c]=O.tB[c];p.ocL[c]=O.L[c];}
  p.spray=G.spr.tex;p.plL=G.plL.tex;p.plT=G.plT.tex;p.plO=G.plO.tex;p.isl=S.tex.tex;
  {float az=27*PI/180,el=17.5f*PI/180;p.moonDir=V(sinf(az)*cosf(el),sinf(el),cosf(az)*cosf(el));}p.moonCol=V(.62f,.80f,1.12f)*.42f;p.cUp=V(.0150f,.0205f,.0310f);p.cDn=V(.0050f,.0072f,.0110f);
  float vf=38.5f*PI/180;float th=tanf(vf/2);p.pix=2*th/H;auto up=[&]{CK(cudaMemcpyToSymbol(P,&p,sizeof p));};up();
  kRock<<<dim3(RX/8,RZ/8),dim3(8,8)>>>(rock.surf);kTauMoon<<<dim3(MX_/8,MZ_/8),dim3(8,8)>>>(tm.surf);CK(cudaDeviceSynchronize());
  FILE*ff=0;if(pipe){char c[1024];snprintf(c,sizeof c,"ffmpeg -y -loglevel error -f rawvideo -pix_fmt rgb24 -s %dx%d -r 24 -i - -vf \"scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int\" -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -x264-params aq-mode=3:deblock=-1,-1 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv %s",W,H,vid.c_str());ff=popen(c,"w");}
  double tSim=0,tRen=0;int last=-1;for(int f=0;f<288;f++)if(want[f])last=f;v3 pow_=V(0.f);
  for(int f=0;f<=last;f++){float t=(f+.5f)/FPS;double a0=now();if(!ck.empty()&&!cksave){bool nr=false;for(int g=f;g<=imn(287,f+10);g++)nr|=want[g];if(!nr)continue;if(want[f]&&t>T_IMP){char fn[600];snprintf(fn,600,"%s/%03d.bin",ck.c_str(),f);gasIO(G,O.foam,fn,false);}}oceanStep(O,t,1/FPS);float tp=t-T_IMP;if(tp>0&&(ck.empty()||cksave)){gasAdvance(G,tp);if(cksave&&want[f]){mkdir(ck.c_str(),0755);char fn[600];snprintf(fn,600,"%s/%03d.bin",ck.c_str(),f);gasIO(G,O.foam,fn,true);}}islAdvance(S,t,1/FPS);CK(cudaDeviceSynchronize());if(!want[f]){tSim+=now()-a0;if(tp>0&&want[mn(287,f+1)]){}continue;}
    p.frame=f;p.t=t;p.tp=tp;p.ca=camAt(t-p.shut*.5f,th);p.cb=camAt(t+p.shut*.5f,th);p.gasOn=tp>0;p.gas=G.rs[G.cs];
    if(tp>0){gasGrids(G,p.shut);pow_=G.power;}islGrid(S,t,p.shut);p.islOn=1;p.vmask=getenv("VM")?atoi(getenv("VM")):0;
    float fl=1+.10f*n1(t*21,30)+.07f*n1(t*37,31);
    if(tp<0){p.keyPos=metPos(t);p.keyVis=.03f+.97f*sstep(T_BREAK+.10f,T_BREAK+.75f,t);p.keyCol=V(1.f,.44f,.145f)*(1.15e6f*fl*(1+1.1f*expf(-sq((t-T_BREAK-.62f)/.22f))));p.keyRad=11;p.keyFog=sstep(T_BREAK-.10f,T_BREAK+.40f,t)*.62f;p.uw=0;}
    else{p.keyVis=1;float pl=lum(pow_),cy=mix(12.f,clampf(G.cen.y,10.f,95.f),pl/(pl+4e3f));float cw=.5f*pl/(pl+4e3f);p.keyPos=V(mix(IMPACT().x,G.cen.x,cw),cy,mix(IMPACT().z,G.cen.z,cw));v3 E=(pow_*(1/(4*PI))*11.f+V(1.f,.40f,.12f)*(1.5e5f*expf(-tp/2.8f)))*fl;float fa=2.6e7f*expf(-tp/.05f)+1.9e6f*expf(-tp/.35f);p.keyCol=E+mix(V(1.f,.52f,.20f),V(1.f,.74f,.50f),expf(-tp/.12f))*fa;p.keyRad=mn(24.f+20*tp,48.f);p.keyFog=.38f*expf(-tp*.6f)+.12f;p.uw=.75f*expf(-tp/2.6f);}
    float lf=flash(t);p.flCol=V(.72f,.80f,1.15f)*(lf>.01f?lf*6.5e6f:0.f);p.flPos=t<5?V(420,1180,2700):V(-900,1100,2300);
    p.beam=(-150.f+t*48.f)*PI/180;p.lampCol=V(1.f,.93f,.76f)*5200.f;
    float ex=1.38f;ex*=1-.34f*sstep(T_BREAK+.2f,T_BREAK+.9f,t)*(t<T_IMP?1.f:expf(-tp*.9f));if(tp>0)ex*=1-.50f*expf(-tp/.55f);p.expo=ex;
    p.ambUp=p.cUp;p.ambDn=p.cDn;up();
    kTauKey<<<dim3(KX/8,KZ/8,KY),dim3(8,8)>>>(tk.surf,t);kEnv<<<dim3(EW/8,EH/8),dim3(8,8)>>>(env.surf,envb);CK(cudaMemcpy(he.data(),envb,EW*EH*16,cudaMemcpyDeviceToHost));
    {v3 s=V(0.f);double w=0;for(int y=0;y<EH;y++){float v=(y+.5f)/EH,el=v*v;float jac=2*v*el;for(int x=0;x<EW;x++){s+=xyz(he[y*EW+x])*jac;w+=jac;}}s=s/(float)w;p.ambUp=s+V(.0015f,.002f,.003f);p.ambDn=p.ambUp*.22f;}
    up();if(tp>0){kPlumeOcc<<<dim3(LX/8,cdiv(LZ,8)),dim3(8,8)>>>(G.plO.surf);kPlumeLight<<<dim3(LX/8,LZ/8,LY),dim3(8,8)>>>(G.plL.surf,G.plT.surf,G.vd,(int)G.vh.size());}
    CK(cudaDeviceSynchronize());double a1=now();tSim+=a1-a0;
    {int left=0;for(int g=f;g<288;g++)left+=want[g];double el=now()-tStart;static double t0=0;static int nd=0;if(nd==0)t0=el;double per=nd>8?(el-t0)/nd:0;double w=f>200?1.0:1.45;p.spp=spp;if(pipe&&nd>8&&el+per*left*w>1560)p.spp=imx(7,spp*2/3);nd++;up();}const int sppf=p.spp;const int TH=((H+3)/4+7)/8*8;for(int s=0;s<sppf;s++)for(int y=0;y<H;y+=TH){kRender<<<dim3(cdiv(W,8),TH/8),dim3(8,8)>>>(acc,dep,s,y);CK(cudaDeviceSynchronize());}
    int n=W*H;kNorm<<<cdiv(n,256),256>>>(acc,n,1.f/sppf);kEmber<<<cdiv(NSP+NIE+NCH,128),128>>>(acc,dep);
    Img hi{acc,W,H};auto g=[&](Img m){return dim3(cdiv(m.w,8),cdiv(m.h,8));};dim3 b(8,8);for(size_t i=0;i<py.size();i++)kDown<<<g(py[i]),b>>>(i?py[i-1]:hi,py[i]);kStreak<<<g(sa),b>>>(py[1],sa,1.5f,1,6.f/ex);kStreak<<<g(sa),b>>>(sa,sb,5.f,0,0);kStreak<<<g(sa),b>>>(sb,sa,14.f,0,0);
    for(int i=(int)py.size()-1;i>0;i--)kUp<<<g(py[i-1]),b>>>(py[i],py[i-1],.62f);float fade=sstep(-.18f,.25f,t);kFinal<<<g(hi),b>>>(hi,py[0],sa,rgb,fade);CK(cudaMemcpy(hb.data(),rgb,hb.size(),cudaMemcpyDeviceToHost));tRen+=now()-a1;
    if(ff)fwrite(hb.data(),1,hb.size(),ff);else{char fn[512];snprintf(fn,sizeof fn,"%s/f%03d.ppm",out.c_str(),f);FILE*o=fopen(fn,"wb");if(!o){perror(fn);return 1;}fprintf(o,"P6\n%d %d\n255\n",W,H);fwrite(hb.data(),1,hb.size(),o);fclose(o);}
    fprintf(stderr,"f%03d t=%.2f sim %.2fs render %.2fs | amb %.4f pow %.2e cen %.0f vpl %zu | total %.0fs\n",f,t,a1-a0,now()-a1,lum(p.ambUp),lum(pow_),G.cen.y,G.vh.size(),now()-tStart);}
  if(ff)pclose(ff);fprintf(stderr,"done: %.1fs total (sim %.1f, render %.1f)\n",now()-tStart,tSim,tRen);return 0;}
