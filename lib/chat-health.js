import {MODELS} from '../chat-models.js';
const TTL=60000,MAX=2000000;let cached=null,inflight=null;
// Provider's recent route telemetry, not an active generation probe.
export function normalizeHealth(payload){
 if(payload?.status!==true||!Array.isArray(payload.rotas))throw Error('Invalid health catalog');
 const states={ok:'available',lenta:'degraded',instavel:'degraded',fora:'unavailable','sem-dados':'unknown'};
 const result={};for(const m of MODELS){
  const row=payload.rotas.find(r=>r?.rota===m.path&&r.metodo==='GET');
  result[m.id]=row&&Number(row.amostras)>0&&Object.hasOwn(states,row.estado)?states[row.estado]:'unknown';
 }
 return result;
}
async function readLimited(r){const declared=Number(r.headers.get('content-length')||0);if(declared>MAX){await r.body?.cancel();throw Error('Too large')}
 const reader=r.body?.getReader();if(!reader)throw Error('Empty');let n=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>MAX){await reader.cancel();throw Error('Too large')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}return JSON.parse(Buffer.concat(chunks,n).toString('utf8'));
}
async function refresh(){const r=await fetch('https://api.okarunsystem.com.br/api/docs/saude',{method:'GET',headers:{Accept:'application/json','User-Agent':'VimoBr/1.0'},redirect:'error',signal:AbortSignal.timeout(7000)});if(!r.ok){await r.body?.cancel();throw Error('Unavailable')}const data=await readLimited(r);return {models:normalizeHealth(data),checkedAt:Date.now()}}
export default async function handler(req,res){
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método não permitido.'})}
 try{
  if(!cached||Date.now()-cached.checkedAt>=TTL){
   if(!inflight)inflight=refresh().then(data=>(cached=data)).finally(()=>{inflight=null});
   await inflight;
  }
  res.setHeader('Cache-Control','public, max-age=30, s-maxage=60');return res.status(200).json(cached);
 }catch{res.setHeader('Cache-Control','no-store');return res.status(503).json({models:Object.fromEntries(MODELS.map(m=>[m.id,'unknown'])),checkedAt:null})}
}
