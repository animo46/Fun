import * as T from './vendor/three.module.min.js';
export {T};
export const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, TAU=Math.PI*2;
export const damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
export const wrap=a=>{a=(a+Math.PI)%TAU;return a<0?a+Math.PI:a-Math.PI;};
export const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
// Deterministic random numbers, so the village looks the same every visit.
export function rng(seed){let s=seed>>>0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
export const hash=(x,z)=>rng((Math.round(x*7)*73856093)^(Math.round(z*7)*19349663))();
export const col=h=>{const c=new T.Color(h);return[c.r,c.g,c.b];};
// Facing convention everywhere: yaw 0 looks along -z (north).
export const fwd=y=>[-Math.sin(y),-Math.cos(y)], yawOf=(dx,dz)=>Math.atan2(-dx,-dz);

// Triangle collector.
export class Geo{
  constructor(){this.p=[];this.n=[];this.u=[];this.c=[];this.i=[];}
  get count(){return this.p.length/3;}
  v(x,y,z,nx,ny,nz,u,v,c){this.p.push(x,y,z);this.n.push(nx,ny,nz);this.u.push(u,v);this.c.push(c[0],c[1],c[2]);return this.p.length/3-1;}
  // corners counter-clockwise seen from outside; uv gives the size in metres
  quad(a,b,c,d,col,uw=1,uh=1,u0=0,v0=0){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;
    const i=this.v(...a,nx,ny,nz,u0,v0,col);this.v(...b,nx,ny,nz,u0+uw,v0,col);this.v(...c,nx,ny,nz,u0+uw,v0+uh,col);this.v(...d,nx,ny,nz,u0,v0+uh,col);
    this.i.push(i,i+1,i+2,i,i+2,i+3);
  }
  tri(a,b,c,col,uva=[0,0],uvb=[1,0],uvc=[0,1]){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;
    const i=this.v(...a,nx,ny,nz,...uva,col);this.v(...b,nx,ny,nz,...uvb,col);this.v(...c,nx,ny,nz,...uvc,col);this.i.push(i,i+1,i+2);
  }
  // axis-aligned box, optionally turned by yaw about its centre
  box(cx,cy,cz,w,h,d,c,yaw=0){
    const co=Math.cos(yaw),s=Math.sin(yaw),P=(x,y,z)=>[cx+x*co+z*s,cy+y,cz-x*s+z*co];w/=2;h/=2;d/=2;
    const q=(a,b,e,f)=>this.quad(P(...a),P(...b),P(...e),P(...f),c);
    q([-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d]);q([w,-h,-d],[-w,-h,-d],[-w,h,-d],[w,h,-d]);
    q([w,-h,d],[w,-h,-d],[w,h,-d],[w,h,d]);q([-w,-h,-d],[-w,-h,d],[-w,h,d],[-w,h,-d]);
    q([-w,h,d],[w,h,d],[w,h,-d],[-w,h,-d]);q([-w,-h,-d],[w,-h,-d],[w,-h,d],[-w,-h,d]);
  }
  // merge a three geometry with a transform
  add(g,m,c){
    const b=g.index?g.toNonIndexed():g,p=b.attributes.position,n=b.attributes.normal,v=new T.Vector3(),k=new T.Matrix3().getNormalMatrix(m);
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m);const x=v.x,y=v.y,z=v.z;v.fromBufferAttribute(n,i).applyMatrix3(k).normalize();this.i.push(this.v(x,y,z,v.x,v.y,v.z,0,0,typeof c==='function'?c(x,y,z):c));}
    return this;
  }
  build(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    const n=new Int8Array(this.n.length);for(let i=0;i<n.length;i++)n[i]=Math.round(this.n[i]*127);
    g.setAttribute('normal',new T.BufferAttribute(n,3,true));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2));
    const c=new Uint8Array(this.c.length);for(let i=0;i<c.length;i++)c[i]=Math.min(255,Math.round(this.c[i]*255));
    g.setAttribute('color',new T.BufferAttribute(c,3,true));
    g.setIndex(this.count>65535?new T.Uint32BufferAttribute(this.i,1):new T.Uint16BufferAttribute(this.i,1));
    g.computeBoundingSphere();return g;
  }
}
export const mat4=(x,y,z,sx=1,sy=sx,sz=sx,rx=0,ry=0,rz=0)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(sx,sy,sz));

export function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d',{willReadFrequently:false}),w,h);return c;}
export function tex(c,rep=true,srgb=true){const t=new T.CanvasTexture(c);if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;}

// Shared shader state: snow cover, wind, night.
export const U={snow:{value:0},time:{value:0},night:{value:0},wet:{value:0},noise:{value:null},eye:{value:new T.Vector3()}};
export function makeNoise(){
  const n=256,r=rng(5),lat=[8,16,32,64].map(s=>({s,g:Float32Array.from({length:s*s},r)}));
  const d=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){let v=0,a=.5;for(const{s,g}of lat){const fx=x/n*s,fy=y/n*s,i=fx|0,j=fy|0,u=fx-i,w=fy-j,uu=u*u*(3-2*u),ww=w*w*(3-2*w),q=(a,b)=>g[(b%s)*s+a%s];v+=a*lerp(lerp(q(i,j),q(i+1,j),uu),lerp(q(i,j+1),q(i+1,j+1),uu),ww);a*=.5;}
    const k=(y*n+x)*4;d[k]=v/.9375*255;d[k+1]=r()*255;d[k+2]=r()*255;d[k+3]=255;}
  const t=new T.DataTexture(d,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;U.noise.value=t;return t;
}
// Adds snow, wind sway and ground detail to a stock three material.
export function patch(m,{snow=1,sway=0,detail=0,ground=false,up=false}={}){
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{uSnow:U.snow,uTime:U.time,uNoise:U.noise,uEye:U.eye});
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
varying vec3 vWN;varying vec3 vWP;uniform float uTime;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vec4 wpp=vec4(position,1.);vec3 wnn=normal;
#ifdef USE_INSTANCING
wpp=instanceMatrix*wpp;wnn=mat3(instanceMatrix)*wnn;
#endif
wpp=modelMatrix*wpp;vWN=normalize(mat3(modelMatrix)*wnn);
${sway?`float sw=${sway.toFixed(3)}*max(position.y,0.);transformed.x+=sin(uTime*1.7+wpp.x*.15+wpp.z*.11)*sw;transformed.z+=cos(uTime*1.3+wpp.z*.17)*sw;`:''}
vWP=wpp.xyz;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vWN;varying vec3 vWP;uniform float uSnow;uniform sampler2D uNoise;uniform vec3 uEye;`).replace('#include <color_fragment>',`#include <color_fragment>
{float far=clamp(1.-distance(vWP,uEye)/260.,0.,1.);
vec4 nA=texture2D(uNoise,vWP.xz*.013);vec4 nB=texture2D(uNoise,vWP.xz*.11);vec4 nC=texture2D(uNoise,vWP.xz*.9);
${detail?`diffuseColor.rgb*=1.+${detail.toFixed(3)}*((nA.r-.5)*.9+(nB.r-.5)*1.1*(.3+.7*far)+(nC.r-.5)*1.6*far);`:''}
${ground?`float gr=smoothstep(.0,.06,diffuseColor.g-max(diffuseColor.r,diffuseColor.b)*.93);diffuseColor.rgb*=1.+gr*far*(nC.g-.5)*.28;`:''}
float sn=uSnow*${snow.toFixed(2)}*smoothstep(.32,.72,normalize(vWN).y+(nB.r-.5)*.35);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97)*(.93+.14*nB.r),clamp(sn,0.,1.));}`);
    if(up)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);');
  };
  m.customProgramCacheKey=()=>['p',snow,sway,detail,ground,up].join();
  return m;
}
