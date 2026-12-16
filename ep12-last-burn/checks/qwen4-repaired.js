function physStep(h){
  const ign=S.ign;
  let t=S.t, alt=S.alt, v=S.v, eng=S.engine, rem=h, touched=false;
  while(rem>0 && !touched){
    const a=eng?-4:1.6;
    const v0=v, alt0=alt;
    let tIgn=Infinity, tCut=Infinity, tGnd=Infinity;
    if(!eng && alt>=ign){
      const s=Math.sqrt(Math.max(0,v0*v0+3.2*(alt0-ign)));
      tIgn=(s-v0)/1.6;
    }
    if(eng && v0>0) tCut=v0/4;
    {
      const disc=v0*v0+2*a*alt0;
      if(disc>=0){
        const s=Math.sqrt(disc);
        tGnd=Math.max(0,(s-v0)/a);
      }
    }
    let te=tIgn;
    if(tCut<te)te=tCut;
    if(tGnd<te)te=tGnd;
    if(rem<te)te=rem;
    t+=te; rem-=te;
    if(te===tGnd){
      alt=0;
      v=Math.sqrt(Math.max(0,v0*v0+2*a*alt0));
      eng=false;
      engineSndOff(); humStop();
      S.touchV=v;
      if(v<=2.0){S.state='landed';S.padLit=true;successFX();}
      else{S.state='crashed';crashFX(v);}
      resultT=0;resultShown=false;
      touched=true;
    } else if(te===tIgn){
      v=Math.sqrt(v0*v0+3.2*(alt0-ign));
      alt=ign; eng=true;
      engineSndOn(); shakeA=Math.max(shakeA,3);
    } else if(te===tCut){
      alt=alt0 - v0*v0/8;
      v=0; eng=false;
      engineSndOff();
    } else {
      alt=alt0 - v0*te + 0.5*a*te*te;
      v=v0+a*te;
    }
  }
  S.t=t; S.alt=alt; S.v=v; S.engine=eng;
  if(S.t-lastGT>=.033){lastGT=S.t;curGhost.push({t:S.t,alt:S.alt});}
}

function physStep(h){
  const ign=S.ign;
  let t=S.t, alt=S.alt, v=S.v, eng=S.engine, rem=h, touched=false;
  while(rem>0 && !touched){
    const a=eng?-4:1.6;
    const v0=v, alt0=alt;
    let tIgn=Infinity, tCut=Infinity, tGnd=Infinity;
    if(!eng && alt>=ign){
      const s=Math.sqrt(Math.max(0,v0*v0+3.2*(alt0-ign)));
      tIgn=(s-v0)/1.6;
    }
    if(eng && v0>0) tCut=v0/4;
    {
      const disc=v0*v0+2*a*alt0;
      if(disc>=0){
        const s=Math.sqrt(disc);
        tGnd=Math.max(0,(s-v0)/a);
      }
    }
    let te=tIgn;
    if(tCut<te)te=tCut;
    if(tGnd<te)te=tGnd;
    if(rem<te)te=rem;
    t+=te; rem-=te;
    if(te===tGnd){
      alt=0;
      v=Math.sqrt(Math.max(0,v0*v0+2*a*alt0));
      eng=false;
      engineSndOff(); humStop();
      S.touchV=v;
      if(v<=2.0){S.state='landed';S.padLit=true;successFX();}
      else{S.state='crashed';crashFX(v);}
      resultT=0;resultShown=false;
      touched=true;
    } else if(te===tIgn){
      v=Math.sqrt(v0*v0+3.2*(alt0-ign));
      alt=ign; eng=true;
      engineSndOn(); shakeA=Math.max(shakeA,3);
    } else if(te===tCut){
      alt=alt0 - v0*v0/8;
      v=0; eng=false;
      engineSndOff();
    } else {
      alt=alt0 - v0*te + 0.5*a*te*te;
      v=v0+a*te;
    }
  }
  S.t=t; S.alt=alt; S.v=v; S.engine=eng;
  if(S.t-lastGT>=.033){lastGT=S.t;curGhost.push({t:S.t,alt:S.alt});}
}
