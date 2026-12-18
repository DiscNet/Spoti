import {downloadTicket,requestedTicket,deliverDownload} from '../lib/media-download.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
const ORIGIN='https://api.okarunsystem.com.br';
export function tiktokUrl(raw){
 if(typeof raw!=='string'||raw.length>2048)throw Error('invalid');
 const u=new URL(raw),host=u.hostname.toLowerCase();
 if(u.protocol!=='https:'||u.username||u.password||u.port||!['tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com'].includes(host))throw Error('invalid');
 const short=['vm.tiktok.com','vt.tiktok.com'].includes(host);
 if(short?!/^\/[A-Za-z0-9_-]{3,80}\/?$/.test(u.pathname):!/^\/(?:@[A-Za-z0-9._-]+\/(?:video|photo)\/\d{5,25}|t\/[A-Za-z0-9_-]{3,80})\/?$/.test(u.pathname))throw Error('invalid');
 u.search='';u.hash='';return u.href;
}
export function tiktokDownloadEndpoint(raw,key,mode='media',version='v4'){
 const url=tiktokUrl(raw);
 if(!['media','audio'].includes(mode)||typeof key!=='string'||!key.trim())throw Error('invalid');
 if(!['v4','v2'].includes(version))throw Error('invalid');
 const endpoint=new URL('/api/download/tiktok/'+version,ORIGIN);
 endpoint.searchParams.set('url',url);
 endpoint.searchParams.set('apikey',key);
 if(mode==='audio'&&version==='v2')endpoint.searchParams.set('type','audio');
 return endpoint;
}
function mediaURL(raw,key){
 if(typeof raw!=='string'||!raw||raw.length>12000||(key&&(raw.includes(key)||raw.includes(encodeURIComponent(key)))))return null;
 try{
  if(!/^https:\/\//i.test(raw)&&!/^\/(?!\/)/.test(raw))return null;
  const u=new URL(raw,ORIGIN);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.origin!==ORIGIN||u.pathname.startsWith('/api/')||u.pathname==='/')return null;
  if([...u.searchParams.keys()].some(k=>/^(?:apikey|api_key|access_token)$/i.test(k)))return null;
  if(/[\u0000-\u001f]/.test(u.pathname))return null;
  return u.href;
 }catch{return null}
}
const imageExt=/\.(?:jpg|jpeg|png|webp|heic|heif|avif)(?:[?#]|$)/i;
const audioExt=/\.(?:mp3|m4a|wav|aac|ogg|opus|flac)(?:[?#]|$)/i;
const videoExt=/\.(?:mp4|webm)(?:[?#]|$)/i;
function mediaKind(v){const s=String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return /^(?:image|imagem|foto|photo|slide|image\/.+)$/.test(s)?'image':/^(?:audio|music|sound|mp3|m4a|audio\/.+)$/.test(s)?'audio':/^(?:video|mp4|webm|video\/.+)$/.test(s)?'video':null}
export function normalizeTikTok(data,key='',requested='media'){
 if(!data||data.status===false||data.success===false||data.error)return null;
 const items=[],urls=new Set();let title='',count=0,duration=null;
 function add(raw,kind){
  const url=mediaURL(raw,key);if(!url||urls.has(url)||items.length>=40)return;
  const type=imageExt.test(url)?'image':audioExt.test(url)?'audio':videoExt.test(url)?'video':kind;
  if(!type)return;urls.add(url);items.push({type,url});
 }
 function walk(value,kind=null,depth=0){
  if(value==null||depth>7||++count>300)return;
  if(typeof value==='string'){add(value,kind);return;}
  if(Array.isArray(value)){for(const item of value.slice(0,40))walk(item,kind,depth+1);return}
  if(typeof value!=='object')return;
  const local=mediaKind(value.tipo||value.type||value.mime_type||value.mimeType||value.format)||kind;
  if(!title){for(const k of ['legenda','title','titulo','caption','descricao','description'])if(typeof value[k]==='string'&&value[k].trim()){title=value[k].trim().slice(0,180);if(key)title=title.split(key).join('[redigido]');break;}}
  if(duration===null){const n=Number(value.duracao??value.duration??value.duration_seconds);if(Number.isFinite(n)&&n>0&&n<=86400)duration=n;}
  for(const [key,v] of Object.entries(value)){
   const k=key.toLowerCase().replace(/[_-]/g,'');
   if(/^(?:video|videos|videourl|urlvideo|urlvideomp4|videodownload|downloadvideo|mp4|play|hdplay|nowatermark)$/.test(k))walk(v,'video',depth+1);
   else if(/^(?:audio|audios|audiourl|urlaudio|urlaudiomp3|music|musicurl|sound|mp3|downloadmusic|downloadaudio)$/.test(k))walk(v,'audio',depth+1);
   else if(/^(?:images|image|imagem|imageurl|photos|fotos|slides|slideshow|imageurls|photoimages)$/.test(k))walk(v,'image',depth+1);
   else if(/^(?:url|link|src|download|downloadurl|downloadlink|file|fileurl|mediaurl|path)$/.test(k))walk(v,local,depth+1);
   else if(/^(?:result|resultado|data|results|media|medias|midias|items|files|downloads|response|urls|links|attachments|formats)$/.test(k))walk(v,local,depth+1);
  }
 }
 walk(data);
 if(!items.length){
  for(const o of [data,data.resultado,data.result,data.data])for(const k of ['url','link','download','download_url','downloadUrl','file','file_url'])if(typeof o?.[k]==='string')add(o[k],requested==='audio'?'audio':'video');
 }
 const visual=items.filter(x=>x.type!=='audio'),audio=items.find(x=>x.type==='audio')?.url||null;
 return visual.length||audio?{title:title||'Publicação do TikTok',items:visual,audio,...(duration!==null?{duration}:{})}:null;
}
export default async function handler(req,res){
 if(!await featureAllowed(req,res,'tiktok'))return;
 if(requestedTicket(req)!==null)return deliverDownload(req,res,'tiktok');
 if(!guardRequest(req,res,'tiktok'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'TikTok não configurado.'});
 let url,mode;try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;url=tiktokUrl(body?.url);mode=body?.type??'media';if(!['media','audio'].includes(mode))throw Error()}catch{return res.status(400).json({error:'Informe um link válido de publicação do TikTok.'})}
 try{
  const options={headers:{Accept:'application/json'},redirect:'error'};
  let r=await fetch(tiktokDownloadEndpoint(url,key,mode),{...options,signal:AbortSignal.timeout(50000)});
  if(r.status===404||r.status>=500){await r.body?.cancel();r=await fetch(tiktokDownloadEndpoint(url,key,mode,'v2'),{...options,signal:AbortSignal.timeout(50000)});}
  if(!r.ok){const code=r.status;await r.body?.cancel();console.warn('Okarun TikTok upstream',{status:code});return res.status(code===429?429:502).json({error:code===429?'Limite de requisições atingido.':'O serviço não conseguiu preparar a mídia.',upstreamStatus:code})}
  const reader=r.body?.getReader();if(!reader)throw Error('EMPTY');const parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('TOO_LARGE')}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
  let data;try{data=JSON.parse(Buffer.concat(parts,size).toString('utf8'))}catch{return res.status(502).json({error:'O serviço não retornou JSON válido.'})}
  const result=normalizeTikTok(data,key,mode);
  if(!result){console.warn('Okarun TikTok unsupported response',{fields:Object.keys(data||{}).filter(k=>/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(k)).slice(0,20)});return res.status(502).json({error:'Nenhum arquivo temporário reconhecido na resposta do TikTok.'})}
  return res.json({...result,items:result.items.map((item,i)=>({...item,download:downloadTicket('tiktok',item.url,item.type,'vimobr-tiktok-'+(i+1))})),audioDownload:downloadTicket('tiktok',result.audio,'audio','vimobr-tiktok')});
 }catch(e){console.warn('Okarun TikTok failure',{name:e?.name});return res.status(502).json({error:e.name==='TimeoutError'?'O serviço demorou demais para responder.':'Não foi possível conectar à Okarun.'})}
}
