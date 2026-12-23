// Optional extras when the game is served by its Cloudflare Worker: shared leaderboards and other riders in the village.
import {T,wrap,lerp,clamp} from './util.js';
import {ground,height} from './world.js';
import {Rider} from './actors.js';
const C=['#2f6db0','#3c8a4a','#8a5aa0','#e0793a','#1d1f24','#d8483e'];
export class Online{
  constructor(G){this.G=G;this.ok=false;this.peers=new Map();this.t=0;this.ready=fetch('api/health').then(r=>r.ok?r.json():null).then(j=>{this.ok=!!j?.huckbourne;if(this.ok){this.connect();G.ui.online(true);}}).catch(()=>{});}
  async top(b){await this.ready;if(!this.ok)return null;try{const r=await fetch('api/scores?board='+encodeURIComponent(b));return r.ok?await r.json():null;}catch{return null;}}
  async post(board,name,value){if(!this.ok)return null;try{const r=await fetch('api/scores',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({board,name,value})});return r.ok?await r.json():null;}catch{return null;}}
  connect(){try{const w=this.ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/api/ride');w.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}if(m.bye)this.drop(m.bye);else if(m.id&&Array.isArray(m.s))this.seen(m);};w.onclose=()=>{for(const k of[...this.peers.keys()])this.drop(k);if((this.tries=(this.tries||0)+1)<6)setTimeout(()=>this.connect(),4000*this.tries);};}catch{}}
  drop(id){const p=this.peers.get(id);if(p){this.G.scene.remove(p.r.o);this.peers.delete(id);}this.G.ui.riders(this.peers.size);}
  seen(m){let p=this.peers.get(m.id);if(!p){if(this.peers.size>=12)return;p={r:new Rider({frame:C[this.peers.size%6],shirt:C[(this.peers.size+2)%6]}),x:m.s[0],z:m.s[1],y:m.s[2]};this.G.scene.add(p.r.o);this.peers.set(m.id,p);this.G.ui.riders(this.peers.size);}p.to=m.s;p.name=m.n;p.at=performance.now();}
  update(dt){this.t+=dt;const G=this.G,b=G.bike;if(this.ws?.readyState===1&&this.t>.25&&G.mode&&G.modeName!=='match'&&!G.paused){this.t=0;this.ws.send(JSON.stringify({s:[+b.p.x.toFixed(1),+b.p.z.toFixed(1),+b.yaw.toFixed(2),+b.v.toFixed(1)],n:G.save.get('name','')}));}
    for(const[id,p]of this.peers){if(performance.now()-p.at>9000){this.drop(id);continue;}const k=1-Math.exp(-6*dt);p.x=lerp(p.x,p.to[0],k);p.z=lerp(p.z,p.to[1],k);p.y=wrap(p.y+wrap(p.to[2]-p.y)*k);p.r.o.position.set(p.x,ground(p.x,p.z,height(p.x,p.z)+1),p.z);p.r.o.rotation.y=p.y;p.r.update(dt,{speed:p.to[3],cad:clamp(p.to[3]/6,0,1.5)});}}
}
