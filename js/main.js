import {T,U,clamp,lerp,damp,wrap,fwd,smooth} from './util.js';
import {roadAt,hitTree,loadTerrain,buildWorld,updateLOD,placeCars,height,ground,hitBuilding,W,HX,HZ} from './world.js';
import {Sky,MOODS} from './sky.js';
import {Rider} from './actors.js';
import {Bike} from './bike.js';
import {Disc,Preview} from './disc.js';
import {Ambient} from './ambient.js';
import * as Au from './audio.js';
import {UI} from './ui.js';
import {Round} from './round.js';
import {Trial} from './trial.js';
import {Match} from './match.js';
import {Free} from './free.js';
import {Online} from './online.js';
const touch=matchMedia('(pointer:coarse)').matches,small=Math.min(innerWidth,innerHeight)<560;
const QUAL={
  low:{ground:2048,near:230,mid:700,trees:170,far:2000,shadow:1024,shadowR:45,grass:0,flakes:500,dpr:1},
  medium:{ground:2880,near:330,mid:1100,trees:260,far:3000,shadow:1536,shadowR:65,grass:2600,flakes:1100,dpr:1.5},
  high:{ground:4096,near:480,mid:2000,trees:420,far:5200,shadow:2048,shadowR:85,grass:7000,flakes:2200,dpr:2}
};
export const G=window.__G={touch,manual:false,mode:null,time:0,slow:1,shake:0};
G.save={get(k,d){try{return JSON.parse(localStorage.getItem('huckbourne.'+k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem('huckbourne.'+k,JSON.stringify(v));}catch{}}};
const qk=new URLSearchParams(location.search).get('q')||G.save.get('quality',touch||small?'medium':'high');G.quality=QUAL[qk]?qk:'high';const q={...QUAL[G.quality]};
const ui=G.ui=new UI(G);
async function boot(){
  const files=['terrain','roads','buildings','land','trees'],D={};let got=0;const SIZE=3.6e6;
  await Promise.all(files.map(async f=>{const r=await fetch(`data/${f}.json`);if(!r.ok)throw Error(`${f}: ${r.status}`);const rd=r.body.getReader(),parts=[];for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;ui.loading('Fetching the map',Math.min(.4,got/SIZE*.4));}D[f]=JSON.parse(await new Blob(parts).text());}));
  await loadTerrain(D.terrain);
  let r;try{r=G.r=new T.WebGLRenderer({canvas:document.getElementById('c'),antialias:q.dpr<2||devicePixelRatio<2,powerPreference:'high-performance'});}catch{return ui.fail('This game needs WebGL, which this browser has turned off.');}
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.NeutralToneMapping;
  const sc=G.scene=new T.Scene(),cam=G.cam=new T.PerspectiveCamera(62,1,.25,9000);G.look={yaw:0,pitch:0,t:9};
  const st=['Painting the fields','Laying the roads','Building the houses','Planting hedges','Growing the trees','Raising the hills'];
  await buildWorld(sc,D,q,async(t,f=0)=>{ui.loading(t,.4+.58*(st.indexOf(t)+f)/st.length);await new Promise(r=>setTimeout(r));});
  placeCars(sc);G.sky=new Sky(sc,r,q);
  G.bike=new Bike();{const r=D.roads.routes.find(r=>r.id==='village').p;G.home=[r[0],r[1],Math.atan2(r[0]-r[2],r[1]-r[3])];}G.rider=new Rider({frame:'#c8202a',shirt:'#f2c230',helmet:'#f4f4f0',num:7,skin:'#e8b894'});sc.add(G.rider.o);
  G.discs=[];G.pv=new Preview(sc);G.amb=new Ambient(G);ui.buildMap();
  G.modes={round:new Round(G),trial:new Trial(G),match:new Match(G),free:new Free(G)};G.online=new Online(G);
  const size=()=>{const w=innerWidth,h=innerHeight;r.setPixelRatio(Math.min(devicePixelRatio,G.dpr||q.dpr));r.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?74:60;cam.updateProjectionMatrix();};G.size=size;addEventListener('resize',size);size();
  G.setMood(G.save.get('mood')||(new Date().getMonth()===11?'snow':'summer'));input();G.menu();ui.ready();
  let last=performance.now(),slow=0,frames=0;const loop=t=>{requestAnimationFrame(loop);if(G.manual||document.hidden){last=t;return;}const raw=(t-last)/1000;last=t;
    // drop resolution when the frame rate suffers
    if(raw<.5){slow=slow*.97+raw*.03;if(++frames>150&&slow>.027&&(G.dpr||q.dpr)>.75){G.dpr=Math.max(.75,Math.min(devicePixelRatio,G.dpr||q.dpr)-.25);frames=0;size();}}
    G.step(Math.min(raw,.05));};requestAnimationFrame(loop);
}
G.setMood=k=>{G.sky.set(k);G.save.set('mood',k);G.amb.mood(k);ui.mood(k);};
G.throwDisc=(s,c,ring)=>{let d=G.discs.find(d=>!d.o.visible&&!d.busy);if(!d){if(G.discs.length>=8)d=G.discs.shift(),G.discs.push(d);else G.discs.push(d=new Disc(G.scene,c,ring));}d.fly(s);d.tag=null;return d;};
G.clearDiscs=()=>{for(const d of G.discs){d.busy=false;d.hide();}G.pv.hide();};
G.play=(name,opt)=>{Au.start();G.mode?.stop();G.clearDiscs();G.paused=false;G.slow=1;G.modeName=name;G.last=[name,opt];G.rider.o.visible=true;G.rider.armed=false;ui.game(name);G.look={yaw:0,pitch:0,t:9};G.mode=G.modes[name];G.mode.start(opt);G.snapCam=true;};
G.menu=()=>{G.mode?.stop();G.mode=null;G.modeName='menu';G.clearDiscs();G.paused=false;G.slow=1;G.rider.o.visible=true;G.bike.place(585,-868,-1.15);G.menuT=0;ui.menu();};
G.roadAt=roadAt;G.hitTree=hitTree;G.hitBuilding=hitBuilding;
// ---------- input ----------
const K={};G.in={steer:0,pedal:0,brake:0,sprint:0,throw:false,throwDown:false,throwUp:false,curve:0,switch:false,mx:0,my:0};
function input(){
  const down=(e)=>{if(e.target.closest?.('input,select'))return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&G.mode)e.preventDefault();if(e.repeat)return;K[e.code]=1;if(!G.mode)return;
    if(e.code==='Escape'||e.code==='KeyP')G.pause();if(e.code==='KeyM')ui.toggleMap();if(e.code==='KeyR'&&!G.paused)G.play(...G.last);if(e.code==='KeyB')Au.sfx.bell();if(e.code==='KeyF')G.in.switch=true;if(e.code==='KeyC')G.camMode=((G.camMode||0)+1)%3;};
  addEventListener('keydown',down);addEventListener('keyup',e=>{K[e.code]=0;});addEventListener('blur',()=>{for(const k in K)K[k]=0;G.touchT=0;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&G.mode&&!G.paused&&!ui.over)G.pause();});
  const c=G.r.domElement;let look=null;
  c.addEventListener('contextmenu',e=>e.preventDefault());
  c.addEventListener('pointerdown',e=>{if(!G.mode)return;c.setPointerCapture(e.pointerId);if(e.pointerType==='mouse'&&e.button===0)K.Mouse=1;else look={id:e.pointerId,x:e.clientX,y:e.clientY};});
  c.addEventListener('pointermove',e=>{if(!look||look.id!==e.pointerId)return;const k=e.pointerType==='touch'?.006:.004;G.look.yaw=wrap(G.look.yaw-(e.clientX-look.x)*k);G.look.pitch=clamp(G.look.pitch+(e.clientY-look.y)*k*.7,-.5,1);G.look.t=0;look.x=e.clientX;look.y=e.clientY;});
  const up=e=>{if(e.pointerType==='mouse'&&e.button===0)K.Mouse=0;if(look?.id===e.pointerId)look=null;};c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
  ui.touchControls(K);
}
function poll(){
  const i=G.in,p=navigator.getGamepads?.()[0],b=n=>p?.buttons[n]?.pressed?1:0,ax=n=>{const v=p?.axes[n]||0;return Math.abs(v)<.16?0:v;};
  const L=K.KeyA||K.ArrowLeft,R=K.KeyD||K.ArrowRight;i.steer=clamp((R?1:0)-(L?1:0)+(K.sx||0)+ax(0),-1,1);
  const f=K.KeyW||K.ArrowUp,s=K.KeyS||K.ArrowDown;i.fy=clamp((f?1:0)-(s?1:0)-(K.sy||0)-ax(1),-1,1);
  i.brake=(s||K.stop||b(6)||K.sy>.75)?1:0;i.pedal=(f||b(7)||touch&&!i.brake)?1:0; // on a phone the rider pedals unless you brake
  i.sprint=(K.ShiftLeft||K.ShiftRight||K.boost||b(0))?1:0;
  i.curve=clamp((K.KeyE?1:0)-(K.KeyQ?1:0)+(K.cv||0)+ax(2),-1,1);const t=!!(K.Space||K.Mouse||K.huck||b(2)||b(5));i.throwDown=t&&!i.throw;i.throwUp=!t&&i.throw;i.throw=t;if(b(3)&&!i._y)i.switch=true;i._y=b(3);if(b(9)&&!i._s)G.pause();i._s=b(9);
}
G.pause=()=>{if(!G.mode||ui.over)return;G.paused=!G.paused;ui.pause(G.paused);};
// ---------- cameras ----------
const cp=new T.Vector3(),ct=new T.Vector3(),v1=new T.Vector3();
G.chase=(dt,p,yaw,v,{dist=5.4,h=2.15,look=6}={})=>{
  const L=G.look;L.t+=dt;if(L.t>1.6){L.yaw=damp(L.yaw,0,3,dt);L.pitch=damp(L.pitch,0,3,dt);}
  const m=G.camMode||0;if(m===1){dist*=1.7;h*=1.75;}
  G.cyaw??=yaw;G.cyaw=wrap(G.cyaw+wrap(yaw-G.cyaw)*(1-Math.exp(-(3.2+v*.1)*dt)));if(G.snapCam)G.cyaw=yaw;
  const y=G.cyaw+L.yaw,[fx,fz]=fwd(y),cam=G.cam,d=dist+v*.07,cpitch=Math.cos(L.pitch);
  if(m===2&&!L.lock){const[hx,hz]=fwd(yaw+L.yaw);cp.set(p.x+hx*.12,p.y+1.82,p.z+hz*.12);ct.set(p.x+hx*10,p.y+1.35+G.bike.grade*8-L.pitch*8,p.z+hz*10);cam.position.copy(cp);cam.lookAt(ct);G.rider.p.head.visible=false;return;}G.rider.p.head.visible=true;
  let dd=d;for(let k=1;k<=6;k++){const q=d*k/6;if(hitBuilding(p.x-fx*q,p.z-fz*q,.35,p.y+h*.8)){dd=Math.max(1.6,d*(k-1)/6);break;}}G.cdd=G.cdd===undefined||G.snapCam?dd:damp(G.cdd,dd,dd<G.cdd?14:3,dt);
  cp.set(p.x-fx*G.cdd*cpitch,0,p.z-fz*G.cdd*cpitch);const gy=ground(cp.x,cp.z,p.y+2)+.7;cp.y=Math.max(p.y+h+Math.sin(L.pitch)*d,gy);ct.set(p.x+fx*look,p.y+1.15,p.z+fz*look);
  G.cy=G.cy===undefined||G.snapCam?cp.y:Math.max(gy,damp(G.cy,cp.y,9,dt));cp.y=G.cy;cam.position.copy(cp);if(G.shake>0){G.shake-=dt;cam.position.x+=(Math.random()-.5)*G.shake*.3;cam.position.y+=(Math.random()-.5)*G.shake*.3;}cam.lookAt(ct);G.snapCam=false;
};
// ---------- frame ----------
G.step=raw=>{
  poll();const dt=G.paused?0:raw*G.slow;G.time+=dt;U.time.value+=dt;
  if(!G.mode){G.menuT+=raw;const a=G.menuT*.035+.7,b=G.bike,inp={pedal:0,brake:0,steer:0,sprint:0};b.update(raw,inp,G.sky.wind);b.apply(G.rider);G.rider.update(raw,{speed:0,cad:0});
    const cx=330,cz=-1010,R=430,x=cx+Math.cos(a)*R,z=cz+Math.sin(a)*R;const f=smooth(0,1,1);G.cam.position.set(x,Math.max(height(x,z)+34,135+Math.sin(a*1.3)*22),z);v1.set(cx+60,104,cz-20);G.cam.lookAt(v1);G.focus=v1;}
  else if(!G.paused){G.mode.update(dt,raw);if(G.discs.length&&!G.mode.ownDiscs)for(const d of G.discs){const e=d.update(dt,G.sky.wind);if(e)Au.sfx[e==='tree'?'ground':e]?.();}}
  if(G.mode)G.focus=G.mode.focus||G.bike.p;
  G.amb.update(dt,G.focus);if(!G.paused)G.online?.update(raw);
  G.sky.update(dt,G.focus,G.cam);updateLOD(G.cam.position.x,G.cam.position.z);
  if(!G.noDraw)G.r.render(G.scene,G.cam);ui.frame(raw);const i=G.in;i.switch=false;
};
// The ordinary bike-riding frame that three of the modes share.
G.ride=(dt,inp=G.in)=>{
  const b=G.bike,w=G.sky.wind;b.update(dt,inp,w);b.apply(G.rider);G.rider.update(dt,{speed:b.v,steer:-b.steer*clamp(1-b.v/14,.12,1),cad:b.cad,effort:b.boost?1:0,lean:b.lean});
  for(const e of b.events){Au.sfx.bump();G.shake=e==='bump'?.5:.25;}b.events.length=0;
  if(b.v>1&&!inp.pedal){G.tick=(G.tick||0)+b.v*dt;if(G.tick>.16){G.tick=0;Au.sfx.tick();}}Au.ride(b.v,!b.on||b.dirt,G.sky.wind.length());
  if(!G.camOverride)G.chase(dt,b.p,b.yaw,b.v);const fv=(innerWidth<innerHeight?74:60)+clamp(b.v-7,0,14)*.75;if(Math.abs(G.cam.fov-fv)>.05){G.cam.fov=damp(G.cam.fov,fv,4,dt);G.cam.updateProjectionMatrix();}
};
boot().catch(e=>{console.error(e);ui.fail('The village did not load: '+e.message);});
