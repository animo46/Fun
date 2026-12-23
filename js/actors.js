// People, bikes and animals, posed in code with two-bone limbs.
import {T,clamp,lerp,Geo,mat4,col,TAU,rng,patch} from './util.js';
const mats={};const mat=c=>mats[c]??=new T.MeshLambertMaterial({color:c});
const caps={};const cap=(r,l)=>caps[r+','+l]??=new T.CapsuleGeometry(r,l,3,10).translate(0,-l/2,0);
const mesh=(g,c,par,x=0,y=0,z=0)=>{const m=new T.Mesh(g,typeof c==='object'?c:mat(c));m.position.set(x,y,z);m.castShadow=true;par.add(m);return m;};
const DOWN=new T.Vector3(0,-1,0),a_=new T.Vector3(),b_=new T.Vector3(),c_=new T.Vector3(),d_=new T.Vector3(),q_=new T.Quaternion();
// Point a two-bone limb at target t (in the parent's space); pole says which way the joint bends.
export function ik(limb,t,pole){
  const S=limb.position,l1=limb.userData.l1,l2=limb.userData.l2;a_.copy(t).sub(S);let d=clamp(a_.length(),.05,l1+l2-.002);a_.normalize();
  const c=(l1*l1+d*d-l2*l2)/(2*l1*d),h=l1*Math.sqrt(Math.max(0,1-c*c));b_.copy(pole).addScaledVector(a_,-pole.dot(a_)).normalize();
  c_.copy(a_).multiplyScalar(l1*c).addScaledVector(b_,h);d_.copy(a_).multiplyScalar(d).sub(c_).normalize();c_.normalize();
  limb.quaternion.setFromUnitVectors(DOWN,c_);limb.userData.low.quaternion.copy(q_.copy(limb.quaternion).invert()).multiply(q_.setFromUnitVectors(DOWN,d_).clone());
}
function limb(par,x,y,z,r1,r2,l1,l2,c1,c2){const g=new T.Group();g.position.set(x,y,z);par.add(g);const lo=new T.Group();lo.position.y=-l1;g.add(lo);mesh(cap(r1,l1),c1,g);mesh(cap(r2,l2),c2,lo);g.userData={l1,l2,low:lo};return g;}
const SKIN=['#e8b894','#c98f68','#8d5a3b','#f0c8a8','#6e432b','#d9a37c'],HAIR=['#3a2618','#14110f','#8a5a2c','#c9a255','#5b2f1c','#77706a'];
let seed=1;
export class Person{
  constructor(o={}){
    const r=rng(o.seed??seed++*97),skin=o.skin||SKIN[r()*6|0],shirt=o.shirt||'#2f6db0',shorts=o.shorts||'#22282e',sock=o.sock||'#f2f2ee',shoe=o.shoe||'#24272b';
    this.o=new T.Group();this.b=new T.Group();this.o.add(this.b);this.b.position.y=.94;const s=o.scale||.96+r()*.09;this.o.scale.setScalar(s);
    this.pelvis=mesh(new T.SphereGeometry(.165,12,8),shorts,this.b);this.pelvis.scale.set(1.02,.8,.78);
    this.sp=new T.Group();this.sp.position.y=.06;this.b.add(this.sp);
    const t=mesh(new T.CapsuleGeometry(.158,.27,4,12),shirt,this.sp,0,.24,0);t.scale.set(1.08,1,.72);const sh=mesh(new T.CapsuleGeometry(.075,.27,3,8).rotateZ(Math.PI/2),shirt,this.sp,0,.42,0);
    mesh(new T.CylinderGeometry(.05,.055,.1,8),skin,this.sp,0,.52,0);
    this.head=new T.Group();this.head.position.set(0,.58,0);this.sp.add(this.head);const hd=mesh(new T.SphereGeometry(.112,16,12),skin,this.head,0,.09,0);hd.scale.set(.88,1.08,.98);
    mesh(new T.SphereGeometry(.018,6,5),skin,this.head,0,.08,-.112);for(const x of[-.038,.038])mesh(new T.SphereGeometry(.0135,6,5),'#1b1b1f',this.head,x,.105,-.1);
    const hair=o.hair||HAIR[r()*6|0];
    if(o.helmet){const h=mesh(new T.SphereGeometry(.135,16,8,0,TAU,0,1.65),o.helmet,this.head,0,.115,.012);h.scale.set(.88,.94,1.16);for(const x of[-.05,0,.05]){const v=mesh(new T.BoxGeometry(.016,.01,.2),'#1c2024',this.head,x,.243-Math.abs(x)*.25,.01);}}
    else{const h=mesh(new T.SphereGeometry(.12,14,8,0,TAU,0,1.5),hair,this.head,0,.105,.012);h.scale.set(.94,1.05,1.02);if(r()<.45)mesh(new T.SphereGeometry(.05,8,6),hair,this.head,0,.13,.14);if(o.hat){mesh(new T.ConeGeometry(.115,.24,12),'#c8202a',this.head,0,.29,.01);mesh(new T.TorusGeometry(.107,.027,6,14).rotateX(Math.PI/2),'#f6f3ec',this.head,0,.18,.01);mesh(new T.SphereGeometry(.035,8,6),'#f6f3ec',this.head,0,.41,.01);}}
    if(o.num!==undefined){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#fff';g.font='800 46px Overpass,Arial';g.textAlign='center';g.fillText(o.num,32,48);const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(new T.PlaneGeometry(.2,.2),new T.MeshBasicMaterial({map:tx,transparent:true,polygonOffset:true,polygonOffsetFactor:-2}));m.position.set(0,.3,.126);this.sp.add(m);}
    this.la=limb(this.sp,-.2,.42,0,.046,.038,.27,.25,shirt,skin);this.ra=limb(this.sp,.2,.42,0,.046,.038,.27,.25,shirt,skin);
    for(const a of[this.la,this.ra])mesh(new T.SphereGeometry(.05,8,6),skin,a.userData.low,0,-.28,0);
    this.ll=limb(this.b,-.092,-.03,0,.075,.052,.41,.42,shorts,skin);this.rl=limb(this.b,.092,-.03,0,.075,.052,.41,.42,shorts,skin);
    for(const l of[this.ll,this.rl]){const lo=l.userData.low;mesh(cap(.055,.13),sock,lo,0,-.27,0);mesh(new T.CapsuleGeometry(.045,.14,3,8).rotateX(Math.PI/2),shoe,lo,0,-.445,-.05);}
    this.ph=r()*TAU;this.throwT=-1;this.reach=0;this.lay=0;this.t=r()*10;this.v1=new T.Vector3();this.P1=new T.Vector3(0,0,-1);this.P2=new T.Vector3(0,-.3,1);
  }
  hand(out=new T.Vector3()){return this.ra.userData.low.localToWorld(out.set(0,-.3,-.04));}
  // Walk, run or stand. speed in m/s; lean is sideways tilt.
  move(dt,speed,{lean=0,wave=0,hold=false,reach=0,lay=0,crouch=0,cheer=0}={}){
    this.t+=dt;const k=clamp(speed/7,0,1.15),st=.55+k*1.35;this.ph+=dt*(speed>.15?speed/st*Math.PI*.98:0);const p=this.ph,v=this.v1,bob=speed>.15?Math.abs(Math.cos(p))*.055*k:Math.sin(this.t*1.8)*.006;
    this.reach=lerp(this.reach,reach,1-Math.exp(-14*dt));this.lay=lerp(this.lay,lay,1-Math.exp(-12*dt));const L=this.lay;
    this.b.position.y=lerp(.915+bob-crouch*.14-k*.03,.42,L);this.b.rotation.set(-.1*k-.12*crouch-L*1.35,0,-lean);this.sp.rotation.set(-.16*k-.22*crouch,Math.sin(p)*.2*Math.min(1,k*2),0);this.head.rotation.x=.18*k+.2*crouch+L*.9;
    for(const [l,s,o]of[[this.ll,-1,0],[this.rl,1,Math.PI]]){const c=p+o,sw=Math.sin(c),up=Math.max(0,Math.cos(c)),amp=speed>.15?.12+.4*k:0;
      v.set(s*(.092+crouch*.13+(speed<.15?.04:0)),-.86+up*(speed>.15?.08+.36*k:0)+(this.b.position.y<.9?.0:0)+crouch*.12+(speed<.15?.012:0),-sw*amp+up*.05*k);if(L>.05)v.lerp(b_.set(s*.13,-.82,.1),L);ik(l,v,this.P1);l.userData.low.children[2]&&(l.userData.low.children[2].rotation.x=0);}
    const T_=this.throwT;if(T_>=0){this.throwT+=dt*3.1;if(this.throwT>1.5)this.throwT=-1;}
    for(const [a,s,o]of[[this.la,-1,Math.PI],[this.ra,1,0]]){const c=p+o,sw=Math.sin(c);
      v.set(s*(.25-.05*k),.42-.44+.2*k+(speed<.15?.0:0),-sw*(.1+.32*k)-.09*k-.05);
      if(hold&&s>0)v.set(.24,.2,-.3);if(hold&&s<0)v.set(.05,.16,-.32);
      if(wave>0&&(s>0||wave>1))v.set(s*(.26+Math.sin(this.t*9)*.1),.92,-.05);
      if(cheer)v.set(s*.24,.88+Math.sin(this.t*12)*.06,-.02);
      if(this.reach>.02)v.lerp(b_.set(s*.09,.42+.2*(1-L)+.33*reach,-.42),this.reach);if(L>.05)v.lerp(b_.set(s*.1,.9,-.12),L);
      if(T_>=0&&s>0){const w=T_<.35?T_/.35:1-(T_-.35)/.4,q=T_<.35?lerp(0,1,w):1;const e=clamp((T_-.3)/.35,0,1);v.set(lerp(-.32,.5,e),lerp(.18,.32,e),lerp(-.12,-.42,Math.sin(e*Math.PI*.7)));this.sp.rotation.y=lerp(.75*Math.min(1,T_/.3),-.5,e);}
      ik(a,v,this.P2);}
  }
}
// ---------- bicycle ----------
const tube=(g,a,b,r,c)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),l=d.length();g.add(new T.CylinderGeometry(r,r,l,8),new T.Matrix4().compose(A.add(B).multiplyScalar(.5),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()),new T.Vector3(1,1,1)),col(c));};
let WHEEL;
function wheel(){if(WHEEL)return WHEEL;const g=new Geo(),R=.335;g.add(new T.TorusGeometry(R,.016,6,36).rotateY(Math.PI/2),mat4(0,0,0),col('#1a1b1d'));g.add(new T.TorusGeometry(R-.026,.011,5,36).rotateY(Math.PI/2),mat4(0,0,0),col('#c9ccd0'));g.add(new T.CylinderGeometry(.022,.022,.08,8).rotateZ(Math.PI/2),mat4(0,0,0),col('#9aa0a5'));for(let i=0;i<14;i++){const a=i/14*TAU;tube(g,[i%2?.02:-.02,0,0],[0,Math.sin(a)*(R-.03),Math.cos(a)*(R-.03)],.0022,'#d5d8dc');}WHEEL=g.build();return WHEEL;}
export class Rider{
  constructor({frame='#c8202a',shirt='#f2c230',shorts='#1d2126',helmet='#f4f4f0',basket=true,num,skin,hat}={}){
    this.o=new T.Group();this.lean=new T.Group();this.o.add(this.lean);const vm=this.vm=new T.MeshPhongMaterial({vertexColors:true,shininess:60,specular:0x333333});
    // the bike faces -z; axle height .35
    const F=[0,.35,-.52],Rr=[0,.35,.48],BB=[0,.29,.06],ST=[0,.86,.2],HT=[0,.86,-.36],HB=[0,.72,-.41],g=new Geo();
    tube(g,ST,HT,.017,frame);tube(g,BB,HB,.021,frame);tube(g,BB,[0,.95,.225],.017,frame);for(const s of[-.045,.045]){tube(g,[s,.35,.48],[s*.5,.29,.08],.009,frame);tube(g,[s,.35,.48],[s*.3,.82,.2],.008,frame);}
    tube(g,HB,[0,.9,-.35],.02,frame);g.add(new T.CapsuleGeometry(.05,.17,3,8).rotateX(Math.PI/2),mat4(0,.975,.23,1,.5,1),col('#23201e'));g.add(new T.CylinderGeometry(.09,.09,.008,20).rotateZ(Math.PI/2),mat4(.05,.29,.06),col('#b9bec3'));g.add(new T.CylinderGeometry(.035,.035,.02,12).rotateZ(Math.PI/2),mat4(.04,.35,.48),col('#8d9398'));tube(g,[.05,.375,.06],[.045,.383,.48],.004,'#4b4b4b');tube(g,[.05,.205,.06],[.045,.317,.48],.004,'#4b4b4b');
    tube(g,[-.03,.5,.07],[-.03,.62,.13],.034,'#dfe8ee');
    const fm=new T.Mesh(g.build(),vm);fm.castShadow=true;this.lean.add(fm);
    this.st=new T.Group();this.st.position.set(0,.72,-.41);this.lean.add(this.st);const h=new Geo();for(const s of[-.05,.05])tube(h,[s*.7,-.02,0],[s,-.37,-.11],.01,frame);tube(h,[0,.13,.05],[0,.24,.0],.014,'#2a2d31');tube(h,[0,.24,0],[0,.25,-.07],.013,'#2a2d31');tube(h,[-.21,.25,-.07],[.21,.25,-.07],.011,'#2a2d31');for(const s of[-.21,.21]){tube(h,[s,.25,-.07],[s,.25,-.16],.015,'#1c1e21');tube(h,[s,.25,-.16],[s,.17,-.17],.014,'#1c1e21');tube(h,[s,.17,-.17],[s,.12,-.08],.013,'#1c1e21');}
    if(basket){const w='#b98a52';for(let i=0;i<5;i++){const y=.02+i*.055,q=.13+i*.012,z=-.3;tube(h,[-q-.03,y,z-q],[q+.03,y,z-q],.007,w);tube(h,[-q-.03,y,z+q],[q+.03,y,z+q],.007,w);tube(h,[-q-.03,y,z-q],[-q-.03,y,z+q],.007,w);tube(h,[q+.03,y,z-q],[q+.03,y,z+q],.007,w);}for(let i=0;i<4;i++)for(const[a,b]of[[1,0],[0,1]]){const t=(i-1.5)*.085;for(const s of[-1,1])tube(h,a?[t,.0,-.3+s*.135]:[s*.16,.0,-.3+t],a?[t*1.15,.25,-.3+s*.18]:[s*.21,.25,-.3+t*1.15],.006,w);}for(let i=0;i<4;i++)h.add(new T.CylinderGeometry(.13,.137,.018,20),mat4(.0,.1+i*.03,-.3,1,1,1,0,0,.03*(i%2?1:-1)),col(['#fdfdfb','#ff6b3d','#fdfdfb','#48b0e0'][i]));tube(h,[0,-.1,0],[0,.0,-.18],.008,'#2a2d31');}
    this.hb=new T.Mesh(h.build(),vm);this.hb.castShadow=true;this.st.add(this.hb);
    this.fw=new T.Mesh(wheel(),vm);this.fw.position.set(0,-.37,-.11);this.fw.castShadow=true;this.st.add(this.fw);this.rw=new T.Mesh(wheel(),vm);this.rw.position.set(...Rr);this.rw.castShadow=true;this.lean.add(this.rw);
    this.cr=new T.Group();this.cr.position.set(0,.29,.06);this.lean.add(this.cr);const c=new Geo();for(const s of[1,-1]){tube(c,[s*.07,0,0],[s*.08,-s*.17,0],.009,'#b9bec3');}const cm=new T.Mesh(c.build(),vm);this.cr.add(cm);this.pd=[1,-1].map(s=>{const m=new T.Mesh(new T.BoxGeometry(.09,.018,.07),mat('#26282b'));m.position.set(s*.13,-s*.17,0);this.cr.add(m);return m;});
    this.p=new Person({shirt,shorts,helmet:hat?null:helmet,num,skin,scale:.98,hat});this.p.o.position.set(0,0,0);this.lean.add(this.p.o);this.crank=0;this.stand=0;this.a=new T.Vector3();this.pole=new T.Vector3(0,.25,-1);this.pa=new T.Vector3(0,-1,.4);this.throwT=-1;this.cheer=0;this.roll=0;
  }
  // speed, steer (-1..1), cadence in rev/s, effort 0..1
  update(dt,{speed=0,steer=0,cad=0,effort=0,lean=0,wind=0}){
    this.fw.rotation.x-=speed/.35*dt;this.rw.rotation.x=this.fw.rotation.x;this.crank-=cad*TAU*dt;this.cr.rotation.x=this.crank;for(const p of this.pd)p.rotation.x=-this.crank;
    this.st.rotation.y=steer*.5;this.stand=lerp(this.stand,effort>.85&&speed<14?1:0,1-Math.exp(-5*dt));const s=this.stand,rock=Math.sin(this.crank)*.09*s;this.lean.rotation.z=lerp(this.lean.rotation.z,lean+rock,1-Math.exp(-12*dt));
    const P=this.p,b=P.b,aero=clamp((speed-6)/10,0,1);b.position.set(-rock*.6,lerp(1.06,1.16,s),lerp(.2,.02,s));b.rotation.set(-.32-.2*aero-.12*s,0,-rock*1.2);P.sp.rotation.set(-.34-.18*aero,0,0);P.head.rotation.set(.62+.3*aero,0,0);
    b.updateMatrix();const inv=(this._i??=new T.Matrix4()).copy(b.matrix).invert(),v=this.a;
    [[P.rl,1],[P.ll,-1]].forEach(([l,k])=>{const an=this.crank;v.set(k*.105,.29+(-k*.17)*Math.cos(an)+.075,.06+(-k*.17)*Math.sin(an)+.03).applyMatrix4(inv);ik(l,v,this.pole);});
    P.sp.updateMatrix();const i2=(this._j??=new T.Matrix4()).copy(P.sp.matrix).invert();if(this.throwT>=0){this.throwT+=dt*2.6;if(this.throwT>1.2)this.throwT=-1;}
    for(const[a,k]of[[P.la,-1],[P.ra,1]]){const sa=Math.sin(this.st.rotation.y),ca=Math.cos(this.st.rotation.y),hx=k*.2,hz=-.12;v.set(hx*ca+hz*sa,.99,-.41-hx*sa+hz*ca);
      if(k>0&&this.throwT>=0){const e=clamp((this.throwT-.25)/.4,0,1),w=clamp(this.throwT/.2,0,1)*clamp((1.2-this.throwT)/.3,0,1);b_.set(lerp(-.25,.62,e),1.42,lerp(-.2,-.38,Math.sin(e*2.4)));v.lerp(b_,w);P.sp.rotation.y=lerp(.5,-.45,e)*w;}
      else if(this.cheer>0){b_.set(k*.42,2.0+Math.sin(this.cheer*14)*.05,-.05);v.lerp(b_,clamp(this.cheer*3,0,1));}
      if(k>0&&this.armed)v.lerp(b_.set(.1,1.4,-.32),.96);
      v.applyMatrix4(inv).applyMatrix4(i2);ik(a,v,this.pa);}
    if(this.cheer>0)this.cheer-=dt;
  }
}
// ---------- animals ----------
export function sheepGeo(){const g=new Geo(),w=col('#e9e4d6'),k=col('#2b2724');g.add(new T.IcosahedronGeometry(.42,1),mat4(0,.72,.05,.9,.85,1.35),w);g.add(new T.SphereGeometry(.15,8,6),mat4(0,.9,-.62,.8,1,1.3),k);for(const[x,z]of[[-.18,-.3],[.18,-.3],[-.18,.35],[.18,.35]])g.box(x,.22,z,.08,.44,.08,k);return g.build();}
export class Dog{constructor(c='#c98d4a'){this.o=new T.Group();const m=mat(c);this.b=mesh(new T.CapsuleGeometry(.14,.42,4,10).rotateX(Math.PI/2),m,this.o,0,.5,0);const n=mesh(new T.SphereGeometry(.13,10,8),m,this.o,0,.68,-.4);mesh(new T.BoxGeometry(.08,.07,.16),m,this.o,0,.64,-.53);mesh(new T.SphereGeometry(.022,6,5),'#111111',this.o,0,.67,-.61);for(const x of[-.09,.09])mesh(new T.BoxGeometry(.045,.13,.07),'#8a5a2c',this.o,x,.72,-.37);this.tail=mesh(cap(.025,.24),m,this.o,0,.62,.32);this.tail.rotation.x=2.3;this.l=[[-.09,-.24],[.09,-.24],[-.09,.24],[.09,.24]].map(([x,z])=>mesh(cap(.032,.36),m,this.o,x,.42,z));this.ph=0;}
  update(dt,s){this.ph+=dt*s*2.4;this.l.forEach((l,i)=>l.rotation.x=Math.sin(this.ph+(i%3?Math.PI:0))*Math.min(.8,s*.12));this.b.position.y=.5+Math.abs(Math.sin(this.ph))*.03*Math.min(1,s);this.tail.rotation.z=Math.sin(performance.now()*.02)*.5;}}
