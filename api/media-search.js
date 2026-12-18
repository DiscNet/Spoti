import downloadDocs from '../lib/download-docs.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {tiktokUrl,tryTikTok} from './tiktok.js';
import nickHandler from '../lib/nick.js';
import {guardRequest} from '../lib/request-guard.js';
const providers=Object.freeze({spotify:{path:'/api/spotify/search',field:'query'},youtube:{path:'/youtube/pesquisar',field:'q'},tiktok:{path:'/api/tiktok/search',field:'q'}});
const text=v=>typeof v==='string'?v.trim().slice(0,240):'';
export function searchEndpoint(platform,q,key){
 if(!Object.hasOwn(providers,platform)||typeof q!=='string'||q.trim().length<2||q.trim().length>100)throw Error('invalid');
 const p=providers[platform],url=new URL(p.path,'https://api.okarunsystem.com.br');
 url.searchParams.set(p.field,q.trim());url.searchParams.set('apikey',key);
 if(platform==='spotify'){url.searchParams.set('types','track');url.searchParams.set('limit','10')}
 if(platform==='tiktok')url.searchParams.set('count','10');
 return url;
}
function official(platform,x){
 if(platform==='tiktok'){
  for(const raw of [x.link_video,x.url_video,x.web_url,x.permalink,x.share_url,x.shareUrl,x.webVideoUrl,x.video_url,x.videoUrl,x.tiktok_url,x.tiktokUrl,x.post_url,x.postUrl,x.url,x.link,x.share_info?.share_url,x.shareInfo?.shareUrl]){try{return tiktokUrl(raw)}catch{}}
  const id=x.aweme_id||x.awemeId||x.video_id||x.videoId||x.id;
  const username=x.autor?.unique_id||x.autor?.username||(typeof x.autor==="string"?x.autor:null)||x.author?.unique_id||x.author?.uniqueId||x.author?.username||x.authorMeta?.name||x.username||x.unique_id;
  if(typeof id==='string'&&/^\d{5,25}$/.test(id)&&typeof username==='string'&&/^@?[A-Za-z0-9._-]+$/.test(username))return 'https://www.tiktok.com/@'+username.replace(/^@/,'')+'/video/'+id;
  return null;
 }
 let id=platform==='spotify'?x.trackId||x.track_id||x.id:x.videoId||x.video_id||x.id;
 const raw=x.external_urls?.spotify||x.external_url||x.externalUrl||x.url||x.link||x.uri||x.videoUrl||x.spotifyUrl||x.spotify_url;
 const rx=platform==='spotify'?/^[A-Za-z0-9]{22}$/:/^[A-Za-z0-9_-]{11}$/;
 if(typeof raw==='string'){
  if(platform==='spotify'&&raw.startsWith('spotify:track:'))id=raw.split(':').at(-1);
  else try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port){
   if(platform==='spotify'&&u.hostname==='open.spotify.com'){const m=u.pathname.match(/^\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})\/?$/);if(m)id=m[1]}
   if(platform==='youtube'){if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)){if(u.pathname==='/watch')id=u.searchParams.get('v');else if(u.pathname.startsWith('/shorts/'))id=u.pathname.split('/')[2]}else if(u.hostname==='youtu.be')id=u.pathname.split('/')[1]}
  }}catch{}
 }
 if(typeof id==='object')id=id?.videoId;
 if(typeof id!=='string'||!rx.test(id))return null;
 return platform==='spotify'?'https://open.spotify.com/track/'+id:'https://www.youtube.com/watch?v='+id;
}
function thumbnail(x,platform,key){
 let raw=x.thumbnail||x.thumbnail_url||x.thumbnailUrl||x.image||x.image_url||x.cover||x.cover_url||x.capa_url||x.album_cover||x.album_image||x.artwork||x.album?.images?.[0]?.url||x.thumbnails?.[0]?.url||x.images?.[0]?.url||x.origin_cover||x.dynamic_cover||x.video?.cover?.url_list?.[0]||x.video?.cover;
 if(raw&&typeof raw==='object')raw=raw.url||raw.url_list?.[0]||raw.urlList?.[0];
 if(typeof raw!=='string'||raw.length>4000||(key&&raw.includes(key)))return '';
 if(platform==='tiktok'){try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(?:^|\.)(?:tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|tiktokv\.com|byteoversea\.com|ibytedtos\.com)$/.test(u.hostname)&&![...u.searchParams.keys()].some(k=>/^(?:api[_-]?key|access_token)$/i.test(k)))return u.href}catch{}return '';}
 try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['i.scdn.co','mosaic.scdn.co','image-cdn-ak.spotifycdn.com','image-cdn-fa.spotifycdn.com','image-cdn.spotifycdn.com','i.ytimg.com','img.youtube.com'].includes(u.hostname))return u.origin+u.pathname}catch{}return '';
}
export function normalizeResults(platform,payload,key=''){
 if(!Object.hasOwn(providers,platform)||!payload||payload.success===false||payload.status===false||payload.error)return [];
 const results=[],seen=new Set();let visits=0;
 function walk(x,depth=0){
  if(!x||depth>9||++visits>400||results.length>=10)return;
  if(Array.isArray(x)){for(const item of x.slice(0,60))walk(item,depth+1);return}
  if(typeof x!=='object')return;
  const title=text(x.title||x.name||x.titulo||x.nome||x.trackName||x.desc||x.description||x.caption||x.descricao)||(platform==='tiktok'?'Publicação do TikTok':''),url=official(platform,x);
  if(title&&url&&!seen.has(url)&&!(key&&title.includes(key))&&x.explicit!==true&&x.isExplicit!==true&&x.is_ad!==true&&x.isAd!==true&&x.age_restricted!==true&&x.ageRestricted!==true&&x.is_private!==true){
   const raw=x.artists||x.artistas||x.artist||x.author||x.channel||x.uploader||x.channelTitle||x.artistName;
   const subtitle=Array.isArray(raw)?raw.slice(0,5).map(v=>text(typeof v==='string'?v:v?.name)).filter(Boolean).join(', '):text(typeof raw==='object'?raw?.nickname||raw?.name||raw?.title||raw?.unique_id||raw?.uniqueId:raw);
   seen.add(url);results.push({title,url,subtitle:key&&subtitle.includes(key)?'':subtitle,thumbnail:thumbnail(x,platform,key)});
  }
  for(const k of ['lista','aweme','item','tiktoks','dados','data','result','results','resultado','tracks','items','videos','video','response','musics','songs','search','contents','aweme_list','aweme_info','item_list','itemList','video_list','list','posts','resultados','publicacoes'])if(x[k])walk(x[k],depth+1);
 }
 walk(payload);return results;
}
async function read(r){const max=1000000;if(Number(r.headers.get('content-length')||0)>max){await r.body?.cancel();throw Error('large')}const reader=r.body?.getReader();if(!reader)throw Error('empty');const chunks=[];let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('large')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}return JSON.parse(Buffer.concat(chunks,n).toString('utf8'))}
export default async function handler(req,res){
 if(req.query?.downloadDocs==='1')return downloadDocs(req,res);
 if(!await featureAllowed(req,res,'media-search'))return;
 if(req.method==='POST'){let payload;try{payload=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{}if(payload?.action==='nick'){res.setHeader('Cache-Control','no-store');return nickHandler(req,res,payload)}}
 if(!guardRequest(req,res,'media-search'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método não permitido.'})}
 const key=process.env.OKARUN_API_KEY?.trim();const zeroKey=process.env.ZERO_TWO_API_KEY?.trim();
 let body,url;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;url=searchEndpoint(body?.platform,body?.q,key)}catch{return res.status(400).json({error:'Informe um termo de 2 a 100 caracteres.'})}
 if(body.platform==='tiktok'&&!await featureAllowed(req,res,'tiktok'))return;
 if(!key&&!(body.platform==='spotify'&&zeroKey))return res.status(503).json({error:'Pesquisa não configurada.'});
 if(body.platform==='tiktok')return sendTikTokSearch(res,body.q,key);
 if(body.platform==='spotify'&&zeroKey){
  if(key)try{const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});if(r.ok){const items=normalizeResults('spotify',await read(r),key);if(items.length)return res.json({items});}else await r.body?.cancel();}catch{}
  try{const fallback=new URL('https://zero-two-apis.store/api/spotify/search');fallback.search=new URLSearchParams({q:body.q.trim(),type:'track',limit:'10',apikey:zeroKey});const r=await fetch(fallback,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});if(!r.ok){await r.body?.cancel();throw Error('upstream');}const data=await read(r);if(data.status!==true)throw Error('upstream');return res.json({items:normalizeResults('spotify',data,zeroKey)});}catch{return res.status(502).json({error:'Não foi possível concluir a pesquisa Spotify.'});}
 }
 try{const options={method:'GET',redirect:'error',signal:AbortSignal.timeout(22000),headers:{Accept:'application/json','User-Agent':'VimoBr/1.0'}};const r=await fetch(url,options);
 if(!r.ok){const status=r.status;await r.body?.cancel();return res.status(status===429?429:502).json({error:status===429?'Limite de pesquisas atingido.':'A pesquisa está indisponível no momento.'})}
 const data=await read(r);if(data?.success===false||data?.status===false||data?.error)return res.status(502).json({error:'O serviço não conseguiu pesquisar.'});
 return res.status(200).json({items:normalizeResults(body.platform,data,key)});
 }catch{return res.status(502).json({error:'Não foi possível concluir a pesquisa.'})}
}

export async function sendTikTokSearch(res,q,key,fetcher=fetch){
 const first=searchEndpoint('tiktok',q,key),second=new URL(first),third=new URL(first);
 second.pathname='/download/tiktoksearch';
 third.searchParams.delete('q');third.searchParams.set('query',q.trim());
 let empty=false;
 try{
  const items=await tryTikTok([first,second,third],data=>{
   const rows=normalizeResults('tiktok',data,key);
   if(rows.length)return rows;
   if([data,data?.resultado,data?.data,data?.videos].some(x=>Array.isArray(x)&&!x.length))empty=true;
  },fetcher);
  return res.json({items});
 }catch(e){
  if(empty&&!e.status)return res.json({items:[]});
  return res.status(e.status===429?429:502).json({error:'Pesquisa do TikTok indisponível.',upstreamStatus:e.status});
 }
}
