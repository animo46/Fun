// Free ride: explore, find the golden discs, throw for the dog.
import {T,clamp,damp,wrap,yawOf,fwd,lerp} from './util.js';
import {W,ground,height,roadAt,hitBuilding} from './world.js';
import {Aim} from './aim.js';
import {Dog} from './actors.js';
import {discGeo} from './disc.js';
import * as Au from './audio.js';
const P=(lon,lat)=>[(lon+.9575)*69819,-(lat-51.155)*111250];
export const MARKS=[
  ['The White Hart',...P(-.9485,51.1631),'The village pub. The painter Sir Alfred Munnings once lived here, and one of the church bells is dedicated to him.'],
  ['Holy Rood church',...P(-.9538,51.1658),'The nave and the lower part of the tower date from the 12th century. Eight new bells arrived in 2009, tuned to B, and those are the notes you can hear.'],
  ['Church Pond',...P(-.9536,51.1654),'Fed by a spring by the church. The village name comes from the Old English for sacred stream.'],
  ['Treloar School',...P(-.9567,51.163),'The biggest set of buildings in the village.'],
  ['Holybourne Theatre',...P(-.9544,51.1615),'The company began in a Nissen hut at a former prisoner of war camp.'],
  ['Cricket ground',943,-1240,'Close to the Roman settlement, with finds turning up in the fields and on the pitch. Today it is lined for ultimate.'],
  ['Neatham Mill',...P(-.9526,51.1589),'On the River Wey, just below the village.'],
  ['Oil terminal',...P(-.9362,51.1672),'Approved in 1984 to send oil from the Humbly Grove field away by rail.'],
  ['Anstey Park',...P(-.9637,51.1604),'Big flat pitches between Holybourne and Alton. Tempting, with a disc in your basket.'],
  ['Alton station',...P(-.9671,51.1519),'End of the line from London and the start of the Watercress Line. Wait a while for the steam train.'],
  ['Curtis Museum',...P(-.9735,51.1499),'At the top of the High Street.'],
  ["King's Pond",...P(-.9684,51.1494),'The River Wey opens out here on its way through Alton.'],
  ['Flood Meadows',...P(-.9825,51.1505),'Green space along the young River Wey.'],
  ['Windmill Hill',...P(-.969,51.1421),'A good view back over the whole town.'],
  ['Brockham Hill',-812,-2420,'Over 200 m up, about 100 m above the church. Point the bike downhill and hold on.'],
  ["King John's Hill",...P(-.9211,51.1336),'The far corner of the map, and a properly steep little climb.']
];
export class Free{
  constructor(G){this.G=G;this.aim=new Aim(G,{far:75});this.dog=new Dog();this.dog.o.visible=false;G.scene.add(this.dog.o);const gm=new T.MeshPhongMaterial({color:0xffc62e,emissive:0x8a5a00,shininess:90,specular:0xffffff,side:T.DoubleSide});
    const taken=new Set();this.g=MARKS.map(([n,x,z,t],i)=>{// put each one on open ground beside a road where possible
      let bx=x,bz=z,b=1e9;for(let a=0;a<16;a++)for(const r of[0,14,26,40,60]){const u=x+Math.cos(a*.393)*r,v=z+Math.sin(a*.393)*r,q=roadAt(u,v);const s=r+(q?Math.max(0,q.k)*2:60);if(s<b&&!this.solid(u,v)){b=s;bx=u;bz=v;}}
      const m=new T.Mesh(discGeo(),gm);m.scale.setScalar(5);m.visible=false;G.scene.add(m);const r=new T.Mesh(new T.CylinderGeometry(.5,.5,45,14,1,true).translate(0,22,0),new T.MeshBasicMaterial({color:0xffc62e,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));r.visible=false;G.scene.add(r);return{n,x:bx,z:bz,t,m,r,i};});}
  solid(x,z){return !!hitBuilding(x,z,2.5);}
  start(o){const G=this.G;this.found=new Set(G.save.get('found',[]));const s=o?.at;if(s)G.bike.place(s[0],s[1],0);else G.bike.place(...G.home);this.dog.o.visible=true;this.dp=G.bike.p.clone();this.dp.x+=2;this.dv=0;this.dyaw=0;this.fetch=null;for(const g of this.g){const f=this.found.has(g.i);g.m.visible=g.r.visible=!f;}G.ui.toast('Find the golden discs, or throw one for the dog',3600);G.ui.found(this.found.size,this.g.length);}
  update(dt,raw){
    const G=this.G,b=G.bike;G.ride(dt);const d=this.aim.update(raw,null);if(d){this.fetch=d;Au.sfx.woof();}
    let near=null,nd=1e9;for(const g of this.g){if(this.found.has(g.i))continue;const y=height(g.x,g.z);g.m.position.set(g.x,y+1.5+Math.sin(G.time*2)*.15,g.z);g.m.rotation.set(.5,G.time*2.2,0);g.r.position.set(g.x,y,g.z);const q=Math.hypot(g.x-b.p.x,g.z-b.p.z);if(q<nd){nd=q;near=g;}
      let got=q<3.2;for(const k of G.discs)if(k.live&&Math.hypot(k.s.p.x-g.x,k.s.p.z-g.z)<2.2&&k.s.p.y<y+4)got=true;
      if(got){this.found.add(g.i);g.m.visible=g.r.visible=false;G.save.set('found',[...this.found]);Au.sfx.perfect();G.ui.found(this.found.size,this.g.length);G.ui.card(g.n,g.t);if(this.found.size===this.g.length){Au.sfx.cheer();G.ui.toast('Every golden disc found. The village is yours.',6000);}}}
    G.ui.hud({target:near&&{x:near.x,z:near.z,name:near.n,d:nd}});
    // the dog runs with you, and fetches
    const D=this.dp;let tx,tz,mx=b.v+4;const f=this.fetch;if(f&&!f.live&&!this.carry)this.fetch=null;if(this.carry){tx=b.p.x;tz=b.p.z;mx=15;}else if(f){tx=f.s.p.x;tz=f.s.p.z;mx=16;}else{const[fx,fz]=fwd(b.yaw);tx=b.p.x-fz*1.9+fx*1.2;tz=b.p.z+fx*1.9+fz*1.2;}
    const dx=tx-D.x,dz=tz-D.z,l=Math.hypot(dx,dz);this.dv=damp(this.dv,clamp(l*2.4-(f||this.carry?0:1),0,Math.max(mx,l>30?22:5)),5,dt);if(l>.1){D.x+=dx/l*this.dv*dt;D.z+=dz/l*this.dv*dt;if(this.dv>.4)this.dyaw=wrap(this.dyaw+wrap(yawOf(dx,dz)-this.dyaw)*(1-Math.exp(-9*dt)));}if(l>140&&!f){D.x=b.p.x+3;D.z=b.p.z+3;}
    D.y=ground(D.x,D.z,D.y+1);this.dog.o.position.copy(D);this.dog.o.rotation.y=this.dyaw;this.dog.update(dt,this.dv);
    if(f&&!this.carry&&l<1&&f.s.p.y<D.y+1.6){this.carry=f;f.hold();f.busy=true;if(!f.bounced){G.ui.pop('Good dog!','Caught it in the air',D);Au.sfx.good();}Au.sfx.catch();}
    if(this.carry){const c=this.carry,[fx,fz]=fwd(this.dyaw);c.o.position.set(D.x+fx*.62,D.y+.64,D.z+fz*.62);c.o.rotation.set(0,this.dyaw,0);if(l<2.6){c.busy=false;c.hide();this.carry=this.fetch=null;Au.sfx.woof();}}
  }
  stop(){this.aim.cancel();this.dog.o.visible=false;this.carry=this.fetch=null;for(const g of this.g)g.m.visible=g.r.visible=false;this.G.ui.found(null);}
  dots(){return this.g.filter(g=>!this.found.has(g.i)).map(g=>[g.x,g.z,'#ffc62e',4]);}
}
