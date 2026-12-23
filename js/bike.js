// Cycling physics: power, gradient, drag and rolling resistance, plus steering and collisions.
import {T,clamp,lerp,damp,wrap,fwd} from './util.js';
import {height,ground,normal,roadAt,hitBuilding,hitTree,HX,HZ,W} from './world.js';
export const MASS=84,CDA=.44;
// Speed change for a given power on a given slope; shared with the rivals and the medal times.
export function accel(v,power,grade,crr,head=0){const drive=Math.min(power/Math.max(v,1.6),230),va=v+head;return(drive-MASS*9.81*(grade+crr*Math.sign(v||1))-.5*1.2*CDA*va*Math.abs(va))/MASS;}
export class Bike{
  constructor(){this.p=new T.Vector3();this.yaw=0;this.v=0;this.vy=0;this.steer=0;this.tank=1;this.lean=0;this.grade=0;this.power=0;this.cad=0;this.air=0;this.dist=0;this.road=null;this.pitch=0;this.events=[];}
  place(x,z,yaw){this.p.set(x,ground(x,z),z);this.yaw=yaw;this.v=0;this.vy=0;this.steer=0;this.lean=0;this.tank=1;}
  update(dt,inp,wind){
    const n=Math.max(1,Math.ceil(dt/.017));for(let i=0;i<n;i++)this.step(dt/n,inp,wind);
  }
  step(dt,inp,wind){
    const p=this.p,[fx,fz]=fwd(this.yaw);
    const r=this.road=roadAt(p.x,p.z);const c=r&&W.R.cls[r.e.c],on=r&&r.k<1.4;this.on=on;this.dirt=on&&['track','path','bridleway','footway'].includes(c);
    const crr=on?(this.dirt?.013:.0055):.034;
    const a=ground(p.x+fx*1.2,p.z+fz*1.2,p.y+1),b=ground(p.x-fx*1.2,p.z-fz*1.2,p.y+1);const g=clamp((a-b)/2.4,-.35,.35);this.grade=damp(this.grade,g,6,dt);
    const boost=inp.sprint&&this.tank>0&&inp.pedal>0;this.tank=clamp(this.tank+(boost?-dt/7:dt/(this.v>2&&!inp.pedal?11:20)),0,1);if(this.tank<=0)this.flat=1;if(this.flat>0){this.flat-=dt/1.5;if(boost)this.tank=0;}
    const pw=inp.pedal*(boost?1000:460);this.power=damp(this.power,pw,8,dt);
    const head=-(wind.x*fx+wind.z*fz)*.6;
    let acc=accel(this.v,this.air>.12?0:this.power,this.grade,crr,head);if(this.v<9&&inp.pedal)acc*=1.25;
    this.v+=acc*dt;if(inp.brake){if(this.v>.3)this.v=Math.max(0,this.v-8.5*dt);else this.v=Math.max(-1.6,this.v-3*dt);}else if(this.v<0&&inp.pedal)this.v+=4*dt;if(!inp.pedal&&!inp.brake&&Math.abs(this.v)<.6&&Math.abs(this.grade)<.03)this.v*=Math.exp(-3*dt);
    if(!inp.brake&&this.v<0)this.v=Math.min(0,this.v+2.5*dt);this.v=Math.min(this.v,23);
    this.steer=damp(this.steer,inp.steer,Math.abs(inp.steer)>Math.abs(this.steer)?6.5:9,dt);
    const av=Math.abs(this.v),rate=this.steer*Math.min(av*.62,6.6/Math.max(av,1),1.9);this.yaw=wrap(this.yaw-rate*dt*Math.sign(this.v||1));this.lean=damp(this.lean,-Math.atan2(this.v*rate,9.81)*.95,9,dt);
    const [ux,uz]=fwd(this.yaw);p.x+=ux*this.v*dt;p.z+=uz*this.v*dt;this.dist+=av*dt;
    for(const [hit,k]of[[hitBuilding(p.x,p.z,.45,p.y+.5),1],[hitTree(p.x,p.z,.3),1]])if(hit){p.x+=hit.x;p.z+=hit.z;const d=(ux*hit.nx+uz*hit.nz)*this.v;if(d<-.2){if(d<-3.5)this.events.push('bump');this.v*=1-clamp(-d/Math.max(av,.1),0,1)*.82;}}
    p.x=clamp(p.x,-HX+25,HX-25);p.z=clamp(p.z,-HZ+25,HZ-25);
    const gy=ground(p.x,p.z,p.y+.6);if(p.y>gy+.03){this.vy-=9.81*dt;p.y+=this.vy*dt;this.air+=dt;if(p.y<=gy){if(this.air>.35)this.events.push('land');p.y=gy;this.vy=0;this.air=0;}}else{const up=(gy-p.y)/dt;this.vy=clamp(up,-6,6);p.y=gy;this.air=0;if(this.v*this.grade>0)this.vy=Math.min(this.vy,this.v*.3);}
    this.pitch=damp(this.pitch,Math.atan(this.grade),10,dt);const cd=inp.pedal?clamp(this.v/6.2,.55,1.65)*(boost?1.12:1):0;this.cad=damp(this.cad,cd,7,dt);this.boost=boost;
  }
  apply(rider){rider.o.position.copy(this.p);rider.o.rotation.set(this.pitch,this.yaw,0,'YXZ');}
}
