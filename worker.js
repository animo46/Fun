// Cloudflare Worker: serves the game, keeps the leaderboards, and lets riders see each other in the village.
// Everything lives in one SQLite-backed Durable Object, which the Workers free plan covers.
import {DurableObject} from 'cloudflare:workers';

const BOARDS={ // direction of "better", and the range a believable score falls in
  round:{asc:false,min:1,max:250000},climb:{asc:true,min:90,max:3600},village:{asc:true,min:60,max:3600},station:{asc:true,min:85,max:3600},tour:{asc:true,min:450,max:7200}};
const json=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const clean=n=>String(n??'').replace(/[^\p{L}\p{N} .'!-]/gu,'').trim().slice(0,14);

export class Village extends DurableObject{
  constructor(ctx,env){super(ctx,env);this.sql=ctx.storage.sql;this.sql.exec('CREATE TABLE IF NOT EXISTS scores(board TEXT,name TEXT,value REAL,at INTEGER,PRIMARY KEY(board,name))');this.recent=new Map();}
  async fetch(req){
    const u=new URL(req.url);
    if(u.pathname==='/api/scores'){
      if(req.method==='GET'){const b=u.searchParams.get('board');return Object.hasOwn(BOARDS,b)?json(this.top(b)):json({error:'No such board'},400);}
      if(req.method==='POST'){
        const ip=req.headers.get('cf-connecting-ip')||'local',now=Date.now(),hits=(this.recent.get(ip)||[]).filter(t=>now-t<60000);if(hits.length>=8)return json({error:'Slow down'},429);hits.push(now);this.recent.set(ip,hits);if(this.recent.size>5000)this.recent.clear();
        const text=await req.text();if(text.length>500)return json({error:'Too big'},413);let d;try{d=JSON.parse(text);}catch{return json({error:'Bad request'},400);}
        const b=d&&Object.hasOwn(BOARDS,d.board)?BOARDS[d.board]:null,name=clean(d?.name),v=d?.value;if(!b||!name||typeof v!=='number'||!(v>=b.min&&v<=b.max))return json({error:'Bad score'},400);
        const old=this.sql.exec('SELECT value FROM scores WHERE board=? AND name=?',d.board,name).toArray()[0];
        if(!old||(b.asc?v<old.value:v>old.value))this.sql.exec('INSERT OR REPLACE INTO scores VALUES(?,?,?,?)',d.board,name,v,now);
        // keep only the best 200 on each board
        this.sql.exec(`DELETE FROM scores WHERE board=? AND name NOT IN(SELECT name FROM scores WHERE board=? ORDER BY value ${b.asc?'ASC':'DESC'} LIMIT 200)`,d.board,d.board);
        return json(this.top(d.board));}
      return json({error:'Method not allowed'},405);
    }
    if(u.pathname==='/api/ride'){
      if(req.headers.get('upgrade')!=='websocket')return json({error:'WebSocket only'},426);if(this.ctx.getWebSockets().length>=40)return json({error:'Village full'},503);
      const [a,b]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(b);b.serializeAttachment({id:crypto.randomUUID().slice(0,8)});return new Response(null,{status:101,webSocket:a});
    }
    return json({error:'Not found'},404);
  }
  top(b){return{scores:this.sql.exec(`SELECT name,value FROM scores WHERE board=? ORDER BY value ${BOARDS[b].asc?'ASC':'DESC'} LIMIT 10`,b).toArray()};}
  webSocketMessage(ws,m){
    if(typeof m!=='string'||m.length>200)return;const a=ws.deserializeAttachment(),now=Date.now();if(now-(a.t||0)<120)return;let d;try{d=JSON.parse(m);}catch{return;}
    if(!Array.isArray(d?.s)||d.s.length!==4||!d.s.every(n=>Number.isFinite(n)&&Math.abs(n)<4000))return;a.t=now;ws.serializeAttachment(a);
    const out=JSON.stringify({id:a.id,s:d.s,n:clean(d.n)});for(const o of this.ctx.getWebSockets())if(o!==ws)try{o.send(out);}catch{}
  }
  webSocketClose(ws){this.bye(ws);}
  webSocketError(ws){this.bye(ws);}
  bye(ws){const id=ws.deserializeAttachment()?.id,out=JSON.stringify({bye:id});for(const o of this.ctx.getWebSockets())if(o!==ws)try{o.send(out);}catch{}}
}
export default{
  async fetch(req,env){
    const u=new URL(req.url);if(u.pathname==='/api/health')return json({huckbourne:true});
    if(u.pathname.startsWith('/api/')){const o=req.headers.get('origin');if(o&&new URL(o).host!==u.host)return json({error:'Wrong origin'},403);return env.VILLAGE.get(env.VILLAGE.idFromName('holybourne')).fetch(req);}
    return env.ASSETS?env.ASSETS.fetch(req):fromGitHub(u,env,req);
  }
};
// When the Worker is uploaded as a single script, without static assets, it serves the files from a pinned commit instead.
// SOURCE is a plain-text variable such as https://raw.githubusercontent.com/animo46/fun/<commit sha>
const TYPES={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',txt:'text/plain; charset=utf-8'};
async function fromGitHub(u,env,req){
  if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Method not allowed'},405);
  const p=u.pathname==='/'?'/index.html':u.pathname;if(!/^\/(index\.html|style\.css|(js|data)\/[\w./-]+\.(js|json|txt))$/.test(p)||p.includes('..'))return new Response('Not found',{status:404});
  const r=await fetch(env.SOURCE+p,{cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':31536000,'400-599':0}}});if(!r.ok)return new Response('Not available',{status:r.status===404?404:502});
  return new Response(r.body,{headers:{'content-type':TYPES[p.split('.').pop()],'cache-control':p==='/index.html'?'no-cache':'public, max-age=3600','x-content-type-options':'nosniff'}});
}
