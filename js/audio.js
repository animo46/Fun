// Every sound is synthesised here: tyres, freewheel, wind, church bells, Chinook, steam.
import {clamp,lerp} from './util.js';
let C,out,noiseBuf;export const A={on:false,vol:.8,loops:{}};
const osc=(t,f)=>{const o=C.createOscillator();o.type=t;o.frequency.value=f;return o;},gain=v=>{const g=C.createGain();g.gain.value=v;return g;},bq=(t,f,q=1)=>{const b=C.createBiquadFilter();b.type=t;b.frequency.value=f;b.Q.value=q;return b;};
const noise=()=>{const s=C.createBufferSource();s.buffer=noiseBuf;s.loop=true;s.loopStart=0;return s;};
export function start(){
  if(C){C.resume?.();return;}try{C=new (window.AudioContext||window.webkitAudioContext)();}catch{return;}
  out=gain(A.vol);const cp=C.createDynamicsCompressor();out.connect(cp).connect(C.destination);
  noiseBuf=C.createBuffer(1,C.sampleRate*3,C.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const loop=(n,f)=>{const g=gain(0);g.connect(out);f(g);A.loops[n]=g;};
  loop('wind',g=>{const n=noise(),f=bq('bandpass',420,.6);A.windF=f;n.connect(f).connect(g);n.start();});
  loop('tyre',g=>{const n=noise(),f=bq('lowpass',900,.4);A.tyreF=f;n.connect(f).connect(g);n.start();});
  loop('birds',g=>{const m=gain(1);m.connect(g);A.birds=m;});
  loop('rotor',g=>{const n=noise(),f=bq('lowpass',170,2),am=gain(.5),l=osc('sawtooth',11.5),lg=gain(.55);l.connect(lg).connect(am.gain);n.connect(f).connect(am).connect(g);const o=osc('sawtooth',46),og=gain(.12),am2=gain(.5);lg.connect(am2.gain);o.connect(og).connect(am2).connect(g);n.start();l.start();o.start();});
  loop('steam',g=>{const n=noise(),f=bq('bandpass',900,.7),am=gain(.4),l=osc('sine',3.2),lg=gain(.5);l.connect(lg).connect(am.gain);n.connect(f).connect(am).connect(g);n.start();l.start();A.chuff=l;});
  loop('train',g=>{const n=noise(),f=bq('lowpass',380,1);n.connect(f).connect(g);n.start();});
  A.on=true;setVol(A.vol);
}
export const setVol=v=>{A.vol=v;if(out)out.gain.value=v;};
export const level=(n,v,t=.12)=>{const g=A.loops[n];if(g)g.gain.setTargetAtTime(v,C.currentTime,t);};
export function ride(speed,offroad,wind){if(!A.on)return;level('wind',clamp((speed-3)/16,0,1)**1.4*.34+wind*.012);A.windF.frequency.setTargetAtTime(320+speed*34,C.currentTime,.2);level('tyre',clamp(speed/12,0,1)*(offroad?.2:.05));A.tyreF.frequency.setTargetAtTime(offroad?420:1300,C.currentTime,.1);}
function burst(f,q,dur,v,type='bandpass',f2,when=0){if(!A.on)return;const t=C.currentTime+when,n=noise(),b=bq(type,f,q),g=gain(0);b.frequency.setValueAtTime(f,t);if(f2)b.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+dur*.18);g.gain.exponentialRampToValueAtTime(.0008,t+dur);n.connect(b).connect(g).connect(out);n.start(t,Math.random()*2);n.stop(t+dur+.05);}
function tone(type,f,dur,v,f2,when=0,dest){if(!A.on)return;const t=C.currentTime+when,o=osc(type,f),g=gain(0);o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.012,dur*.2));g.gain.exponentialRampToValueAtTime(.0006,t+dur);o.connect(g).connect(dest||out);o.start(t);o.stop(t+dur+.05);}
export const sfx={
  throw(){burst(700,1.2,.34,.5,'bandpass',2400);},catch(){burst(1500,.8,.07,.8);tone('sine',190,.12,.5,90);},
  perfect(){[659,831,988,1319].forEach((f,i)=>tone('triangle',f,.42,.17,null,i*.07));},good(){[659,988].forEach((f,i)=>tone('triangle',f,.3,.15,null,i*.08));},
  miss(){tone('triangle',330,.22,.16,240);tone('triangle',250,.34,.14,170,.14);},ground(){burst(300,.8,.12,.35,'lowpass');},wall(){burst(1900,2,.06,.5);tone('square',420,.05,.08);},
  tick(){tone('square',2300,.013,.018);},bell(){for(const f of[2093,2637])for(const w of[0,.17])tone('sine',f,.7,.12,null,w);},
  count(){tone('triangle',660,.16,.22);},go(){tone('triangle',1320,.5,.25);},bump(){burst(140,.8,.18,.9,'lowpass');},
  cheer(){for(let i=0;i<9;i++)burst(700+Math.random()*900,1.6,.7+Math.random()*.6,.13,'bandpass',900+Math.random()*700,Math.random()*.35);for(let i=0;i<26;i++)burst(1700+Math.random()*900,1.2,.05,.16,'bandpass',null,Math.random()*1.4);},
  whistle(){tone('square',2350,.42,.05,2300);tone('square',2420,.42,.05,2380);},shout(up=1){const f=180*up*(1+Math.random()*.3);tone('sawtooth',f,.22,.07,f*1.35);},baa(){const f=330+Math.random()*120;if(!A.on)return;const l=osc('sine',11),lg=gain(28),o=osc('sawtooth',f),g=gain(0),b=bq('bandpass',1000,1),t=C.currentTime;l.connect(lg).connect(o.frequency);o.connect(b).connect(g).connect(out);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.1,t+.05);g.gain.exponentialRampToValueAtTime(.001,t+.65);o.start();l.start();o.stop(t+.7);l.stop(t+.7);},
  woof(){for(const w of[0,.24]){tone('sawtooth',260,.12,.14,140,w);burst(700,1,.1,.18,'bandpass',400,w);}},toot(){for(const f of[466,587,698])tone('triangle',f,1.1,.05);burst(2600,1,1.1,.05);},chirp(v){const f=2600+Math.random()*2200,n=2+Math.random()*4|0;for(let i=0;i<n;i++)tone('sine',f*(1+Math.random()*.15),.07+Math.random()*.06,v,f*(.8+Math.random()*.5),i*.12);}
};
// The eight bells of Holy Rood, rung in B: rounds, then plain hunt.
const SCALE=[0,2,4,5,7,9,11,12],B4=493.88;
let ring=null;
export function bells(vol){
  if(!A.on)return;if(!ring){ring={row:[7,6,5,4,3,2,1,0],i:0,k:0,next:C.currentTime+.1,g:gain(0)};const lp=bq('lowpass',3800,.4);ring.g.connect(lp).connect(out);}
  ring.g.gain.setTargetAtTime(vol,C.currentTime,.4);if(vol<.004){ring.next=Math.max(ring.next,C.currentTime);return;}
  while(ring.next<C.currentTime+.25){const n=ring.row[ring.i],f=B4*2**(SCALE[n]/12)/1,w=ring.next-C.currentTime;for(const[m,v,d]of[[.5,.26,3.2],[1,.3,2.1],[1.19,.16,1.5],[1.5,.09,1.1],[2,.2,.9],[2.67,.07,.5],[3.01,.06,.4]])tone('sine',f*m,d,v,null,Math.max(0,w),ring.g);ring.next+=.235;ring.i++;
    if(ring.i===8){ring.i=0;ring.k++;if(ring.k%2===0)ring.next+=.235;if(ring.k>3){const r=ring.row,o=ring.k%2;for(let j=o;j<7;j+=2)[r[j],r[j+1]]=[r[j+1],r[j]];}if(ring.k>=20){ring.k=0;ring.row=[7,6,5,4,3,2,1,0];ring.next+=1.2;}}}
}
