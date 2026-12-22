"""All materials (procedural nodes + the generated textures)."""
from lib import *
AZ,EL=np.radians(-25.0),np.radians(9.6)                    # sun: ahead-left of camera, just above the trees
SUN=V3(np.sin(AZ)*np.cos(EL),np.cos(AZ)*np.cos(EL),np.sin(EL))
M={}
def reg(name):
    def d(f): M[name]=mat(name,f); return f
    return d
def shadow_glass(N,surf,tint):
    lp=N.n('ShaderNodeLightPath'); return N.mixs(lp.outputs['Is Shadow Ray'],surf,N.transp(tint))
def updust(N,power=1.0):
    """0..1 on upward facing surfaces, broken up with noise"""
    return N.mul(N.rng(N.sep(N.nor())[2],.55,1.0),N.mul(N.rng(N.noise(N.pos(),260,5,.7),.35,.75),power))

def enamel(base,base2,wearamt=1.0):
    """old painted metal: chipped convex edges -> primer -> bare/rusty steel, scratches, grime in crevices, dust on top"""
    def f(N):
        o=N.obj(); c=N.attr('curv'); n1=N.noise(o,420,5,.65); n2=N.noise(o,95,4,.6); n3=N.noise(o,1500,3,.6)
        edge=N.rng(c,1.2,7.5); chip=N.add(N.mul(edge,.52*wearamt),N.add(N.mul(n1,.42),N.mul(n2,.32)))
        k=N.rng(chip,.665,.690); prim=N.rng(chip,.632,.650)
        scr=N.rng(N.noise(N.scale(o,(60,900,140)),6,2,.5),.735,.76); scr2=N.rng(N.noise(N.scale(o,(800,70,300)),5,2,.5),.745,.77)
        k=N.m('MAXIMUM',k,N.mul(N.m('MAXIMUM',scr,scr2),.75))
        col=N.mix(N.rng(n2,.3,.7),base,base2); col=N.mix(N.mul(prim,.8),col,(.42,.36,.28))
        rust=N.mix(N.rng(n3,.3,.7),(.10,.033,.012),(.24,.085,.028)); steel=N.mix(N.rng(n2,.45,.6),(.33,.31,.29),rust); col=N.mix(k,col,steel)
        crev=N.m('MULTIPLY',N.rng(c,-.6,-6.0),1.0); st=N.rng(N.noise(N.scale(o,(260,260,34)),1,4,.6),.52,.78); col=N.mix(N.add(N.mul(crev,.75),N.mul(st,.30)),col,(.055,.040,.028))
        d=updust(N,.55); col=N.mix(d,col,(.36,.31,.25))
        r=N.add(N.add(.27,N.mul(n2,.20)),N.add(N.mul(d,.45),N.mul(k,.18)))
        h=N.sub(N.mul(n3,.05),N.mul(N.m('MAXIMUM',k,N.mul(prim,.6)),1.0))
        N.out(N.bsdf(col=col,rough=r,metal=N.mul(k,.65),nor=N.bump(h,.00022,.8),coat=N.mul(N.sub(1.0,N.m('MAXIMUM',k,d)),.35),coatr=.16))
    return f
M['teal']=mat('Robot enamel teal',enamel((.045,.205,.200),(.070,.265,.245)))
M['cream']=mat('Robot enamel cream',enamel((.60,.52,.38),(.68,.61,.47),.85))
def metal(a,b,r0,r1,patina=None,pat=0.0):
    def f(N):
        o=N.obj(); c=N.attr('curv'); n=N.noise(o,160,5,.6); n2=N.noise(o,900,3,.6); col=N.mix(N.rng(n,.3,.7),a,b); r=N.add(r0,N.mul(n,r1-r0))
        cr=N.rng(c,-.5,-6.0); p=N.mul(cr,.8)
        if patina: p=N.m('MAXIMUM',p,N.mul(N.rng(n,.52,.72),pat)); 
        col=N.mix(p,col,patina or (.03,.025,.02)); d=updust(N,.4); col=N.mix(d,col,(.33,.28,.22)); N.out(N.bsdf(col=col,rough=N.add(r,N.add(N.mul(p,.35),N.mul(d,.4))),metal=N.sub(1.0,N.m('MAXIMUM',N.mul(p,.85),d)),nor=N.bump(n2,.00006,.6)))
    return f
M['brass']=mat('Aged brass',metal((.62,.38,.13),(.46,.25,.08),.20,.46,(.09,.075,.045),.75))
M['copper']=mat('Aged copper',metal((.72,.30,.15),(.44,.16,.075),.20,.45,(.07,.13,.105),.55))
M['steel']=mat('Dull steel',metal((.42,.41,.40),(.25,.24,.23),.26,.5,(.12,.055,.025),.6))
@reg('zinc')
def _(N):
    o=N.obj(); c=N.attr('curv'); sp=N.n('ShaderNodeTexVoronoi'); N.set(sp.inputs['Vector'],o); N.set(sp.inputs['Scale'],190.0); g=N.rgb(sp.outputs[1])[0]
    n=N.noise(o,130,6,.62); col=N.mix(g,(.36,.37,.37),(.56,.565,.56)); wt=N.rng(n,.50,.72); col=N.mix(N.mul(wt,.55),col,(.50,.49,.45))
    rust=N.rng(N.add(N.mul(N.m('ABSOLUTE',c),.045),n),.74,.86); col=N.mix(rust,col,N.mix(N.noise(o,900),(.09,.03,.012),(.28,.11,.035)))
    N.out(N.bsdf(col=col,metal=N.sub(1.0,N.m('MAXIMUM',N.mul(wt,.55),rust)),rough=N.add(N.add(.27,N.mul(g,.13)),N.add(N.mul(wt,.25),N.mul(rust,.3))),nor=N.bump(N.add(N.mul(n,.8),N.mul(g,.08)),.0005,.5)))
@reg('rubber')
def _(N):
    o=N.obj(); d=updust(N,.7); n=N.noise(o,500,4,.6); col=N.mix(d,N.mix(n,(.014,.014,.015),(.034,.032,.030)),(.22,.18,.14)); N.out(N.bsdf(col=col,rough=N.add(.52,N.mul(n,.25)),nor=N.bump(n,.0001,.5)))
@reg('dark')
def _(N): N.out(N.bsdf(col=(.012,.012,.013),rough=.55))
@reg('visor')
def _(N):
    o=N.obj(); sm=N.rng(N.noise(o,130,5,.65),.45,.8); N.out(N.bsdf(col=N.mix(N.mul(sm,.10),(.006,.007,.009),(.25,.22,.18)),rough=N.add(.045,N.mul(sm,.16)),coat=.6,coatr=.03,spec=.6))
@reg('eye')
def _(N):
    o=N.sep(N.n('ShaderNodeTexCoord').outputs['UV']); v=N.m('SINE',N.mul(o[1],150.0)); g=N.add(.86,N.mul(v,.14)); r=N.vm('LENGTH',N.vm('SUBTRACT',N.uv(),(.5,.5,0))); core=N.rng(r,.55,.15)
    e=N.n('ShaderNodeEmission',{0:N.mix(core,(1.0,.34,.04),(1.0,.55,.13)),1:N.mul(g,1.25)}); N.out(e.outputs[0])
@reg('led')
def _(N): N.out(N.n('ShaderNodeEmission',{0:(1.0,.34,.08),1:3.0}).outputs[0])
@reg('terracotta')
def _(N):
    o=N.obj(); z=N.sep(o)[2]; c=N.attr('curv'); n=N.noise(o,75,6,.65); n2=N.noise(o,900,3,.6); wet=N.n('ShaderNodeValue',label='POT_WET',name='POT_WET').outputs[0]; wet.default_value=0
    col=N.mix(n,(.31,.105,.045),(.50,.205,.095)); salt=N.mul(N.rng(N.add(n,N.mul(N.noise(N.scale(o,(1,1,6)),60,4),.5)),.72,.95),.65); col=N.mix(salt,col,(.62,.56,.47))
    moss=N.mul(N.rng(z,.024,.002),N.rng(n,.40,.62)); col=N.mix(N.mul(moss,.8),col,(.055,.080,.022)); col=N.mix(N.rng(c,2.5,9),col,N.mix(.5,col,(.62,.33,.19))); col=N.mix(N.rng(c,-.8,-5),col,(.10,.055,.03))
    w=N.mul(wet,N.rng(N.add(z,N.mul(N.sub(n,.5),.03)),.030,.040)); col=N.mix(N.mul(w,.55),col,(.09,.028,.012))
    N.out(N.bsdf(col=col,rough=N.sub(N.add(.72,N.mul(n2,.2)),N.mul(w,.4)),nor=N.bump(N.add(N.mul(n,.6),N.mul(n2,.25)),.0007,.8)))
@reg('oldpot')
def _(N):
    o=N.obj(); n=N.noise(o,40,5,.65); col=N.mix(n,(.24,.085,.04),(.46,.21,.11)); col=N.mix(N.rng(n,.55,.75),col,(.42,.38,.31)); N.out(N.bsdf(col=N.mix(N.mul(updust(N),.6),col,(.08,.10,.03)),rough=.85,nor=N.bump(n,.001,.7)))
@reg('soil')
def _(N):
    o=N.obj(); n=N.noise(o,330,6,.7); wet=N.n('ShaderNodeValue',label='SOIL_WET',name='SOIL_WET').outputs[0]; wet.default_value=0
    p=N.sep(o); d=N.vm('LENGTH',N.comb(N.add(p[0],.0135),N.sub(p[1],.0095),0.0)); w=N.rng(N.add(d,N.mul(N.sub(n,.5),.012)),N.add(N.mul(wet,.07),-.006),N.sub(N.mul(wet,.07),.012))
    dry=N.mix(N.rng(n,.3,.7),(.060,.038,.024),(.165,.112,.072)); wc=N.mix(N.rng(n,.3,.7),(.010,.006,.004),(.034,.021,.013)); N.out(N.bsdf(col=N.mix(w,dry,wc),rough=N.sub(.95,N.mul(w,.62)),spec=.5,nor=N.bump(n,.0012,.9)))
def leafmat(tint=(1,1,1),tt=(1,1,1),tex=True,dead=False):
    def f(N):
        uv=N.uv(); r=N.attr('rnd'); lp=None
        if tex:
            c=N.img('leaf_color',uv); t=N.img('leaf_trans',uv); h=N.img('leaf_height',uv,True)
        else: c=N.mix(r,(.022,.060,.014),(.075,.125,.025)); t=N.mix(r,(.12,.26,.02),(.42,.44,.06)); h=None
        c=N.mix(1.0,c,tint,'MULTIPLY'); t=N.mix(1.0,t,tt,'MULTIPLY')
        if dead: c=N.mix(N.noise(N.obj(),120,5),(.10,.045,.018),(.26,.14,.055)); t=N.mix(.5,c,(.45,.20,.05))
        nr=N.bump(h,.0011,.75) if h is not None else None
        kw=dict(col=c,rough=N.add(.36,N.mul(r,.2)) if not dead else .8,spec=.45); 
        if nr is not None: kw['nor']=nr
        b=N.bsdf(**kw); tr=N.n('ShaderNodeBsdfTranslucent',{0:t}); 
        if nr is not None: N.set(tr.inputs[1],nr)
        N.out(N.mixs(.52 if not dead else .3,b,tr.outputs[0]))
    return f
M['leaf']=mat('Hero leaf',leafmat()); M['leafyoung']=mat('Hero leaf young',leafmat((1.7,1.5,.9),(1.25,1.1,.9)))
M['ivy']=mat('Ivy and weeds',leafmat(tex=False)); M['dead']=mat('Dead leaf',leafmat(tex=True,dead=True))
@reg('stem')
def _(N):
    n=N.noise(N.obj(),220,4); N.out(N.bsdf(col=N.mix(n,(.080,.135,.032),(.150,.175,.050)),rough=.5,sss=.12,sssr=(.4,1.0,.2),ssss=.002))
@reg('twig')
def _(N): n=N.noise(N.pos(),60,4); N.out(N.bsdf(col=N.mix(n,(.045,.03,.02),(.14,.10,.065)),rough=.9))
@reg('sill')
def _(N):
    uv=N.uv(); n=N.noise(N.pos(),1700,3,.6); c=N.img('sill_color',uv)
    N.out(N.bsdf(col=c,rough=N.img('sill_rough',uv,True),nor=N.bump(N.add(N.mul(N.img('sill_height',uv,True),1.0),N.mul(n,.05)),.0016,.55),spec=.42))
def flaked(paint,under1,under2,sc,thr,metal=0.0,ruststain=None):
    """peeling paint over wood/iron, for frames and ribs (world-space)"""
    def f(N):
        p=N.pos(); n=N.noise(p,sc,6,.68,.3); g=N.noise(N.scale(p,(1,1,.12)),sc*7,3,.6); k=N.rng(N.add(N.mul(n,.8),N.mul(g,.2)),thr,thr+.018); hl=N.rng(N.add(N.mul(n,.8),N.mul(g,.2)),thr-.05,thr)
        col=N.mix(N.noise(p,sc*.4,3),paint,tuple(.72*x for x in paint)); 
        if ruststain: col=N.mix(N.mul(hl,.7),col,ruststain)
        col=N.mix(k,col,N.mix(g,under1,under2)); N.out(N.bsdf(col=col,rough=N.add(.5,N.mul(k,.35)),metal=N.mul(k,metal),nor=N.bump(N.add(N.mul(N.sub(1.0,k),.7),N.mul(g,.25)),.0012*(18/sc)**.5,.7)))
    return f
M['wframe']=mat('Window frame peeling paint',flaked((.55,.56,.50),(.10,.075,.055),(.30,.25,.20),18,.50))
M['iron']=mat('Rusty painted iron',flaked((.50,.52,.47),(.085,.030,.013),(.23,.085,.032),9,.50,.2,(.30,.13,.055)))
M['bench']=mat('Bench timber',flaked((.22,.20,.165),(.07,.05,.035),(.20,.15,.11),7,.42))
@reg('brick')
def _(N):
    p=N.pos(); s=N.sep(p); u=N.add(s[0],s[1]); b=N.n('ShaderNodeTexBrick',{'Vector':N.comb(u,s[2],0.0),'Color1':(.26,.085,.048,1),'Color2':(.17,.062,.040,1),'Mortar':(.25,.23,.19,1),'Scale':1.0,'Mortar Size':.007,'Mortar Smooth':.3,'Brick Width':.22,'Row Height':.075})
    n=N.noise(p,14,6,.65); col=N.mix(N.rng(n,.52,.75),b.outputs[0],(.36,.33,.28)); col=N.mix(N.rng(N.add(n,N.mul(s[2],-.35)),.60,.86),col,(.045,.065,.018)); N.out(N.bsdf(col=col,rough=.9,nor=N.bump(N.add(N.mul(b.outputs[1],-1.0),N.mul(n,.5)),.008,.8)))
@reg('floor')
def _(N):
    p=N.pos(); s=N.sep(p); w=N.noise(p,5,5,.6); b=N.n('ShaderNodeTexBrick',{'Vector':N.vm('ADD',p,N.vm('SCALE',N.noise(p,3,2,col=True),.05)),'Color1':(.21,.185,.15,1),'Color2':(.14,.125,.105,1),'Mortar':(.045,.055,.02,1),'Scale':1.0,'Mortar Size':.012,'Mortar Smooth':.4,'Brick Width':.46,'Row Height':.46})
    side=N.rng(N.add(N.m('ABSOLUTE',s[0]),N.mul(N.sub(w,.5),.5)),.62,.85); moss=N.m('MAXIMUM',N.rng(w,.54,.68),side); g=N.mix(N.noise(p,40,5,.7),(.030,.040,.012),(.10,.115,.035)); col=N.mix(moss,b.outputs[0],g)
    pud=N.mul(N.rng(N.noise(N.vm('ADD',p,(3.1,.4,0)),1.5,3,.5),.53,.575),N.sub(1.0,side)); col=N.mix(N.mul(pud,.75),col,(.02,.018,.014))
    N.out(N.bsdf(col=col,rough=N.add(N.mul(N.sub(1.0,pud),.72),.05),nor=N.bump(N.mul(N.sub(1.0,pud),N.add(N.noise(p,30,6,.7),N.mul(b.outputs[1],-.5))),.012,.8)))
@reg('ground')
def _(N): p=N.pos(); N.out(N.bsdf(col=N.mix(N.noise(p,1.2,6,.7),(.05,.055,.018),(.15,.14,.05)),rough=.95))
def panes(edge_amt,cam_dirt):
    def f(N):
        uv=N.uv(); r=N.attr('rnd'); u=N.sep(uv); off=N.vm('SCALE',N.comb(r,N.m('FRACT',N.mul(r,7.3)),0.0),13.0); g=N.rgb(N.img('grime',N.vm('ADD',N.scale(uv,(.42,.55,1)),off),True))
        ed=N.m('MINIMUM',N.m('MINIMUM',u[0],N.sub(1.0,u[0])),N.m('MINIMUM',u[1],N.sub(1.0,u[1]))); ed=N.mul(N.rng(N.add(ed,N.mul(N.sub(g[0],.5),.07)),.10,-.01),edge_amt)
        d=N.m('ADD',N.add(N.mul(g[0],.40),N.mul(g[2],.30)),N.add(ed,N.mul(N.rng(r,.62,1.0),.30)),clamp=True); d=N.mul(d,cam_dirt)
        fr=N.n('ShaderNodeFresnel',{0:1.5}).outputs[0]; gl=N.n('ShaderNodeBsdfAnisotropic',{0:(1,1,1),1:.04}).outputs[0]; clean=N.mixs(N.m('MINIMUM',N.mul(fr,1.8),.9),N.transp((.90,.95,.91)),gl)
        dirt=N.mixs(.62,N.n('ShaderNodeBsdfDiffuse',{0:(.20,.185,.12)}).outputs[0],N.n('ShaderNodeBsdfTranslucent',{0:(.36,.27,.125)}).outputs[0])
        N.out(shadow_glass(N,N.mixs(N.mul(d,.85),clean,dirt),N.mix(d,(.88,.92,.88),(.16,.13,.08))))
    return f
M['pane']=mat('Greenhouse pane grimy',panes(.50,.80)); M['panew']=mat('Window pane grimy',panes(.8,.8))
@reg('glass')
def _(N):
    g=N.rgb(N.img('grime',N.scale(N.pos(),(2.2,2.2,2.2)),True)); d=N.mul(N.add(N.mul(g[0],.35),N.mul(g[2],.35)),.6); s=N.bsdf(col=(.90,.975,.94),rough=.008,trans=1.0,ior=1.5)
    N.out(shadow_glass(N,N.mixs(d,s,N.n('ShaderNodeBsdfTranslucent',{0:(.65,.60,.48)}).outputs[0]),(.80,.88,.83)))
@reg('bottle')
def _(N):
    n=N.noise(N.obj(),70,5,.65); d=N.m('MAXIMUM',N.mul(N.rng(n,.48,.75),.30),N.mul(updust(N),.5)); s=N.bsdf(col=(.42,.74,.50),rough=.015,trans=1.0,ior=1.5,nor=N.bump(N.noise(N.obj(),22,2),.0015,.35)); N.out(shadow_glass(N,N.mixs(d,s,N.n('ShaderNodeBsdfTranslucent',{0:(.55,.5,.4)}).outputs[0]),(.42,.66,.46)))
@reg('water')
def _(N): N.out(shadow_glass(N,N.bsdf(col=(.97,.99,1.0),rough=0.0,trans=1.0,ior=1.333),(.88,.90,.92)))
@reg('dew')
def _(N): f=N.n('ShaderNodeFresnel',{0:1.33}).outputs[0]; g=N.n('ShaderNodeBsdfAnisotropic',{0:(1,1,1),1:.02}).outputs[0]; N.out(N.mixs(N.m('MINIMUM',N.add(N.mul(f,1.6),.05),1.0),N.transp((.93,.97,.90)),g))
@reg('moss')
def _(N):
    r=N.attr('rnd'); c=N.mix(r,(.075,.120,.018),(.24,.31,.05)); N.out(N.mixs(.4,N.bsdf(col=c,rough=.85),N.n('ShaderNodeBsdfTranslucent',{0:N.mix(.5,c,(.35,.45,.05))}).outputs[0]))
@reg('stencil')
def _(N): N.out(N.bsdf(col=N.mix(N.rng(N.noise(N.obj(),700,4,.7),.50,.56),(.055,.05,.045),(.45,.39,.29)),rough=.6))

def sky_nodes(N,vec,disc=True):
    """sunrise sky radiance as a function of direction"""
    z=N.sep(vec)[2]; d=N.vm('DOT_PRODUCT',vec,tuple(SUN)); t=N.rng(z,-.02,.55,0,1,False)
    r=N.n('ShaderNodeValToRGB',{0:t}); e=r.color_ramp.elements; e[0].position=0; e[0].color=(.62,.37,.17,1); e[1].position=1; e[1].color=(.17,.27,.46,1)
    for p,c in((.12,(.54,.375,.225,1)),(.32,(.40,.37,.40,1)),(.60,(.25,.33,.49,1))): q=e.new(p); q.color=c
    c=r.outputs[0]; c=N.mix(N.rng(d,-.2,-.9),c,(.29,.35,.50)); 
    g1=N.m('POWER',N.m('MAXIMUM',d,0.0),6.0); g2=N.m('POWER',N.m('MAXIMUM',d,0.0),90.0); g3=N.m('POWER',N.m('MAXIMUM',d,0.0),1500.0)
    tot=N.vm('ADD',c,N.vm('ADD',N.vm('SCALE',(1.0,.60,.24),N.mul(g1,.95)),N.vm('ADD',N.vm('SCALE',(1.0,.66,.28),N.mul(g2,2.4)),N.vm('SCALE',(1.0,.72,.42),N.mul(g3,6.0)))))
    if disc: tot=N.vm('ADD',tot,N.vm('SCALE',(1.0,.78,.50),N.mul(N.rng(d,np.cos(np.radians(.62)),np.cos(np.radians(.50))),60.0)))
    return tot
def treemat(name,img,rep,col,near):
    def f(N):
        uv=N.uv(); a=N.img(img,N.scale(uv,(rep,1,1)),True); v=N.vm('NORMALIZE',N.pos()); d=N.m('MAXIMUM',N.vm('DOT_PRODUCT',v,tuple(SUN)),0.0); g=N.add(N.mul(N.m('POWER',d,5.0),.9),N.mul(N.m('POWER',d,60.0),1.6))
        c=N.vm('ADD',col,N.vm('SCALE',(1.0,.60,.24),N.mul(g,near))); mist=N.rng(N.sep(uv)[1],.42,.05); c=N.mix(N.mul(mist,.75),c,N.vm('ADD',(.42,.285,.155),N.vm('SCALE',(1.0,.60,.24),g)))
        N.out(N.mixs(a,N.transp(),N.n('ShaderNodeEmission',{0:c}).outputs[0]))
    m=mat(name,f); M[name]=m; return m
