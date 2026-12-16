function physStep(h){
  S.t+=h;
  let a=1.6; // lunar gravity, downward
  if(!S.engine&&S.alt<=S.ign){
    S.engine=true;engineSndOn();shakeA=Math.max(shakeA,3);
  }
  if(S.engine)a=-4; // net upward (gravity accounted)
  S.v+=a*h;
  S.alt-=S.v*h;
  if(S.engine&&S.v<=0&&S.alt>0){S.engine=false;S.v=0;engineSndOff();}
  if(S.alt<=0){
    S.alt=0;
    const spd=Math.max(0,S.v);
    S.engine=false;engineSndOff();humStop();
    S.touchV=spd;
    if(S.engine===false){} // noop
    if(spd<=2.0){S.state='landed';S.padLit=true;successFX();}
    else{S.state='crashed';crashFX(spd);}
    resultT=0;resultShown=false;
  }
  if(S.t-lastGT>=.033){lastGT=S.t;curGhost.push({t:S.t,alt:S.alt});}
}
