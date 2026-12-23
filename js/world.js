// Builds Holybourne and Alton from the map data: hills, roads, buildings, trees, hedges, rails, water and street furniture.
import {T,clamp,lerp,rng,hash,col,Geo,mat4,canvas,tex,U,makeNoise,patch,yawOf,TAU} from './util.js';
export const HX=2880,HZ=2560,CH=320;
const NX=HX*2/CH,NZ=HZ*2/CH;
export const W={chunks:[],ready:false};

// ---------- terrain ----------
let H,TW,TH,CELL;
export async function loadTerrain(d){
  const bin=Uint8Array.from(atob(d.gz),c=>c.charCodeAt(0));
  const buf=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const q=new Int16Array(buf);TW=d.w;TH=d.h;CELL=d.cell;H=new Float32Array(TW*TH);
  let first=0;for(let j=0;j<TH;j++){first+=q[j*TW];let v=first;H[j*TW]=v/100+d.base;for(let i=1;i<TW;i++){v+=q[j*TW+i];H[j*TW+i]=v/100+d.base;}}
}
export function height(x,z){
  let u=clamp((x+HX)/CELL,0,TW-1.001),v=clamp((z+HZ)/CELL,0,TH-1.001);const i=u|0,j=v|0;u-=i;v-=j;
  const k=j*TW+i,a=H[k],b=H[k+1],c=H[k+TW],d=H[k+TW+1];
  return u+v<1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
const hAt=(i,j)=>H[clamp(j,0,TH-1)*TW+clamp(i,0,TW-1)];
export function normal(x,z,out=new T.Vector3()){const e=2.5;return out.set(height(x-e,z)-height(x+e,z),2*e,height(x,z-e)-height(x,z+e)).normalize();}

// ---------- spatial hashes ----------
const grid=(s)=>{const m=new Map();return{s,m,add(x,z,o){const k=(Math.floor(x/s)+500)*2000+Math.floor(z/s)+500;let a=m.get(k);if(!a)m.set(k,a=[]);if(a[a.length-1]!==o)a.push(o);},at(x,z){return m.get((Math.floor(x/s)+500)*2000+Math.floor(z/s)+500);}};};
const gRoad=grid(20),gBld=grid(20),gTree=grid(8),gDeck=grid(20),gCar=grid(8);

const BASE={0:'#9aa977',4:'#9dab7d',1:'#c9bb84',2:'#98ab6d',3:'#92ab69',5:'#a3a097',6:'#a89d84',7:'#7fac58',8:'#6da553',9:'#e4d3a0',10:'#74a558',11:'#b08e68',12:'#86774f',13:'#8b8b8c',14:'#b5583f',15:'#56763c'};
const CROPS=['#d0c08c','#d8ca98','#b9b27c','#a5b275','#b39d7c','#bfab84','#9bad6c','#d6cb7c'];
export let grassMask,GW=1440,GH=1280;
function groundTexture(land,roads,size){
  const w=size,h=Math.round(size*HZ/HX),s=w/(2*HX),r=rng(3);
  const path=(g,p,k)=>{g.moveTo((p[0]+HX)*k,(p[1]+HZ)*k);for(let i=2;i<p.length;i+=2)g.lineTo((p[i]+HX)*k,(p[i+1]+HZ)*k);};
  const cv=canvas(w,h,g=>{
    g.fillStyle=BASE[0];g.fillRect(0,0,w,h);
    for(const [k,p,,holes] of land.land){
      let cx=0,cz=0;for(let i=0;i<p.length;i+=2){cx+=p[i];cz+=p[i+1];}cx/=p.length/2;cz/=p.length/2;const q=hash(cx,cz);
      g.beginPath();path(g,p,s);g.closePath();for(const o of holes||[]){path(g,o,s);g.closePath();}
      g.fillStyle=k===1?CROPS[q*CROPS.length|0]:BASE[k]||BASE[3];g.fill('evenodd');
      if(k===1||k===10||k===7||(k===3&&q>.5)){ // tramlines and mowing stripes
        g.save();g.clip('evenodd');let a=0,best=0;for(let i=0;i<p.length-2;i+=2){const l=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1]);if(l>best){best=l;a=Math.atan2(p[i+3]-p[i+1],p[i+2]-p[i]);}}
        g.translate((cx+HX)*s,(cz+HZ)*s);g.rotate(a);const st=(k===1?14:7)*s,R=1200*s;
        g.fillStyle=k===1?'rgba(70,50,10,.16)':'rgba(255,255,190,.13)';for(let y=-R;y<R;y+=st*2)g.fillRect(-R,y,2*R,k===1?Math.max(1.1,st*.18):st);g.restore();
      }
    }
    g.lineCap=g.lineJoin='round';
    for(const e of roads.edges){const c=roads.wid[e.c];if(c<1.6)continue;g.beginPath();path(g,e.p,s);g.lineWidth=Math.max(1,c*s);g.strokeStyle=c<3.2?'#b7a987':'#77777a';g.stroke();}
    for(const p of roads.rails){g.beginPath();path(g,p,s);g.lineWidth=Math.max(1,6*s);g.strokeStyle='#8c8276';g.stroke();}
    for(const [ww,p] of land.streams){g.beginPath();path(g,p,s);g.lineWidth=Math.max(1,ww*s*1.4);g.strokeStyle='#5d8078';g.stroke();}
    for(const p of land.water){g.beginPath();path(g,p,s);g.closePath();g.fillStyle='#4f7a80';g.fill();}
  });
  // where tufts of grass may grow
  const m=document.createElement('canvas');m.width=GW;m.height=GH;const g=m.getContext('2d',{willReadFrequently:true}),k=GW/(2*HX);
  g.fillStyle='#fff';g.fillRect(0,0,GW,GH);
  for(const [t,p] of land.land){if([5,6,9,11,13,14].includes(t)||t===1||t===10||t===15){g.beginPath();path(g,p,k);g.fillStyle=t===1?'#888':t===15?'#ccc':'#000';g.fill();}}
  g.strokeStyle='#000';for(const e of roads.edges){g.beginPath();path(g,e.p,k);g.lineWidth=(roads.wid[e.c]+5)*k;g.stroke();}
  for(const p of roads.rails){g.beginPath();path(g,p,k);g.lineWidth=12*k;g.stroke();}
  g.fillStyle='#000';for(const p of land.water){g.beginPath();path(g,p,k);g.fill();}
  const im=g.getImageData(0,0,GW,GH).data;grassMask=new Uint8Array(GW*GH);for(let i=0;i<grassMask.length;i++)grassMask[i]=im[i*4];
  const t=tex(cv,false);t.flipY=false;return t;
}
export const grassAt=(x,z)=>grassMask[clamp((z+HZ)*GW/(2*HX)|0,0,GH-1)*GW+clamp((x+HX)*GW/(2*HX)|0,0,GW-1)];

function terrainGeo(ci,cj,seg){
  const n=seg+1,step=CH/CELL/seg,i0=ci*CH/CELL,j0=cj*CH/CELL,P=new Float32Array((n*n+n*4)*3),N=new Int8Array((n*n+n*4)*3),V=new Float32Array((n*n+n*4)*2),I=[];
  let k=0;const put=(a,b,drop)=>{const i=i0+a*step,j=j0+b*step,x=i*CELL-HX,z=j*CELL-HZ;P[k*3]=x;P[k*3+1]=hAt(i,j)-drop;P[k*3+2]=z;const nx=hAt(i-1,j)-hAt(i+1,j),nz=hAt(i,j-1)-hAt(i,j+1),ny=2*CELL,l=Math.hypot(nx,ny,nz);N[k*3]=nx/l*127;N[k*3+1]=ny/l*127;N[k*3+2]=nz/l*127;V[k*2]=(x+HX)/(2*HX);V[k*2+1]=(z+HZ)/(2*HZ);return k++;};
  for(let b=0;b<n;b++)for(let a=0;a<n;a++)put(a,b,0);
  for(let b=0;b<seg;b++)for(let a=0;a<seg;a++){const q=b*n+a;I.push(q,q+n,q+1,q+1,q+n,q+n+1);}
  const D=seg===64?1.5:9;for(const s of[0,1,2,3]){const st=k;for(let a=0;a<n;a++)put(s===0||s===1?a:s===2?0:seg,s===0?0:s===1?seg:a,D);for(let a=0;a<seg;a++){const e=q=>s===0?q:s===1?seg*n+q:s===2?q*n:q*n+seg;const A=e(a),B=e(a+1),C=st+a,E=st+a+1;if(s===0||s===3)I.push(A,B,C,B,E,C);else I.push(A,C,B,B,C,E);}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3,true));g.setAttribute('uv',new T.BufferAttribute(V,2));g.setIndex(I);g.computeBoundingSphere();return g;
}

// ---------- bridges ----------
function makeDeck(pts,w){ // pts [[x,z,s]] with straight-line height between raised ends
  const top=(x,z)=>{let m=-1e9;for(let a=0;a<8;a++)m=Math.max(m,height(x+Math.cos(a*.785)*7,z+Math.sin(a*.785)*7));return Math.max(height(x,z),m-.6);};
  const L=pts[pts.length-1][2],a=top(pts[0][0],pts[0][1]),b=top(pts[pts.length-1][0],pts[pts.length-1][1]);
  for(const p of pts)p[3]=lerp(a,b,p[2]/L)+Math.sin(p[2]/L*Math.PI)*Math.min(.6,L*.01);
  const d={pts,w,L};for(const p of pts)for(const [u,v]of[[0,0],[9,0],[-9,0],[0,9],[0,-9]])gDeck.add(p[0]+u,p[1]+v,d);
  return d;
}
function segNear(x,z,ax,az,bx,bz){const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,t=l?clamp(((x-ax)*dx+(z-az)*dz)/l,0,1):0;return[Math.hypot(x-ax-dx*t,z-az-dz*t),t];}
// Ground height, standing on a bridge if one is underfoot.
export function ground(x,z,y){
  let g=height(x,z);const a=gDeck.at(x,z);
  if(a)for(const d of a)for(let i=0;i<d.pts.length-1;i++){const p=d.pts[i],q=d.pts[i+1],[r,t]=segNear(x,z,p[0],p[1],q[0],q[1]);if(r<d.w/2+1.6){const h=lerp(p[3],q[3],t);if(y===undefined||y>h-2.2)g=Math.max(g,h);}}
  return g;
}

// ---------- materials ----------
let M;
function waterMat(o){const m=new T.MeshPhongMaterial({color:0x3f6b74,specular:0xffffff,shininess:140,...o});m.userData.sky={value:new T.Color('#cfe0e6')};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uSky:m.userData.sky,uTime:U.time,uNoise:U.noise});s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;uniform vec3 uSky;uniform float uTime;uniform sampler2D uNoise;').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nvec2 rp=vec2(texture2D(uNoise,vWP.xz*.16+uTime*.02).r+texture2D(uNoise,vWP.zx*.37-uTime*.03).r-1.,texture2D(uNoise,vWP.zx*.19-uTime*.017).r-.5);vec3 wn=normalize(vec3(rp.x*.22,1.,rp.y*.22));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);')
    .replace('#include <opaque_fragment>','float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.2);outgoingLight=mix(outgoingLight,uSky,.18+.72*fr);\n#include <opaque_fragment>');};return m;}
function materials(land,roads,q){
  makeNoise();
  const brick=tex(canvas(256,256,(g,w)=>{g.fillStyle='#e6e0d8';g.fillRect(0,0,w,w);const r=rng(2);for(let y=0;y<32;y++)for(let x=-1;x<8;x++){const s=222+r()*33|0;g.fillStyle=`rgb(${s},${s-3},${s-6})`;g.fillRect(x*32+(y%2)*16+1,y*8+1,30.4,6.4);}}));
  const tiles=tex(canvas(256,256,(g,w)=>{const r=rng(4);for(let y=0;y<16;y++)for(let x=-1;x<12;x++){const s=208+r()*47|0,X=x*21.33+(y%2)*10.6,Y=y*16;g.fillStyle=`rgb(${s},${s},${s})`;g.fillRect(X,Y,21,16);g.fillStyle='rgba(0,0,0,.42)';g.fillRect(X,Y+13.5,22,2.5);g.fillRect(X+20,Y,1.3,16);}}));
  // window atlas: 4 columns by 2 rows
  const winCv=(lit)=>canvas(512,256,(g)=>{
    const pane=(x,y,w,h)=>{const l=g.createLinearGradient(x,y,x+w,y+h);if(lit){l.addColorStop(0,'#ffd98a');l.addColorStop(1,'#f0a848');}else{l.addColorStop(0,'#7c93a3');l.addColorStop(.5,'#3d4c58');l.addColorStop(1,'#26313a');}g.fillStyle=l;g.fillRect(x,y,w,h);if(!lit){g.fillStyle='rgba(255,255,255,.16)';g.beginPath();g.moveTo(x+w*.1,y+h);g.lineTo(x+w*.55,y);g.lineTo(x+w*.8,y);g.lineTo(x+w*.35,y+h);g.fill();}};
    const F=(i,j,fn)=>{g.save();g.translate(i*128,j*128);g.beginPath();g.rect(0,0,128,128);g.clip();fn();g.restore();};
    const fr=lit?'#cbb48c':'#f4f2ec';
    F(0,0,()=>{g.fillStyle=fr;g.fillRect(0,0,128,128);pane(9,10,51,104);pane(68,10,51,104);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,121,128,7);});
    F(1,0,()=>{g.fillStyle=fr;g.fillRect(0,0,128,128);for(let a=0;a<3;a++)for(let b=0;b<4;b++)pane(8+a*39,8+b*28,34,24);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,121,128,7);});
    F(2,0,()=>{g.fillStyle='#fff';g.fillRect(0,0,128,128);g.fillStyle='rgba(0,0,0,.18)';for(const [a,b,c,d]of[[16,46,40,72],[72,46,40,72]])g.fillRect(a,b,c,d);pane(16,10,96,28);g.fillStyle='#e8c35a';g.fillRect(108,70,9,9);});
    F(3,0,()=>{g.fillStyle='#fff';g.fillRect(0,0,128,128);g.fillStyle='rgba(0,0,0,.14)';for(let a=0;a<7;a++)g.fillRect(6,8+a*17,116,5);});
    F(0,1,()=>{g.fillStyle='#2c3338';g.fillRect(0,0,128,128);pane(5,16,56,106);pane(67,16,56,106);});
    F(1,1,()=>{g.fillStyle='#8d979d';g.fillRect(0,0,128,128);for(let a=0;a<4;a++)pane(4+a*31,6,27,116);});
    F(2,1,()=>{g.fillStyle='#9aa4a8';g.fillRect(0,0,128,128);g.fillStyle='rgba(0,0,0,.2)';for(let a=0;a<10;a++)g.fillRect(0,a*13,128,4);});
    F(3,1,()=>{g.fillStyle='#6b5a44';g.fillRect(0,0,128,128);pane(14,20,46,108);pane(68,20,46,108);});
  });
  const rail=tex(canvas(128,64,(g)=>{const r=rng(8);g.fillStyle='#8b8175';g.fillRect(0,0,128,64);for(let i=0;i<900;i++){const s=95+r()*75|0;g.fillStyle=`rgb(${s},${s-6},${s-14})`;g.fillRect(r()*128,r()*64,3,2);}g.fillStyle='#5b4a3c';for(let y=4;y<64;y+=16)g.fillRect(26,y,76,7);g.fillStyle='#d6d2cc';g.fillRect(41,0,4,64);g.fillRect(83,0,4,64);}));
  const LB=o=>new T.MeshLambertMaterial(o),off=k=>({polygonOffset:true,polygonOffsetFactor:-k,polygonOffsetUnits:-k*2});
  const wd=winCv(false),wl=winCv(true);
  M={
    ground:patch(LB({map:groundTexture(land,roads,q.ground)}),{detail:.34,ground:true}),
    verge:patch(LB({vertexColors:true,...off(1)}),{detail:.2,snow:.9}),
    road:patch(LB({vertexColors:true,...off(2)}),{detail:.22,snow:.45}),
    mark:patch(LB({vertexColors:true,...off(3)}),{snow:.4}),
    rail:patch(LB({map:rail,...off(2)}),{snow:.5}),
    wall:patch(LB({map:brick,vertexColors:true}),{snow:.9}),
    roof:patch(LB({map:tiles,vertexColors:true,side:T.DoubleSide}),{snow:1.1}),
    win:LB({map:tex(wd,false),vertexColors:true}),
    lit:LB({map:tex(wd,false),emissiveMap:tex(wl,false),emissive:0xffffff,emissiveIntensity:0,vertexColors:true}),
    solid:patch(LB({vertexColors:true}),{snow:1}),
    hedge:patch(LB({vertexColors:true}),{detail:.8,snow:.9}),
    leaf:patch(LB({vertexColors:true}),{detail:.35,snow:.85,sway:.012}),
    leafFar:patch(LB({vertexColors:true}),{detail:.3,snow:.8}),
    water:waterMat(off(3)),
    lamp:new T.MeshBasicMaterial({color:0xffe2a8})
  };
  W.M=M;
}

// ---------- buildings ----------
const BRICK=['#c08d76','#c6977d','#b98370','#caa388','#bd8f7e','#b27f6f'].map(col),PALE=['#efe8d8','#e9dfc8','#f3efe6','#dfe3e0','#ecdcc4'].map(col),FLINT=['#b5b0a3','#a8a69c'].map(col),STEEL=['#a9b4ba','#8c9aa5','#c2c5c4','#7e93a0'].map(col),
  RTILE=['#a87c6e','#9c7265','#b08676','#927469','#a47d6f'].map(col),SLATE=['#6c7078','#62666f','#777b82'].map(col),DOOR=['#1f4d3a','#7d1f24','#22385c','#e8e4d8','#2b2b2e','#5b7fa3','#c4a24a'].map(col),SHOP=['#1f4d3a','#7d1f24','#22385c','#2b2b2e','#b5652a','#5d3a66'].map(col),WHITE=[1,1,1],TIMBER=col('#4b3c30');
const uvw=(geo,a,b,c,d,colr,i,j)=>{const e=.004;geo.quad(a,b,c,d,colr,.25-e*2,.5-e*2,i*.25+e,(1-j)*.5+e);};
function building(b,G){
  const p=b.p,n=p.length/2,r=rng((b.p[0]*10|0)*31+(b.p[1]*10|0)*17+5),k=b.k;
  let lo=1e9,hi=-1e9,av=0,cx=0,cz=0;for(let i=0;i<n;i++){const y=height(p[2*i],p[2*i+1]);lo=Math.min(lo,y);hi=Math.max(hi,y);av+=y/n;cx+=p[2*i]/n;cz+=p[2*i+1]/n;}
  const y0=lerp(av,hi,.6),ye=y0+b.h,bot=lo-.4;b.y=y0;b.top=ye+2;b.cx=cx;b.cz=cz;
  const style=r();let wc,rc;
  if(k===1||k===4){wc=style<.66?BRICK[r()*6|0]:style<.93?PALE[r()*5|0]:FLINT[r()*2|0];rc=r()<.68?RTILE[r()*5|0]:SLATE[r()*3|0];}
  else if(k===3){wc=STEEL[r()*4|0];rc=STEEL[r()*3|0];}
  else if(k===5){wc=r()<.5?TIMBER:BRICK[2];rc=r()<.5?SLATE[1]:RTILE[1];}
  else if(k===7){wc=FLINT[0];rc=RTILE[1];}
  else if(k===9){wc=STEEL[1];rc=STEEL[0];}
  else{wc=style<.7?BRICK[r()*6|0]:PALE[r()*5|0];rc=r()<.5?SLATE[r()*3|0]:RTILE[r()*5|0];}
  if(b.n==='The White Hart Inn'){wc=col('#f6f3ea');rc=RTILE[0];}
  const area=(()=>{let s=0;for(let i=0;i<n;i++){const j=(i+1)%n;s+=p[2*i]*p[2*j+1]-p[2*j]*p[2*i+1];}return s/2;})();
  let longest=0,li=0;for(let i=0;i<n;i++){const j=(i+1)%n,l=Math.hypot(p[2*j]-p[2*i],p[2*j+1]-p[2*i+1]);if(l>longest){longest=l;li=i;}}
  const floors=Math.max(1,Math.round((b.h-.2)/2.7)),fh=b.h/floors,ornate=r()<.35;
  for(let i=0;i<n;i++){
    // walk so that the outside is on the correct hand
    let a=i,c=(i+1)%n;if(area>0){[a,c]=[c,a];}
    const ax=p[2*a],az=p[2*a+1],bx=p[2*c],bz=p[2*c+1],L=Math.hypot(bx-ax,bz-az);if(L<.05)continue;
    const pl=PALE.includes(wc);G.wall.quad([ax,bot,az],[bx,bot,bz],[bx,ye,bz],[ax,ye,az],wc,pl?0:L/2.4,pl?0:(ye-bot)/2.4,pl?.06:0,pl?.015:0);
    if(k===9||k===7&&L<3||L<1.7)continue;
    const dx=(bx-ax)/L,dz=(bz-az)/L,ox=-dz*-.04,oz=dx*-.04; // slightly proud of the wall
    const nx=-dz,nz=dx; // outward normal for this winding
    const put=(g,s,w,y,h,cc,u,v)=>{const x0=ax+dx*(s-w/2)+nx*.04,z0=az+dz*(s-w/2)+nz*.04,x1=x0+dx*w,z1=z0+dz*w;uvw(g,[x0,y,z0],[x1,y,z1],[x1,y+h,z1],[x0,y+h,z0],cc,u,v);};
    const lit=()=>r()<.42?G.lit:G.win;
    if(k===4){if(i===li||L>2.4&&L<3.6)put(G.win,L/2,Math.min(2.3,L*.8),y0,2,r()<.5?WHITE:DOOR[r()*7|0],3,0);continue;}
    if(k===7){const m=Math.max(1,Math.floor(L/3.6));for(let q=0;q<m;q++)put(lit(),(q+.5)*L/m,.95,y0+1.5,2.5,WHITE,1,0);continue;}
    if(k===5){if(L>5)put(G.win,L/2,3,y0,Math.min(3.4,b.h-.4),TIMBER,2,1);continue;}
    if(k===3){if(L>9){const m=Math.floor(L/9);for(let q=0;q<m;q++){const s=(q+.5)*L/m;if(r()<.4)put(G.win,s,3.6,y0,3.6,WHITE,2,1);else put(lit(),s,4,y0+b.h*.55,1.3,WHITE,1,1);}}continue;}
    const sp=k===1?3.1:3.3,m=Math.max(1,Math.floor(L/sp));
    for(let f=0;f<floors;f++)for(let q=0;q<m;q++){
      const s=(q+.5)*L/m,y=y0+f*fh;
      if(k===2&&f===0&&L>4){put(lit(),s,Math.min(3,L/m*.92),y+.35,2.1,WHITE,0,1);continue;}
      if(k===1&&f===0&&i===li&&q===(m>>1)){put(G.win,s,1,y,2.1,DOOR[r()*7|0],2,0);G.solid.box(ax+dx*s+nx*.5,y+2.35,az+dz*s+nz*.5,1.7,.12,1.1,rc,yawOf(nx,nz));continue;}
      if(k===6||k===8)put(lit(),s,Math.min(2.4,L/m*.8),y+.85,1.45,WHITE,1,1);
      else{const w=Math.min(k===1&&f===0?1.75:1.3,L-.6);put(lit(),s,w,y+.85,Math.min(1.25,fh-1.2),WHITE,ornate?1:0,0);}
    }
    if(k===2&&L>4&&i===li){const c2=SHOP[r()*6|0];G.solid.box((ax+bx)/2+nx*.12,y0+2.75,(az+bz)/2+nz*.12,L*.96,.55,.22,c2,yawOf(nx,nz));}
  }
  if(!b.r.length){ // flat roof with a parapet
    const v=[];for(let i=0;i<n;i++)v.push(new T.Vector2(p[2*i],p[2*i+1]));
    const f=T.ShapeUtils.triangulateShape(v,[]),c=k===3?rc:col('#7d7f80');
    for(const t of f){let q=t.map(i=>[p[2*i],ye-(k===3?0:.25),p[2*i+1]]);const s=(q[1][0]-q[0][0])*(q[2][2]-q[0][2])-(q[1][2]-q[0][2])*(q[2][0]-q[0][0]);if(s>0)q=[q[0],q[2],q[1]];G.solid.tri(...q,c);}
    b.top=ye;return;
  }
  let main=true;const pitch=k===3?.16:k===5?.55:k===7?1.05:.78;
  for(const [x,z,w,d,t] of b.r){
    const o=k===3?.1:.38,hw=w/2,hd=d/2,rise=Math.min(hd*pitch,k===7?6:4.6),co=Math.cos(t),s=Math.sin(t),P=(u,v,y)=>[x+u*co-v*s,y,z+u*s+v*co];
    const e=ye-o*pitch+.05,yr=ye+rise+.05;const sl=Math.hypot(hd+o,rise+o*pitch);
    const hip=k===1&&w>d*1.25&&hash(x,z)<.28?hd*.9:0; // some hipped roofs
    const A=P(-hw-o,-hd-o,e),B=P(hw+o,-hd-o,e),C=P(hw+o,hd+o,e),D=P(-hw-o,hd+o,e),R0=P(-hw-(hip?-hip:o),0,yr),R1=P(hw+(hip?-hip:o),0,yr);
    const uw=w/2.6,uh=sl/2.6;
    G.roof.quad(D,C,R1,R0,rc,uw,uh);G.roof.quad(B,A,R0,R1,rc,uw,uh);
    if(hip){G.roof.tri(A,D,R0,rc,[0,0],[d/2.6,0],[d/5.2,uh]);G.roof.tri(C,B,R1,rc,[0,0],[d/2.6,0],[d/5.2,uh]);}
    else{const z0=PALE.includes(wc)?0:1,tw=z0*d/2.4,th=z0*rise/2.4,g0=P(-hw,-hd,ye),g1=P(-hw,hd,ye),g2=P(-hw,0,ye+rise),h0=P(hw,hd,ye),h1=P(hw,-hd,ye),h2=P(hw,0,ye+rise);G.wall.tri(g0,g1,g2,wc,[0,0],[tw,0],[tw/2,th]);G.wall.tri(h0,h1,h2,wc,[0,0],[tw,0],[tw/2,th]);}
    G.solid.box(...(q=>[q[0],yr+.02,q[2]])(P(0,0,0)),Math.max(.5,w-(hip?2*hip:0)),.14,.26,rc.map(v=>v*.8),-t);
    b.top=Math.max(b.top,yr);
    if(k===1&&main&&r()<.72){const u=(r()<.5?-1:1)*(hip?0:hw-.7),c=P(u,0,0);G.wall.box(c[0],yr+.35,c[2],.95,1.7,.62,wc,-t);G.solid.box(c[0]-.0,yr+1.36,c[2],.26,.36,.26,col('#b5694a'),-t);}
    main=false;
  }
  if(b.n==='Holy Rood'){ // tower with a shingled spire at the west end
    const [x,z,w,,t]=b.r[0],co=Math.cos(t),s=Math.sin(t),e=[[x-co*w/2,z-s*w/2],[x+co*w/2,z+s*w/2]].sort((a,c)=>a[0]-c[0])[0],q=5.2,ty=y0+10.5;
    G.wall.box(e[0],(bot+ty)/2,e[1],q,ty-bot,q,FLINT[0],-t);
    const c=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,d])=>[e[0]+(a*co-d*s)*(q/2+.3),ty,e[1]+(a*s+d*co)*(q/2+.3)]),top=[e[0],ty+9.5,e[1]];
    for(let i=0;i<4;i++)G.roof.tri(c[(i+1)%4],c[i],top,col('#6d5a48'),[0,0],[2,0],[1,4]);
    for(let i=0;i<4;i++){const a=-t+i*Math.PI/2;G.solid.box(e[0]+Math.sin(a)*q/2,ty-2.2,e[1]+Math.cos(a)*q/2,1.3,2,.14,TIMBER,a);}
    G.solid.box(e[0],ty+10.2,e[1],.08,1.6,.08,col('#e2b94a'));G.solid.box(e[0],ty+10.4,e[1],.9,.1,.08,col('#e2b94a'));
    W.church={x:e[0],y:ty-2,z:e[1]};b.top=ty+9;
  }
}

// ---------- roads ----------
const ASPH=col('#55565a'),ASPH2=col('#606064'),PAVE=col('#a39f97'),GRIT=col('#b3a37e'),DIRT=col('#9a855c'),LINE=col('#f1efe6'),KERB=col('#c9c5bc'),VERGE=col('#8a9a5c'),YEL=col('#e6c33a'),CYC=col('#7a5a50');
function ribbon(bucket,layer,pts,off0,off1,c,lift,ys){ // strip between two sideways offsets along a resampled centreline
  for(let i=0;i<pts.length-1;i++){
    const a=pts[i],b=pts[i+1],G=bucket((a[0]+b[0])/2,(a[1]+b[1])/2)[layer],q=[];
    for(const[e,o]of[[a,off0],[b,off0],[b,off1],[a,off1]]){const x=e[0]+e[2]*o,z=e[1]+e[3]*o;q.push([x,(ys?ys(e,i):height(x,z))+lift,z]);}
    G.quad(q[3],q[2],q[1],q[0],c);
  }
}
export function resample(p,step){ // -> [x,z, side x, side z, distance], side points to the right of travel
  const o=[];let d=0;
  for(let i=0;i<p.length-2;i+=2){const dx=p[i+2]-p[i],dz=p[i+3]-p[i+1],l=Math.hypot(dx,dz);if(l<.01)continue;const m=Math.max(1,Math.ceil(l/step));for(let k=0;k<m;k++)o.push([p[i]+dx*k/m,p[i+1]+dz*k/m,-dz/l,dx/l,d+l*k/m]);d+=l;if(i+4>=p.length)o.push([p[i+2],p[i+3],-dz/l,dx/l,d]);}
  // mitre the joints
  for(let i=1;i<o.length-1;i++){const a=o[i-1],b=o[i];const sx=a[2]+b[2],sz=a[3]+b[3],l=Math.hypot(sx,sz);if(l>.4){const k=Math.min(1.5,2/l);b.m=[sx/l*k,sz/l*k];}}
  for(const e of o)if(e.m){e[2]=e.m[0];e[3]=e.m[1];}
  return o;
}
function buildRoads(R,bucket){
  const deg=new Uint8Array(R.nodes.length);for(const e of R.edges)if(R.wid[e.c]>3){deg[e.a]++;deg[e.b]++;}
  R.edges.forEach((e,ei)=>{
    const cls=R.cls[e.c],w=R.wid[e.c],foot=['footway','path','cycleway','bridleway','steps','track','pedestrian'].includes(cls);if(e.tu)return;
    const s=resample(e.p,4);if(s.length<2)return;e.s=s;e.len=s[s.length-1][4];
    for(let i=0;i<s.length-1;i++){const o={e,i};gRoad.add(s[i][0],s[i][1],o);for(const[u,v]of[[8,0],[-8,0],[0,8],[0,-8]])gRoad.add(s[i][0]+u,s[i][1]+v,o);}
    const hw=w/2,c=cls==='track'||cls==='bridleway'||cls==='path'?DIRT:cls==='footway'||cls==='steps'?col('#9a958c'):cls==='cycleway'?CYC:cls==='service'?ASPH2:ASPH;
    let br=null;
    if(e.br&&e.len>4){const a=e.br[0]*e.len,b=e.br[1]*e.len,mid=[];for(const q of s)if(q[4]>=a-.01&&q[4]<=b+.01)mid.push([q[0],q[1],q[4]-a]);
      let drop=0;if(mid.length>2){const h0=height(mid[0][0],mid[0][1]),h1=height(mid[mid.length-1][0],mid[mid.length-1][1]);for(const m of mid)drop=Math.max(drop,lerp(h0,h1,m[2]/(b-a))-height(m[0],m[1]));}
      if(mid.length>2&&drop>1&&b-a<140)br={d:makeDeck(mid,w+(foot?.6:3)),a,b};}
    const plain=br?s.filter(q=>q[4]<=br.a+.01):s,plain2=br?s.filter(q=>q[4]>=br.b-.01):null;
    for(const q of[plain,plain2]){if(!q||q.length<2)continue;
      if(!foot&&cls!=='service'&&cls!=='unknown'){const pv=cls==='residential'||cls==='living_street'||cls==='tertiary'&&true;const t=pv&&inTown(q[q.length>>1]),v=t?1.7:.8,k=t?PAVE:VERGE;ribbon(bucket,'verge',q,-hw-v,-hw+.12,k,.05);ribbon(bucket,'verge',q,hw-.12,hw+v,k,.05);if(t)for(const o of[-hw-.06,hw-.06])ribbon(bucket,'mark',q,o,o+.12,KERB,.1);}
      // two halves so the surface follows the camber of the hill
      ribbon(bucket,'road',q,-hw,0,c,.085);ribbon(bucket,'road',q,0,hw,c,.085);
      if(cls==='tertiary'||cls==='secondary'||cls==='primary'||cls==='trunk'||cls==='unclassified'&&w>5){
        const L0=q[0][4]+(deg[e.a]>2?6:0),L1=q[q.length-1][4]-(deg[e.b]>2?6:0);
        const fine=resample(q.flatMap(v=>[v[0],v[1]]),2),b0=q[0][4];
        const dash=fine.filter((_, i)=>1);for(let i=0;i<dash.length-1;i++){const d=dash[i][4]+b0;if(d<L0||d>L1)continue;if(((d/2)|0)%3===0)ribbon(bucket,'mark',[dash[i],dash[i+1]],-.06,.06,LINE,.12);}
        if(cls==='trunk'||cls==='primary'){ribbon(bucket,'mark',q,hw-.35,hw-.2,LINE,.12);ribbon(bucket,'mark',q,-hw+.2,-hw+.35,LINE,.12);}
      }
    }
    if(br){ // the deck itself, with parapets
      const m=s.filter(q=>q[4]>=br.a-.01&&q[4]<=br.b+.01),y=q=>{const P=br.d.pts,t=q[4]-br.a;for(let i=0;i<P.length-1;i++)if(t<=P[i+1][2]+.01)return lerp(P[i][3],P[i+1][3],clamp((t-P[i][2])/(P[i+1][2]-P[i][2]||1),0,1));return P[P.length-1][3];};
      const full=br.d.w/2;ribbon(bucket,'road',m,-full,full,foot?PAVE:c,.05,y);
      for(let i=0;i<m.length-1;i++)for(const sd of[-1,1]){const a=m[i],b=m[i+1],ax=a[0]+a[2]*full*sd,az=a[1]+a[3]*full*sd,bx=b[0]+b[2]*full*sd,bz=b[1]+b[3]*full*sd,ya=y(a),yb=y(b),L=Math.hypot(bx-ax,bz-az),G=bucket(ax,az);
        G.wall.box((ax+bx)/2,(ya+yb)/2+.1,(az+bz)/2,.3,2.1,L+.1,FLINT[1].map((v,j)=>[.62,.42,.34][j]),yawOf(bx-ax,bz-az));
        if(i%6===0&&ya-height(ax,az)>2)G.wall.box(ax-a[2]*sd,(ya+height(ax,az))/2-1,az-a[3]*sd,1.2,ya-height(ax,az)+2,1.2,BRICK[2]);}
      for(let i=0;i<m.length-1;i++){const a=m[i],b=m[i+1],G=bucket(a[0],a[1]).solid,P=(q,o)=>[q[0]+q[2]*o,y(q)-.7,q[1]+q[3]*o];G.quad(P(a,-full),P(b,-full),P(b,full),P(a,full),col('#77716a'));}
    }
  });
  // round off junctions
  R.nodes.forEach((n,i)=>{if(!deg[i])return;let w=0,c=ASPH;for(const j of (R.adj[i]||[])){const e=R.edges[j];if(e.br||e.tu)return;if(R.wid[e.c]>w&&R.wid[e.c]>3)w=R.wid[e.c];}if(!w||Math.abs(n[0])>HX-9||Math.abs(n[1])>HZ-9)return;const G=bucket(n[0],n[1]).road,h=w/2;for(let k=0;k<10;k++){const a=k/10*TAU,b=(k+1)/10*TAU,P=t=>{const x=n[0]+Math.cos(t)*h,z=n[1]+Math.sin(t)*h;return[x,height(x,z)+.087,z];};G.tri([n[0],height(n[0],n[1])+.087,n[1]],P(b),P(a),c);}});
  for(const p of R.rails){const s=resample(p,5);for(let i=0;i<s.length-1;i++){const a=s[i],b=s[i+1];if(Math.abs(a[0])>HX-5||Math.abs(a[1])>HZ-5)continue;const g=bucket(a[0],a[1]).rail,L=b[4]-a[4],q=(e,o)=>{const x=e[0]+e[2]*o,z=e[1]+e[3]*o;return[x,height(e[0],e[1])+.18,z];};g.quad(q(a,1.9),q(b,1.9),q(b,-1.9),q(a,-1.9),[1,1,1]);const k=g.count-4;// lay the texture across the track
      [[1,a],[1,b],[0,b],[0,a]].forEach(([u,e],j)=>{g.u[(k+j)*2]=u;g.u[(k+j)*2+1]=e[4]/2.6;});
      }}
}
const town=new Map(),tk=(x,z)=>Math.floor(x/45)*1000+Math.floor(z/45);
const inTown=q=>{let n=0;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)n+=town.get(tk(q[0]+a*45,q[1]+b*45))||0;return n>5;};
export function roadAt(x,z){ // nearest road: {d, e, w, name}
  const a=gRoad.at(x,z);if(!a)return null;let b=null;
  for(const o of a){const s=o.e.s,p=s[o.i],q=s[o.i+1],[d,t]=segNear(x,z,p[0],p[1],q[0],q[1]),w=W.R.wid[o.e.c],k=d-w/2;if(!b||k<b.k)b={k,d,w,e:o.e,i:o.i,t};}
  return b;
}

// ---------- collisions ----------
export function hitBuilding(x,z,r=.5,y=-1e9){ // returns push-out vector or null
  const a=gBld.at(x,z);if(!a)return null;
  for(const b of a){if(y>b.top||y>b.y+b.h+.4&&y>b.y+b.h)continue;const p=b.p,n=p.length;let ins=false,best=1e9,nx=0,nz=0;
    for(let i=0,j=n-2;i<n;j=i,i+=2){const ax=p[j],az=p[j+1],bx=p[i],bz=p[i+1];if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)ins=!ins;const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,t=l?clamp(((x-ax)*dx+(z-az)*dz)/l,0,1):0,ex=x-ax-dx*t,ez=z-az-dz*t,d=Math.hypot(ex,ez);if(d<best){best=d;nx=ex/(d||1);nz=ez/(d||1);}}
    if(ins)return{x:-nx*(best+r),z:-nz*(best+r),nx:-nx,nz:-nz,b};if(best<r)return{x:nx*(r-best),z:nz*(r-best),nx,nz,b};}
  return null;
}
export function hitTree(x,z,r=.4){for(const[u,v]of[[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const a=gTree.at(x+u,z+v);if(a)for(const t of a){const dx=x-t[0],dz=z-t[1],d=Math.hypot(dx,dz),m=r+t[2];if(d<m)return{x:dx/(d||1)*(m-d),z:dz/(d||1)*(m-d),nx:dx/(d||1),nz:dz/(d||1)};}}return null;}
export const addObstacle=(x,z,r)=>gTree.add(x,z,[x,z,r]);

// ---------- trees ----------
function treeGeos(){
  const ico=(d)=>new T.IcosahedronGeometry(1,d),r=rng(11);
  const wob=(g,a)=>{const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=1+a*(Math.sin(x*5.1+y*3.7)*.5+Math.sin(z*6.3-y*4.1)*.5);p.setXYZ(i,x*n,y*n,z*n);}g.computeVertexNormals();return g;};
  const shade=(lo,hi,y0,y1)=>{const a=col(lo),b=col(hi);return(x,y,z)=>{const t=clamp((y-y0)/(y1-y0),0,1)+(((Math.sin(x*9.7+z*7.9+y*5)*43758.5)%1+1)%1-.5)*.25;return a.map((v,i)=>lerp(v,b[i],clamp(t,0,1)));};};
  const trunk=(g,h,w,c='#5f4b39')=>g.add(new T.CylinderGeometry(w*.7,w,h,6,1),mat4(0,h/2,0),col(c));
  const oak=new Geo();trunk(oak,4.4,.36);const s1=shade('#2f4a22','#7ba043',3,11);
  for(const[x,y,z,s]of[[0,7.4,0,3.1],[1.9,6,.6,2.2],[-1.8,6.3,-.7,2.3],[.3,5.8,-2,2.1],[-.4,5.7,2,2.1],[.8,9,-.4,2]])oak.add(wob(ico(1),.16),mat4(x,y,z,s,s*.84,s,0,r()*6),s1);
  const tall=new Geo();trunk(tall,5,.3,'#8d857a');const s2=shade('#3b5a28','#93b052',3,14);
  for(const[x,y,z,s]of[[0,6,0,2.2],[.6,8.6,.3,2.2],[-.5,10.6,-.2,1.8],[.1,12.4,.1,1.2],[-.9,7.4,.8,1.5]])tall.add(wob(ico(1),.14),mat4(x,y,z,s,s*1.1,s,0,r()*6),s2);
  const fir=new Geo();trunk(fir,3,.26,'#4f3a2c');const s3=shade('#1f3826','#4d7145',1.5,13);
  for(let i=0;i<5;i++)fir.add(new T.ConeGeometry(2.7-i*.48,3.6-i*.25,8),mat4(0,3.4+i*2.1,0,1,1,1,0,i),s3);
  const bush=new Geo();trunk(bush,2,.22);const s4=shade('#38572a','#8fb04e',1,8);
  for(const[x,y,z,s]of[[0,4.2,0,2.4],[1.1,3.3,.5,1.6],[-1,3.4,-.6,1.7]])bush.add(wob(ico(1),.16),mat4(x,y,z,s,s*.9,s,0,r()*6),s4);
  const far=(y,sx,sy,sh,cone)=>{const g=new Geo();g.add(cone?new T.ConeGeometry(1,2,5):wob(ico(0),.05),mat4(0,y,0,sx,sy,sx),sh);return g;};
  const sm=g=>{const b=g.build();return b;};
  return[[sm(oak),sm(far(6.3,3.9,3.7,s1))],[sm(tall),sm(far(8.2,2.4,5.2,s2))],[sm(fir),sm(far(6.6,2.6,5.6,s3,true))],[sm(bush),sm(far(3.7,2.5,2.4,s4))]];
}

// ---------- assembling ----------
const LAYERS=['verge','road','mark','rail','wall','roof','solid','hedge','win','lit'];
export async function buildWorld(scene,D,q,progress){
  const {roads:R,buildings:B,land:L,trees:TR}=D;W.R=R;W.B=B;W.L=L;W.q=q;
  R.adj={};R.edges.forEach((e,i)=>{(R.adj[e.a]??=[]).push(i);(R.adj[e.b]??=[]).push(i);});
  await progress('Painting the fields');materials(L,R,q);
  // skip mapped houses that the ultimate pitch would sit on
  const geos=new Map(),key=(x,z)=>clamp((z+HZ)/CH|0,0,NZ-1)*NX+clamp((x+HX)/CH|0,0,NX-1);
  const bucket=(x,z)=>{const k=key(x,z);let g=geos.get(k);if(!g){g={};for(const l of LAYERS)g[l]=new Geo();geos.set(k,g);}return g;};
  await progress('Laying the roads');for(const b of B){const k=tk(b.p[0],b.p[1]);town.set(k,(town.get(k)||0)+1);}buildRoads(R,bucket);
  await progress('Building the houses');
  let t0=performance.now();
  for(let i=0;i<B.length;i++){const b=B[i];building(b,bucket(b.p[0],b.p[1]));let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let k=0;k<b.p.length;k+=2){x0=Math.min(x0,b.p[k]);x1=Math.max(x1,b.p[k]);z0=Math.min(z0,b.p[k+1]);z1=Math.max(z1,b.p[k+1]);}for(let x=x0-3;x<x1+23;x+=20)for(let z=z0-3;z<z1+23;z+=20)gBld.add(Math.min(x,x1+3),Math.min(z,z1+3),b);
    if(performance.now()-t0>60){await progress('Building the houses',i/B.length);t0=performance.now();}}
  await progress('Planting hedges');
  const hc=[col('#4c6b30'),col('#5a7a38'),col('#3f5c2c')];
  for(const p of L.hedges){const h=1.25+hash(p[0],p[1])*.8,c=hc[hash(p[1],p[0])*3|0],s=resample(p,5);
    for(let i=0;i<s.length-1;i++){const a=s[i],b=s[i+1],G=bucket(a[0],a[1]).hedge,w=.55,ya=height(a[0],a[1]),yb=height(b[0],b[1]),ha=h*(.85+.3*hash(a[0],a[1])),hb=h*(.85+.3*hash(b[0],b[1])),d=c.map(v=>v*.6),t=c.map(v=>v*1.2);
      const P=(e,o,y)=>[e[0]+e[2]*o,y,e[1]+e[3]*o];
      const side=(o,flip)=>{const q=[P(a,o*1.15,ya-.3),P(b,o*1.15,yb-.3),P(b,o*.8,yb+hb),P(a,o*.8,ya+ha)];const k=G.count;if(flip)G.quad(q[1],q[0],q[3],q[2],c);else G.quad(...q,c);for(const j of[0,1])for(let m=0;m<3;m++)G.c[(k+j)*3+m]=d[m];};
      side(w,true);side(-w,false);G.quad(P(a,-w*.8,ya+ha),P(b,-w*.8,yb+hb),P(b,w*.8,yb+hb),P(a,w*.8,ya+ha),t);}}
  furniture(L,R,bucket);
  W.parkedCars=parked(R);
  await progress('Growing the trees');
  const tg=treeGeos(),per=new Map();
  for(let i=0;i<TR.length;i+=4){const x=TR[i]/4,z=TR[i+1]/4,k=key(x,z);if(!per.has(k))per.set(k,[[],[],[],[]]);per.get(k)[TR[i+2]].push(x,z,TR[i+3]/50);gTree.add(x,z,[x,z,.3]);}
  const m4=new T.Matrix4(),Q=new T.Quaternion(),Y=new T.Vector3(0,1,0),V=new T.Vector3(),S=new T.Vector3(),CC=new T.Color();
  await progress('Raising the hills');
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
    const k=j*NX+i,c={x:i*CH-HX+CH/2,z:j*CH-HZ+CH/2,i,j,lod:[],near:new T.Group(),far:new T.Group(),mid:new T.Group(),tn:new T.Group(),tf:new T.Group()};
    c.group=new T.Group();scene.add(c.group);c.group.add(c.near,c.mid,c.far,c.tn,c.tf);
    for(const seg of[64,16,8]){const m=new T.Mesh(terrainGeo(i,j,seg),M.ground);m.receiveShadow=true;m.visible=false;c.group.add(m);c.lod.push(m);}
    const g=geos.get(k);if(g)for(const l of LAYERS){if(!g[l].count)continue;const m=new T.Mesh(g[l].build(),M[l]);m.receiveShadow=l!=='win'&&l!=='lit';m.castShadow=l==='wall'||l==='roof'||l==='solid'||l==='hedge';m.renderOrder={verge:1,road:2,rail:2,mark:3}[l]||0;(l==='wall'||l==='roof'||l==='road'||l==='hedge'?c.mid:c.near).add(m);}
    const t=per.get(k);if(t)t.forEach((a,s)=>{const n=a.length/3;if(!n)return;for(const f of[0,1]){const im=new T.InstancedMesh(tg[s][f],f?M.leafFar:M.leaf,n);for(let o=0;o<n;o++){const x=a[o*3],z=a[o*3+1],sc=a[o*3+2],h=hash(x,z);m4.compose(V.set(x,height(x,z)-.15,z),Q.setFromAxisAngle(Y,h*TAU),S.set(sc,sc*(.88+h*.3),sc));im.setMatrixAt(o,m4);const v=.82+h*.36;CC.setRGB(v*(1+.12*(h-.5)),v,v*.92);im.setColorAt(o,CC);}im.castShadow=!f;im.receiveShadow=!f;im.computeBoundingSphere();(f?c.tf:c.tn).add(im);}});
    geos.delete(k);W.chunks.push(c);
    if(k%40===0)await progress('Raising the hills',k/(NX*NZ));
  }
  water(scene,L);wires(scene,L);
}
function water(scene,L){
  const G=new Geo();
  for(const p of L.water){const v=[];let y=1e9;for(let i=0;i<p.length;i+=2){v.push(new T.Vector2(p[i],p[i+1]));y=Math.min(y,height(p[i],p[i+1]));}
    for(const t of T.ShapeUtils.triangulateShape(v,[])){let q=t.map(i=>[v[i].x,Math.max(y+.12,height(v[i].x,v[i].y)+.02),v[i].y]);const s=(q[1][0]-q[0][0])*(q[2][2]-q[0][2])-(q[1][2]-q[0][2])*(q[2][0]-q[0][0]);if(s>0)q=[q[0],q[2],q[1]];G.tri(...q,[1,1,1]);}}
  for(const[w,p]of L.streams)ribbon(()=>({w:G}),'w',resample(p,4),-w/2,w/2,[1,1,1],.08);
  const m=new T.Mesh(G.build(),M.water);m.renderOrder=1;m.receiveShadow=true;scene.add(m);
}
function wires(scene,L){
  const pts=[];const arm=(x,z,k,o,ax,az)=>[x+ax*o,height(x,z)+(k?26:7.6),z+az*o];
  for(const[k,p]of L.wires)for(let i=0;i<p.length-2;i+=2){const dx=p[i+2]-p[i],dz=p[i+3]-p[i+1],l=Math.hypot(dx,dz)||1;for(const o of k?[-5,0,5]:[-.6,.6]){const a=arm(p[i],p[i+1],k,o,-dz/l,dx/l),b=arm(p[i+2],p[i+3],k,o,-dz/l,dx/l);let q=a;for(let s=1;s<=8;s++){const t=s/8,n=[lerp(a[0],b[0],t),lerp(a[1],b[1],t)-Math.sin(t*Math.PI)*l*.025,lerp(a[2],b[2],t)];pts.push(...q,...n);q=n;}}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));const m=new T.LineSegments(g,new T.LineBasicMaterial({color:0x33383c,transparent:true,opacity:.55}));scene.add(m);
}
function furniture(L,R,bucket){
  const IRON=col('#3a4044'),RED=col('#c4161c'),WOOD=col('#8a6a48'),GAL=col('#9aa2a6');W.lamps=[];W.stops=[];
  for(const f of L.furn){const{x,z}=f,y=height(x,z),a=(f.a||0),G=bucket(x,z).solid,sx=Math.sin(a),sz=Math.cos(a);
    if(f.k===0){G.box(x,y+3,z,.13,6,.13,GAL);G.box(x+sx*.6,y+6,z+sz*.6,.09,.09,1.3,GAL,a);G.box(x+sx*1.15,y+5.95,z+sz*1.15,.26,.12,.55,col('#e9e4cf'),a);W.lamps.push([x+sx*1.15,y+5.9,z+sz*1.15]);addObstacle(x,z,.1);}
    else if(f.k===1){const c=new T.CylinderGeometry(.24,.24,1.35,12);G.add(c,mat4(x,y+.7,z),RED);G.add(new T.CylinderGeometry(.29,.29,.1,12),mat4(x,y+1.42,z),RED);G.add(new T.SphereGeometry(.26,10,5,0,TAU,0,1.57),mat4(x,y+1.46,z,1,.5,1),RED);G.box(x,y+.08,z,.52,.16,.52,[.05,.05,.05]);G.box(x+sx*.23,y+1.1,z+sz*.23,.26,.05,.05,[.05,.05,.05],a);G.box(x+sx*.235,y+.85,z+sz*.235,.2,.24,.03,[.95,.95,.9],a);addObstacle(x,z,.3);}
    else if(f.k===2){G.box(x,y+1.3,z,.08,2.6,.08,GAL);G.box(x,y+2.4,z,.5,.6,.06,col('#d5282c'),a+1.57);if(f.n){W.stops.push(f);}addObstacle(x,z,.1);}
    else if(f.k===3){G.box(x,y+.45,z,1.6,.08,.45,WOOD,a);G.box(x-sx*.22,y+.8,z-sz*.22,1.6,.4,.06,WOOD,a);G.box(x,y+.2,z,1.3,.4,.1,IRON,a);}
    else if(f.k===4){G.box(x,y+4,z,.24,8,.24,col('#6b5644'));G.box(x,y+7.6,z,1.7,.12,.12,col('#6b5644'));addObstacle(x,z,.15);}
    else if(f.k===5){for(const[u,v]of[[1,1],[1,-1],[-1,1],[-1,-1]]){let p=null;for(const[h,w]of[[0,3],[12,1.7],[20,.8],[34,.15]]){const q=[x+u*w,y+h,z+v*w];if(p){const e=.09,G2=G;for(const o of[[e,0],[0,e]])G2.quad([p[0]-o[0],p[1],p[2]-o[1]],[p[0]+o[0],p[1],p[2]+o[1]],[q[0]+o[0],q[1],q[2]+o[1]],[q[0]-o[0],q[1],q[2]-o[1]],GAL),G2.quad([p[0]+o[0],p[1],p[2]+o[1]],[p[0]-o[0],p[1],p[2]-o[1]],[q[0]-o[0],q[1],q[2]-o[1]],[q[0]+o[0],q[1],q[2]+o[1]],GAL);}p=q;}}
      for(const[h,w]of[[20,8],[26,11],[32,7]])G.box(x,y+h,z,w,.22,.3,GAL,.6);for(const[h,w]of[[6,4.7],[12,3.4],[16,2.5],[20,1.7]]){G.box(x,y+h,z,w,.1,w*.98,GAL.map(v=>v*.9));}addObstacle(x,z,2);}
    else if(f.k===6){G.box(x,y+.5,z,.14,1,.14,IRON);}
    else if(f.k===7){G.box(x,y+.45,z,.45,.9,.45,IRON);}
    else if(f.k===9){G.box(x,y+.6,z,2.4,.1,.08,WOOD,hash(x,z)*3);}
  }
  W.lampMesh=null;
}
export function carGeo(paint){
  const g=new Geo(),B=typeof paint==='string'?col(paint):paint,K=[.07,.08,.1],GL=[.16,.21,.26],y=[.32,.78,.92,1.42];
  const prof=[[-2.05,.32],[-2.1,.72],[-1.95,.86],[-.95,.96],[-.35,1.42],[1.2,1.45],[1.85,1.0],[2.08,.92],[2.08,.32]]; // z,y with the bonnet at -z
  const w=.86;for(let i=0;i<prof.length;i++){const a=prof[i],b=prof[(i+1)%prof.length],in_=v=>v>1.05?.68:w,gl=(i===3||i===5);g.quad([in_(a[1]),a[1],a[0]],[-in_(a[1]),a[1],a[0]],[-in_(b[1]),b[1],b[0]],[in_(b[1]),b[1],b[0]],gl?GL:B);}
  for(const s of[-1,1]){const P=(z,yy)=>[s*(yy>1.05?.68:w),yy,z],q=(a,b,c,d,cc)=>s>0?g.quad(a,b,c,d,cc):g.quad(b,a,d,c,cc);
    q(P(2.08,.32),P(-2.05,.32),P(-2.1,.72),P(2.08,.92),B);q(P(2.08,.92),P(-2.1,.72),P(-.95,.96),P(1.85,1.0),B);q(P(1.85,1.0),P(-.95,.96),P(-.35,1.42),P(1.2,1.45),GL);
    for(const z of[-1.3,1.3])g.add(new T.CylinderGeometry(.33,.33,.22,12),mat4(s*.79,.33,z,1,1,1,0,0,Math.PI/2),K);
    g.box(s*.6,.68,-2.09,.32,.14,.06,[1,1,.9]);g.box(s*.62,.78,2.09,.3,.14,.06,[.75,.05,.05]);}
  return g.build();
}
const PAINT=['#c8ccd0','#25282c','#f2f2ef','#7a1f22','#22406e','#5b6770','#2f5a46','#b9b4a6','#16181b','#8aa0b5'];
function parked(R){
  const r=rng(21),o=[];
  for(const e of R.edges){const c=R.cls[e.c];if(c!=='residential'||!e.s||e.len<30)continue;for(let d=12;d<e.len-12;d+=9+r()*26){if(r()<.55)continue;const q=e.s.find(v=>v[4]>=d);if(!q)continue;const sd=r()<.5?-1:1,off=R.wid[e.c]/2+.35,x=q[0]+q[2]*off*sd,z=q[1]+q[3]*off*sd;if(hitBuilding(x,z,2))continue;o.push([x,z,Math.atan2(-q[3],q[2])+(sd>0?0:Math.PI),r()*PAINT.length|0]);}}
  return o;
}
export function placeCars(scene){
  const by=PAINT.map(()=>[]);for(const c of W.parkedCars)by[c[3]].push(c);W.carGeos=PAINT.map(p=>carGeo(p));W.carMat=patch(new T.MeshLambertMaterial({vertexColors:true}),{snow:.9});const n=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion(),q2=new T.Quaternion(),m=new T.Matrix4();
  // split by map quarter so off-screen cars are skipped
  by.forEach((a,i)=>{const cells=new Map();for(const c of a){const k=((c[0]+HX)/960|0)*10+((c[1]+HZ)/960|0);(cells.get(k)||cells.set(k,[]).get(k)).push(c);}
    for(const cs of cells.values()){const im=new T.InstancedMesh(W.carGeos[i],W.carMat,cs.length);cs.forEach((c,j)=>{q.setFromUnitVectors(up,normal(c[0],c[1],n)).multiply(q2.setFromAxisAngle(up,c[2]));im.setMatrixAt(j,m.compose(new T.Vector3(c[0],height(c[0],c[1])+.05,c[1]),q,new T.Vector3(1,1,1)));for(const o of[-1.2,0,1.2]){addObstacle(c[0]-Math.sin(c[2])*o,c[1]-Math.cos(c[2])*o,.85);}});im.castShadow=im.receiveShadow=true;im.computeBoundingSphere();scene.add(im);(W.carMeshes??=[]).push(im);}});
}
// Choose detail for each tile by distance from the camera.
export function updateLOD(cx,cz){
  const q=W.q;
  for(const c of W.chunks){const dx=Math.max(0,Math.abs(cx-c.x)-CH/2),dz=Math.max(0,Math.abs(cz-c.z)-CH/2),d=Math.hypot(dx,dz);
    const l=d<q.near?0:d<1100?1:2;c.lod.forEach((m,i)=>m.visible=i===l);c.near.visible=d<q.near;c.mid.visible=d<q.mid;const tn=d<q.trees;c.tn.visible=tn;c.tf.visible=!tn&&d<q.far;c.group.visible=d<q.far;}
}
