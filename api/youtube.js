import {downloadTicket,requestedTicket,deliverDownload} from '../lib/media-download.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
import {streamVideo} from '../lib/video-stream.js';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';

export function youtubeUrl(value){
 if(typeof value!=='string'||value.length>2048)throw Error('invalid');
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('invalid');
 let id;
 if(u.hostname==='youtu.be')id=u.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
 else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(u.hostname)){
  id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
 }
 if(!id||!/^[A-Za-z0-9_-]{11}$/.test(id))throw Error('invalid');
 return 'https://www.youtube.com/watch?v='+id;
}
function publicV4(address){
 const [a,b,c]=address.split('.').map(Number);
 return Number.isInteger(a)&&!(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===2)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
async function mediaURL(raw,key){
 if(typeof raw!=='string'||raw.length>10000||raw.includes(key)||raw.includes(encodeURIComponent(key)))return null;
 try{
  const u=new URL(raw,'https://api.okarunsystem.com.br'),host=u.hostname.toLowerCase().replace(/\.$/,'');
  if(u.protocol!=='https:'||u.username||u.password||u.port||isIP(host)||!host.includes('.')||/(?:^|\.)(?:youtube\.com|youtu\.be|localhost|local|internal|test|invalid|onion)$/.test(host)||host==='api.okarunsystem.com.br'&&u.pathname.startsWith('/api/'))return null;
  if([...u.searchParams.keys()].some(k=>/^(?:apikey|api_key|access_token)$/i.test(k)))return null;
  const ips=await lookup(host,{all:true,family:4});if(!ips.length||ips.some(x=>!publicV4(x.address)))return null;
  return u.href;
 }catch{return null}
}
export async function normalizeYouTube(data,key,validate=mediaURL){
 if(data?.status===false||data?.success===false||data?.error)return null;
 const candidates={video:[],audio:[]};let title='',duration=null,seen=0;
 const videoKeys=/^(?:video|videos|videourl|urlvideo|urlvideomp4|videolink|videodownload|downloadvideo|mp4|videoformats|videoformatsurl)$/i;
 const audioKeys=/^(?:audio|audios|audiourl|urlaudio|urlaudiomp3|audiolink|audiodownload|downloadaudio|mp3|m4a|wav)$/i;
 const neutral=/^(?:url|link|src|download|downloadurl|downloadlink|file|fileurl|mediaurl|urlalternativa)$/i;
 const containers=/^(?:data|result|resultado|results|media|medias|midias|items|downloads|formats|response|urls|links|video_data|attachments)$/i;
 function walk(v,depth=0,kind=null){
  if(depth>6||++seen>180||v==null)return;
  if(typeof v==='string'){
   if(!/^https:\/\//i.test(v)&&!/^\/(?!\/)/.test(v))return;
   const detected=/\.(?:mp4)(?:[?#]|$)/i.test(v)?'video':/\.(?:mp3|m4a|wav|aac|ogg|opus)(?:[?#]|$)/i.test(v)?'audio':null;
   const k=detected||kind;
   if(k&&candidates[k].length<12)candidates[k].push(v);return;
  }
  if(Array.isArray(v)){for(const x of v.slice(0,25))walk(x,depth+1,kind);return;}
  if(typeof v!=='object')return;
  const type=String(v.tipo||v.type||v.mimeType||v.mime_type||v.format||'').toLowerCase();
  if(/image|photo|thumbnail/.test(type))return;
  const local=/audio|mp3|m4a|wav/.test(type)?'audio':/video|mp4/.test(type)?'video':kind;
  if(!title)for(const k of ['title','titulo','name','nome','name_music'])if(typeof v[k]==='string'&&v[k].trim()){title=v[k].trim().slice(0,180).split(key).join('[redigido]');break;}
  if(duration===null){const n=Number(v.duration_seconds??v.duration??v.duracao);if(Number.isFinite(n)&&n>0)duration=n;}
  for(const [k,x] of Object.entries(v)){
   const flat=k.replace(/[_-]/g,'');
   if(videoKeys.test(flat))walk(x,depth+1,'video');
   else if(audioKeys.test(flat))walk(x,depth+1,'audio');
   else if(neutral.test(flat))walk(x,depth+1,local);
   else if(containers.test(k)||containers.test(flat))walk(x,depth+1,local);
  }
 }
 walk(data);
 // A generic download URL may be the video on this video-only route; never guess from title/page URLs.
 if(!candidates.video.length&&!candidates.audio.length){
  for(const o of [data,data?.resultado,data?.result,data?.data])for(const k of ['download_url','downloadUrl','download','link','url'])if(typeof o?.[k]==='string')candidates.video.push(o[k]);
 }
 const pick=async list=>{for(const raw of [...new Set(list)].slice(0,4)){const url=await validate(raw,key);if(url)return url}return null};
 const [video,audio]=await Promise.all([pick(candidates.video),pick(candidates.audio)]);
 return video||audio?{video,audio,title:title||'Mídia do YouTube',duration}:null;
}
export default async function handler(req,res){
 if(!await featureAllowed(req,res,'youtube'))return;
 if(requestedTicket(req)!==null)return deliverDownload(req,res,'youtube');
 if(!guardRequest(req,res,'youtube'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'YouTube não configurado.'});
 let url;try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;url=youtubeUrl(body?.url)}catch{return res.status(400).json({error:'Informe um link válido de vídeo ou Shorts do YouTube.'})}
 try{
  const endpoint=new URL('https://api.okarunsystem.com.br/api/dl/ytvideo4');endpoint.searchParams.set('apikey',key);endpoint.searchParams.set('url',url);
  const options={redirect:'error',headers:{Accept:'application/json,video/mp4;q=0.9,application/octet-stream;q=0.8'}};
  let r=await fetch(endpoint,{...options,signal:AbortSignal.timeout(50000)});
  if(r.status===404||r.status>=500){await r.body?.cancel();endpoint.pathname='/api/dl/ytvideo';r=await fetch(endpoint,{...options,signal:AbortSignal.timeout(50000)});}
  if(!r.ok){const status=r.status;await r.body?.cancel();console.warn('Okarun YouTube upstream',{status});return res.status(status===429?429:502).json({error:status===429?'Limite de requisições atingido.':'A Okarun não conseguiu preparar o vídeo.',upstreamStatus:status})}
  const type=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(type==='video/mp4')return await streamVideo(r,res,'spoti-youtube.mp4');
  const reader=r.body?.getReader();if(!reader)throw Error('EMPTY');const parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('TOO_LARGE')}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
  let data;try{data=JSON.parse(Buffer.concat(parts,size).toString('utf8'))}catch{return res.status(502).json({error:'A Okarun não retornou JSON ou MP4 reconhecido.'})}
  const result=await normalizeYouTube(data,key);
  if(!result){console.warn('Okarun YouTube response',{fields:Object.keys(data||{}).filter(k=>/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(k)).slice(0,20)});return res.status(502).json({error:'A resposta não contém um link de mídia reconhecido.'})}
  return res.json({...result,videoDownload:downloadTicket('youtube',result.video,'video','vimobr-youtube'),audioDownload:downloadTicket('youtube',result.audio,'audio','vimobr-youtube')});
 }catch(e){console.warn('Okarun YouTube failure',{name:e?.name});if(res.headersSent||res.destroyed){if(!res.destroyed)res.destroy();return}return res.status(502).json({error:e.name==='TimeoutError'?'O serviço demorou demais para responder.':'Não foi possível conectar à Okarun.'})}
}
