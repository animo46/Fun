// Five-a-side ultimate on the cricket ground. No referee, naturally.
import {T,clamp,lerp,damp,wrap,yawOf,rng,Geo,col} from './util.js';
import {ground,height,addObstacle} from './world.js';
import {Person} from './actors.js';
import {Disc,solve,simulate} from './disc.js';
import * as Au from './audio.js';
const CX=951.2,CZ=-1231.5,TH=.4712,CO=Math.cos(TH),SI=Math.sin(TH),HW=18,GOAL=32,END=50,N=5;
// The pitch is turned to fit the real ground: u runs across it, w along it.
const X=(u,w)=>CX+u*CO+w*SI,Z=(u,w)=>CZ-u*SI+w*CO,toU=(x,z)=>(x-CX)*CO-(z-CZ)*SI,toW=(x,z)=>(x-CX)*SI+(z-CZ)*CO;
const LEVEL={easy:{sp:.86,lag:.55,err:.1,d:.24,gap:2.6},normal:{sp:.94,lag:.38,err:.065,d:.36,gap:2.1},hard:{sp:1.02,lag:.18,err:.035,d:.55,gap:1.5}};
const vA=new T.Vector3(),vB=new T.Vector3();
export class Match{
  constructor(G){this.G=G;this.built=false;this.ownDiscs=true;this.focus=new T.Vector3(CX,102,CZ);}
  build(){
    this.built=true;const G=this.G,s=G.scene,g=new Geo(),w=[.97,.97,.93],line=(u0,w0,u1,w1)=>{const L=Math.hypot(u1-u0,w1-w0),n=Math.ceil(L/2),du=(u1-u0)/L,dw=(w1-w0)/L,h=.06;for(let i=0;i<n;i++){const a=i/n*L,b=(i+1)/n*L,q=(d,o)=>{const lu=u0+du*d-dw*o,lw=w0+dw*d+du*o,x=X(lu,lw),z=Z(lu,lw);return[x,height(x,z)+.05,z];};g.quad(q(a,-h),q(a,h),q(b,h),q(b,-h),w);}};
    for(const x of[-HW,HW])line(x,-END,x,END);for(const z of[-END,-GOAL,GOAL,END])line(-HW,z,HW,z);
    this.g=new T.Group();s.add(this.g);const lm=new T.Mesh(g.build(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}));this.g.add(lm);
    const cg=new T.ConeGeometry(.2,.36,12),cm=new T.MeshLambertMaterial({color:0xff6a1f});for(const x of[-HW,HW])for(const z of[-END,-GOAL,GOAL,END]){const c=new T.Mesh(cg,cm);c.position.set(X(x,z),height(X(x,z),Z(x,z))+.18,Z(x,z));c.castShadow=true;this.g.add(c);}
    // a gazebo and some support on the touchline
    const gz=new Geo();for(const[x,z]of[[0,0],[3,0],[0,3],[3,3]])gz.box(x,1.1,z,.07,2.2,.07,[.8,.8,.82]);for(const[a,b]of[[[-.2,-.2],[3.2,-.2]],[[3.2,-.2],[3.2,3.2]],[[3.2,3.2],[-.2,3.2]],[[-.2,3.2],[-.2,-.2]]])gz.tri([b[0],2.2,b[1]],[a[0],2.2,a[1]],[1.5,3.1,1.5],col('#f2c230'));for(let i=0;i<3;i++)gz.box(.8+i*.7,.2,1.5,.45,.4,.35,col(['#c4161c','#2f5a7a','#2b3038'][i]));const gm=new T.Mesh(gz.build(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));gm.position.set(X(HW+4,-2),height(X(HW+5,0),Z(HW+5,0)),Z(HW+4,-2));gm.rotation.y=TH;gm.castShadow=true;this.g.add(gm);
    this.crowd=Array.from({length:11},(_,i)=>{const p=new Person({seed:300+i,shirt:['#f2c230','#3d78b4','#d8483e','#e8e4da','#48684a'][i%5],hat:i%4===0});const cu=(i%2?HW+3.2:-HW-3.2)+(i%3)*.5,cw=-24+i*4.6,x=X(cu,cw),z=Z(cu,cw);p.o.position.set(x,height(x,z),z);p.o.rotation.y=(i%2?Math.PI/2:-Math.PI/2)+TH;this.g.add(p.o);return p;});
    this.P=[];for(let t=0;t<2;t++)for(let i=0;i<N;i++){const p=new Person({seed:t*50+i*13+3,shirt:t?'#2f62a8':'#f2c230',shorts:t?'#f2f2ee':'#1d2126',sock:t?'#2f62a8':'#f2c230',num:[7,11,4,23,9][i]});this.g.add(p.o);this.P.push({t,i,p,u:0,w:0,vu:0,vw:0,yaw:0,hist:[],lay:0,cut:0,cu:0,cw:0});}
    this.d=new Disc(s,'#fdfdfb','#e8483f');this.d.big=1.5;this.d.o.scale.setScalar(1.5);
    const ring=(c,r0,r1)=>{const m=new T.Mesh(new T.RingGeometry(r0,r1,36).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.95,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-8}));this.g.add(m);return m;};this.rMe=ring(0xffffff,.62,.78);this.rSel=ring(0x7dff8a,.7,.92);this.rLand=ring(0xffd23e,.8,1.05);
    this.arrow=new T.Mesh(new T.ConeGeometry(.2,.4,4).rotateX(Math.PI),new T.MeshBasicMaterial({color:0xffffff}));this.g.add(this.arrow);
  }
  xz(p){return[X(p.u,p.w),Z(p.u,p.w)];}
  start(level){if(!this.built)this.build();const G=this.G;this.lv=LEVEL[level]||LEVEL.normal;this.level=level||'normal';this.g.visible=true;G.rider.o.visible=true;G.bike.place(X(HW+5.5,4),Z(HW+5.5,4),.6);G.bike.apply(G.rider);G.rider.update(.016,{});this.score=[0,0];this.dir=[-1,1];this.to=3;this.stats={passes:0,ds:0,huck:0};this.G.camOverride=true;this.fl=null;this.point(1);G.ui.toast('Attack the far end zone. First to three.',3000);}
  stop(){this.g&&(this.g.visible=false);this.d?.hide();this.G.camOverride=false;this.G.cyaw=undefined;this.G.ui.stall(null);this.G.pv.hide();}
  point(puller){this.phase='line';this.pt=2.4;this.puller=puller;this.holder=null;this.sel=null;this.fl=null;for(const p of this.P){p.u=(p.i-2)*6.4;p.w=-this.dir[p.t]*GOAL;p.vu=p.vw=0;p.lay=0;p.yaw=yawOf(0,this.dir[p.t]);p.hist=[];}const h=this.P[puller*N+2];this.give(h,true);this.me=this.P[2];this.phase='line';}
  give(p,quiet){this.holder=p;this.d.hold();this.d.o.visible=true;this.stall=0;this.fl=null;this.loose=null;this.think=.7+Math.random()*.4;this.charge=0;this.aiming=false;p.vu*=.3;p.vw*=.3;if(p.t===0)this.me=p;this.poss=p.t;if(!quiet)Au.sfx.catch();if(p.t===0)this.pick();}
  pick(){ // best open receiver
    let b=null;for(const q of this.P)if(q.t===0&&q!==this.holder){const s=this.open(q);if(!b||s>b[0])b=[s,q];}this.sel=b?.[1];}
  open(q){const h=this.holder,l=this.lead(h,q),dr=Math.hypot(l.u-q.u,l.w-q.w);let sep=9;for(const o of this.P)if(o.t!==q.t){sep=Math.min(sep,Math.hypot(o.u-l.u,o.w-l.w)-dr*.75);const d=this.lane(h,l,o);if(d<1.4&&o!==h)sep-=1.6-d*.6;}const D=Math.hypot(l.u-h.u,l.w-h.w),pr=(l.w-h.w)*this.dir[q.t];return Math.min(sep,5)+pr*.085-D*.035+(l.w*this.dir[q.t]>GOAL+1?2.4:0)-(Math.abs(l.u)>HW-.6||Math.abs(l.w)>END-.6?9:0)-(D<4?2:0)-(D>46?6:0);}
  lane(a,b,o){const dx=b.u-a.u,dz=b.w-a.w,l=dx*dx+dz*dz||1,t=((o.u-a.u)*dx+(o.w-a.w)*dz)/l;if(t<.06||t>.9)return 9;return Math.hypot(o.u-a.u-dx*t,o.w-a.w-dz*t);}
  lead(h,q){let u=q.u,w=q.w;for(let i=0;i<3;i++){const t=.35+Math.hypot(u-h.u,w-h.w)/15.5;const k=q.lay?0:.92;u=q.u+q.vu*t*k;w=q.w+q.vw*t*k;}return{u:clamp(u,-HW+.8,HW-.8),w:clamp(w,-END+.8,END-.8)};}
  throwTo(h,u,w,{curve=0,err=0}={}){
    const D=Math.hypot(u-h.u,w-h.w);u+=(Math.random()+Math.random()-1)*err*D*1.4;w+=(Math.random()+Math.random()-1)*err*D*1.4;const x=X(u,w),z=Z(u,w),hx=X(h.u,h.w),hz=Z(h.u,h.w),a=Math.atan2(x-hx,z-hz);
    vA.set(hx+Math.sin(a)*.6,height(hx,hz)+1.25,hz+Math.cos(a)*.6);vB.set(x,height(x,z)+1.15,z);const s=solve(vA,vB,{loft:.09+D*.0034,curve,spin:curve>0?-1:1,wind:this.G.sky.wind,tries:9});
    h.p.throwT=.15;h.yaw=yawOf(u-h.u,w-h.w);this.launchDisc(s.s,h);Au.sfx.throw();if(D>30)this.stats.huck+=h.t===0?1:0;return s;}
  launchDisc(s,h){this.d.fly(s);this.holder=null;const path=[];const c={p:s.p.clone(),v:s.v.clone(),n:s.n.clone(),w:s.w};simulate(c,this.G.sky.wind,{path});this.fl={from:h,t:0,path,end:[toU(path[path.length-3],path[path.length-1]),toW(path[path.length-3],path[path.length-1])],tried:new Set()};if(h)this.last=h.t;}
  meet(p,sp){ // earliest point on the flight this player can reach
    const f=this.fl,q=f.path,n=q.length/3;const k0=Math.max(0,Math.floor(f.t*20));for(let k=k0;k<n;k++){const u=toU(q[k*3],q[k*3+2]),w=toW(q[k*3],q[k*3+2]),y=q[k*3+1]-height(q[k*3],q[k*3+2]);if(y>2.35)continue;const t=(k-k0)/20,d=Math.hypot(u-p.u,w-p.w);if(d<=sp*t+.7)return{u,w,t,ok:true};}return{u:f.end[0],w:f.end[1],t:(n-k0)/20,ok:false};}
  run(p,tu,tw,max,dt){const dx=tu-p.u,dz=tw-p.w,l=Math.hypot(dx,dz),v=Math.min(max,l*3.2);const ax=l>.05?dx/l*v:0,az=l>.05?dz/l*v:0;this.steer(p,ax,az,dt);}
  steer(p,vu,vw,dt){const a=11.5*dt,dx=vu-p.vu,dz=vw-p.vw,l=Math.hypot(dx,dz);const k=l>a?a/l:1;p.vu+=dx*k;p.vw+=dz*k;}
  update(dt,raw){
    const G=this.G,i=G.in,P=this.P;G.slow=lerp(G.slow,this.aiming?.45:1,1-Math.exp(-9*raw));
    const mine=this.dir[0],cu=-mine*i.steer,cw=mine*i.fy,mv=Math.hypot(cu,cw);
    if(this.phase==='line'){this.pt-=dt;if(this.pt<=0){const h=this.holder;Au.sfx.whistle();this.phase='play';this.pull=true;this.throwTo(h,(Math.random()-.5)*10,-this.dir[1-h.t]*(GOAL-3),{err:.06});this.poss=1-h.t;}}
    else if(this.phase==='goal'){this.pt-=dt;if(this.pt<=0){if(Math.max(...this.score)>=this.to)return this.finish();this.dir=[-this.dir[0],-this.dir[1]];this.point(this.lastGoal);G.snapCam=true;}}
    const O=this.poss,D=1-O,h=this.holder,f=this.fl;if(f)f.t+=dt;
    // ---- who is chasing the disc
    let chO=null,chD=[];
    if(f){let b=1e9;for(const p of P){p.m=this.meet(p,p.t===1?7*this.lv.sp:7.1);p.ms=p.m.t+(p.m.ok?0:Math.hypot(p.m.u-p.u,p.m.w-p.w)/7+1);}
      for(const p of P)if(p.t===O&&p!==f.from&&p.ms<b){b=p.ms;chO=p;}chD=P.filter(p=>p.t===D).sort((a,b)=>a.ms-b.ms).slice(0,2);if(this.pull)chD=[];if(O===0&&chO&&!f.me){this.me=chO;f.me=true;}if(O===1&&!f.me&&chD[0]){this.me=chD[0];f.me=true;}}
    if(i.switch&&O===1){const c=P.filter(p=>p.t===0&&p!==this.me).sort((a,b)=>this.dd(a)-this.dd(b));this.me=c[0];}
    // ---- cutting pattern for the side with the disc
    this.ct=(this.ct||0)-dt;if(this.ct<=0&&h){this.ct=1.5;const c=P.filter(p=>p.t===O&&p!==h);const n=c[(this.cn=((this.cn||0)+1))%c.length];const r=Math.random();n.cut=2.4+Math.random()*.7;const s=Math.random()<.5?-1:1;if(r<.42){n.cu=s*(9+Math.random()*7);n.cw=h.w+this.dir[O]*(7+Math.random()*8);}else if(r<.84){n.cu=s*(5+Math.random()*10);n.cw=h.w+this.dir[O]*(24+Math.random()*18);}else{n.cu=s*9;n.cw=h.w-this.dir[O]*3;}n.cw=clamp(n.cw,-END+3,END-3);}
    let k=0;for(const p of P){p.cut-=dt;p.hist.push([p.u,p.w,p.vu,p.vw]);if(p.hist.length>40)p.hist.shift();const top=p.t===1?7*this.lv.sp:7.1;
      if(p.lay>0){p.lay-=dt;p.vu*=1-2.2*dt;p.vw*=1-2.2*dt;}
      else if(this.phase==='line')this.steer(p,0,0,dt);
      else if(this.phase==='goal'){if(p.t===this.lastGoal&&this.scorer&&p!==this.scorer)this.run(p,this.scorer.u+Math.cos(p.i*1.6)*1.5,this.scorer.w+Math.sin(p.i*1.6)*1.5,5,dt);else this.steer(p,0,0,dt);}
      else if(p===h)this.steer(p,0,0,dt);
      else if(p===this.me&&mv>.15&&!(O===0&&h)){const s=(i.sprint?7.9:7.1)/Math.max(1,mv);this.steer(p,cu*s,cw*s,dt);}
      else if(this.loose&&p===this.loose)this.run(p,this.spot[0],this.spot[1],6.5,dt);
      else if(f&&(p===chO||chD.includes(p)))this.run(p,p.m.u+(p.m.ok?0:0),p.m.w,top*1.03,dt);
      else if(p.t===O){ // cut or hold the stack
        if(p.cut>0&&h)this.run(p,p.cu,p.cw,top,dt);else{const a=h||{u:this.spot?.[0]||0,w:this.spot?.[1]??0};const n=k++;this.run(p,n===0?clamp(a.u+(a.u>0?-8:8),-15,15):clamp(a.u*.2,-6,6),clamp(n===0?a.w-this.dir[O]*2:a.w+this.dir[O]*(8+n*5),-END+4,END-4),4.6,dt);}}
      else{ // mark your opposite number, a step late
        const m=P[O*N+p.i],q=m.hist[Math.max(0,m.hist.length-1-Math.round((p.t?this.lv.lag:.3)*60*Math.min(1,.017/Math.max(dt,.004))))]||[m.u,m.w,0,0];
        if(m===h){const a=this.dir[O];this.run(p,m.u+(p.i%2?1.2:-1.2),m.w+a*2.1,top,dt);}else{const a=h||{u:0,w:m.w};const dx=a.u-q[0],dz=a.w-q[1],l=Math.hypot(dx,dz)||1,o=p.t?this.lv.gap:1.9;this.run(p,q[0]+dx/l*o+q[2]*.22,q[1]+dz/l*o+q[3]*.22+this.dir[O]*.8,top,dt);}}
      p.u+=p.vu*dt;p.w+=p.vw*dt;p.u=clamp(p.u,-HW-3,HW+3);p.w=clamp(p.w,-END-3,END+3);
    }
    for(let a=0;a<P.length;a++)for(let b=a+1;b<P.length;b++){const p=P[a],q=P[b],dx=q.u-p.u,dz=q.w-p.w,l=Math.hypot(dx,dz);if(l<.75&&l>.001){const s=(.75-l)/2;if(p!==h){p.u-=dx/l*s;p.w-=dz/l*s;}if(q!==h){q.u+=dx/l*s;q.w+=dz/l*s;}}}
    // ---- layouts
    const me=this.me;if(i.throwDown&&me&&!(h===me)&&this.phase==='play'&&me.lay<=0){me.lay=.85;const l=Math.hypot(me.vu,me.vw);let du=me.vu/(l||1),dw=me.vw/(l||1);if(f){const s=this.d.s.p,v=this.d.s.v,ex=s.x+v.x*.18,ez=s.z+v.z*.18,x=toU(ex,ez)-me.u,z=toW(ex,ez)-me.w,q=Math.hypot(x,z);if(q<5&&q>.01){du=x/q;dw=z/q;}}if(l>1||f){me.vu=du*9;me.vw=dw*9;}Au.sfx.shout(1.2);}
    if(f&&chD[0]&&chD[0].t===1&&this.lv.d>.3){const c=chD[0],s=this.d.s.p,su=toU(s.x,s.z)-c.u,sw=toW(s.x,s.z)-c.w,q=Math.hypot(su,sw);if(c.lay<=0&&q>1.1&&q<2.1&&s.y-height(s.x,s.z)<1.2&&Math.random()<dt*5*this.lv.d){c.lay=.85;c.vu=su/q*8;c.vw=sw/q*8;}}
    // ---- the disc
    if(f){const ev=this.d.update(dt,G.sky.wind,{solid:false});this.contest(ev);}
    else if(this.loose){const l=this.loose;{const x=X(...this.spot),z=Z(...this.spot);this.d.o.position.set(x,height(x,z)+.05,z);}this.d.o.quaternion.identity();if(Math.hypot(l.u-this.spot[0],l.w-this.spot[1])<.7){this.give(l);this.poss=l.t;}}
    if(this.holder){const q=this.holder;q.p.hand(vA);this.d.o.position.copy(vA);this.d.o.rotation.set(.3,q.yaw+TH,.2);}
    if(this.phase==='play'&&this.holder)this.play(raw,dt,i);else{G.pv.hide();this.aiming=false;G.ui.stall(null);}
    this.pose(dt);this.camera(raw);
    if(this.cheer>0)this.cheer-=dt;for(const c of this.crowd)c.move(dt,0,{cheer:this.cheer>0?1:0});G.ui.hud({match:this.score,poss:this.poss});
  }
  dd(p){const s=this.d.o.position;return Math.hypot(toU(s.x,s.z)-p.u,toW(s.x,s.z)-p.w);}
  play(raw,dt,i){
    const G=this.G,h=this.holder;this.stall+=dt*(this.aiming?1.4:1);const c=Math.floor(this.stall);if(c!==this.sc){this.sc=c;}
    G.ui.stall(h.t===0?Math.min(10,c):null);if(this.stall>=10.5){G.ui.toast('Stalled out');return this.turn(h.u,h.w);}
    if(h.t===1){this.think-=dt;if(this.think<=0){this.think=.22;let b=null;for(const q of this.P)if(q.t===1&&q!==h){const s=this.open(q)+Math.random()*.8;if(!b||s>b[0])b=[s,q];}const need=4-this.stall*.55;if(b[0]>need||this.stall>8.6){const l=this.lead(h,b[1]);this.throwTo(h,l.u,l.w,{curve:(Math.random()-.5)*.7,err:this.lv.err});}}return;}
    // your throw: A/D picks a receiver, hold and release to throw
    const A=this.dir[0],R=this.P.filter(p=>p.t===0&&p!==h).sort((a,b)=>-A*(a.u-b.u));this.rt=(this.rt||0)-raw;if(!R.includes(this.sel))this.pick();if(!this.aiming&&Math.abs(i.steer)>.5){if(this.rt<=0){const k=R.indexOf(this.sel);this.sel=R[clamp(k+Math.sign(i.steer),0,R.length-1)];this.rt=.26;Au.sfx.tick();}}else if(Math.abs(i.steer)<.3)this.rt=0;
    const l=this.lead(h,this.sel);h.yaw=yawOf(l.u-h.u,l.w-h.w);
    if(i.throwDown){this.aiming=true;this.charge=0;this.cv=0;}
    if(this.aiming){this.charge+=raw;this.cv=clamp(this.cv+i.curve*raw*2.2,-1,1);const s=this.charge*.82,tri=s%2<1?s%2:2-s%2,D=lerp(4,60,tri*.55+tri*tri*.45),dx=l.u-h.u,dz=l.w-h.w,L=Math.hypot(dx,dz)||1,u=h.u+dx/L*D,w=h.w+dz/L*D,ok=Math.abs(D-L)<2.4+L*.03;
      const x=X(u,w),z=Z(u,w),hx=X(h.u,h.w),hz=Z(h.u,h.w),hl=Math.hypot(x-hx,z-hz)||1;vA.set(hx+(x-hx)/hl*.6,height(hx,hz)+1.25,hz+(z-hz)/hl*.6);vB.set(x,height(x,z)+1.15,z);const q=solve(vA,vB,{loft:.09+D*.0034,curve:this.cv,spin:this.cv>0?-1:1,wind:G.sky.wind,tries:6}),path=[vA.x,vA.y,vA.z];simulate({p:q.s.p.clone(),v:q.s.v.clone(),n:q.s.n.clone(),w:q.s.w},G.sky.wind,{ty:vB.y,path});G.pv.show(path,ok,1.4);
      if(i.throwUp){this.aiming=false;G.pv.hide();const k=ok?1:0;this.throwTo(h,lerp(u,l.u,k*.85),lerp(w,l.w,k*.85),{curve:this.cv,err:0});this.stats.passes++;}}
    else G.pv.hide();
  }
  contest(ev){
    const f=this.fl;if(!f)return;const s=this.d.s,u=toU(s.p.x,s.p.z),w=toW(s.p.x,s.p.z),y=s.p.y-height(s.p.x,s.p.z);
    if(f.t>.22&&y<2.75){const c=[];for(const p of this.P){if(p===f.from&&f.t<1.2||f.tried.has(p)||this.pull&&p.t===f.from.t)continue;const r=Math.hypot(p.u-u,p.w-w),R=p.lay>.15?1.75:y>2.35?.75:1.02;if(r<R)c.push([r*(p.lay>0?.75:1)+(p===this.me?-.2:0),p]);}
      if(c.length){c.sort((a,b)=>a[0]-b[0]);const p=c[0][1];f.tried.add(p);const off=p.t===this.poss,ch=off?(p.lay>0?.9:.975):(p===this.me?.68:p.t===0?.36:this.lv.d*(f.t<.5?.55:1));
        if(Math.random()<ch){if(off)return this.caught(p,u,w);if(p.t===0){this.stats.ds++;this.G.ui.pop('Block!','Your disc',s.p);Au.sfx.cheer();}else this.G.ui.toast(['Intercepted','Blocked','They got a hand to it'][Math.random()*3|0]);this.pull=false;this.d.hold();return this.turn(clamp(u,-HW+.5,HW-.5),w);}
        else if(off&&p===this.me)this.G.ui.toast('Dropped it');}}
    if(ev==='ground'||this.d.rest||Math.abs(u)>HW+9||Math.abs(w)>END+12){const oob=Math.abs(u)>HW||Math.abs(w)>END;if(this.pull){this.pull=false;const t=this.poss;this.d.hold();this.fl=null;this.drop(t,clamp(u,-HW+1,HW-1),clamp(w,-END+1,END-1));}else{this.G.ui.toast(oob?'Out of bounds':'On the ground');Au.sfx.ground();this.turn(u,w);}}
  }
  caught(p,u,w){
    const wasPull=this.pull;this.pull=false;const inn=Math.abs(p.u)<=HW+.15&&Math.abs(p.w)<=END+.15;if(!inn){this.G.ui.toast('Caught out of bounds');return this.turn(u,w);}
    const from=this.fl.from,D=Math.hypot(p.u-from.u,p.w-from.w);this.give(p);
    if(!wasPull&&p.w*this.dir[p.t]>GOAL){this.score[p.t]++;this.lastGoal=p.t;this.scorer=p;this.phase='goal';this.pt=4;this.cheer=4;Au.sfx.cheer();Au.sfx.whistle();if(p.t===0)Au.sfx.perfect();this.G.ui.pop(p.t?'Alton score':'Goal!',p.t?`${this.score[0]} to ${this.score[1]}`:D>32?`${Math.round(D)} m huck to number ${[7,11,4,23,9][p.i]}`:`Number ${[7,11,4,23,9][p.i]} in the end zone`,this.d.o.position,true);this.G.ui.stall(null);return;}
    if(p.t===0&&p.lay>0)this.G.ui.pop('Layout!','What a grab',this.d.o.position);
  }
  turn(u,w){this.d.hold();this.G.pv.hide();this.aiming=false;this.holder=null;this.fl=null;this.pull=false;this.drop(1-this.poss,clamp(u,-HW+.6,HW-.6),clamp(w,-GOAL+0,GOAL-0));}
  drop(t,u,w){this.poss=t;this.spot=[u,w];this.loose=this.P.filter(p=>p.t===t).sort((a,b)=>Math.hypot(a.u-u,a.w-w)-Math.hypot(b.u-u,b.w-w))[0];if(t===0)this.me=this.loose;else{this.me=this.P.filter(p=>p.t===0).sort((a,b)=>Math.hypot(a.u-u,a.w-w)-Math.hypot(b.u-u,b.w-w))[0];}for(const p of this.P)p.cut=0;}
  pose(dt){
    const f=this.fl,ds=this.d.o.position;for(const p of this.P){const sp=Math.hypot(p.vu,p.vw);let y=p.yaw;if(sp>.8)y=yawOf(p.vu,p.vw);else if(p!==this.holder&&this.phase!=='line')y=yawOf(toU(ds.x,ds.z)-p.u,toW(ds.x,ds.z)-p.w);const o=p.yaw;p.yaw=wrap(p.yaw+wrap(y-p.yaw)*(1-Math.exp(-11*dt)));const[x,z]=this.xz(p);p.p.o.position.set(x,height(x,z)+.02,z);p.p.o.rotation.y=p.yaw+TH;
      const near=f?Math.hypot(ds.x-x,ds.z-z):99,reach=f&&near<3.2&&ds.y-height(x,z)<3?1:0;p.p.move(dt,sp,{lean:clamp(wrap(p.yaw-o)/Math.max(dt,.001)*.045,-.3,.3)*Math.min(1,sp/5),hold:p===this.holder,reach,lay:p.lay>.12?1:0,crouch:p!==this.holder&&this.holder&&p.t!==this.poss&&sp<2?1:0,cheer:this.phase==='goal'&&p.t===this.lastGoal?1:0});}
    const put=(r,p,v)=>{r.visible=v;if(v){const[x,z]=this.xz(p);r.position.set(x,height(x,z)+.09,z);}};put(this.rMe,this.me,!!this.me&&this.phase!=='goal');const sl=this.holder?.t===0&&this.phase==='play'&&this.sel;put(this.rSel,this.sel||this.me,!!sl);put(this.arrow,this.sel||this.me,!!sl);if(sl)this.arrow.position.y+=2.35+Math.sin(this.G.time*6)*.08;this.rLand.visible=!!f;if(f){const x=X(...f.end),z=Z(...f.end);this.rLand.position.set(x,height(x,z)+.1,z);};
  }
  camera(raw){
    const G=this.G,A=this.dir[0],m=this.me||this.P[0],h=this.holder,dp=this.d.o.position,ds={u:toU(dp.x,dp.z),w:toW(dp.x,dp.z)},cam=G.cam;let tx,tz,back,up,lx,lz,ly=1;
    const pt=innerWidth<innerHeight?1.35:1;
    if(h&&h.t===0&&this.phase==='play'){const s=this.sel||h;tx=h.u;tz=h.w;back=6.8*pt;up=3.5*pt;lx=lerp(h.u,s.u,.35);lz=h.w+A*15;}
    else{tx=lerp(m.u,ds.u,.45);tz=lerp(m.w,ds.w,.5);if((tz-m.w)*A>0)tz=lerp(tz,m.w,.45);back=13*pt;up=7.4*pt;lx=lerp(m.u,ds.u,.5);lz=lerp(m.w,ds.w,.5)+A*7;if(!this.fl&&this.poss===1)back+=3;}
    const cu=tx*.85,cw=tz-A*back,cx=X(cu,cw),cz=Z(cu,cw),cy=height(cx,cz)+up;vA.set(cx,cy,cz);vB.set(X(lx,lz),height(X(lx,lz),Z(lx,lz))+ly,Z(lx,lz));this.cp??=vA.clone();this.cl??=vB.clone();const k=G.snapCam?1:1-Math.exp(-3.6*raw);G.snapCam=false;this.cp.lerp(vA,k);this.cl.lerp(vB,1-Math.exp(-5*raw)*(k===1?0:1));cam.position.copy(this.cp);cam.lookAt(this.cl);if(cam.fov!==(innerWidth<innerHeight?74:55)){cam.fov=innerWidth<innerHeight?74:55;cam.updateProjectionMatrix();}this.focus.set(X(tx,tz),height(X(tx,tz),Z(tx,tz)),Z(tx,tz));
  }
  finish(){const G=this.G,w=this.score[0]>this.score[1];this.phase='over';const streak=w?G.save.get('streak',0)+1:0;G.save.set('streak',streak);(w?Au.sfx.cheer:Au.sfx.whistle)();G.ui.result({title:w?'Holybourne win':'Alton win',value:`${this.score[0]} – ${this.score[1]}`,raw:true,win:w,rows:[['Throws',this.stats.passes],['Blocks',this.stats.ds],['Hucks over 30 m',this.stats.huck],['Winning streak',streak]]});}
  dots(){return[];}
}
