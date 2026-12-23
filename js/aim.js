// Charge-and-release throwing from the bike. The landing ring runs out along the aim line; let go when it is on the target.
import {T,clamp,lerp,fwd,wrap,TAU} from './util.js';
import {ground,hitBuilding} from './world.js';
import {solve,simulate,launch} from './disc.js';
import * as Au from './audio.js';
const p0=new T.Vector3(),tg=new T.Vector3(),mv=new T.Vector3(),path=[];
export class Aim{
  constructor(G,{near=6,far=58,rate=1.35}={}){this.G=G;this.near=near;this.far=far;this.rate=rate;this.on=false;this.c=0;this.curve=0;}
  // target {x,z,y} or null for straight ahead; returns the thrown disc on release
  update(raw,target,{good=2}={}){
    const G=this.G,i=G.in,b=G.bike,R=G.rider;
    if(i.throwDown&&!this.on){this.on=true;this.t=0;this.curve=0;}
    if(!this.on){G.pv.hide();R.armed=false;G.slow=lerp(G.slow,1,1-Math.exp(-9*raw));return null;}
    G.slow=lerp(G.slow,.5,1-Math.exp(-9*raw));R.armed=true;this.t+=raw;this.curve=clamp(this.curve+(i.curve?i.curve*raw*1.9:0),-1,1);
    const s=this.t*this.rate/1.6,tri=s%2<1?s%2:2-s%2,D=lerp(this.near,this.far,tri*tri*.45+tri*.55);
    p0.set(b.p.x,b.p.y+1.42,b.p.z);const[fx,fz]=fwd(b.yaw+(G.look.t<1.6?G.look.yaw:0));let dx=fx,dz=fz;if(target){dx=target.x-b.p.x;dz=target.z-b.p.z;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;}
    p0.x+=dx*.45;p0.z+=dz*.45;tg.set(b.p.x+dx*D,0,b.p.z+dz*D);tg.y=ground(tg.x,tg.z,b.p.y+3)+.9;mv.set(fx*b.v,0,fz*b.v);
    const sol=solve(p0,tg,{loft:.13+D*.0022,curve:this.curve,spin:this.curve>0?-1:1,add:mv,wind:G.sky.wind,tries:8});path.length=0;path.push(p0.x,p0.y,p0.z);
    simulate({p:sol.s.p.clone(),v:sol.s.v.clone(),n:sol.s.n.clone(),w:sol.s.w},G.sky.wind,{ty:tg.y,path});
    let blocked=false;for(let k=0;k<path.length;k+=6)if(hitBuilding(path[k],path[k+2],.1,path[k+1])){blocked=true;break;}
    const n=path.length-3,ok=target&&!blocked&&Math.hypot(path[n]-target.x,path[n+2]-target.z)<good;G.pv.show(path,ok,ok?1.7:1.3);if(blocked)G.pv.r.material.color.set(0xff5a4a),G.pv.l.material.color.set(0xff8a7a);
    if(i.throwUp){this.on=false;R.armed=false;R.throwT=.2;G.pv.hide();Au.sfx.throw();const d=G.throwDisc(sol.s,'#fdfdfb','#e8483f');d.from=b.p.clone();d.spd=b.v;return d;}
    return null;
  }
  cancel(){this.on=false;this.G.pv.hide();this.G.rider.armed=false;}
}
