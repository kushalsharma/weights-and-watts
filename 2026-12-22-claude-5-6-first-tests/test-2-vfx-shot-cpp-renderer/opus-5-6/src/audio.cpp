// audio.cpp - every sound is synthesised here: noise, filters, resonators, envelopes, a small reverb. Writes 48k stereo WAV.
#include <cmath>
#include <cstdlib>
#include <cstdio>
#include <vector>
#include <cstdint>
#include <algorithm>
const int SR=48000;const double DUR=12.0;const int N=(int)(SR*DUR);const double TI=5.25,TB=2.50,PI2=6.283185307179586;
typedef std::vector<float> B;struct St{B l,r;St():l(N,0.f),r(N,0.f){}};
struct Rn{uint32_t s;Rn(uint32_t x):s(x*747796405u+1){}float u(){s^=s<<13;s^=s>>17;s^=s<<5;return (s>>8)/16777216.f;}float n(){return u()*2-1;}};
struct SVF{double a=0,b=0;double lp=0,bp=0,hp=0;void p(double x,double f,double q){double g=tan(M_PI*std::min(f,20000.)/SR),k=1/q,a1=1/(1+g*(g+k)),a2=g*a1,a3=g*a2;double v3=x-b,v1=a1*a+a2*v3,v2=b+a2*a+a3*v3;a=2*v1-a;b=2*v2-b;lp=v2;bp=v1;hp=x-k*v1-v2;}};
static double ss(double a,double b,double x){double t=std::min(1.,std::max(0.,(x-a)/(b-a)));return t*t*(3-2*t);}
static double wob(double x,int s){int i=(int)floor(x);double f=x-i;f=f*f*(3-2*f);auto h=[&](int k){Rn r(k*7919+s*104729+13);r.u();return r.n();};return h(i)*(1-f)+h(i+1)*f;}
static double env(double t,double a,double d){return t<0?0:(t<a?t/a:exp(-(t-a)/d));}
static void add(St&o,int i,double x,double pan){double p=(pan+1)*M_PI/4;o.l[i]+=x*cos(p)*1.414;o.r[i]+=x*sin(p)*1.414;}
static void verb(St&s,double wet,double dec,double damp){static const int D[8]={1687,2053,2549,2999,3541,4013,4703,5407};std::vector<B>d(8);for(int i=0;i<8;i++)d[i].assign(D[i],0);int p[8]={0};double z[8]={0};
  for(int n=0;n<N;n++){double x[8],sum=0;for(int i=0;i<8;i++){double v=d[i][p[i]];z[i]=v*(1-damp)+z[i]*damp;x[i]=z[i];sum+=x[i];}double L=0,R=0;for(int i=0;i<8;i++){double g=pow(10,-3.*D[i]/SR/dec);double in=(i&1?s.r[n]:s.l[n])*.35;d[i][p[i]]=in+(x[i]-sum*.25)*g;if(++p[i]>=D[i])p[i]=0;(i&1?R:L)+=x[i]*(i&2?-1:1);}s.l[n]+=wet*L;s.r[n]+=wet*R;}}
int main(int c,char**v){
  St bed,fx,big;Rn R(5);
  // --- bed: wind (three wandering band-passes), sea wash, low storm rumble ---
  {SVF a[2][3],w[2][2],r[2];double br[2]={0,0};for(int n=0;n<N;n++){double t=n/(double)SR;double duck=1-.75*env(t-TI-.02,.02,1.1)-.0;double gust=.55+.45*wob(t*.55,1);
    for(int ch=0;ch<2;ch++){double x=R.n();a[ch][0].p(x,260+160*wob(t*.4,2+ch),2.2);a[ch][1].p(x,620+300*wob(t*.7,4+ch),5);a[ch][2].p(x,1500+600*wob(t*.5,6+ch),4);
      double y=.10*a[ch][0].bp*gust+.045*a[ch][1].bp*gust*gust+.013*a[ch][2].bp*gust;double sw=pow(.5+.5*sin(PI2*(t*.17+ch*.11)),2);w[ch][0].p(R.n(),700+900*sw,.7);w[ch][1].p(w[ch][0].lp,180,.7);double near=.45+.9*ss(4,11,t);y+=w[ch][1].hp*(.020+.055*sw)*near;
      br[ch]=br[ch]*.9985+R.n()*.03;r[ch].p(br[ch],70+20*wob(t*.8,9),.8);y+=r[ch].lp*.32*(.7+.3*wob(t*1.3,12+ch));(ch?bed.r:bed.l)[n]+=y*duck;}}}
  // --- thunder from the lightning in the clouds ---
  auto thunder=[&](double t0,double g,double pan,int sd){SVF f,f2;Rn q(sd);double b=0;for(int n=std::max(0,(int)(t0*SR));n<N;n++){double t=n/(double)SR-t0;double e=env(t,.03,1.1)*(.5+.5*fabs(wob(t*7,sd)))+.8*env(t-.35,.05,.8)*fabs(wob(t*11,sd+1));b=b*.996+q.n()*.09;f.p(b,240*exp(-t*1.1)+60,.8);f2.p(q.n(),900*exp(-t*5)+90,.8);add(fx,n,g*e*(f.lp*1.2+f2.lp*.35*exp(-t*3)),pan+.3*wob(t*2,sd));}};
  thunder(.78,.40,.25,31);thunder(9.95,.42,-.35,37);
  // --- meteor approaching: roar rising out of the cloud, crackle of the burn, doppler-dropping scream ---
  {SVF a,b,h,s1,s2,cr;double br=0,ph=0,ph2=0;Rn q(77);double pop=0;for(int n=0;n<N;n++){double t=n/(double)SR;double u=TI-t;if(u<-.02)break;double muf=ss(TB-.25,TB+.15,t);double g=pow(std::max(0.,t/TI),1.6)*(.40+.60*muf);double pan=-.62+.80*ss(1.5,TI,t);
    br=br*.993+q.n()*.10;double lp=200+2600*muf*ss(0,1,t/TI);a.p(br*1.5+q.n()*.22,lp,.8);b.p(q.n(),95+25*wob(t*9,3),1.4);double fl=.7+.3*wob(t*23,8)+.25*wob(t*47,9);
    double f0=(780-430*ss(TB,TI,t))*(1+.015*wob(t*13,14));ph+=PI2*f0/SR;ph2+=PI2*f0*1.503/SR;s1.p(q.n(),f0,14);s2.p(q.n(),f0*2.02,16);double scr=(s1.bp*.8+s2.bp*.45+.02*sin(ph+2*sin(ph2)))*muf*ss(TB,TI-.3,t);
    if(q.u()<.0011*(.4+muf))pop=.7+.6*q.u();pop*=.985;cr.p(q.n()*pop,2600,1.1);double tail=u<.10?std::max(0.,u/.10):1;
    double x=(a.lp*.85*fl+b.bp*.8+scr*.42)*g+cr.bp*.34*muf*g;add(fx,n,x*tail*.62,pan);}}
  // --- it breaks the cloud: a cracking double boom ---
  {SVF f,h;Rn q(99);double b=0,ph=0;for(int n=(int)(TB*SR);n<N;n++){double t=n/(double)SR-TB;b=b*.99+q.n()*.13;f.p(b,1900*exp(-t*4.5)+110,.8);h.p(q.n(),2600,.7);double e=env(t,.004,.42)+.7*env(t-.13,.004,.55);ph+=PI2*(38+58*exp(-t*9))/SR;add(fx,n,.85*e*f.lp+.18*h.hp*(env(t,.001,.03)+.7*env(t-.13,.001,.035))+.50*sin(ph)*env(t,.006,.5),-.35);}}
  // --- impact: slap of the water at the flash, then the blast front reaching the camera ---
  double TA=atof(v[2]);
  {SVF f,h,l;Rn q(111);double b=0,ph=0;for(int n=(int)(TI*SR);n<N;n++){double t=n/(double)SR-TI;b=b*.992+q.n()*.12;f.p(b,3200*exp(-t*5)+90,.8);h.p(q.n(),3800,.7);ph+=PI2*(27+70*exp(-t*7))/SR;double e=env(t,.002,.55);
    double x=1.05*e*f.lp+.30*h.hp*env(t,.0006,.05)+.95*sin(ph)*env(t,.004,.75);l.p(q.n(),300+500*ss(0,1.6,t),.7);double rise=pow(ss(0,TA-TI,t),2.2)*(t<TA-TI?1:0);x+=l.lp*.42*rise;add(big,n,x,.12);}}
  {SVF f[2],h[2],lo;Rn q(222);double b[2]={0,0},ph=0;for(int n=(int)(TA*SR);n<N;n++){double t=n/(double)SR-TA;ph+=PI2*(24+44*exp(-t*5))/SR;double sub=1.05*sin(ph)*env(t,.006,.95)+.35*sin(ph*1.5+1)*env(t,.01,.6);
    for(int ch=0;ch<2;ch++){b[ch]=b[ch]*.994+q.n()*.10;f[ch].p(b[ch],2300*exp(-t*2.6)+120,.75);h[ch].p(q.n(),3000+2500*exp(-t*6),.7);double e=env(t,.003,.9)+.5*env(t-.17,.01,1.1)*(.7+.3*wob(t*13,60+ch));double x=1.25*e*f[ch].lp+.30*h[ch].hp*env(t,.001,.13)+.11*h[ch].hp*env(t-.1,.25,1.2)+sub;(ch?big.r:big.l)[n]+=x;}}}
  // --- long roar of the rising column, then tonnes of water coming down; falling drops near the end ---
  {SVF a[2],b[2],d[2];Rn q(333);double br[2]={0,0};for(int n=(int)(TI*SR);n<N;n++){double t=n/(double)SR-TI;for(int ch=0;ch<2;ch++){br[ch]=br[ch]*.996+q.n()*.07;a[ch].p(br[ch],170+60*wob(t*2.2,70+ch),.8);b[ch].p(q.n(),1100+700*wob(t*.9,72+ch),.6);double fall=ss(2.6,5.2,t);double x=a[ch].lp*.62*env(t,.5,3.6)*(.8+.2*wob(t*6,75+ch))+b[ch].bp*(.060*env(t,.7,1.8)+.21*fall*(.8+.2*wob(t*3.4,77+ch)));(ch?fx.r:fx.l)[n]+=x;}}
   // hiss of quenched rock
   SVF s;for(int n=(int)((TI+.3)*SR);n<N;n++){double t=n/(double)SR-TI-.3;s.p(q.n(),5200-500*t,.8);add(fx,n,s.bp*.085*env(t,.6,2.6)*(.7+.3*wob(t*19,81)),.12);}}
  // --- fragments fizzing overhead / splashing ---
  {Rn q(444);for(int k=0;k<34;k++){double t0=TI+1.2+5.2*pow(q.u(),.8);double pan=q.n()*.8,g=.03+.10*q.u()*q.u(),f0=500+1500*q.u();SVF s;for(int n=(int)(t0*SR);n<std::min(N,(int)((t0+.7)*SR));n++){double t=n/(double)SR-t0;s.p(q.n(),f0*exp(-t*3)+200,1.6);add(fx,n,s.bp*g*env(t,.006,.12),pan);}}}
  // --- the lighthouse answers: gallery glass rattles as the front passes, storm bell knocked into swinging ---
  {Rn q(555);double TL=TI+1.50;for(int k=0;k<46;k++){double t0=TL+.75*pow(q.u(),1.7);double f=2300+4200*q.u(),g=.018+.030*q.u();double p1=q.n()*.35-.35;for(int n=(int)(t0*SR);n<std::min(N,(int)((t0+.16)*SR));n++){double t=n/(double)SR-t0;add(fx,n,g*exp(-t*42)*(sin(PI2*f*t)+.6*sin(PI2*f*1.47*t)+.3*sin(PI2*f*2.31*t)),p1);}}
   double pr[6]={.5,1,1.19,1.5,2.0,2.67},am[6]={.5,1,.55,.35,.45,.2},dc[6]={2.6,1.9,1.4,1.1,.8,.5};double hits[4]={TL+.95,TL+2.15,TL+3.30,TL+4.42},hg[4]={1,.62,.42,.30};for(int h=0;h<4;h++)for(int n=(int)(hits[h]*SR);n<N;n++){double t=n/(double)SR-hits[h];double x=0;for(int i=0;i<6;i++)x+=am[i]*exp(-t/dc[i])*sin(PI2*523*pr[i]*(1+.0006*i)*t);add(fx,n,.030*hg[h]*x*std::min(1.,t*900),-.38);}}
  // --- surf hitting the islet with the wave train near the end ---
  {SVF s,s2;Rn q(666);for(int n=(int)(8.6*SR);n<N;n++){double t=n/(double)SR;double e=env(t-8.9,.35,.7)*.6+env(t-10.7,.45,.9);s.p(q.n(),1500,.6);s2.p(q.n(),260,.8);add(fx,n,e*(s.bp*.24+s2.lp*.24),-.28);}}
  verb(fx,.30,2.8,.35);verb(big,.34,3.8,.45);
  // --- mix: glue, soft clip, fades ---
  B L(N),Rr(N);double pk=0;double dcL=0,dcR=0;for(int n=0;n<N;n++){double t=n/(double)SR;double l=bed.l[n]*1.9+fx.l[n]*.95+big.l[n]*.92,r=bed.r[n]*1.9+fx.r[n]*.95+big.r[n]*.92;dcL+=(l-dcL)*.0012;dcR+=(r-dcR)*.0012;l-=dcL;r-=dcR;{static double a=0,b=0;const double k=1-exp(-PI2*650/SR);a+=(l-a)*k;b+=(r-b)*k;l=a*.80+(l-a)*2.3;r=b*.80+(r-b)*2.3;}l=tanh(l*1.05);r=tanh(r*1.05);double f=ss(0,.25,t)*(1-ss(11.25,11.98,t));L[n]=l*f;Rr[n]=r*f;pk=std::max(pk,(double)std::max(fabs(L[n]),fabs(Rr[n])));}
  double g=.80/pk;FILE*f=fopen(v[1],"wb");auto w4=[&](uint32_t x){fwrite(&x,4,1,f);};auto w2=[&](uint16_t x){fwrite(&x,2,1,f);};fwrite("RIFF",1,4,f);w4(36+N*4);fwrite("WAVEfmt ",1,8,f);w4(16);w2(1);w2(2);w4(SR);w4(SR*4);w2(4);w2(16);fwrite("data",1,4,f);w4(N*4);
  Rn d(9);for(int n=0;n<N;n++){for(double x:{(double)L[n],(double)Rr[n]}){int q=(int)lrint(x*g*32767+(d.u()-d.u())*.7);w2((uint16_t)(int16_t)std::max(-32768,std::min(32767,q)));}}fclose(f);fprintf(stderr,"audio ok, peak %.2f\n",pk);
  for(double t=0;t<12;t+=.5){double s=0;int a=t*SR;for(int n=a;n<a+SR/2;n++)s+=L[n]*L[n]*g*g+Rr[n]*Rr[n]*g*g;fprintf(stderr,"%.1f:%.0fdB ",t,10*log10(s/SR+1e-12));}fprintf(stderr,"\n");}
