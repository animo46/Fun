// Things that move without you: traffic, trains, the Chinook from Odiham, Lasham's gliders, sheep, villagers and the church bells.
import {T,U,clamp,lerp,damp,wrap,rng,col,Geo,mat4,TAU,yawOf,patch,hash} from './util.js';
import {height,ground,resample,carGeo,W,HX,HZ,grassAt} from './world.js';
import {sheepGeo,Person} from './actors.js';
import * as Au from './audio.js';
const vm=new T.MeshLambertMaterial({vertexColors:true});
class Path{constructor(p){this.s=resample(p,6);this.L=this.s[this.s.length-1][4];}
  at(d,o={}){const s=this.s;d=clamp(d,0,this.L-.01);let i=Math.min(s.length-2,o.i&&s[o.i][4]<=d?o.i:0);while(i<s.length-2&&s[i+1][4]<d)i++;o.i=i;const a=s[i],b=s[i+1],t=(d-a[4])/(b[4]-a[4]||1);o.x=lerp(a[0],b[0],t);o.z=lerp(a[1],b[1],t);o.yaw=yawOf(b[0]-a[0],b[1]-a[1]);o.sx=a[2];o.sz=a[3];return o;}}
export class Ambient{
  constructor(G){this.G=G;const s=G.scene;this.r=rng(77);this.t=0;this.traffic(s);this.trains(s);this.air(s);this.flock(s);this.people(s);this.balls=[];}
  traffic(s){
    const R=W.R;this.cars=[];const main=R.edges.map((e,i)=>i).filter(i=>['tertiary','secondary','primary','trunk'].includes(R.cls[R.edges[i].c])&&R.edges[i].s);this.main=main;
    const n=this.G.quality==='low'?14:26;for(let k=0;k<n;k++){const m=new T.Mesh(W.carGeos[k%W.carGeos.length],W.carMat);m.castShadow=true;s.add(m);const c={m,v:0,o:{}};this.spawn(c);this.cars.push(c);}
  }
  spawn(c){const R=W.R,f=this.G.focus||{x:600,z:-900};let i,t=0;do{i=this.main[this.r()*this.main.length|0];const e=R.edges[i],d=Math.hypot(e.s[0][0]-f.x,e.s[0][1]-f.z);if(d>160&&d<900)break;}while(++t<60);c.e=i;c.rev=this.r()<.5;c.d=0;c.v=8;}
  next(c){const R=W.R,e=R.edges[c.e],n=c.rev?e.a:e.b,o=(R.adj[n]||[]).filter(i=>i!==c.e&&this.isMain(i));if(!o.length)return this.spawn(c);const same=o.filter(i=>R.edges[i].n===e.n);const i=(same.length&&this.r()<.8?same:o)[this.r()*(same.length&&0||1)|0]??o[0];c.e=i;c.rev=R.edges[i].b===n;c.d=0;}
  isMain(i){this.ms??=new Set(this.main);return this.ms.has(i);}
  drive(dt){
    const R=W.R,f=this.G.focus,bp=this.G.bike.p;
    for(const c of this.cars){const e=R.edges[c.e],s=e.s,L=e.len;c.d+=c.v*dt;if(c.d>=L){c.d-=L;this.next(c);continue;}
      const d=c.rev?L-c.d:c.d;c.path??=new Map();let i=0;while(i<s.length-2&&s[i+1][4]<d)i++;const a=s[i],b=s[i+1],t=(d-a[4])/(b[4]-a[4]||1),g=c.rev?1:-1,off=R.wid[e.c]*.25*g; // left-hand side
      const x=lerp(a[0],b[0],t)+a[2]*off,z=lerp(a[1],b[1],t)+a[3]*off,yaw=yawOf((b[0]-a[0])*-g,(b[1]-a[1])*-g);
      c.x=damp(c.x??x,x,10,dt);c.z=damp(c.z??z,z,10,dt);if(Math.hypot(c.x-x,c.z-z)>12){c.x=x;c.z=z;}c.yaw=wrap((c.yaw??yaw)+wrap(yaw-(c.yaw??yaw))*(1-Math.exp(-6*dt)));
      const fx=-Math.sin(c.yaw),fz=-Math.cos(c.yaw);let want=R.cls[e.c]==='trunk'?25:11.5;
      if(this.G.mode){const dx=bp.x-c.x,dz=bp.z-c.z,al=dx*fx+dz*fz,la=Math.abs(dx*fz-dz*fx);if(al>-2&&al<22&&la<2.6){want=Math.max(0,Math.min(want,(al-6.5)*.9));if(al<7&&!c.tooted&&c.v>2){c.tooted=1;Au.sfx.bump&&0;}}else c.tooted=0;
        if(Math.abs(al)<2.6&&la<1.35&&this.G.mode){const b=this.G.bike;if(!c.hit){c.hit=1;b.v*=.35;this.G.shake=.6;Au.sfx.bump();this.G.ui.toast('Mind the traffic!');}b.p.x+=fz*(dx*fz-dz*fx>0?1:-1)*3*dt;b.p.z-=fx*(dx*fz-dz*fx>0?1:-1)*3*dt;}else if(Math.abs(al)>4)c.hit=0;}
      for(const o of this.cars)if(o!==c&&o.x!==undefined){const dx=o.x-c.x,dz=o.z-c.z,al=dx*fx+dz*fz;if(al>1&&al<13&&Math.abs(dx*fz-dz*fx)<1.6)want=Math.min(want,Math.max(0,o.v*.9,(al-7)*.7));}
      c.v=damp(c.v,want,want<c.v?3.5:.8,dt);const y=ground(c.x,c.z,height(c.x,c.z)+9),y2=ground(c.x+fx*2,c.z+fz*2,y+2);c.m.position.set(c.x,y+.06,c.z);c.m.rotation.set(Math.atan2(y2-y,2),c.yaw,0,'YXZ');
      const far=Math.hypot(c.x-f.x,c.z-f.z);if(far>1000)this.spawn(c),c.x=undefined;}
  }
  trains(s){
    const mk=(p,cars,sp)=>{const P=new Path(p),t={P,cars:cars.map(([g,l])=>{const m=new T.Mesh(g,vm);m.castShadow=true;s.add(m);return{m,l};}),sp,d:0,dir:1,wait:0};return t;};
    const G1=col('#1e5a34'),BK=col('#1d1f21'),CR=col('#e9dcc0'),RD=col('#8c1f23');
    const loco=()=>{const g=new Geo(),cy=(r,l,x,y,z,c,rx=Math.PI/2)=>g.add(new T.CylinderGeometry(r,r,l,14),mat4(x,y,z,1,1,1,rx),c);cy(.78,5.6,0,2.2,-1.2,G1);cy(.8,1.1,0,2.2,-4.3,BK);cy(.24,.9,0,3.3,-4.3,BK,0);cy(.32,.5,0,3.1,-1.6,col('#c9a13b'),0);g.box(0,2.5,2.6,2.6,2.6,2.2,G1);g.box(0,3.9,2.6,2.8,.2,2.6,BK);g.box(0,1.15,-1,2.4,.3,8,BK);g.box(0,1.05,-5.1,2.5,.45,.2,col('#c4161c'));for(const x of[-.85,.85])for(const z of[-2.6,-.9,.8])g.add(new T.CylinderGeometry(.75,.75,.16,16).rotateZ(Math.PI/2),mat4(x,.78,z),BK);g.box(0,1.7,6.4,2.5,1.9,4.4,G1);g.box(0,2.7,6.4,2,.3,3.6,BK);return g.build();};
    const coach=(c1,c2,l=17)=>{const g=new Geo();g.box(0,1.6,0,2.7,1.2,l,c1);g.box(0,2.6,0,2.7,.9,l,c2);g.box(0,3.2,0,2.6,.3,l,c2);g.box(0,.75,0,2.3,.5,l*.9,BK);for(let i=0;i<8;i++)for(const x of[-1.36,1.36])g.box(x,2.55,(i-3.5)*l/8.4,.03,.65,1.4,col('#2c3a44'));return g.build();};
    this.st=mk(W.R.steam,[[loco(),13],[coach(G1,CR),18],[coach(G1,CR),18],[coach(G1,CR),18]],11);this.st.d=this.st.P.L*.7;
    const S1=col('#c9ced2'),BL=col('#1f3f77');this.el=mk(W.R.elec,[[coach(BL,S1,20),21],[coach(BL,S1,20),21],[coach(BL,S1,20),21],[coach(BL,S1,20),21]],24);this.el.d=this.el.P.L*.3;
    this.puffs=[];const pm=()=>new T.MeshLambertMaterial({color:0xf4f4f2,transparent:true,opacity:.8,depthWrite:false});for(let i=0;i<22;i++){const m=new T.Mesh(new T.IcosahedronGeometry(1,1),pm());m.visible=false;s.add(m);this.puffs.push({m,a:9});}this.pi=0;this.pt=0;
  }
  runTrain(t,dt){
    const tot=t.cars.reduce((a,c)=>a+c.l,0);if(t.wait>0)t.wait-=dt;else{const rem=t.dir>0?t.P.L-t.d:t.d-tot,v=Math.min(t.sp,1.2+rem*.12);t.v=v;t.d+=t.dir*v*dt;if(rem<1.5){t.wait=14;t.dir*=-1;t.v=0;}}
    let d=t.d;const o={};for(const c of t.cars){t.P.at(d-c.l/2,o);const y=height(o.x,o.z);c.m.visible=Math.abs(o.x)<HX-12&&Math.abs(o.z)<HZ-12;c.m.position.set(o.x,y+.25,o.z);const y2=height(o.x-Math.sin(o.yaw)*5,o.z-Math.cos(o.yaw)*5);c.m.rotation.set(Math.atan2(y2-y,5),o.yaw,0,'YXZ');d-=c.l;}
  }
  air(s){
    const O=col('#4c5644'),D=col('#2b2f2c'),g=new Geo();g.add(new T.CapsuleGeometry(1.5,11,4,12).rotateX(Math.PI/2),mat4(0,0,0,1,.95,1),O);g.box(0,2.2,5.6,1.4,3.6,2.6,O);g.box(0,1.7,-5.4,1.3,1.4,2.2,O);g.box(0,-.1,-7,2,1,1,D);for(const x of[-1.75,1.75]){g.box(x,-.7,0,.9,1,8.4,O);g.add(new T.CapsuleGeometry(.5,1.4,3,8).rotateX(Math.PI/2),mat4(x*.75,2.6,5.4),D);}
    this.ch=new T.Group();this.ch.add(new T.Mesh(g.build(),vm));this.rot=[[-5.6,2.7],[5.6,4.3]].map(([z,y])=>{const r=new Geo();for(let i=0;i<3;i++)r.box(Math.sin(i*TAU/3)*4.4,0,Math.cos(i*TAU/3)*4.4,.55,.07,8.8,D,i*TAU/3);const m=new T.Mesh(r.build(),vm);m.position.set(0,y,z);this.ch.add(m);const dk=new T.Mesh(new T.CircleGeometry(8.9,36).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x222622,transparent:true,opacity:.12,side:T.DoubleSide,depthWrite:false}));dk.position.set(0,y,z);this.ch.add(dk);return m;});this.ch.visible=false;s.add(this.ch);this.chT=-22;
    const w=col('#fbfbf8'),h=new Geo();h.add(new T.CapsuleGeometry(.42,5.4,3,8).rotateX(Math.PI/2),mat4(0,0,.6),w);h.box(0,.18,-.6,16,.08,.85,w);h.box(0,1.1,3.7,.08,1.3,.7,w);h.box(0,1.7,3.8,2.6,.06,.5,w);h.box(0,.3,-1.7,.5,.4,1.2,col('#31495a'));this.gl=[0,1,2].map(i=>{const m=new T.Mesh(h.build(),vm);m.scale.setScalar(1.35);s.add(m);return{m,c:[[-900,-1500],[700,-1900],[1500,-300]][i],R:[260,330,220][i],y:[330,400,290][i],a:i*2,s:[1,-1,1][i]};});
    const bg=new T.BufferGeometry();bg.setAttribute('position',new T.Float32BufferAttribute([0,0,-.1,-.62,.1,.06,0,0,.14,0,0,-.1,0,0,.14,.62,.1,.06],3));bg.computeVertexNormals();this.birds=Array.from({length:14},(_,i)=>{const m=new T.Mesh(bg,new T.MeshBasicMaterial({color:0x1d2024,side:T.DoubleSide}));s.add(m);return{m,p:this.r()*TAU,r:18+this.r()*25,h:16+this.r()*20,k:.25+this.r()*.2};});
  }
  flock(s){
    const f=W.L.land.filter(l=>l[0]===2&&l[1].length>=6).map(l=>{let x=0,z=0;for(let i=0;i<l[1].length;i+=2){x+=l[1][i];z+=l[1][i+1];}const n=l[1].length/2;return[x/n,z/n];}).filter(c=>grassAt(...c)>200&&Math.abs(c[0])<2300&&Math.abs(c[1])<2200);
    f.sort((a,b)=>Math.hypot(a[0]-600,a[1]+900)-Math.hypot(b[0]-600,b[1]+900));const pts=[];f.slice(0,26).forEach((c,i)=>{if(i%5===4)return;for(let k=0;k<11;k++){const a=this.r()*TAU,d=this.r()**.6*30,x=c[0]+Math.cos(a)*d,z=c[1]+Math.sin(a)*d;if(grassAt(x,z)>200)pts.push([x,z,this.r()*TAU,.85+this.r()*.35]);}});
    const im=new T.InstancedMesh(sheepGeo(),vm,pts.length),m=new T.Matrix4(),q=new T.Quaternion(),Y=new T.Vector3(0,1,0);pts.forEach((p,i)=>im.setMatrixAt(i,m.compose(new T.Vector3(p[0],height(p[0],p[1])-.03,p[1]),q.setFromAxisAngle(Y,p[2]),new T.Vector3(p[3],p[3],p[3]))));im.castShadow=true;im.computeBoundingSphere();s.add(im);this.sheep=pts;this.baa=4;
  }
  people(s){ // villagers out walking near you
    const cs=['#8a2f3c','#2f5a7a','#d8a63c','#48684a','#5a4a72','#c4623a','#e2ddcf'];this.vil=Array.from({length:7},(_,i)=>{const p=new Person({shirt:cs[i],shorts:['#2b3038','#5a4a3c','#3b4a5c'][i%3],seed:900+i});p.o.visible=false;s.add(p.o);return{p,live:false};});
    this.foot=W.R.edges.filter(e=>e.s&&e.len>35&&['residential','tertiary','footway'].includes(W.R.cls[e.c]));
  }
  mood(k){this.k=k;const x=k==='snow';for(const v of this.vil)v.p.o.children.length;this.xmas=x;if(x&&!this.fairy)this.lights();if(this.fairy)this.fairy.visible=x;}
  lights(){ // fairy lights along the eaves in the village
    const p=[],c=[],C=['#ff4a3d','#ffd24a','#4fd06a','#4aa8ff','#ffffff'].map(col),r=rng(12);for(const b of W.B){if(b.k!==1&&b.k!==2||b.cx<-500||b.cx>1300||b.cz>-300||b.cz<-1500||r()<.45)continue;const q=b.p,n=q.length/2;for(let i=0;i<n;i++){const j=(i+1)%n,L=Math.hypot(q[2*j]-q[2*i],q[2*j+1]-q[2*i+1]);for(let d=0;d<L;d+=.75){const t=d/L,h=C[(d/.75|0)%5];const x=lerp(q[2*i],q[2*j],t),z=lerp(q[2*i+1],q[2*j+1],t),k=Math.hypot(x-b.cx,z-b.cz)||1;p.push(x+(x-b.cx)/k*.45,b.y+b.h-.32-Math.sin((d%3)/3*Math.PI)*.12,z+(z-b.cz)/k*.45);c.push(...h);}}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));this.fairy=new T.Points(g,new T.PointsMaterial({size:.24,vertexColors:true}));this.G.scene.add(this.fairy);
  }
  update(dt,f){
    if(!dt||!f)return;this.t+=dt;const cam=this.G.cam.position;this.drive(dt);this.runTrain(this.st,dt);this.runTrain(this.el,dt);
    const lo=this.st.cars[0].m,near=lo.position.distanceTo(cam);this.pt-=dt;if(this.pt<0&&near<900&&this.st.v>1){this.pt=.13;const u=this.puffs[this.pi++%this.puffs.length];u.a=0;u.m.visible=true;u.m.position.set(0,3.9,-4.3).applyEuler(lo.rotation).add(lo.position);}
    for(const u of this.puffs)if(u.m.visible){u.a+=dt;u.m.position.y+=dt*(3.2-u.a*.5);u.m.position.x+=this.G.sky.wind.x*dt*.7;u.m.position.z+=this.G.sky.wind.z*dt*.7;u.m.scale.setScalar(.4+u.a*1.1);u.m.material.opacity=.75*(1-u.a/2.7);if(u.a>2.7)u.m.visible=false;}
    if(Au.A.on){Au.level('steam',clamp(1-near/320,0,1)**2*.5);Au.level('train',clamp(1-this.el.cars[1].m.position.distanceTo(cam)/260,0,1)**2*.5);if(near<220&&this.st.v>1&&!this.tooted){this.tooted=1;Au.sfx.toot();}if(near>400)this.tooted=0;}
    // the Chinook comes over every couple of minutes
    this.chT+=dt;const T0=34;if(this.chT>0){if(!this.ch.visible){this.ch.visible=true;const a=this.r()*TAU;this.cd=[Math.sin(a),Math.cos(a)];this.cc=[f.x+(this.r()-.5)*120,f.z+(this.r()-.5)*120];}const s=(this.chT-T0/2)*58,x=this.cc[0]+this.cd[0]*s,z=this.cc[1]+this.cd[1]*s,y=Math.max(height(x,z)+75,height(x+this.cd[0]*220,z+this.cd[1]*220)+70);this.ch.position.set(x,this.cy=damp(this.cy||y,y,.8,dt),z);this.ch.rotation.set(-.1,yawOf(this.cd[0],this.cd[1]),Math.sin(this.t*.6)*.06,'YXZ');this.rot[0].rotation.y+=dt*23;this.rot[1].rotation.y-=dt*23;Au.level('rotor',clamp(1-this.ch.position.distanceTo(cam)/950,0,1)**2*1.1,.2);if(this.chT>T0){this.chT=-95-this.r()*60;this.ch.visible=false;this.cy=0;Au.level('rotor',0);}}
    for(const g of this.gl){g.a+=dt*g.s*22/g.R;g.m.visible=this.k!=='night';g.m.position.set(g.c[0]+Math.cos(g.a)*g.R,g.y+Math.sin(g.a*.7)*18,g.c[1]+Math.sin(g.a)*g.R);g.m.rotation.set(0,-g.a+(g.s>0?Math.PI:0),-.42*g.s*(g.s>0?1:1),'YXZ');}
    const ch=W.church||{x:258,y:125,z:-1201};this.birds.forEach((b,i)=>{b.p+=dt*b.k;const x=ch.x+Math.cos(b.p)*b.r,z=ch.z+Math.sin(b.p*1.1)*b.r;b.m.position.set(x,ch.y+b.h-10+Math.sin(b.p*3)*3,z);b.m.rotation.set(0,-b.p,Math.sin(this.t*9+i)*.25);b.m.scale.set(1,1+Math.sin(this.t*11+i*2)*3,1);});
    if(Au.A.on){const d=Math.hypot(ch.x-cam.x,ch.z-cam.z);this.bt=(this.bt||0)+dt;const on=this.G.mode?(this.bt%110)<62:0;Au.bells(on?clamp(1-d/750,0,1)**1.7*.62:0);
      this.bird=(this.bird||0)-dt;if(this.bird<0){this.bird=1+Math.random()*3.5;if(this.k!=='night'&&this.k!=='snow')Au.sfx.chirp(.022);}
      this.baa-=dt;if(this.baa<0){this.baa=3+Math.random()*6;if(this.sheep.some(s=>Math.hypot(s[0]-cam.x,s[1]-cam.z)<45))Au.sfx.baa();}}
    for(const v of this.vil){if(!v.live){if(this.G.modeName==='match'){v.p.o.visible=false;continue;}const e=this.foot[Math.random()*this.foot.length|0],a=e.s[0],d=Math.hypot(a[0]-f.x,a[1]-f.z);if(d>45&&d<230){v.live=true;v.e=e;v.d=0;v.sd=Math.random()<.5?1:-1;v.dir=Math.random()<.5;v.p.o.visible=true;v.sp=1.2+Math.random()*.5;}continue;}
      v.d+=v.sp*dt;const s=v.e.s,L=v.e.len;if(v.d>L){v.live=false;v.p.o.visible=false;continue;}const d=v.dir?v.d:L-v.d;let i=0;while(i<s.length-2&&s[i+1][4]<d)i++;const a=s[i],b=s[i+1],t=(d-a[4])/(b[4]-a[4]||1),o=(W.R.wid[v.e.c]/2+.8)*v.sd*(W.R.cls[v.e.c]==='footway'?0:1),x=lerp(a[0],b[0],t)+a[2]*o,z=lerp(a[1],b[1],t)+a[3]*o;v.p.o.position.set(x,height(x,z)+.06,z);v.p.o.rotation.y=yawOf(b[0]-a[0],b[1]-a[1])+(v.dir?0:Math.PI);const cd=Math.hypot(x-f.x,z-f.z);v.p.move(dt,v.sp,{wave:cd<14&&this.G.mode?1:0});if(cd>330){v.live=false;v.p.o.visible=false;}}
  }
}
