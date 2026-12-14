import {featureAllowed} from '../server/account/admin-console.js';
import nickHandler from '../lib/nick.js';
import {guardRequest} from '../lib/request-guard.js';
const providers=Object.freeze({spotify:{path:'/api/spotify/search',field:'query'},youtube:{path:'/youtube/pesquisar',field:'q'}});
const text=v=>typeof v==='string'?v.trim().slice(0,240):'';
export function searchEndpoint(platform,q,key){
 if(!Object.hasOwn(providers,platform)||typeof q!=='string'||q.trim().length<2||q.trim().length>100)throw Error('invalid');
 const p=providers[platform],url=new URL(p.path,'https://api.okarunsystem.com.br');url.searchParams.set(p.field,q.trim());url.searchParams.set('apikey',key);
 if(platform==='spotify'){url.searchParams.set('types','track');url.searchParams.set('limit','10')}return url;
}
function official(platform,x){
 let id=platform==='spotify'?x.trackId||x.track_id||x.id:x.videoId||x.video_id||x.id;
 const raw=x.external_urls?.spotify||x.external_url||x.externalUrl||x.url||x.link||x.uri||x.videoUrl||x.spotifyUrl;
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
function thumbnail(x){
 let raw=x.thumbnail||x.thumbnail_url||x.thumbnailUrl||x.image||x.image_url||x.cover||x.cover_url||x.album_cover||x.album_image||x.artwork||x.album?.images?.[0]?.url||x.thumbnails?.[0]?.url||x.images?.[0]?.url;
 if(raw&&typeof raw==='object')raw=raw.url;
 if(typeof raw!=='string'||raw.length>1200)return '';
 try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['i.scdn.co','mosaic.scdn.co','image-cdn-ak.spotifycdn.com','image-cdn-fa.spotifycdn.com','image-cdn.spotifycdn.com','i.ytimg.com','img.youtube.com'].includes(u.hostname))return u.origin+u.pathname}catch{}return '';
}
export function normalizeResults(platform,payload,key=''){
 if(!Object.hasOwn(providers,platform)||!payload||payload.success===false||payload.status===false||payload.error)return [];
 const results=[],seen=new Set();let visits=0;
 function walk(x,depth=0){
  if(!x||depth>9||++visits>400||results.length>=10)return;
  if(Array.isArray(x)){for(const item of x.slice(0,60))walk(item,depth+1);return}
  if(typeof x!=='object')return;
  const title=text(x.title||x.name||x.titulo||x.trackName),url=official(platform,x);
  if(title&&url&&!seen.has(url)&&!(key&&title.includes(key))&&x.explicit!==true&&x.isExplicit!==true){
   const raw=x.artists||x.artist||x.author||x.channel||x.uploader||x.channelTitle||x.artistName;
   const subtitle=Array.isArray(raw)?raw.slice(0,5).map(v=>text(typeof v==='string'?v:v?.name)).filter(Boolean).join(', '):text(typeof raw==='object'?raw?.name||raw?.title:raw);
   seen.add(url);results.push({title,url,subtitle:key&&subtitle.includes(key)?'':subtitle,thumbnail:thumbnail(x)});
  }
  for(const k of ['data','result','results','resultado','tracks','items','videos','video','response','musics','songs','search','contents'])if(x[k])walk(x[k],depth+1);
 }
 walk(payload);return results;
}
async function read(r){const max=1000000;if(Number(r.headers.get('content-length')||0)>max){await r.body?.cancel();throw Error('large')}const reader=r.body?.getReader();if(!reader)throw Error('empty');const chunks=[];let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('large')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}return JSON.parse(Buffer.concat(chunks,n).toString('utf8'))}
export default async function handler(req,res){
 if(!await featureAllowed(req,res,'media-search'))return;
 if(req.method==='POST'){let payload;try{payload=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{}if(payload?.action==='nick'){res.setHeader('Cache-Control','no-store');return nickHandler(req,res,payload)}}
 if(!guardRequest(req,res,'media-search'))return;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método não permitido.'})}
 const key=process.env.OKARUN_API_KEY?.trim();if(!key)return res.status(503).json({error:'Pesquisa não configurada.'});
 let body,url;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;url=searchEndpoint(body?.platform,body?.q,key)}catch{return res.status(400).json({error:'Informe um termo de 2 a 100 caracteres.'})}
 try{const r=await fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(22000),headers:{Accept:'application/json','User-Agent':'VimoBr/1.0'}});
 if(!r.ok){const status=r.status;await r.body?.cancel();return res.status(status===429?429:502).json({error:status===429?'Limite de pesquisas atingido.':'A pesquisa está indisponível no momento.'})}
 const data=await read(r);if(data?.success===false||data?.status===false||data?.error)return res.status(502).json({error:'O serviço não conseguiu pesquisar.'});
 return res.status(200).json({items:normalizeResults(body.platform,data,key)});
 }catch{return res.status(502).json({error:'Não foi possível concluir a pesquisa.'})}
}
