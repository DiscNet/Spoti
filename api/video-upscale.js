import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
import {issueSignedToken,presignUrl,head,del} from '@vercel/blob';
const UPLOAD_LIMIT=25_000_000;
const VIDEO_TYPES={'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'};
const TEMP_PATH=/^video-upscale-temp\/[0-9a-f-]{36}\.(?:mp4|webm|mov)$/;
function signUpload(payload,key){
 const encoded=Buffer.from(JSON.stringify(payload)).toString('base64url');
 return encoded+'.'+createHmac('sha256',key).update('video-upload:'+encoded).digest('base64url');
}
function verifyUpload(value,key){
 if(typeof value!=='string'||value.length>2000)return null;
 try{const [p,s,...rest]=value.split('.');if(rest.length||!p||!s)return null;
 const mac=createHmac('sha256',key).update('video-upload:'+p).digest(),given=Buffer.from(s,'base64url');
 if(mac.length!==given.length||!timingSafeEqual(mac,given))return null;
 const d=JSON.parse(Buffer.from(p,'base64url').toString());
 if(!TEMP_PATH.test(d.path)||!Number.isSafeInteger(d.size)||d.size<1||d.size>UPLOAD_LIMIT||!Object.hasOwn(VIDEO_TYPES,d.type)||d.expires<Date.now())return null;
 return d;
 }catch{return null}
}
async function cleanup(path){if(path&&TEMP_PATH.test(path))try{await del(path,{abortSignal:AbortSignal.timeout(5000)})}catch(e){console.warn('Video upscale cleanup failed',{name:e?.name})}}
const ORIGIN='https://api.okarunsystem.com.br',START='/api/ia/tohdvideo';
const statusPath=p=>/^\/api\/ia\/tohdvideo(?:\/status|-status|_status|status)(?:\/[A-Za-z0-9_-]{1,128})?\/?$/i.test(p);
function public4(address){
 const a=address.split('.').map(Number);if(a.length!==4||a.some(x=>!Number.isInteger(x)||x<0||x>255))return false;
 const [x,y,z]=a;return !(x===0||x===10||x===127||x>=224||x===169&&y===254||x===172&&y>=16&&y<=31||x===192&&(y===168||y===0||y===2||y===88&&z===99)||x===100&&y>=64&&y<=127||x===198&&(y===18||y===19||y===51&&z===100)||x===203&&y===0&&z===113);
}
async function publicURL(raw){
 if(typeof raw!=='string'||raw.length>10000)return null;
 try{
  const u=new URL(raw),host=u.hostname.toLowerCase().replace(/\.$/,'');
  if(u.protocol!=='https:'||u.username||u.password||u.port||!host.includes('.')||isIP(host)||/(\.local|\.localhost|\.internal|\.test|\.invalid|\.onion)$/.test(host))return null;
  const ips=await lookup(host,{all:true,family:4});if(!ips.length||ips.some(x=>!public4(x.address)))return null;
  u.hash='';return u.href;
 }catch{return null}
}
function secretFree(raw,key){return typeof raw==='string'&&raw.length<=10000&&(!key||!raw.includes(key)&&!raw.includes(encodeURIComponent(key)))}
export function statusURL(raw){
 try{
  const u=new URL(raw,ORIGIN);
  if(u.origin!==ORIGIN||u.username||u.password||u.hash||!statusPath(u.pathname))return null;
  for(const k of [...u.searchParams.keys()])if(/^(apikey|api_key|access_token)$/i.test(k))u.searchParams.delete(k);
  if(u.href.length>2048)return null;
  return u.href;
 }catch{return null}
}
export function inspectResponse(data,key='',source=''){
 if(!data||typeof data!=='object')return {state:'unknown'};
 let nodes=0,job=null,poll=null,method='GET',state='',output=null,explicitFailure=false;
 const candidates=[];
 function walk(v,depth=0){
  if(!v||typeof v!=='object'||depth>5||++nodes>100)return;
  if(Array.isArray(v)){for(const x of v.slice(0,15))walk(x,depth+1);return;}
  if(v.status===false||v.success===false||v.error===true||typeof v.error==='string'&&v.error.trim())explicitFailure=true;
  for(const [name,x] of Object.entries(v)){
   const k=name.toLowerCase().replace(/[_-]/g,'');
   if(['status','state','fase','situacao'].includes(k)&&typeof x==='string'){
    const s=x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    if(/^(failed|error|erro|falhou|cancelled|canceled|cancelado)$/.test(s))explicitFailure=true;
    else if(/^(completed|complete|done|success|succeeded|finished|ready|concluido|finalizado|pronto)$/.test(s))state='completed';
    else if(/^(pending|queued|processing|running|waiting|started|accepted|inprogress|in progress|processando|pendente|fila)$/.test(s)&&state!=='completed')state='pending';
   }
   if(/^(jobid|taskid|requestid|processid|id)$/.test(k)&&(typeof x==='string'||typeof x==='number')&&/^[A-Za-z0-9_-]{1,128}$/.test(String(x))&&secretFree(String(x),key)&&!job)job=String(x);
   if(/^(statusurl|urlstatus|pollurl|statuslink|checkurl)$/.test(k)&&typeof x==='string'&&!poll){const clean=statusURL(x);if(secretFree(clean,key))poll=clean;}
   if(/^(statusmethod|pollmethod)$/.test(k)&&typeof x==='string'&&['GET','POST'].includes(x.toUpperCase()))method=x.toUpperCase();
   if(typeof x==='string'&&secretFree(x,key)){
    if(/^(videourl|urlvideo|outputurl|resulturl|downloadurl|urldownload|processedurl|upscaledurl|output|video|download|resultado|result)$/.test(k))candidates.push({raw:x,typed:true});
    else if(/^(url|link|fileurl|file)$/.test(k))candidates.push({raw:x,typed:false});
   }
   if(/^(data|result|resultado|output|video|job|task|response|process|status|files|media)$/.test(k)&&typeof x==='object')walk(x,depth+1);
  }
 }
 walk(data);
 if(explicitFailure)return {state:'error'};
 for(const c of candidates.sort((a,b)=>Number(b.typed)-Number(a.typed))){
  try{
   if(!/^https:\/\//i.test(c.raw)&&!/^\/(?!\/)/.test(c.raw))continue;
   const u=new URL(c.raw,ORIGIN);
   if(u.protocol!=='https:'||u.username||u.password||u.port||u.href===source||u.pathname.startsWith('/api/')||/(\.|^)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com)$/i.test(u.hostname)||[...u.searchParams.keys()].some(k=>/^(apikey|api_key|access_token)$/i.test(k)))continue;
   if(/\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(u.href)||c.typed&&state==='completed'&&!/\.(png|jpg|jpeg|webp|mp3|wav)(?:[?#]|$)/i.test(u.href)){output=u.href;break;}
  }catch{}
 }
 if(output&&state!=='pending')return {state:'ready',url:output};
 if(poll||job||state==='pending')return {state:'pending',job,poll,method};
 return {state:'unknown'};
}
function ticket(payload,key){
 const encoded=Buffer.from(JSON.stringify({...payload,expires:Date.now()+15*60*1000})).toString('base64url');
 return encoded+'.'+createHmac('sha256',key).update(encoded).digest('base64url');
}
function decodeTicket(value,key){
 if(typeof value!=='string'||value.length>6000)return null;
 try{const [p,s,...rest]=value.split('.');if(rest.length||!p||!s)return null;
 const mac=createHmac('sha256',key).update(p).digest(),provided=Buffer.from(s,'base64url');
 if(mac.length!==provided.length||!timingSafeEqual(mac,provided))return null;
 const d=JSON.parse(Buffer.from(p,'base64url').toString());
 if(d.expires<Date.now()||!statusURL(d.poll)||!['GET','POST'].includes(d.method))return null;
 return d;}catch{return null}
}
async function readJSON(r){
 const reader=r.body?.getReader();if(!reader)throw Error('EMPTY');let size=0;const parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('TOO_LARGE')}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return JSON.parse(Buffer.concat(parts,size).toString('utf8'));
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Upscale de vídeo não configurado.'});
 let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return res.status(400).json({error:'Solicitação inválida.'})}
 if(body?.action==='upload'){
  if(!process.env.BLOB_READ_WRITE_TOKEN)return res.status(503).json({error:'Armazenamento de vídeo não configurado.'});
  const type=body.type,size=body.size;
  if(body.consent!==true||!Object.hasOwn(VIDEO_TYPES,type)||!Number.isSafeInteger(size)||size<1||size>UPLOAD_LIMIT)return res.status(400).json({error:'Use um vídeo autorizado MP4, WebM ou MOV de até 25 MB.'});
  try{
   const path='video-upscale-temp/'+randomUUID()+'.'+VIDEO_TYPES[type],validUntil=Date.now()+10*60*1000;
   const token=await issueSignedToken({pathname:path,operations:['put'],allowedContentTypes:[type],maximumSizeInBytes:size,validUntil,token:process.env.BLOB_READ_WRITE_TOKEN,abortSignal:AbortSignal.timeout(10000)});
   const {presignedUrl}=await presignUrl(token,{operation:'put',pathname:path,access:'public',validUntil,allowedContentTypes:[type],maximumSizeInBytes:size,addRandomSuffix:false,allowOverwrite:false,cacheControlMaxAge:60,ttlDays:1});
   return res.json({uploadUrl:presignedUrl,uploadTicket:signUpload({path,type,size,expires:validUntil+5*60*1000},key)});
  }catch(e){console.warn('Video upload preparation failed',{name:e?.name});return res.status(502).json({error:'Não foi possível preparar o envio do vídeo.'})}
 }
 let endpoint,method,source,prior=null,temporary=null;
 if(body?.ticket){
  prior=decodeTicket(body.ticket,key);if(!prior)return res.status(400).json({error:'Consulta expirada ou inválida.'});
  endpoint=new URL(statusURL(prior.poll));method=prior.method;source=prior.source;temporary=prior.temporary||null;
 }else if(body?.uploadTicket){
  const upload=verifyUpload(body.uploadTicket,key);if(!upload)return res.status(400).json({error:'Envio expirado ou inválido. Selecione o vídeo novamente.'});
  try{
   const info=await head(upload.path,{abortSignal:AbortSignal.timeout(8000)});
   if(info.pathname!==upload.path||info.size!==upload.size||info.contentType!==upload.type||typeof info.url!=='string')throw Error('invalid upload');
   const u=new URL(info.url);if(u.protocol!=='https:'||!u.hostname.endsWith('.public.blob.vercel-storage.com')||u.pathname!=='/'+upload.path)throw Error('invalid storage URL');
   temporary=upload.path;source=u.href;
   endpoint=new URL(START,ORIGIN);endpoint.searchParams.set('url',source);method='POST';
  }catch(e){console.warn('Video upload validation failed',{name:e?.name});return res.status(400).json({error:'Não foi possível validar o vídeo enviado.'})}
 }else{
  if(typeof body?.url!=='string'||body.url.length>2048||!secretFree(body.url,key))return res.status(400).json({error:'Informe um link público de vídeo.'});
  source=await publicURL(body.url);if(!source)return res.status(400).json({error:'Informe um link HTTPS público de vídeo.'});
  endpoint=new URL(START,ORIGIN);endpoint.searchParams.set('url',source);method='POST';
 }
 endpoint.searchParams.set('apikey',key);
 try{
  const r=await fetch(endpoint,{method,headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(100000)});
  if(!r.ok){const status=r.status;await r.body?.cancel();console.warn('Okarun video upscale upstream',{status});return res.status(status===429?429:502).json({error:status===429?'Limite de requisições atingido.':'A Okarun não conseguiu processar esta solicitação.',upstreamStatus:status})}
  const data=await readJSON(r),out=inspectResponse(data,key,source);
  if(out.state==='ready'){const url=await publicURL(out.url);if(url){await cleanup(temporary);return res.json({state:'ready',url});}return res.status(502).json({error:'Link de vídeo retornado inválido.'})}
  if(out.state==='pending'||prior&&out.state==='unknown'){
   const poll=out.poll||prior?.poll,job=out.job||prior?.job||null;
   const next=poll&&statusURL(poll)?ticket({poll,method:out.poll?out.method:prior.method,source,job,temporary},key):null;
   return res.status(202).json({state:'pending',job,ticket:next});
  }
  if(out.state==='error'){await cleanup(temporary);return res.status(502).json({error:'O serviço informou falha no processamento.'});}
  console.warn('Okarun video upscale unrecognized response',{fields:Object.keys(data||{}).filter(k=>/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(k)).slice(0,20)});
  return res.status(502).json({error:'A resposta não contém vídeo nem identificação de processamento reconhecida.'});
 }catch(e){console.warn('Okarun video upscale failure',{name:e?.name});return res.status(502).json({error:e.name==='TimeoutError'?'O serviço demorou demais para responder. Não reenvie automaticamente.':'Não foi possível consultar a Okarun.'})}
}
