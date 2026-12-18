import {authorizeApiKey} from '../server/account/api-keys.js';
import {authorizeDocsAccess} from '../server/account/docs-access.js';
import {downloadTicket,requestedTicket,deliverDownload} from './media-download.js';
import {guardRequest} from './request-guard.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {instagramRequestURL} from '../api/instagram.js';
import {tiktokUrl,resolveTikTok} from '../api/tiktok.js';
import {youtubeUrl} from '../api/youtube.js';
import {normalizeResults,sendTikTokSearch} from '../api/media-search.js';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const ORIGIN='https://api.okarunsystem.com.br';
const PUBLIC='https://www.vimobr.space';
const routes=Object.freeze({
 instagram:{path:'/api/dl/instagram',validate:instagramRequestURL,feature:'instagram',kind:'video',params:{type:'all'}},
 tiktok:{path:'/api/download/tiktok/v4',validate:tiktokUrl,feature:'tiktok',kind:'video'},
 'youtube-video':{path:'/api/dl/ytvideo4',validate:youtubeUrl,feature:'youtube',kind:'video'},
 'youtube-audio':{path:'/api/dl/ytaudio',validate:youtubeUrl,feature:'youtube',kind:'audio'},
 facebook:{path:'/api/facebook',kind:'video',hosts:['facebook.com','www.facebook.com','m.facebook.com','fb.watch'],match:/^\/(?:[^/]+\/videos\/\d+|reel\/\d+|share\/(?:v|r)\/[\w-]+|videos\/\d+|watch|[\w-]{5,80})\/?$/},
 twitter:{path:'/api/dl/twitter2',kind:'video',hosts:['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'],match:/^\/(?:[\w]+\/status|i\/web\/status)\/\d+\/?$/},
 kwai:{path:'/api/kwai/video',kind:'video',hosts:['kwai.com','www.kwai.com','k.kwai.com','m.kwai.com'],match:/^\/(?:[\w@.-]+\/video\/\d+|video\/[\w-]+|p\/[\w-]+|[\w-]{4,100})\/?$/},
 soundcloud:{path:'/api/soundcloud',kind:'audio',hosts:['soundcloud.com','www.soundcloud.com','m.soundcloud.com','on.soundcloud.com'],match:/^\/(?:[\w-]+\/[\w-]+|[\w-]{5,80})\/?$/},
 pinterest:{path:'/api/pinterest_mp4',kind:'video',hosts:['pinterest.com','www.pinterest.com','br.pinterest.com','pin.it'],match:/^\/(?:pin\/\d+|[\w-]{4,80})\/?$/},
 'youtube-search':{path:'/youtube/pesquisar',search:'youtube',field:'q',feature:'youtube'},
 'tiktok-search':{path:'/api/tiktok/search',search:'tiktok',field:'q',feature:'tiktok',params:{count:'10'}}
});
function platformUrl(value,spec){
 if(typeof value!=='string'||value.length>2048)throw Error('invalid');
 if(spec.validate)return spec.validate(value);
 const u=new URL(value);
 if(u.protocol!=='https:'||u.port||u.username||u.password||!spec.hosts.includes(u.hostname)||!spec.match.test(u.pathname))throw Error('invalid');
 const watch=u.hostname.endsWith('facebook.com')&&u.pathname==='/watch';
 const id=watch?u.searchParams.get('v'):null;
 if(watch&&!/^\d+$/.test(id||''))throw Error('invalid');
 u.search='';u.hash='';if(watch)u.searchParams.set('v',id);
 return u.href;
}
export function downloadEndpoint(action,p,key){
 if(!Object.hasOwn(routes,action)||!key)throw Error('invalid');
 const spec=routes[action],u=new URL(spec.path,ORIGIN);
 if(spec.search){const q=typeof p?.q==='string'?p.q.trim():'';if(q.length<2||q.length>100)throw Error('invalid');u.searchParams.set(spec.field,q);}
 else u.searchParams.set('url',platformUrl(p?.url,spec));
 for(const [k,v] of Object.entries(spec.params||{}))u.searchParams.set(k,v);
 u.searchParams.set('apikey',key);return u;
}
const extKind=url=>/\.(?:mp3|m4a|ogg|opus|aac|wav|flac)(?:[?#]|$)/i.test(url)?'audio':/\.(?:mp4|webm)(?:[?#]|$)/i.test(url)?'video':/\.(?:jpg|jpeg|png|webp|avif|gif|heic)(?:[?#]|$)/i.test(url)?'image':null;
const hintKind=v=>/^(?:audio|music|mp3|m4a|audio\/.+)$/i.test(v)?'audio':/^(?:video|mp4|webm|video\/.+)$/i.test(v)?'video':/^(?:image|imagem|photo|foto|image\/.+)$/i.test(v)?'image':null;
export function normalizeDownload(action,data,key,sign=downloadTicket){
 const spec=routes[action];if(!spec||spec.search||!data||data.status===false||data.success===false||data.error)return [];
 const items=[],seen=new Set();let visits=0;
 function walk(v,kind,depth=0){
  if(!v||depth>7||++visits>300||items.length>=30)return;
  if(typeof v==='string'){
   if(!/^https:\/\//i.test(v)&&!/^\/(?!\/)/.test(v))return;
   if(key&&(v.includes(key)||v.includes(encodeURIComponent(key))))return;
   let url;try{url=new URL(v,ORIGIN)}catch{return}
   if(url.origin===ORIGIN&&!/^\/(?:temp|files|uploads|download|downloads|media|static)\//i.test(url.pathname))return;
   const actual=extKind(url.href)||kind||spec.kind;
   if(spec.kind==='audio'&&actual!=='audio'||action==='youtube-video'&&actual!=='video'||seen.has(url.href))return;
   const ticket=sign('download',url.href,actual,'vimobr-'+action+'-'+(items.length+1),{ttl:300000});
   if(ticket){seen.add(url.href);items.push({type:actual,download:new URL(ticket,PUBLIC).href});}
   return;
  }
  if(Array.isArray(v)){for(const x of v.slice(0,40))walk(x,kind,depth+1);return}
  if(typeof v!=='object'||v.status===false||v.success===false||v.explicit===true||v.age_restricted===true||v.ageRestricted===true||v.is_private===true)return;
  const local=hintKind(String(v.tipo||v.type||v.format||v.mimeType||''))||kind;
  for(const [name,x] of Object.entries(v).slice(0,70)){
   const k=name.toLowerCase().replace(/[_-]/g,'');
   if(/^(video|videos|videourl|urlvideo|urlvideomp4|videodownload|downloadvideo|mp4|hd|sd|nowatermark|play)$/.test(k))walk(x,'video',depth+1);
   else if(/^(audio|audios|audiourl|urlaudio|urlaudiomp3|mp3|m4a|music|musicurl|downloadaudio)$/.test(k))walk(x,'audio',depth+1);
   else if(/^(images|imageurl|photos|fotos|imagem|slides)$/.test(k))walk(x,'image',depth+1);
   else if(/^(url|link|src|download|downloadurl|downloadlink|file|fileurl|mediaurl|urlalternativa|path|result|resultados?|results|data|media|medias|midias|items|files|downloads|response|urls|links|attachments|formats)$/.test(k))walk(x,local,depth+1);
  }
 }
 walk(data,null);return items;
}
async function limitedJson(r){
 const chunks=[];let n=0;for await(const chunk of r.body){n+=chunk.byteLength;if(n>2000000)throw Error('large');chunks.push(Buffer.from(chunk));}
 return JSON.parse(Buffer.concat(chunks,n).toString('utf8'));
}
const types={'video/mp4':'mp4','video/webm':'webm','audio/mpeg':'mp3','audio/mp4':'m4a','audio/ogg':'ogg','audio/wav':'wav','audio/aac':'aac','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
async function direct(r,res,action,type){
 const limit=type.startsWith('image/')?20*1048576:100*1048576,declared=Number(r.headers.get('content-length')||0);
 if(declared>limit||!r.body){await r.body?.cancel();return res.status(declared>limit?413:502).json({error:'Arquivo indisponível ou acima do limite.'})}
 let count=0;const limiter=new Transform({transform(chunk,enc,cb){count+=chunk.length;cb(count>limit?Error('size'):null,chunk)},flush(cb){cb(count?null:Error('empty'))}});
 res.setHeader('Content-Type',type);res.setHeader('Content-Disposition','attachment; filename="vimobr-'+action+'.'+types[type]+'"');res.status(200);
 await pipeline(Readable.fromWeb(r.body),limiter,res);
}
export default async function handler(req,res){
 if(requestedTicket(req)!==null)return deliverDownload(req,res,'download');
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método inválido.'});
 if(!guardRequest(req,res,'download-docs'))return;
 const action=req.query?.action;
 if(!Object.hasOwn(routes,action))return res.status(404).json({error:'Rota inexistente.'});
 const spec=routes[action];if(spec.feature&&!await featureAllowed(req,res,spec.feature))return;
 const auth=req.method==='POST'?await authorizeDocsAccess(req):await authorizeApiKey(req.query?.apikey);
 if(!auth.ok)return res.status(auth.status).json({error:auth.error});
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Okarun não configurada.'});
 let upstream;try{const p=req.method==='POST'?(typeof req.body==='string'?JSON.parse(req.body):req.body):req.query;upstream=downloadEndpoint(action,p,key)}catch{return res.status(400).json({error:'Informe um link público autorizado ou termo válido.'})}
 try{
  if(action==='tiktok-search')return sendTikTokSearch(res,upstream.searchParams.get('q'),key);
  if(action==='tiktok'){
   const result=await resolveTikTok(upstream.searchParams.get('url'),key);
   const rows=[...result.items];if(result.audio)rows.push({type:'audio',url:result.audio});
   const items=rows.map(({url,type},i)=>{
    const path=downloadTicket('download',url,type,'vimobr-tiktok-'+(i+1),{ttl:300000});
    return path?{type,download:new URL(path,PUBLIC).href}:null;
   }).filter(Boolean);
   if(!items.length)throw Error('empty');
   return res.json({status:true,items,expiresIn:300});
  }
  const r=await fetch(upstream,{redirect:'error',signal:AbortSignal.timeout(100000),headers:{Accept:'application/json,video/mp4;q=0.8,audio/mpeg;q=0.8'}});
  if(!r.ok){await r.body?.cancel();return res.status(r.status===429?429:502).json({error:'A Okarun não disponibilizou esta mídia.',upstreamStatus:r.status})}
  const type=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(!spec.search&&Object.hasOwn(types,type)){
   if(spec.kind==='audio'&&!type.startsWith('audio/')||action==='youtube-video'&&!type.startsWith('video/')){await r.body?.cancel();return res.status(502).json({error:'Formato de mídia inesperado.'})}
   return await direct(r,res,action,type);
  }
  const data=await limitedJson(r);
  if(spec.search)return res.json({items:normalizeResults(spec.search,data,key)});
  const items=normalizeDownload(action,data,key);
  if(!items.length)return res.status(502).json({error:'Nenhum arquivo de mídia reconhecido na resposta da Okarun.'});
  return res.json({status:true,items,expiresIn:300});
 }catch(e){if(e.status===429)return res.status(429).json({error:"Limite de requisições atingido."});if(res.headersSent||res.destroyed){if(!res.destroyed)res.destroy();return}return res.status(502).json({error:'Não foi possível concluir a requisição à Okarun.'})}
}
