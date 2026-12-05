import { tokitoFetch } from '../lib/tokito.js';

export function instagramUrl(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||!['www.instagram.com','instagram.com','m.instagram.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('invalid host');
 const match=u.pathname.match(/^\/(?:[A-Za-z0-9._]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{3,80})\/?$/);
 if(!match)throw Error('invalid path');
 return 'https://www.instagram.com/'+(match[1]==='reels'?'reel':match[1])+'/'+match[2]+'/';
}
export function extractVideo(data,key){
 if(data?.success===false||data?.status===false||data?.error)return null;
 const valid=raw=>{if(typeof raw!=='string'||!raw||raw.includes(key))return null;try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||/(^|\.)instagram\.com$/.test(u.hostname)||u.hostname==='tokito-apis.com.br'||/\.(jpg|jpeg|png|webp|gif|mp3|m4a|html?)$/i.test(u.pathname))return null;return u.href;}catch{return null;}};
 function scan(v,depth=0,typed=false){
  if(depth>7||!v)return null;
  if(typeof v==='string')return typed||/\.mp4(?:[?#]|$)/i.test(v)?valid(v):null;
  if(Array.isArray(v)){for(const item of v.slice(0,30)){const found=scan(item,depth+1,typed);if(found)return found;}return null;}
  if(typeof v!=='object')return null;
  const kind=String(v.type||v.media_type||v.mime_type||v.format||'');
  if(/image|photo|audio/i.test(kind)||v.media_type===1)return null;
  const videoTyped=typed||/video|mp4/i.test(kind)||v.media_type===2;
  for(const k of ['video','videoUrl','video_url','videoLink','video_link','mp4','videos','video_versions','video_download','videoDownload','download_video']){const found=scan(v[k],depth+1,true);if(found)return found;}
  for(const k of ['download','downloadUrl','download_url','url','link','src','play','playUrl','play_url']){const found=scan(v[k],depth+1,videoTyped);if(found)return found;}
  for(const k of ['result','data','results','media','medias','items','downloads','response','urls','links','video_data','attachments']){const found=scan(v[k],depth+1,videoTyped);if(found)return found;}
  return null;
 }
 const video=scan(data);
 if(!video)return null;
 const meta=[data?.result,data?.data,data].find(x=>typeof x?.title==='string'||typeof x?.caption==='string')||{};
 return {video,title:String(meta.title||meta.caption||'Vídeo preparado').slice(0,180).split(key).join('[redigido]')};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'});}
 const key=process.env.TOKITO_API_KEY?.trim();
 if(!key)return res.status(503).json({error:'Serviço não configurado.'});
 let url;
 try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;url=instagramUrl(body?.url);}catch{return res.status(400).json({error:'Informe um link válido de um vídeo ou Reel público do Instagram.'});}
 try{
  const endpoint=new URL('https://tokito-apis.com.br/api/insta-video');endpoint.searchParams.set('url',url);endpoint.searchParams.set('apikey',key);
  const r=await tokitoFetch(endpoint,'application/json, video/mp4, video/*;q=0.9');
  if(!r.ok){const challenge=r.headers.get('cf-mitigated')==='challenge';console.warn('Tokito Instagram upstream',{status:r.status,challenge,ray:r.headers.get('cf-ray')});const after=r.headers.get('retry-after');if(after)res.setHeader('Retry-After',after);return res.status(502).json({error:r.status===403?'O serviço não conseguiu concluir a solicitação no momento.':r.status===429?'Limite de requisições atingido.':'Não foi possível preparar o vídeo.',upstreamStatus:r.status,challenge});}
  const type=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(type==='video/mp4'){
   const max=4000000;if(Number(r.headers.get('content-length'))>max){await r.body?.cancel();return res.status(502).json({error:'O fornecedor precisa retornar um link direto para este vídeo.'});}
   const reader=r.body.getReader(),chunks=[];let bytes=0;
   while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>max){await reader.cancel();return res.status(502).json({error:'O fornecedor precisa retornar um link direto para este vídeo.'});}chunks.push(Buffer.from(value));}
   res.setHeader('Content-Type','video/mp4');return res.send(Buffer.concat(chunks));
  }
  let data;try{data=await r.json();}catch{return res.status(502).json({error:'Resposta de vídeo em formato inesperado.'});}
  const result=extractVideo(data,key);
  if(!result){console.warn('Tokito Instagram unrecognized payload',{shape:Array.isArray(data)?'array':typeof data,fields:data&&typeof data==='object'?Object.keys(data).filter(k=>/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(k)).slice(0,20):[]});return res.status(502).json({error:'Vídeo indisponível ou resposta sem link de vídeo reconhecido.'});}
  return res.json(result);
 }catch(err){console.warn('Tokito Instagram failed',{name:err?.name});return res.status(502).json({error:err?.name==='TimeoutError'?'O serviço demorou demais para responder.':'Não foi possível conectar ao serviço.'});}
}
