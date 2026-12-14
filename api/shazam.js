import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
import {validSample,MAX_SAMPLE_BYTES} from '../shazam-sample.js';
function clean(v,key){return typeof v==='string'&&v.trim()&&!v.includes(key)&&!/^https?:/i.test(v.trim())?v.trim().slice(0,240):''}
export function normalizeTrack(payload,key='\u0000'){
 if(!payload||payload.success===false||payload.status===false||payload.error)return null;
 const queue=[payload];let visits=0;
 while(queue.length&&visits++<60){
  const x=queue.shift();if(!x||typeof x!=='object')continue;
  if(Array.isArray(x)){queue.push(...x.slice(0,8));continue}
  const title=clean(x.title||x.titulo||x.trackName||x.track_name||x.music_title||x.song_title||x.nome,key);
  const raw=x.artists||x.artist||x.artista||x.artistas||x.author||x.interprete;
  const artist=Array.isArray(raw)?raw.slice(0,6).map(a=>clean(typeof a==='string'?a:a?.name||a?.nome,key)).filter(Boolean).join(', '):clean(typeof raw==='object'?raw?.name||raw?.nome:raw,key);
  if(title&&artist){
   const album=x.album,genre=x.genres||x.genre||x.genero;
   return {title,artist,album:clean(typeof album==='object'?album?.name||album?.title:album,key),release:clean(x.release_date||x.releaseDate||x.lancamento||x.year,key),genre:Array.isArray(genre)?genre.slice(0,5).map(g=>clean(typeof g==='string'?g:g?.name,key)).filter(Boolean).join(', '):clean(genre,key)};
  }
  for(const k of ['resultado','result','data','music','musica','song','track','metadata','matches','recognition','acrcloud','shazam'])if(x[k])queue.push(x[k]);
 }
 return null;
}
async function readJson(r){
 const max=256000;if(Number(r.headers.get('content-length')||0)>max){await r.body?.cancel();throw Error('large')}
 const reader=r.body?.getReader();if(!reader)throw Error('empty');const parts=[];let len=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>max){await reader.cancel();throw Error('large')}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return JSON.parse(Buffer.concat(parts,len).toString('utf8'));
}
export default async function handler(req,res){
 if(!await featureAllowed(req,res,'shazam'))return;
 if(!guardRequest(req,res,'shazam'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Reconhecimento não configurado.'});
 let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{return res.status(400).json({error:'Solicitação inválida.'})}
 if(body?.consent!==true)return res.status(400).json({error:'Autorize o envio do trecho.'});
 const encoded=body.audio;if(typeof encoded!=='string'||encoded.length>4*Math.ceil(MAX_SAMPLE_BYTES/3)||encoded.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return res.status(400).json({error:'Trecho inválido.'});
 const bytes=Buffer.from(encoded,'base64');if(!validSample(bytes))return res.status(400).json({error:'Formato do trecho inválido.'});
 const field=process.env.OKARUN_SHAZAM_FILE_FIELD?.trim()||'file';
 if(!/^[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(field))return res.status(503).json({error:'Campo de envio não configurado.'});
 try{
  const url=new URL('https://api.okarunsystem.com.br/api/shazam');url.searchParams.set('apikey',key);
  const form=new FormData();form.append(field,new Blob([bytes],{type:'audio/wav'}),'sample.wav');
  const r=await fetch(url,{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(100000),headers:{Accept:'application/json','User-Agent':'Mozilla/5.0'}});
  if(!r.ok){const status=r.status;await r.body?.cancel();return res.status(status===429?429:502).json({error:status===429?'Limite de reconhecimento atingido.':status===400||status===422?'O fornecedor não aceitou o formato de envio.': 'O serviço de reconhecimento está indisponível.',upstreamStatus:status})}
  const data=await readJson(r),track=normalizeTrack(data,key);
  if(!track)return res.status(200).json({track:null});
  return res.status(200).json({track});
 }catch(e){return res.status(502).json({error:e.name==='TimeoutError'?'O fornecedor demorou demais.':'Não foi possível concluir o reconhecimento.'})}
}
