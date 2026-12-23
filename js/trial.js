// Races on real roads against three rivals and your own ghost.
import {T,clamp,lerp,wrap,yawOf,damp,canvas,tex} from './util.js';
import {W,ground,height,resample} from './world.js';
import {Rider} from './actors.js';
import {accel} from './bike.js';
import * as Au from './audio.js';
const RIV=[['Bramble',.80,'#2f6db0','#f0f0ea'],['Hopkiln',.9,'#3c8a4a','#ffd23e'],['Flint',1.03,'#1d1f24','#e8483f']];
export class Trial{
  constructor(G){this.G=G;this.riv=null;this.sg=new T.InstancedMesh(new T.ShapeGeometry((()=>{const s=new T.Shape();s.moveTo(-1.1,.5);s.lineTo(0,-.6);s.lineTo(1.1,.5);s.lineTo(1.1,1.15);s.lineTo(0,.1);s.lineTo(-1.1,1.15);return s;})()).rotateX(Math.PI/2),new T.MeshBasicMaterial({color:0xffd23e,transparent:true,opacity:.85,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-8}),12);this.sg.frustumCulled=false;this.sg.visible=false;G.scene.add(this.sg);
    const banner=tex(canvas(512,96,g=>{for(let i=0;i<32;i++)for(let j=0;j<6;j++){g.fillStyle=(i+j)%2?'#fff':'#16181b';g.fillRect(i*16,j*16,16,16);}g.fillStyle='#c4161c';g.fillRect(110,8,292,80);g.fillStyle='#fff';g.font='800 62px Overpass,Arial';g.textAlign='center';g.fillText('FINISH',256,71);}),false);this.arch=new T.Group();const pm=new T.MeshLambertMaterial({color:0xc4161c});for(const x of[-5,5]){const m=new T.Mesh(new T.CylinderGeometry(.35,.4,6,12),pm);m.position.set(x,3,0);m.castShadow=true;this.arch.add(m);}const b=new T.Mesh(new T.BoxGeometry(10.6,1.9,.5),[pm,pm,pm,pm,new T.MeshBasicMaterial({map:banner}),new T.MeshBasicMaterial({map:banner})]);b.position.y=5.6;this.arch.add(b);this.arch.visible=false;G.scene.add(this.arch);}
  static info(G,id){const r=W.R.routes.find(r=>r.id===id);if(r.s)return r;r.s=resample(r.p,4);r.L=r.s[r.s.length-1][4];r.h=r.s.map(q=>ground(q[0],q[1]));for(let k=0;k<3;k++)r.h=r.h.map((v,i,a)=>(v+(a[i-1]??v)+(a[i+1]??v))/3);
    const gold=Trial.sim(r,1.08);r.medal=[gold,gold*1.13,gold*1.35];return r;}
  static gradeAt(r,i){return clamp(((r.h[Math.min(i+3,r.h.length-1)]-r.h[Math.max(0,i-3)])/((Math.min(i+3,r.h.length-1)-Math.max(0,i-3))*r.L/(r.h.length-1))),-.3,.3);}
  static sim(r,k){let v=0,d=0,t=0,i=0;while(d<r.L-1&&t<4000){while(i<r.s.length-2&&r.s[i+1][4]<d)i++;v=Trial.pace(r,i,v,k,.05);d+=v*.05;t+=.05;}return t;}
  static pace(r,i,v,k,dt){ // a rival's speed: constant power, but braking for bends
    let a=accel(v,460*k,Trial.gradeAt(r,i),.0055);if(v<9)a*=1.25;v+=a*dt;const s=r.s;let lim=22;for(let j=2;j<7;j++){const p=s[Math.min(i+j-2,s.length-1)],q=s[Math.min(i+j+1,s.length-1)];const an=Math.abs(wrap(Math.atan2(q[3],q[2])-Math.atan2(p[3],p[2])));if(an>.12)lim=Math.min(lim,Math.sqrt(6.2*k*12/an)+j*.6);}return Math.max(.5,Math.min(v,lim));}
  start(id){
    const G=this.G,r=this.r=Trial.info(G,id||'village');this.id=r.id;this.t=0;this.cd=3.2;this.i=0;this.d=0;this.done=false;this.rec=[];this.off=0;const s=r.s[0],n=r.s[2],y=yawOf(n[0]-s[0],n[1]-s[1]);G.bike.place(s[0]-s[2]*1.2,s[1]-s[3]*1.2,y);this.arch.visible=this.sg.visible=true;const e=r.s[r.s.length-1],e0=r.s[r.s.length-3];this.arch.position.set(e[0],height(e[0],e[1]),e[1]);this.arch.rotation.y=yawOf(e[0]-e0[0],e[1]-e0[1]);this.loop=Math.hypot(e[0]-s[0],e[1]-s[1])<60;this.arch.visible=!this.loop;
    if(!this.riv){this.riv=RIV.map(([name,k,c,h],i)=>{const o=new Rider({frame:c,shirt:c,helmet:h,basket:false,num:i+1});G.scene.add(o.o);return{o,k,name};});this.gh=new Rider({frame:'#ffffff',shirt:'#ffffff',shorts:'#ffffff',helmet:'#ffffff',skin:'#ffffff',basket:false});this.gh.o.traverse(m=>{if(m.isMesh){m.material=new T.MeshBasicMaterial({color:0xbfe6ff,transparent:true,opacity:.28,depthWrite:false});m.castShadow=false;}});G.scene.add(this.gh.o);}
    this.riv.forEach((v,i)=>{v.v=0;v.d=[0,1.8,3.4][i];v.i=0;v.side=[1.1,-.2,1.6][i];v.o.o.visible=true;v.fin=0;});this.ghost=G.save.get('ghost.'+this.id,null);this.gh.o.visible=!!this.ghost;G.ui.route(r);G.ui.toast(`${r.name}: ${(r.L/1609.34).toFixed(1)} miles, ${Math.round(r.up*3.281)} ft of climbing`,3400);
  }
  place(v,dt){const s=this.r.s;while(v.i<s.length-2&&s[v.i+1][4]<v.d)v.i++;const a=s[v.i],b=s[v.i+1],t=clamp((v.d-a[4])/(b[4]-a[4]||1),0,1),x=lerp(a[0],b[0],t)-a[2]*v.side,z=lerp(a[1],b[1],t)-a[3]*v.side,yaw=yawOf(b[0]-a[0],b[1]-a[1]);v.yaw=v.yaw===undefined||!v.v?yaw:wrap(v.yaw+wrap(yaw-v.yaw)*(1-Math.exp(-7*dt)));v.o.o.position.set(x,ground(x,z,height(x,z)+9),z);v.o.o.rotation.set(Math.atan(Trial.gradeAt(this.r,v.i)),v.yaw,0,'YXZ');v.o.update(dt,{speed:v.v,cad:v.v>.5?clamp(v.v/6.2,.6,1.6):0,lean:clamp(wrap(yaw-v.yaw)*2.2,-.5,.5),effort:Trial.gradeAt(this.r,v.i)>.05?1:0});}
  update(dt,raw){
    const G=this.G,b=G.bike,r=this.r;if(this.cd>0){const o=Math.ceil(this.cd);this.cd-=raw;const n=Math.ceil(this.cd);if(n!==o){if(n>0){G.ui.count(n);Au.sfx.count();}else{G.ui.count('Go!');Au.sfx.go();}}G.ride(dt,{...G.in,pedal:0,sprint:0,brake:1,steer:0});for(const v of this.riv)this.place(v,dt);this.marks();return;}
    G.ride(dt);if(!this.done)this.t+=dt;
    // progress along the route
    let bd=1e9,bi=this.i;for(let k=Math.max(0,this.i-6);k<Math.min(r.s.length,this.i+14);k++){const d=Math.hypot(r.s[k][0]-b.p.x,r.s[k][1]-b.p.z);if(d<bd){bd=d;bi=k;}}
    if(bd<22)this.i=Math.max(this.i,bi);const bk=Math.hypot(r.s[this.i][0]-b.p.x,r.s[this.i][1]-b.p.z);this.d=r.s[this.i][4];if(bk>26){this.off+=dt;if(this.off>1){G.ui.hint('Off the route. Follow the arrow back.');}if(this.off>7){const q=r.s[this.i],n=r.s[Math.min(this.i+2,r.s.length-1)];b.place(q[0],q[1],yawOf(n[0]-q[0],n[1]-q[1]));G.snapCam=true;this.off=0;}}else{this.off=0;G.ui.hint('');}
    if(this.rec.length<=this.t*2)this.rec.push([+b.p.x.toFixed(1),+b.p.z.toFixed(1),+b.yaw.toFixed(2)]);
    for(const v of this.riv){if(v.d<r.L-.5){v.v=Trial.pace(r,v.i,v.v,v.k*(1+clamp((this.d-v.d)/900,-.07,.1)),dt);v.d+=v.v*dt;v.fin=this.t;}else{v.v=damp(v.v,0,1.5,dt);}const dx=v.o.o.position.x-b.p.x,dz=v.o.o.position.z-b.p.z;if(Math.hypot(dx,dz)<1)v.side+=(v.side>0?1:-1)*dt*1.5;v.side=clamp(v.side,-2.2,2.2);this.place(v,dt);}
    if(this.ghost){const k=this.t*2,i=Math.min(k|0,this.ghost.g.length-2),A=this.ghost.g[i],B=this.ghost.g[i+1],f=clamp(k-i,0,1);if(A&&B){const x=lerp(A[0],B[0],f),z=lerp(A[1],B[1],f);this.gh.o.position.set(x,ground(x,z,height(x,z)+9),z);this.gh.o.rotation.y=A[2]+wrap(B[2]-A[2])*f;this.gh.update(dt,{speed:9,cad:1.3});}}
    const pos=1+this.riv.filter(v=>v.d>this.d).length;this.pos=pos;this.arch.visible=this.d>Math.min(120,r.L*.3)||!this.loop;this.marks();G.ui.hud({clock:this.t,pos,of:4,prog:this.d/r.L,left:r.L-this.d,riv:this.riv.map(v=>v.d/r.L)});
    if(this.i>=r.s.length-3&&!this.done)this.finish();
  }
  marks(){const m=new T.Matrix4(),q=new T.Quaternion(),Y=new T.Vector3(0,1,0),s=this.r.s;for(let k=0;k<12;k++){const j=Math.min(s.length-2,(Math.floor(this.i/5)+1+k)*5),a=s[j],b=s[j+1];m.compose(new T.Vector3(a[0],ground(a[0],a[1],height(a[0],a[1])+9)+.2,a[1]),q.setFromAxisAngle(Y,yawOf(b[0]-a[0],b[1]-a[1])),new T.Vector3(1,1,1));this.sg.setMatrixAt(k,m);}this.sg.instanceMatrix.needsUpdate=true;}
  finish(){const G=this.G;this.done=true;const t=+this.t.toFixed(2),md=this.r.medal,m=t<=md[0]?'Gold':t<=md[1]?'Silver':t<=md[2]?'Bronze':null;const old=G.save.get('best.'+this.id,null);if(old===null||t<old)G.save.set('ghost.'+this.id,{t,g:this.rec});Au.sfx.cheer();if(m)Au.sfx.perfect();
    G.ui.result({board:this.id,title:this.r.name,value:t,time:true,medal:m,rows:[['Position',['1st','2nd','3rd','4th'][this.pos-1]],['Gold time',G.ui.clock(md[0])],['Average speed',(this.r.L/t*2.23694).toFixed(1)+' mph']]});}
  stop(){this.arch.visible=this.sg.visible=false;if(this.riv){for(const v of this.riv)v.o.o.visible=false;this.gh.o.visible=false;}this.G.ui.route(null);this.G.ui.hint('');}
  dots(){return(this.riv||[]).filter(v=>v.o.o.visible).map((v,i)=>[v.o.o.position.x,v.o.o.position.z,RIV[i][2],4]);}
  line(){return this.r?.p;}
}
