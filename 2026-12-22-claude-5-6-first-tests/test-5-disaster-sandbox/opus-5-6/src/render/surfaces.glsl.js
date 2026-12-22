// Ground and water shaders.
import { HEAD, COMMON } from './glsl.js';
import { ROADS } from '../core/terrain.js';
const f = (x) => Number(x).toFixed(3);

export const TERRAIN_VS = HEAD + /* glsl */`uniform mat4 viewMatrix,projectionMatrix; uniform sampler2D uHeight; uniform float uFar; in vec3 position,normal; out vec3 vW,vNo; out float vFar;
void main(){ vNo=normal; vec3 w=position; if(uFar<.5){ w.y=texture(uHeight,(position.xz+192.5)/385.).r; } vW=w; vFar=uFar; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;

export const TERRAIN_FS = HEAD + COMMON + /* glsl */`in vec3 vW,vNo; in float vFar; out vec4 o; uniform sampler2D uHeight,uSplat,uFx,uWaterA; uniform vec4 uLamps[48]; uniform int uLampN;
float H(vec2 p){return texture(uHeight,(p+192.5)/385.).r;}
float line(float d,float w,float a){return 1.-smoothstep(w-a,w+a,d);}
void main(){
  vec2 p=vW.xz; vec3 v=normalize(uCam-vW),n; bool inner=vFar<.5; float d=length(uCam-vW),aa=max(length(fwidth(p)),.004);
  if(inner){ float e=.6; n=normalize(vec3(H(p-vec2(e,0.))-H(p+vec2(e,0.)),2.*e,H(p-vec2(0.,e))-H(p+vec2(0.,e)))); } else n=normalize(vNo);
  float n1=texture(uNoise,p*.011).r,n2=texture(uNoise,p*.063).g,n3=texture(uNoise,p*.37).r,n4=texture(uNoise,p*1.9).g; float dk=smoothstep(70.,330.,d); n3=mix(n3,.35+.3*n2,dk); n4=mix(n4,.5,dk); n2=mix(n2,texture(uNoise,p*.0043+.37).g,smoothstep(300.,1200.,d)*.7); float slope=1.-n.y;
  vec4 s=inner?texture(uSplat,(p+192.)/384.):vec4(step(1.3,vW.y),step(vW.y,1.3),0.,0.); float gn=(n3-.5)*.34+(n4-.5)*.2; s=clamp((s-.5)*2.2+.5+gn,0.,1.);
  vec3 grass=mix(vec3(.088,.135,.04),vec3(.17,.185,.062),n1*.7+n2*.5)*(.66+.62*n3)*(.8+.4*n4); float forest=smoothstep(8.,34.,vW.y)*smoothstep(.36,.56,n1+n2*.3); grass=mix(grass,vec3(.035,.062,.026)*(.6+.9*n3),forest*.85);
  vec3 sand=mix(vec3(.60,.49,.33),vec3(.70,.59,.42),n2)*(.84+.28*n3); float low=smoothstep(1.15,.1,vW.y); sand*=mix(1.,.56,low); sand=mix(sand,vec3(.1,.13,.11),smoothstep(-.4,-7.,vW.y)); vec3 rock=mix(vec3(.24,.22,.20),vec3(.38,.35,.31),n2)*(.6+.75*n3);
  vec2 q=p/1.25; vec2 fq=abs(fract(q)-.5); float joint=smoothstep(.5-.03-aa,.5-.01,max(fq.x,fq.y))*(1.-smoothstep(.2,.7,aa)); vec3 pave=mix(vec3(.36,.345,.32),vec3(.44,.42,.385),hash2(floor(q)))*(.8+.32*n2)*(1.-joint*.4);
  vec3 c=grass; c=mix(c,rock,smoothstep(.16,.4,slope+gn*.2)); c=mix(c,sand,s.g*(1.-smoothstep(.2,.5,slope))); c=mix(c,pave,s.b); c=mix(c,rock,s.a); float rough=.94,spec=.035; vec3 em=vec3(0.);
  if(vW.y>95.) c=mix(c,vec3(.75,.78,.82),smoothstep(120.,170.,vW.y+n1*60.)*smoothstep(.5,.2,slope));
  // Streets, computed analytically so the paint stays sharp at any distance.
  float X=1e3,Z=1e3,cx=0.,cz=0.; ${ROADS.xs.map((x) => `{float t=abs(p.x-(${f(x)}));if(t<X){X=t;cx=p.x-(${f(x)});}}`).join('')} ${ROADS.zs.map((z) => `{float t=abs(p.y-(${f(z)}));if(t<Z){Z=t;cz=p.y-(${f(z)});}}`).join('')}
  float B=abs(p.y-(${f(ROADS.boulevard)})); if(p.y>${f(ROADS.boulevard + 2)}||p.y<-153.) X=1e3; if(abs(p.x)>153.||p.y>30.) Z=1e3; if(p.x<-176.||p.x>136.) B=1e3; float R=${f(ROADS.w)},BW=${f(ROADS.bw)};
  float rd=min(min(X-R,Z-R),B-BW); float walk=(1.-smoothstep(1.95,2.1,rd))*(inner?1.:0.)*(1.-smoothstep(143.,152.,max(-p.y,abs(p.x)-(B<BW+2.1?200.:0.))+(n3-.5)*9.)); 
  if(walk>0.&&vW.y>1.){ vec2 w=p/.6; vec2 g=abs(fract(w)-.5); float jt=smoothstep(.45-aa,.49,max(g.x,g.y))*(1.-smoothstep(.12,.4,aa)); vec3 wc=vec3(.47,.45,.415)*(.8+.3*n2)*(1.-.3*jt)*(.93+.14*hash2(floor(w))); float kerb=smoothstep(.0,.03,rd)*(1.-smoothstep(.16,.2,rd)); wc=mix(wc,vec3(.58,.57,.54),kerb*(1.-smoothstep(.1,.3,aa)));
    vec3 as=mix(vec3(.052,.053,.057),vec3(.082,.082,.084),n2)*(.78+.44*n4); as=mix(as,vec3(.04),smoothstep(.62,.72,texture(uNoise,p*.031+.4).g)*.45); float wheel=0.; vec3 paint=vec3(.72,.71,.66)*(.74+.36*n3); float P=0.;
    bool ix=Z<R+.1&&X<R+.1, ib=B<BW+.1;
    if(X<R&&!ix&&!ib){ P=max(P,line(X,.075,aa)*step(.5,fract(p.y/4.))*step(R+3.6,Z)*step(BW+3.4,B)); float cw=Z-R; if(cw>.9&&cw<3.2) P=max(P,smoothstep(.22-aa,.22+aa,abs(fract(p.x/.95)-.5))); float cb=B-BW; if(cb>.9&&cb<3.2) P=max(P,smoothstep(.22-aa,.22+aa,abs(fract(p.x/.95)-.5))); wheel=line(abs(X-1.5),.42,.3); }
    if(Z<R&&!ix&&!ib){ P=max(P,line(Z,.075,aa)*step(.5,fract(p.x/4.))*step(R+3.6,X)); float cw=X-R; if(cw>.9&&cw<3.2) P=max(P,smoothstep(.22-aa,.22+aa,abs(fract(p.y/.95)-.5))); wheel=line(abs(Z-1.5),.42,.3); }
    if(ib){ P=max(P,line(abs(B),.075,aa)*step(.4,fract(p.x/5.))); P=max(P,line(abs(B-3.4),.06,aa)); wheel=line(abs(B-1.6),.42,.3); }
    as*=1.-.22*wheel; as=mix(as,paint,P*(1.-smoothstep(.25,1.2,aa))); vec3 street=mix(as,wc,smoothstep(-.02-aa,.02+aa,rd)); street*=1.-.5*exp(-abs(rd+.12)*9.)*step(rd,0.); c=mix(c,street,walk); rough=mix(rough,.82,walk); }
  if(inner){
    vec4 fx=texture(uFx,(p+192.)/384.); vec4 wa=texture(uWaterA,(p+192.)/384.); float wet=clamp(wa.a,0.,1.)*step(.2,vW.y);
    vec3 dirt=mix(vec3(.12,.085,.055),vec3(.22,.165,.11),n3)*(.7+.6*n4); float dug=abs(vW.y-(2.7+clamp(44.-p.y,-10.,190.)*.012)); dug=(p.y<46.&&p.y>-136.&&abs(p.x)<131.)?smoothstep(.12,.5,dug+n3*.12-.05):0.; c=mix(c,dirt,clamp(max(fx.b*1.5-n3*.5,dug),0.,1.));  c=mix(c,vec3(.47,.44,.39)*(.7+.5*n3),clamp(fx.a*1.25-n2*.45,0.,.82)); c*=1.-.9*clamp(fx.r*1.25-n3*.25,0.,1.); 
    float ht=fx.g; float crack=smoothstep(.45,.62,texture(uNoise,p*.21).g+ht*.35); em=vec3(5.5,1.15,.14)*ht*ht*(.25+1.6*crack*n4);
    float mud=wet*smoothstep(.1,.6,1.-n2*.5); c=mix(c,c*.42+vec3(.028,.02,.012),mud); rough=mix(rough,.2+.4*n3,wet*.8); spec=mix(spec,.05,wet); n=normalize(n+vec3(n3-.5,0.,n4-.5)*.12*(1.-wet));
  }
  float sh=shadowAt(vW,n,1.8); vec3 col=shade(c,n,v,vW,rough,spec,1.,sh)+em;
  if(uNight>.05&&inner){ vec3 l=vec3(0.); for(int i=0;i<uLampN;i++){ vec2 e=p-uLamps[i].xy; float q=dot(e,e); if(q<190.) l+=vec3(1.,.72,.38)*uLamps[i].w/(1.+q*.09)*(1.-q/190.); } col+=c*l*uNight*2.4; }
  o=vec4(fog(col,vW),1.);
}`;

const WAVES = /* glsl */`
uniform sampler2D uWA0,uWA1,uWV0,uWV1,uHeight; uniform float uWMix; uniform vec4 uTs[4]; uniform vec4 uTsB[4]; uniform int uTsN;
vec4 WA(vec2 p){ vec2 t=(p+192.)/384.; return mix(texture(uWA0,t),texture(uWA1,t),uWMix); }
vec2 WV(vec2 p){ vec2 t=(p+192.)/384.; return mix(texture(uWV0,t).rg,texture(uWV1,t).rg,uWMix); }
// Small wind waves riding on the simulated surface. xyz = displacement, analytic slope added to g.
vec3 swell(vec2 p,out vec2 g){ vec3 r=vec3(0.); g=vec2(0.); vec2 D[6]=vec2[](vec2(.28,-.96),vec2(-.42,-.91),vec2(.75,-.66),vec2(-.86,-.51),vec2(.1,-.99),vec2(.96,-.28)); float L[6]=float[](31.,19.,11.5,7.3,4.6,3.1),A[6]=float[](.17,.12,.075,.045,.024,.015);
  for(int i=0;i<6;i++){ float k=6.2832/L[i],w=sqrt(9.8*k),a=k*dot(D[i],p)-w*uTime*.85,s=sin(a),c=cos(a); r.y+=A[i]*s; r.xz-=D[i]*A[i]*.7*c; g+=D[i]*A[i]*k*c; } return r; }
float tsu(vec2 p){ float h=0.; for(int i=0;i<uTsN;i++){ vec2 r=p-uTs[i].xy,dr=uTs[i].zw; float al=dot(r,dr),sd=dot(r,vec2(-dr.y,dr.x)),s=22.*(uTime*0.+uTsB[i].y)-al; if(s<=-40.) continue; float g=.45+.55*exp(-(sd*sd)/15625.); h+=s<=0.?-.1*uTsB[i].x*g*smoothstep(-40.,0.,s):uTsB[i].x*g*(-.1+1.1*smoothstep(0.,26.,s))*(1.-smoothstep(120.,250.,s)); } return h; }
`;
export const WATER_VS = HEAD + /* glsl */`uniform mat4 viewMatrix,projectionMatrix; uniform float uTime,uFar; in vec3 position; out vec3 vW; out vec2 vP;` + WAVES + /* glsl */`
void main(){ vec2 p=position.xz,g; vec3 s=swell(p,g); float y; if(uFar<.5){ vec4 a=WA(p); float k=smoothstep(.4,4.,a.g)*smoothstep(-.3,-1.6,texture(uHeight,(p+192.5)/385.).r); vec2 e=min(p+192.,192.-p); y=a.r; float ed=smoothstep(5.,0.,min(e.x,192.-p.y)); y=mix(y,tsu(p),ed*step(40.,p.y)*step(.5,a.g)); s*=k; }
  else { y=tsu(p); s*=smoothstep(1400.,200.,length(p-uFar*0.)); } vW=vec3(p.x+s.x,y+s.y,p.y+s.z); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;

export const WATER_FS = HEAD + COMMON + WAVES + /* glsl */`in vec3 vW; in vec2 vP; out vec4 o; uniform sampler2D uSceneC,uSceneD; uniform vec2 uRes; uniform mat4 uVP,uInvVP; uniform float uFar;
vec3 wpos(vec2 uv,float d){ vec4 p=uInvVP*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }
vec2 ripple(vec2 p,float t){ vec2 a=texture(uNoise,p*.045+vec2(t*.011,-t*.017)).rg-.5,b=texture(uNoise,p*.13+vec2(-t*.03,-t*.022)).gr-.5,c=texture(uNoise,p*.41+vec2(t*.07,-t*.05)).rg-.5; return a*.55+b*.36+c*.2; }
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; float sd=texture(uSceneD,uv).r; if(gl_FragCoord.z>sd) discard; vec3 v=normalize(uCam-vW); float dist=length(uCam-vW); bool sim=uFar<.5; vec4 a=sim?WA(vP):vec4(vW.y,17.,0.,0.); vec2 vel=sim?WV(vP):vec2(0.); float bed=sim?texture(uHeight,(vP+192.5)/385.).r:-17., dep=vW.y-bed; if(sim&&(a.g<.004&&dep<.02)) discard;
  float speed=length(vel); vec2 g; swell(vP,g); float open=smoothstep(.6,5.,dep)*(sim?smoothstep(-.4,-2.,bed):1.); g*=open/(1.+dist*dist/90000.); 
  if(sim){ float e=1.6; vec4 l=WA(vP-vec2(e,0.)),r=WA(vP+vec2(e,0.)),u=WA(vP-vec2(0.,e)),d=WA(vP+vec2(0.,e)); vec2 gg=vec2(r.r-l.r,d.r-u.r)/(2.*e); float ok=step(.03,min(min(l.g,r.g),min(u.g,d.g))); g+=clamp(gg,-1.4,1.4)*mix(.25,1.,ok); }
  else { float e=2.; g+=vec2(tsu(vP+vec2(e,0.))-tsu(vP-vec2(e,0.)),tsu(vP+vec2(0.,e))-tsu(vP-vec2(0.,e)))/(2.*e); }
  // Detail normals carried along by the flow (two phases cross-faded).
  float T=1.6,p0=fract(uTime/T),p1=fract(uTime/T+.5); vec2 f=clamp(vel,-16.,16.); vec2 r0=ripple(vP-f*(p0-.5)*T,uTime),r1=ripple(vP-f*(p1-.5)*T+7.3,uTime); vec2 rp=mix(r0,r1,abs(p0*2.-1.)); g+=rp*mix(.34,1.15,smoothstep(1.,9.,speed))*(1.+uStorm*.8)/(1.+dist*.0035)*smoothstep(0.,.35,dep);
  vec3 n=normalize(vec3(-g.x,1.,-g.y)); if(dot(n,v)<0.) n=normalize(n+v*(.02-dot(n,v)));
  float turb=clamp(smoothstep(2.,9.,speed)*smoothstep(-14.,-1.,bed)+smoothstep(.4,2.,bed),0.,1.); vec3 deepC=mix(vec3(.006,.045,.07),vec3(.15,.135,.1),turb), ext=mix(vec3(.34,.095,.075),vec3(.8,.85,1.05),turb);
  float vz=max(dot(v,vec3(0.,1.,0.)),.05); vec2 off=n.xz*clamp(dep*.35,0.,1.)*.05/(1.+dist*.012); vec2 ruv=clamp(uv+off,.001,.999); float rd=texture(uSceneD,ruv).r; if(rd<gl_FragCoord.z){ ruv=uv; rd=sd; } vec3 bp=wpos(ruv,rd); float path=length(bp-vW); if(rd>.99999) path=200.; vec3 bg=texture(uSceneC,ruv).rgb; float cau=0.; if(dep<6.){ vec2 cp=bp.xz; cau=pow(max(0.,1.-abs(texture(uNoise,cp*.07+uTime*.012).r+texture(uNoise,cp*.083-uTime*.014).r-1.)*3.4),3.)*(1.-turb)*smoothstep(0.,1.2,dep)*(1.-smoothstep(60.,260.,dist)); }
  vec3 tr=exp(-ext*path); float sh=shadowAt(vW,vec3(0.,1.,0.),3.); vec3 scat=deepC*(uSunCol*.34*max(uSun.y,.08)*(.35+.65*sh)+ambient(vec3(0.,1.,0.))*1.25); float crest=clamp(vW.y-(sim?a.r:0.)+.15,0.,1.); scat+=vec3(.02,.12,.105)*uSunCol*.12*pow(max(dot(-v,uSun),0.),3.)*(1.-turb); scat+=vec3(.012,.075,.07)*(uHor*.8+uSunCol*.12)*smoothstep(.12,.7,length(g))*(1.-turb*.6)*crest; vec3 body=bg*(1.+cau*.5*sh)*tr+scat*(1.-tr);
  // Reflection: march the depth buffer, fall back to the sky.
  vec3 R=reflect(-v,n); R.y=abs(R.y)+.01; R=normalize(R); vec3 refl=skyRefl(R); float hit=0.; if(dist<520.){ float st=1.2+dist*.012; vec3 q=vW+R*st*hash2(gl_FragCoord.xy+fract(uTime)*0.); for(int i=0;i<22;i++){ q+=R*st; st*=1.17; vec4 cp=uVP*vec4(q,1.); if(cp.w<=0.) break; vec3 nd=cp.xyz/cp.w*.5+.5; if(nd.x<0.||nd.x>1.||nd.y<0.||nd.y>1.) break; float z=texture(uSceneD,nd.xy).r; if(z<nd.z&&z<.99999){ vec3 hw=wpos(nd.xy,z); float th=dot(hw-uCam,normalize(q-uCam)); if(length(q-uCam)-th<st*2.2+1.){ vec2 b=smoothstep(vec2(0.),vec2(.08),nd.xy)*smoothstep(vec2(0.),vec2(.08),1.-nd.xy); hit=b.x*b.y; refl=mix(refl,min(texture(uSceneC,nd.xy).rgb,vec3(9.)),hit); break; } } } }
  float F=.02+.98*pow(1.-max(dot(n,v),0.),5.); F*=mix(1.,.55,turb*smoothstep(2.,.2,dep)); vec3 h=normalize(uSun+v); float gl=pow(max(dot(n,h),0.),mix(420.,90.,smoothstep(60.,900.,dist)))*mix(9.,1.6,smoothstep(60.,900.,dist)); vec3 c=mix(body,refl,F)+uSunCol*gl*sh*(1.-hit)*(1.-uStorm*.9)+pointLights(vW,n)*.12;
  // Foam
  float t2=fract(uTime/2.),t3=fract(uTime/2.+.5); vec2 q0=vP-f*(t2-.5)*2.,q1=vP-f*(t3-.5)*2.+3.7; float fn=mix(texture(uNoise,q0*.047).r*.34+texture(uNoise,q0*.17).r*.36+texture(uNoise,q0*.62).g*.3,texture(uNoise,q1*.047).r*.34+texture(uNoise,q1*.17).r*.36+texture(uNoise,q1*.62).g*.3,abs(t2*2.-1.)); fn=clamp((fn-.5)*1.7+.5,0.,1.); float shore=sim?smoothstep(.75,.0,dep)*smoothstep(-1.5,-.1,bed)*smoothstep(1.2,.3,bed):0.; shore*=.5+.5*sin(uTime*.9+dep*7.+vP.x*.12+fn*4.); float fo=a.b*.86+shore*.62; if(!sim){ fo+=smoothstep(.12,.3,length(vec2(tsu(vP+vec2(0.,3.))-tsu(vP-vec2(0.,3.)),0.))/6.)*.8; } 
  float k=smoothstep(.0,.42,fo-(1.-fn)*1.05+.1)*clamp(fo*2.2,0.,1.); vec3 fc=mix(vec3(.86,.9,.92),vec3(.62,.56,.47),turb*.55)*(uSunCol*.4*max(dot(n,uSun),.15)*(.35+.65*sh)+ambient(n)*1.02)*(.52+.62*fn); c=mix(c,fc,clamp(k,0.,.94));
  float edge=sim?smoothstep(0.,.1,dep):1.; c=mix(bg,fog(c,vW),edge); o=vec4(c,1.);
}`;
