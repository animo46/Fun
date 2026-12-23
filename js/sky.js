// Sky dome, sun, weather presets, snow and rain of leaves, and the grass around the camera.
import {T,U,lerp,clamp,rng,col,TAU,Geo,patch} from './util.js';
import {height,grassAt,W} from './world.js';
export const MOODS={
  summer:{name:'Summer evening',sun:[-.62,.42,.45],sunC:'#ffeccc',sunI:2.9,top:'#3f7fc4',hor:'#cfe0e6',gl:'#ffd9a0',amb:1.6,sky:'#bcd2ea',gnd:'#a39c86',fog:'#c3d6dd',fogD:[500,3900],cloud:.45,night:0,snow:0,wind:[2.2,-1.2],exp:1.0},
  morning:{name:'Misty morning',sun:[.8,.24,.2],sunC:'#ffd2a0',sunI:2.5,top:'#7fa6c9',hor:'#f2dcc4',gl:'#ffc48a',amb:1.45,sky:'#c3cfdd',gnd:'#8f8a6d',fog:'#e6d9c9',fogD:[60,1500],cloud:.3,night:0,snow:0,wind:[.5,.3],exp:1.02},
  snow:{name:'Snowy Christmas',sun:[-.5,.34,.62],sunC:'#ffe9d2',sunI:2.1,top:'#8fa9c4',hor:'#e9e6e6',gl:'#ffe3c8',amb:1.45,sky:'#c8d6e8',gnd:'#b8bcc8',fog:'#dfe3ea',fogD:[120,2300],cloud:.75,night:.15,snow:1,wind:[1.2,.8],exp:.92,flakes:true},
  dusk:{name:'Blustery dusk',sun:[-.86,.11,.3],sunC:'#ff9a58',sunI:2.4,top:'#33406f',hor:'#f0a071',gl:'#ff7a3c',amb:1.7,sky:'#b0acc8',gnd:'#8a746a',fog:'#c79a88',fogD:[300,3300],cloud:.6,night:.6,snow:0,wind:[5.5,-3],exp:1.05},
  night:{name:'Clear night',sun:[.4,.62,.35],sunC:'#a9c0ff',sunI:1.1,top:'#070d22',hor:'#24304f',gl:'#8fa6dd',amb:1.15,sky:'#6a80b8',gnd:'#30384a',fog:'#1a2440',fogD:[200,2600],cloud:.25,night:1,snow:0,wind:[1,1],exp:1.15}
};
export class Sky{
  constructor(scene,renderer,q){
    this.scene=scene;this.r=renderer;this.q=q;
    this.u={top:{value:new T.Color()},hor:{value:new T.Color()},gl:{value:new T.Color()},sun:{value:new T.Vector3(0,1,0)},cloud:{value:.5},time:U.time,night:{value:0},noise:U.noise};
    this.dome=new T.Mesh(new T.SphereGeometry(5000,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,fog:false,uniforms:this.u,
      vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader:`varying vec3 d;uniform vec3 top,hor,gl,sun;uniform float cloud,time,night;uniform sampler2D noise;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec3 n=normalize(d);float y=max(n.y,0.);float s=max(dot(n,sun),0.);
vec3 c=mix(hor,top,pow(y,.48));c+=gl*(pow(s,6.)*.28*(1.-y)+pow(s,48.)*.4)*(1.-night*.8);
c+=mix(vec3(1.,.93,.78),vec3(.85,.9,1.),night)*smoothstep(.99955,.99985,s)*mix(6.,1.6,night);
if(night>.5){vec2 g=vec2(atan(n.z,n.x)*160.,n.y*190.);vec2 id=floor(g);float k=h(id);vec2 f=fract(g)-.5;c+=smoothstep(.12,.0,length(f))*step(.965,k)*(night-.5)*2.*(.4+.6*h(id+3.))*smoothstep(.02,.2,n.y);}
if(n.y>.015){vec2 q=n.xz/(n.y+.12)*.09+time*.0011;float a=texture2D(noise,q).r*.6+texture2D(noise,q*2.7+.3).r*.28+texture2D(noise,q*7.1).r*.12;
float m=smoothstep(1.-cloud*.86,1.22-cloud*.6,a+.22);float lit=texture2D(noise,q+sun.xz*.012).r;vec3 cc=mix(hor*1.08+gl*.16,mix(hor,top,.55)*.82,smoothstep(.45,.75,lit));cc=mix(cc,top*1.6+.02,night*.8);c=mix(c,cc,m*smoothstep(.015,.16,n.y)*.88);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));this.dome.renderOrder=-10;this.dome.frustumCulled=false;scene.add(this.dome);
    this.sun=new T.DirectionalLight(0xffffff,3);this.sun.castShadow=true;const c=this.sun.shadow;c.mapSize.set(q.shadow,q.shadow);c.camera.near=10;c.camera.far=520;c.bias=-.0004;c.normalBias=.12;scene.add(this.sun,this.sun.target);
    this.hemi=new T.HemisphereLight(0xffffff,0x888866,1);scene.add(this.hemi);scene.fog=new T.Fog(0xffffff,100,3000);
    this.dir=new T.Vector3();this.wind=new T.Vector3();this.ext=0;this.grass();this.flakes();this.lamps();this.set('summer');
  }
  set(k){
    const m=MOODS[k]||MOODS.summer;this.mood=k;this.m=m;const u=this.u;u.top.value.set(m.top);u.hor.value.set(m.hor);u.gl.value.set(m.gl);u.cloud.value=m.cloud;u.night.value=m.night;
    this.dir.set(...m.sun).normalize();u.sun.value.copy(this.dir);this.sun.color.set(m.sunC);this.sun.intensity=m.sunI;this.hemi.color.set(m.sky);this.hemi.groundColor.set(m.gnd);this.hemi.intensity=m.amb*1.5;
    this.scene.fog.color.set(m.fog);this.scene.fog.near=m.fogD[0];this.scene.fog.far=m.fogD[1];this.r.toneMappingExposure=m.exp;
    U.snow.value=m.snow;U.night.value=m.night;this.wind.set(m.wind[0],0,m.wind[1]);W.M.lit.emissiveIntensity=m.night*1.5;this.lampPts.visible=m.night>.3;this.fl.visible=!!m.flakes;this.gmat.color.setScalar(1);this.gr.visible=!m.snow&&this.q.grass>0;
    W.M.water.userData.sky.value.copy(u.hor.value).lerp(u.top.value,.35);W.M.water.color.set(m.snow?'#9fb6c4':m.night>.8?'#182a3c':'#3f6b74');
  }
  grass(){
    const n=Math.max(1,this.q.grass),R=this.R=34,g=new Geo(),r=rng(9);
    for(let i=0;i<9;i++){const a=r()*TAU,x=(r()-.5)*.35,z=(r()-.5)*.35,h=.13+r()*.15,w=.016,c=Math.cos(a),s=Math.sin(a),b=[x+(r()-.5)*.25,h,z+(r()-.5)*.25];const k=g.count;g.tri([x-c*w,0,z-s*w],[x+c*w,0,z+s*w],b,[.8,.8,.8]);for(let j=0;j<3;j++){g.n.splice((k+j)*3,3,0,1,0);const v=j===2?1.0:.72;g.c.splice((k+j)*3,3,v,v,v);}}
    this.gmat=patch(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),{snow:0,sway:.12,up:true});this.gr=new T.InstancedMesh(g.build(),this.gmat,n);this.gr.frustumCulled=false;this.gr.receiveShadow=true;
    this.gp=Array.from({length:n},()=>[r()*2*R,r()*2*R,.7+r()*.9,r()*TAU,r()]);this.gl=Array(n).fill(null);this.scene.add(this.gr);
    this.gcA=col('#8fae5e');this.gcB=col('#adb86e');this.gcW=col('#d6c06e');
  }
  moveGrass(cx,cz){ // wrap tufts around the camera like a treadmill
    if(!this.gr.visible)return;const R=this.R,S=2*R,m=this._m??=new T.Matrix4(),q=this._q??=new T.Quaternion(),Y=this._y??=new T.Vector3(0,1,0),p=this._p??=new T.Vector3(),s=this._s??=new T.Vector3(),c=this._c??=new T.Color();let dirty=false;
    for(let i=0;i<this.gp.length;i++){const g=this.gp[i],x=g[0]+Math.floor((cx+R-g[0])/S)*S,z=g[1]+Math.floor((cz+R-g[1])/S)*S,o=this.gl[i];if(o&&o[0]===x&&o[1]===z)continue;this.gl[i]=[x,z];dirty=true;
      const k=grassAt(x,z),wheat=k>100&&k<160,sc=k<60?0:wheat?g[2]*1.9:g[2];p.set(x,height(x,z)-.02,z);s.set(sc,sc*(wheat?1.25:1),sc);m.compose(p,q.setFromAxisAngle(Y,g[3]),s);this.gr.setMatrixAt(i,m);const a=wheat?this.gcW:this.gcA,b=wheat?this.gcW:this.gcB;c.setRGB(lerp(a[0],b[0],g[4]),lerp(a[1],b[1],g[4]),lerp(a[2],b[2],g[4]));this.gr.setColorAt(i,c);}
    if(dirty){this.gr.instanceMatrix.needsUpdate=true;this.gr.instanceColor.needsUpdate=true;}
  }
  flakes(){const n=this.q.flakes,p=new Float32Array(n*3),r=rng(2);for(let i=0;i<n*3;i++)p[i]=r()*50;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));
    this.fu={time:U.time,eye:U.eye};this.fl=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:this.fu,vertexShader:`uniform float time;uniform vec3 eye;varying float a;void main(){vec3 p=position;p.y-=time*(1.1+fract(p.x)*.9);p.x+=time*.7+sin(time+p.z)*.5;p.z+=time*.4;p=mod(p-eye,50.)-25.+eye;vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(46./-v.z,1.,9.);a=smoothstep(25.,12.,length(p-eye));}`,fragmentShader:'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,1.,1.,smoothstep(.5,.2,d)*a*.9);}'}));this.fl.frustumCulled=false;this.fl.visible=false;this.scene.add(this.fl);}
  lamps(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(W.lamps.flat(),3));const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),l=x.createRadialGradient(32,32,1,32,32,32);l.addColorStop(0,'rgba(255,240,200,1)');l.addColorStop(.18,'rgba(255,215,140,.6)');l.addColorStop(1,'rgba(255,190,100,0)');x.fillStyle=l;x.fillRect(0,0,64,64);
    this.lampPts=new T.Points(g,new T.PointsMaterial({size:7,map:new T.CanvasTexture(c),transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xffe0b0}));this.lampPts.visible=false;this.scene.add(this.lampPts);
    this.pools=[0,1,2].map(()=>{const p=new T.PointLight(0xffd49a,0,26,1.6);this.scene.add(p);return p;});}
  update(dt,focus,cam){
    this.dome.position.copy(cam.position);U.eye.value.copy(cam.position);const e=this.q.shadowR,s=this.sun,step=e*2/this.q.shadow*4;
    if(this.ext!==e){this.ext=e;const c=s.shadow.camera;c.left=c.bottom=-e;c.right=c.top=e;c.updateProjectionMatrix();}
    s.target.position.set(Math.round(focus.x/step)*step,focus.y,Math.round(focus.z/step)*step);s.position.copy(s.target.position).addScaledVector(this.dir,260);
    this.moveGrass(cam.position.x,cam.position.z);
    if(this.m.night>.3){const a=W.lamps.map(l=>[Math.hypot(l[0]-focus.x,l[2]-focus.z),l]).sort((p,q)=>p[0]-q[0]);this.pools.forEach((p,i)=>{if(a[i]&&a[i][0]<70){p.position.set(...a[i][1]);p.intensity=70*this.m.night*clamp((70-a[i][0])/25,0,1);}else p.intensity=0;});}else for(const p of this.pools)p.intensity=0;
  }
}
