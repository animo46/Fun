// The delivery round: ride the village and land discs in customers' hands.
import {T,clamp,yawOf,wrap,TAU} from './util.js';
import {W,ground,height} from './world.js';
import {Person} from './actors.js';
import {Aim} from './aim.js';
import * as Au from './audio.js';
const OI=['Oi! That was my window!','Mind the brickwork!','That is a listed building!','The parish council will hear about this!'];
export class Round{
  constructor(G){this.G=G;this.aim=new Aim(G);this.cs=[];const c=['#d8483e','#3d78b4','#e0a83a','#5a8a4a','#8a5aa0'];
    for(let i=0;i<4;i++){const p=new Person({shirt:c[i],shorts:['#2b3038','#54463a'][i%2],seed:40+i*7}),r=new T.Mesh(new T.RingGeometry(1.75,2.05,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffd23e,transparent:true,opacity:.9,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6}));
      const b=new T.Mesh(new T.CylinderGeometry(.6,.6,60,20,1,true).translate(0,30,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{c:{value:new T.Color('#ffd23e')}},vertexShader:'varying float h;void main(){h=position.y/60.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 c;varying float h;void main(){gl_FragColor=vec4(c,(1.-h)*(1.-h)*.2*smoothstep(0.,.06,h));}'}));p.o.visible=r.visible=b.visible=false;G.scene.add(p.o,r,b);this.cs.push({p,r,b,on:false,i,cheer:0});}}
  start(){const G=this.G;this.time=90;this.score=0;this.combo=1;this.best=1;this.n=0;this.thrown=0;this.used=new Set();this.cd=3.2;this.over=false;G.bike.place(...G.home);G.snapCam=true;for(const c of this.cs){c.on=false;c.cheer=0;this.hide(c);}for(let i=0;i<3;i++)this.next();G.ui.hud({score:0,time:90});G.ui.toast((G.touch?'Hold Throw, let go':'Hold Space, let go')+' when the ring reaches your customer',3500);}
  hide(c){c.p.o.visible=c.r.visible=c.b.visible=false;}
  next(){
    const c=this.cs.find(c=>!c.on&&c.cheer<=0);if(!c)return;const b=this.G.bike.p,fx=-Math.sin(this.G.bike.yaw),fz=-Math.cos(this.G.bike.yaw);let best=null;
    for(let k=0;k<W.R.cust.length;k++){if(this.used.has(k))continue;const[x,z]=W.R.cust[k],dx=x-b.x,dz=z-b.z,d=Math.hypot(dx,dz);if(d<35)continue;if(this.cs.some(o=>o.on&&Math.hypot(o.x-x,o.z-z)<34))continue;const s=Math.abs(d-(90+this.cs.filter(o=>o.on).length*60))+(dx*fx+dz*fz<0?70:0)+Math.random()*45;if(!best||s<best.s)best={s,k,x,z};}
    if(!best)return;this.used.add(best.k);if(this.used.size>W.R.cust.length-20)this.used.clear();const h=W.B[W.R.cust[best.k][2]],nm=W.R.names[W.R.cust[best.k][3]];
    Object.assign(c,{on:true,x:best.x,z:best.z,y:height(best.x,best.z),name:nm==='Gaskel Close'?'Gaskell Close':nm||'Holybourne',yaw:yawOf(best.x-h.cx,best.z-h.cz)});c.p.o.position.set(c.x,c.y,c.z);c.r.position.set(c.x,c.y+.14,c.z);c.b.position.set(c.x,c.y,c.z);c.p.o.visible=c.r.visible=c.b.visible=true;
  }
  update(dt,raw){
    const G=this.G,b=G.bike;if(this.over){G.ride(dt,{...G.in,pedal:0,sprint:0});return;}if(this.cd>0){const o=Math.ceil(this.cd);this.cd-=raw;const n=Math.ceil(this.cd);if(n!==o){if(n>0){G.ui.count(n);Au.sfx.count();}else{G.ui.count('Go!');Au.sfx.go();}}G.ride(dt,{...G.in,pedal:0,sprint:0,brake:1,steer:0});return;}
    G.ride(dt);this.time-=dt;if(this.time<=10&&Math.ceil(this.time)!==this.tk){this.tk=Math.ceil(this.time);if(this.tk>0)Au.sfx.count();}
    // choose the customer to aim at: close, and roughly where you are facing
    let t=null,bs=1e9;for(const c of this.cs){if(!c.on)continue;const dx=c.x-b.p.x,dz=c.z-b.p.z,d=Math.hypot(dx,dz),a=Math.abs(wrap(yawOf(dx,dz)-b.yaw-(G.look.t<1.6?G.look.yaw:0)));const s=d*(1+a*.55);c.d=d;if(s<bs){bs=s;t=c;}}if(this.aim.on&&this.t?.on&&this.t.d<70)t=this.t;this.t=t;
    const inR=t&&t.d<60;const d=this.aim.update(raw,inR?t:null,{good:1.9});if(d){d.aimed=true;this.thrown++;d.open=true;}
    for(const c of this.cs){if(c.cheer>0){c.cheer-=dt;if(c.cheer<=0){this.hide(c);this.next();}}if(!c.p.o.visible)continue;const far=Math.hypot(c.x-b.p.x,c.z-b.p.z);const want=yawOf(b.p.x-c.x,b.p.z-c.z);c.p.o.rotation.y=far<70?want:c.yaw;c.p.move(dt,0,{wave:c.cheer>0?0:2,cheer:c.cheer>0?1:0,reach:c.reach||0});c.reach=0;
      const k=1+Math.sin(G.time*5)*.06,sel=c===t;c.r.scale.setScalar(sel&&inR?k*1.05:1);c.r.material.color.set(sel?(inR?0x7dff8a:0xffd23e):0xffffff);c.b.material.uniforms.c.value.set(sel?'#ffd23e':'#ffffff');}
    for(const d of G.discs){if(!d.live||!d.open)continue;const s=d.s;for(const c of this.cs){if(!c.on)continue;const r=Math.hypot(s.p.x-c.x,s.p.z-c.z),h=s.p.y-c.y;if(r<5&&!d.bounced)c.reach=1;if(r<1.75&&h<2.55&&!d.bounced)return this.hit(c,d,r);}
      if(d.bounced||d.rest){d.open=false;const c=this.cs.filter(c=>c.on).map(c=>[Math.hypot(s.p.x-c.x,s.p.z-c.z),c]).sort((a,b)=>a[0]-b[0])[0];if(c&&c[0]<5.5){this.score+=40;G.ui.pop('+40','On the doorstep',s.p);this.time+=2;Au.sfx.good();this.done(c[1]);}else{this.combo=1;Au.sfx.miss();G.ui.toast('Missed. Combo lost');}}
      else if(d.t>.05&&d._wall){d.open=false;}}
    for(const d of G.discs)if(d.live&&d.open&&!d.bounced){const v=d.s.v;if(d.pv&&d.pv>9&&v.length()<d.pv*.62){d.open=false;this.combo=1;Au.sfx.miss();G.ui.toast(OI[Math.random()*OI.length|0]);}d.pv=v.length();}else if(d)d.pv=0;
    G.ui.hud({score:this.score,time:this.time,combo:this.combo,target:t});
    if(this.time<=0&&!this.over)this.finish();
  }
  hit(c,d,r){
    const G=this.G,D=Math.hypot(c.x-d.from.x,c.z-d.from.z),bull=r<.75,base=100+Math.round(D)*3+(d.spd>7?50:0)+(bull?50:0),pts=base*this.combo;this.score+=pts;this.n++;
    const what=[bull?'Straight to the hands':'Caught',D>38?`${Math.round(D)} m huck`:'',d.spd>7?'on the move':''].filter(Boolean).join(', ');G.ui.pop('+'+pts,what,c.p.o.position);const add=Math.max(4,9-this.n*.22);this.time+=add;G.ui.addTime(add);this.combo=Math.min(8,this.combo+1);this.best=Math.max(this.best,this.combo);
    d.open=false;d.hide();Au.sfx.catch();(bull?Au.sfx.perfect:Au.sfx.good)();this.done(c);
  }
  done(c){c.on=false;c.cheer=1.5;c.r.visible=c.b.visible=false;}
  finish(){const G=this.G;this.over=true;this.aim.cancel();Au.sfx.whistle();G.ui.result({board:'round',title:'Round over',value:this.score,unit:'points',rows:[['Discs delivered',this.n],['Discs thrown',this.thrown],['Best combo','×'+this.best]]});}
  stop(){this.aim.cancel();for(const c of this.cs){c.on=false;c.cheer=0;this.hide(c);}}
  dots(){return this.cs.filter(c=>c.on).map(c=>[c.x,c.z,c===this.t?'#ffd23e':'#fff',c===this.t?5:4]);}
}
