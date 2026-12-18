import {downloadTicket,requestedTicket,deliverDownload} from '../lib/media-download.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
export function instagramStoriesUsername(value){
 if(typeof value!=='string'||value.length>256)throw Error('invalid username');
 let raw=value.trim();
 if(/^https?:\/\//i.test(raw)){
  const u=new URL(raw,'https://api.okarunsystem.com.br');
  if(u.protocol!=='https:'||!['www.instagram.com','instagram.com','m.instagram.com'].includes(u.hostname)||u.port||u.username||u.password)throw Error('invalid host');
  const match=u.pathname.match(/^\/(?:stories\/)?([A-Za-z0-9._]{1,30})(?:\/\d+)?\/?$/);
  if(!match||/^\d+$/.test(match[1]))throw Error('invalid story path');
  raw=match[1];
 }
 raw=raw.replace(/^@/,'');
 if(!/^[A-Za-z0-9._]{1,30}$/.test(raw)||raw.startsWith('.')||raw.endsWith('.')||raw.includes('..'))throw Error('invalid username');
 return raw;
}
export function instagramUrl(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||!['www.instagram.com','instagram.com','m.instagram.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('invalid host');
 const match=u.pathname.match(/^\/(?:[A-Za-z0-9._]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{3,80})\/?$/);
 if(!match)throw Error('invalid path');
 return 'https://www.instagram.com/'+(match[1]==='reels'?'reel':match[1])+'/'+match[2]+'/';
}

export function instagramRequestURL(value){
 const canonical=instagramUrl(value);
 if(!/^https:\/\/www\.instagram\.com\/(?:reel|tv)\//.test(canonical))return canonical;
 const original=new URL(value);
 original.hash='';
 return original.href;
}

function mediaURL(raw,key){
 if(typeof raw!=='string'||raw.length>10000||raw.includes(key)||raw.includes(encodeURIComponent(key)))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const host=u.hostname.toLowerCase();
  // Only media delivery hosts; no arbitrary server-side media proxy.
  if(!['cdninstagram.com','fbcdn.net','instasave.website','savereels.app','api.okarunsystem.com.br','zero-two-apis.store'].some(d=>host===d||host.endsWith('.'+d)))return null;
  if((host==='api.okarunsystem.com.br'||host==='zero-two-apis.store'||host.endsWith('.zero-two-apis.store'))&&/^\/api(?:\/|$)/i.test(u.pathname))return null;
  if([...u.searchParams.keys()].some(k=>/^(?:apikey|api_key|access_token)$/i.test(k)))return null;
  return u.href;
 }catch{return null}
}
export function normalizeInstagram(data,key){
 if(data?.status!==true||!Array.isArray(data.midias))return null;
 const items=[];
 for(const item of data.midias.slice(0,20)){
  const kind=String(item?.tipo||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const type=/^(imagem|image|foto|photo)$/.test(kind)?'image':/^(video|mp4)$/.test(kind)?'video':null;
  if(!type)continue;
  const main=mediaURL(item.url,key),alternative=mediaURL(item.urlAlternativa,key),url=main||alternative;
  if(!url)continue;
  const raw=typeof item.nome==='string'&&!item.nome.includes(key)?item.nome:'';
  const name=raw.replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,180)||('instagram-'+(items.length+1)+(type==='video'?'.mp4':'.jpg'));
  items.push({type,url,alternative:alternative&&alternative!==url?alternative:null,thumbnail:mediaURL(item.thumbnail,key),name});
 }
 if(!items.length)return null;
 const title=items.length>1?'Carrossel do Instagram':items[0].type==='video'?'Vídeo do Instagram':'Imagem do Instagram';
 const expiry=Number(data.expiraEmSegundos);
 const video=items.find(i=>i.type==='video')?.url;
 return {title,items,total:items.length,expiresIn:Number.isFinite(expiry)&&expiry>0?Math.min(expiry,86400):null,...(video?{video}:{})};
}

function mediaType(hint,raw,defaultType){
 const value=String(hint||'').toLowerCase();
 if(/video|mp4|reel/.test(value))return 'video';
 if(/image|imagem|photo|foto|jpeg|png|webp/.test(value))return 'image';
 try{const p=new URL(raw).pathname.toLowerCase();if(/\.(?:mp4|webm)$/.test(p))return 'video';if(/\.(?:jpe?g|png|webp|avif|heic)$/.test(p))return 'image';}catch{}
 return defaultType;
}

// ZeroTwo returns different JSON layouts across media endpoints. Normalize to the
// same items contract already used by the Okarun-powered Instagram interface.
export function normalizeZeroTwo(data,key,postUrl=''){
 if(!data||typeof data!=='object'||data.status===false||data.success===false||data.error===true)return null;
 const defaultType=/\/(?:reel|reels|tv)\//.test(postUrl)?'video':'image';
 const items=[],seen=new Set();
 const add=(raw,hint,thumbnail)=>{
  const url=mediaURL(raw,key);
  if(!url||seen.has(url)||items.length>=20)return;
  seen.add(url);
  const type=mediaType(hint,url,defaultType),i=items.length+1;
  items.push({type,url,alternative:null,thumbnail:mediaURL(thumbnail,key),
   name:'instagram-'+i+(type==='video'?'.mp4':'.jpg')});
 };
 const walk=(node,hint,depth=0)=>{
  if(depth>6||items.length>=20||node==null)return;
  if(typeof node==='string'){add(node,hint);return;}
  if(Array.isArray(node)){for(const value of node.slice(0,30))walk(value,hint,depth+1);return;}
  if(typeof node!=='object')return;
  if(node.status===false||node.success===false)return;
  const kind=node.type||node.tipo||node.media_type||node.mediaType||node.mimetype||hint;
  const thumbnail=node.thumbnail||node.thumb||node.cover||null;
  // Walk only fields representing download media, never captions or profile URLs.
  for(const [field,value] of Object.entries(node).slice(0,75)){
   const k=field.toLowerCase().replace(/[^a-z0-9]/g,'');
   if(!/^(?:url|src|link|download|downloadurl|downloadlink|file|fileurl|mediaurl|videourl|imageurl|photourl|storyurl|storyvideo|storyimage|video|image|photo|videos|images|photos|mp4|hd|sd|media|midia|medias|midias|items|files|urls|links|resources|carousel|slides|stories|story|storyitems|results|resultados|downloads|result|resultado|data|response)$/.test(k))continue;
   const fieldKind=/^(?:video|videos|videourl|mp4|hd|sd)$/.test(k)?'video':
     /^(?:image|images|imageurl|photo|photos|photourl)$/.test(k)?'image':kind;
   if(typeof value==='string')add(value,fieldKind,thumbnail);
   else walk(value,fieldKind,depth+1);
  }
 };
 // The documented ZeroTwo response places the audio-capable Reel at
 // resultados.data.video. Prefer this exact media, not thumbnails or generic links.
 const documented=data.resultados?.data;
 if(defaultType==='video'&&documented&&typeof documented==='object'){
  const preferred=mediaURL(documented.video,key);
  if(preferred){
   return {title:'Vídeo do Instagram',items:[{type:'video',url:preferred,alternative:null,
    thumbnail:Array.isArray(documented.thumb)?mediaURL(documented.thumb[0],key):null,
    name:'instagram-1.mp4'}],total:1,expiresIn:null,video:preferred};
  }
 }
 walk(data.resultados??data.resultado??data.result??data.data??data);
 if(!items.length)return null;
 const video=items.find(i=>i.type==='video')?.url;
 return {title:items.length>1?'Carrossel do Instagram':video?'Vídeo do Instagram':'Imagem do Instagram',
  items,total:items.length,expiresIn:null,...(video?{video}:{})};
}

async function limitedJson(response){
 const reader=response.body?.getReader();if(!reader)throw Error('EMPTY');
 const chunks=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('TOO_LARGE');}
   chunks.push(Buffer.from(value));}
 }finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks,size).toString('utf8'));
}

// Preserve public Instagram Reel share parameters for API providers.
// A canonical link is available as a retry when an upstream cannot parse a share URL.
export function instagramReelCandidates(value){
 const original=instagramRequestURL(value);
 const variants=[original];
 const shared=new URL(original);
 const gwpx=shared.searchParams.get('gwpx');
 if(gwpx){
  const adapted=new URL(shared);
  adapted.searchParams.delete('gwpx');
  adapted.searchParams.set('fqnt',gwpx);
  variants.push(adapted.href);
 }
 const canonical=instagramUrl(original);
 if(canonical!==original)variants.push(canonical);
 return [...new Set(variants)];
}

// Provedores recebem URL validada e chave exclusivamente pelo servidor.
export async function resolveInstagram(url,{okarunKey,zeroKey,fetcher=fetch}={}){
 const videoPost=/\/reel\/|\/tv\//.test(new URL(url).pathname);
 const okarun=okarunKey?{name:'okarun',key:okarunKey,endpoint:'https://api.okarunsystem.com.br/api/dl/instagram',timeout:35000}:null;
 const zero=zeroKey?{name:'zero-two',key:zeroKey,endpoint:'https://zero-two-apis.store/api/instagram',timeout:20000}:null;
 const zeroDl=zeroKey?{name:'zero-two-dl',key:zeroKey,endpoint:'https://zero-two-apis.store/api/dl/instagram',timeout:25000}:null;
 // Okarun is the primary Instagram downloader for Reels and posts.
 // ZeroTwo remains a backup for failed responses, and the generic /dl backup
 // stays restricted to posts to avoid preferring a potentially muted Reel.
 const providers=(videoPost?[okarun,zero]:[okarun,zero,zeroDl]).filter(Boolean);
 let rateLimited=false,upstreamStatus=null;
 for(const provider of providers){
  const candidates=videoPost&&(provider.name==='zero-two'||provider.name==='okarun')?instagramReelCandidates(url):[url];
  for(const [index,candidate] of candidates.entries()){
   try{
    const endpoint=new URL(provider.endpoint);
    endpoint.searchParams.set('url',candidate);
    if(provider.name==='okarun')endpoint.searchParams.set('type','all');
    endpoint.searchParams.set('apikey',provider.key);
    const response=await fetcher(endpoint,{redirect:'error',signal:AbortSignal.timeout(videoPost?15000:provider.timeout),headers:{Accept:'application/json'}});
    if(!response.ok){
     upstreamStatus=response.status;
     rateLimited||=response.status===429;
     await response.body?.cancel().catch(()=>{});
     console.warn('Instagram provider HTTP failure',{provider:provider.name,status:response.status,attempt:index+1});
     // A definitive rate limit is not resolved by varying URL parameters.
     if(response.status===429)return {result:null,rateLimited,upstreamStatus};
     continue;
    }
    const data=await limitedJson(response);
    const result=provider.name==='okarun'
      ?normalizeInstagram(data,provider.key)||normalizeZeroTwo(data,provider.key,candidate)
      :normalizeZeroTwo(data,provider.key,candidate);
    if(result&&(!videoPost||result.items.some(item=>item.type==='video'))){
     return {result,provider:provider.name,rateLimited:false,upstreamStatus:null};
    }
    console.warn('Instagram provider unsupported response',{provider:provider.name,attempt:index+1});
   }catch(error){
    console.warn('Instagram provider unavailable',{provider:provider.name,name:error?.name||'Error',attempt:index+1});
   }
  }
 }
 return {result:null,rateLimited,upstreamStatus};
}

export async function resolveInstagramStories(username,{okarunKey,zeroKey,fetcher=fetch}={}){
 if(okarunKey){
  try{const u=new URL('https://api.okarunsystem.com.br/api/instagram/stories');u.searchParams.set('username',instagramStoriesUsername(username));u.searchParams.set('apikey',okarunKey);
   const r=await fetcher(u,{redirect:'error',signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});
   if(r.ok){const d=await limitedJson(r);const result=normalizeInstagram(d,okarunKey)||normalizeZeroTwo(d,okarunKey);if(result)return {result:{...result,title:'Stories de @'+username},provider:'okarun-stories',rateLimited:false};}
   else{await r.body?.cancel().catch(()=>{});if([401,403,429].includes(r.status))return {result:null,rateLimited:r.status===429,upstreamStatus:r.status};}
  }catch{}
 }
 if(!zeroKey)return {result:null,rateLimited:false};
 const endpoint=new URL('https://zero-two-apis.store/api/instagram/stories');
 endpoint.searchParams.set('username',instagramStoriesUsername(username));
 endpoint.searchParams.set('apikey',zeroKey);
 try{
  const response=await fetcher(endpoint,{redirect:'error',signal:AbortSignal.timeout(35000),headers:{Accept:'application/json'}});
  if(!response.ok){
   const status=response.status;
   await response.body?.cancel().catch(()=>{});
   console.warn('ZeroTwo Instagram stories HTTP failure',{status});
   return {result:null,rateLimited:status===429};
  }
  const data=await limitedJson(response);
  const result=normalizeZeroTwo(data,zeroKey);
  if(!result)return {result:null,rateLimited:false};
  return {result:{...result,title:'Stories de @'+username},provider:'zero-two-stories',rateLimited:false};
 }catch(error){
  console.warn('ZeroTwo Instagram stories unavailable',{name:error?.name||'Error'});
  return {result:null,rateLimited:false};
 }
}

export default async function handler(req,res){
 if(!await featureAllowed(req,res,'instagram'))return;
 if(requestedTicket(req)!==null)return deliverDownload(req,res,'instagram');
 if(!guardRequest(req,res,'instagram'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método inválido.'})}
 if(req.headers['sec-fetch-site']==='cross-site')return res.status(403).json({error:'Origem não permitida.'});
 const okarunKey=process.env.OKARUN_API_KEY?.trim(),zeroKey=process.env.ZERO_TWO_INSTAGRAM_API_KEY?.trim()||process.env.ZERO_TWO_API_KEY?.trim();
 if(!okarunKey&&!zeroKey)return res.status(503).json({error:'Serviço Instagram não configurado.'});
 let url,username,stories=false;
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  stories=typeof body?.username==='string'||(typeof body?.url==='string'&&/^https:\/\/(?:www\.|m\.)?instagram\.com\/(?:stories\/|[A-Za-z0-9._]{1,30}\/?(?:[?#]|$))/i.test(body.url));
  if(stories){
   username=instagramStoriesUsername(body.username??body.url);
  }else{
   url=instagramRequestURL(body?.url);
  }
 }catch{return res.status(400).json({error:'Informe um link válido de uma publicação, Reel ou usuário público do Instagram.'})}
 if(stories&&!okarunKey&&!zeroKey)return res.status(503).json({error:'Serviço de Stories não configurado.'});
 if(!stories&&/\/(?:reel|tv)\//.test(new URL(url).pathname)&&!okarunKey&&!zeroKey){
  return res.status(503).json({error:'Download de Reels não configurado.'});
 }
 const {result,provider,rateLimited,upstreamStatus}=stories
  ?await resolveInstagramStories(username,{okarunKey,zeroKey})
  :await resolveInstagram(url,{okarunKey,zeroKey});
 if(!result)return res.status(rateLimited?429:502).json({
  error:rateLimited?'O serviço de Instagram limitou as requisições. Tente novamente mais tarde.':stories?'Não foi possível obter Stories públicos deste perfil.':/\/(?:reel|tv)\//.test(new URL(url).pathname)?'A Okarun e o provedor alternativo não disponibilizaram este Reel'+(upstreamStatus?' (último status HTTP '+upstreamStatus+')':'')+'.':'Não foi possível preparar fotos ou vídeos deste link.'
 });
 return res.json({...result,source:provider,
  items:result.items.map(item=>({...item,
   download:downloadTicket('instagram',item.url,item.type,item.name),
   alternativeDownload:downloadTicket('instagram',item.alternative,item.type,item.name)}))});
}
