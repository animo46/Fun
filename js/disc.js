// A 175 g flying disc. Lift, drag and pitching moment follow the coefficients Sarah Hummel measured (UC Davis, 2003);
// the spin turns the pitching moment into the roll that makes real throws turn over and then fade.
import {T,clamp,lerp,Geo,col,mat4,TAU,canvas,tex} from './util.js';
import {ground,hitBuilding,hitTree} from './world.js';
const RHO=1.23,A=.0568,D=.269,MASS=.175,IZ=.00235,G=9.81,CL0=.33,CLA=1.91,CD0=.18,CDA=.69,AL0=-.07,CM0=-.08,CMA=.43;
const v=new T.Vector3(),vh=new T.Vector3(),lift=new T.Vector3(),ax=new T.Vector3();
export function stepDisc(s,dt,wind){ // s:{p,v,n,w}
  v.copy(s.v).sub(wind);const V=v.length();
  if(V>.1){vh.copy(v).divideScalar(V);const sn=clamp(-vh.dot(s.n),-1,1),al=Math.asin(sn),q=.5*RHO*V*V*A;
    const cl=clamp(CL0+CLA*al,-1.3,1.5)*Math.cos(al),cd=CD0+CDA*(al-AL0)**2;
    lift.copy(s.n).addScaledVector(vh,-s.n.dot(vh));const l=lift.length();if(l>1e-4)lift.divideScalar(l);
    s.v.addScaledVector(lift,q*cl/MASS*dt).addScaledVector(vh,-q*cd/MASS*dt);
    const m=q*D*clamp(CM0+CMA*al,-.35,.35);ax.copy(vh).cross(s.n);const k=ax.length();if(k>1e-4){s.n.addScaledVector(ax,m/(IZ*s.w)*dt/k).normalize();}
    s.w*=1-.045*dt;}
  s.v.y-=G*dt;s.p.addScaledVector(s.v,dt);
}
// Launch state from a heading, speed and angles. curve>0 bends the flight to the right.
export function launch(p,yaw,speed,pitch,bank,spin,add){
  const cp=Math.cos(pitch),vv=new T.Vector3(-Math.sin(yaw)*cp*speed,Math.sin(pitch)*speed,-Math.cos(yaw)*cp*speed);
  const nose=pitch*.55+.1,q=new T.Quaternion().setFromEuler(new T.Euler(nose,yaw,-bank,'YXZ')),n=new T.Vector3(0,1,0).applyQuaternion(q);
  if(add)vv.add(add);return{p:p.clone(),v:vv,n,w:-spin*55};
}
export function simulate(s,wind,{ty=null,maxT=7,path=null}={}){ // fly until back down to height ty (or the ground)
  let t=0;const dt=1/60;while(t<maxT){stepDisc(s,dt,wind);t+=dt;if(path&&((t*60+.5)|0)%3===0)path.push(s.p.x,s.p.y,s.p.z);const g=ty===null?ground(s.p.x,s.p.z,s.p.y)+.05:ty;if(s.v.y<0&&s.p.y<=g||s.p.y<(ty??-1e9)-30)break;}
  return t;
}
// Work out the throw that lands on a target. Returns {s,t} ready to fly.
export function solve(p,target,{loft=.16,curve=0,spin=1,add=null,wind,ty=null,tries=7,min=6,max=34}={}){
  const dx=target.x-p.x,dz=target.z-p.z,dist=Math.hypot(dx,dz);let yaw=Math.atan2(-dx,-dz)+curve*.42*spin*0,sp=clamp(7+dist*.33,min,max),best=null;const base=Math.atan2(-dx,-dz);
  const H=ty??target.y;let lo=min,hi=max;
  yaw-=0;
  for(let i=0;i<tries;i++){
    const s=launch(p,yaw,sp,loft,curve*.75,spin,add),t=simulate(s,wind,{ty:H});
    const ex=s.p.x-p.x,ez=s.p.z-p.z,d=Math.hypot(ex,ez),miss=Math.hypot(s.p.x-target.x,s.p.z-target.z);
    if(!best||miss<best.miss)best={miss,yaw,sp,t};if(miss<.25)break;
    const aim=Math.atan2(-ex,-ez);let da=base-aim;da=Math.atan2(Math.sin(da),Math.cos(da));yaw+=clamp(da,-.7,.7);
    if(d<dist)lo=Math.max(lo,sp);else hi=Math.min(hi,sp);
    sp=clamp(sp*Math.pow(dist/Math.max(d,1),.62),min,max);
  }
  return{s:launch(p,best.yaw,best.sp,loft,curve*.75,spin,add),t:best.t,miss:best.miss,yaw:best.yaw,sp:best.sp,loft,curve,spin};
}
let GEO;
export function discGeo(){
  if(GEO)return GEO;const r=.137,pr=[[0,.018],[.06,.0175],[.1,.014],[.122,.008],[.134,-.002],[.137,-.012],[.133,-.018],[.128,-.012],[.122,.002],[.1,.009],[0,.012]].map(p=>new T.Vector2(p[0],p[1]));
  GEO=new T.LatheGeometry(pr,28);return GEO;
}
const art={};
export function discMat(c='#fdfdfb',ring='#e8483f'){
  const k=c+ring;return art[k]??=new T.MeshPhongMaterial({shininess:50,specular:0x444444,side:T.DoubleSide,map:tex(canvas(256,64,(g)=>{g.fillStyle=c;g.fillRect(0,0,256,64);g.fillStyle=ring;g.fillRect(0,10,256,6);for(let i=0;i<8;i++)if(i%2)g.fillRect(i*32,16,20,8);}))});
}
export class Disc{
  constructor(scene,c,ring){this.o=new T.Group();this.m=new T.Mesh(discGeo(),discMat(c,ring));this.m.castShadow=true;this.o.add(this.m);scene.add(this.o);this.s=null;this.live=false;this.t=0;this.big=1.25;this.o.scale.setScalar(this.big);
    this.N=46;this.tp=new Float32Array(this.N*6);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(this.tp,3));const a=new Float32Array(this.N*2),ix=[];for(let i=0;i<this.N;i++){a[i*2]=a[i*2+1]=1-i/this.N;if(i<this.N-1)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);}g.setAttribute('a',new T.BufferAttribute(a,1));g.setIndex(ix);
    this.trail=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{c:{value:new T.Color(ring||'#ffffff')}},vertexShader:'attribute float a;varying float k;void main(){k=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 c;varying float k;void main(){gl_FragColor=vec4(mix(c,vec3(1.),.45),k*k*.55);}'}));this.trail.frustumCulled=false;this.trail.visible=false;scene.add(this.trail);this.hist=[];this.up=new T.Vector3(0,1,0);this.sp=0;}
  fly(s){this.s=s;this.live=true;this.rest=false;this.t=0;this.hist=[];this.o.visible=true;this.trail.visible=true;this.o.position.copy(s.p);this.bounced=0;}
  hold(){this.live=false;this.trail.visible=false;}
  hide(){this.live=false;this.o.visible=false;this.trail.visible=false;}
  update(dt,wind,{solid=true}={}){
    if(!this.live)return null;let ev=null;const s=this.s,n=Math.max(1,Math.ceil(dt*120));this.t+=dt;
    for(let i=0;i<n;i++){const h=dt/n;if(!this.rest)stepDisc(s,h,wind);
      const g=ground(s.p.x,s.p.z,s.p.y)+.04;
      if(s.p.y<=g){s.p.y=g;const sp=Math.hypot(s.v.x,s.v.z);if(s.v.y<-1.5){s.v.y*=-.28;s.v.x*=.62;s.v.z*=.62;s.n.lerp(this.up,.5).normalize();ev=ev||'ground';this.bounced++;}else{s.v.y=0;const k=Math.exp(-3.2*h);s.v.x*=k;s.v.z*=k;s.n.lerp(this.up,1-Math.exp(-9*h)).normalize();if(!this.bounced){this.bounced=1;ev='ground';}if(sp<.4)this.rest=true;}}
      else if(solid){const b=hitBuilding(s.p.x,s.p.z,.12,s.p.y);const tr=!b&&s.p.y<g+5&&hitTree(s.p.x,s.p.z,.1);const q=b||tr;if(q){s.p.x+=q.x;s.p.z+=q.z;const d=s.v.x*q.nx+s.v.z*q.nz;if(d<0){s.v.x-=1.45*d*q.nx;s.v.z-=1.45*d*q.nz;s.v.multiplyScalar(.45);if(Math.abs(d)>2)ev=b?'wall':'tree';}}}}
    this.pose(s,dt);this.hist.unshift([s.p.x,s.p.y,s.p.z,ax.copy(s.v).cross(s.n).normalize().x,ax.y,ax.z]);if(this.hist.length>this.N)this.hist.pop();
    for(let i=0;i<this.N;i++){const h=this.hist[Math.min(i,this.hist.length-1)],w=.11*(1-i/this.N);this.tp.set([h[0]+h[3]*w,h[1]+h[4]*w,h[2]+h[5]*w,h[0]-h[3]*w,h[1]-h[4]*w,h[2]-h[5]*w],i*6);}this.trail.geometry.attributes.position.needsUpdate=true;if(this.rest)this.trail.visible=false;
    return ev;
  }
  pose(s,dt){this.o.position.copy(s.p);this.o.quaternion.setFromUnitVectors(this.up,s.n);this.sp+=(this.rest?0:s.w*.55)*dt;this.m.rotation.y=this.sp;}
}
// Dotted flight preview with a landing ring.
export class Preview{
  constructor(scene){this.g=new T.BufferGeometry();this.max=120;this.g.setAttribute('position',new T.BufferAttribute(new Float32Array(this.max*3),3));this.l=new T.Points(this.g,new T.PointsMaterial({color:0xffffff,size:.17,transparent:true,opacity:.9,depthWrite:false}));this.l.frustumCulled=false;
    this.r=new T.Mesh(new T.RingGeometry(.75,1,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,depthTest:false}));this.r.renderOrder=20;scene.add(this.l,this.r);this.hide();}
  hide(){this.l.visible=this.r.visible=false;}
  show(path,good,size=1.3){const n=Math.min(this.max,path.length/3),a=this.g.attributes.position;for(let i=0;i<n;i++)a.setXYZ(i,path[i*3],path[i*3+1],path[i*3+2]);a.needsUpdate=true;this.g.setDrawRange(0,n);const k=path.length-3;this.r.position.set(path[k],ground(path[k],path[k+2],path[k+1])+.12,path[k+2]);this.r.scale.setScalar(size);const c=good?0x7dff8a:0xffffff;this.r.material.color.set(c);this.l.material.color.set(c);this.l.visible=this.r.visible=true;}
}
