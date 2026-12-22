import {authorizeApiKey} from '../server/account/api-keys.js';
import {authorizeDocsAccess} from '../server/account/docs-access.js';
import {normalizeResults} from './media-search.js';
import {requestedTicket,deliverDownload} from '../lib/media-download.js';
import {storeSpotifyResponse,storeSpotifyDownload,deliverStoredSpotifyDownload} from '../lib/spotify-storage.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
import { tokitoFetch } from '../lib/tokito.js';
import { spotifyContent, albumEndpoint, normalizeAlbum, playlistEndpoint, normalizePlaylist, playlistLimit, spotifyCover, trackCover } from '../lib/spotify-album.js';

const endpoint = 'https://api.okarunsystem.com.br/api/dl/spotify';
const audioFields = ['url_audio_mp3', 'url_audio', 'download', 'downloadUrl', 'download_url', 'downloadLink', 'download_link', 'mp3', 'mp3Url', 'mp3_url', 'audio', 'audioUrl', 'audio_url', 'streamUrl', 'stream_url'];
const containerFields = ['resultado', 'resultados', 'result', 'data', 'results', 'items', 'tracks', 'track', 'song', 'songs', 'downloads', 'files', 'midias', 'medias', 'audios'];

function safeAudio(value, key, origin=endpoint) {
  if (typeof value !== 'string' || (key && value.includes(key))) return null;
  try {
    if (!/^https:\/\//i.test(value) && !/^\/(?!\/)/.test(value)) return null;
    const url = new URL(value, origin);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname.startsWith('/api/') ||
        /(^|\.)spotify\.com$/i.test(url.hostname) || url.searchParams.has('apikey') ||
        url.searchParams.has('api_key') || /\.(?:png|jpe?g|webp|gif|svg|avif|mp4|webm)(?:$)/i.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}

export function normalizeSpotifyResponse(data, key, origin) {
  if (!data || data.status === false || data.success === false || data.error) return null;
  const queue = [{ value: data, title: '', depth: 0 }];
  const visited = new Set();
  let fallback;
  while (queue.length && visited.size < 100) {
    const { value, title, depth } = queue.shift();
    if (!value || depth > 7) continue;
    if (typeof value === 'string') {
      const audio = safeAudio(value, key, origin);
      if (audio && !fallback) fallback = { audio, title: title || 'Faixa preparada' };
      continue;
    }
    if (typeof value !== 'object' || visited.has(value)) continue;
    visited.add(value);
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 20)) queue.push({ value: item, title, depth: depth + 1 });
      continue;
    }
    if (/^(?:image|imagem|video|photo|foto)$/i.test(String(value.tipo||value.type||''))) continue;
    const name = [value.name_music, value.title, value.nome, value.titulo, value.name, value.track?.name, value.track?.title, title]
      .find(v => typeof v === 'string' && v.trim())?.slice(0, 180) || '';
    for (const field of audioFields) {
      const candidate = value[field];
      const audio = safeAudio(candidate, key, origin) || safeAudio(candidate?.url, key, origin) || safeAudio(candidate?.link, key, origin);
      if (audio) return { audio, title: name || 'Faixa preparada' };
      if (candidate && typeof candidate === 'object') queue.push({ value: candidate, title: name, depth: depth + 1 });
    }
    // Some providers put a direct audio URL in "url" or "link".
    for (const field of ['url', 'link']) {
      const audio = safeAudio(value[field], key, origin);
      if (audio && !fallback) fallback = { audio, title: name || 'Faixa preparada' };
    }
    for (const field of containerFields) {
      if (value[field]) queue.push({ value: value[field], title: name, depth: depth + 1 });
    }
  }
  return fallback || null;
}


function metadataText(v) {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, 180) : undefined;
}
function artistText(v) {
  if (Array.isArray(v)) return metadataText(v.map(x => typeof x === 'string' ? x : x?.name).filter(Boolean).join(', '));
  return metadataText(typeof v === 'object' ? v?.name : v);
}
function coverUrl(v, key) {
  if (typeof v !== 'string' || v.includes(key)) return undefined;
  try {
    const u = new URL(v);
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port &&
      ![...u.searchParams.keys()].some(k => /^(api[_-]?key|token|access_token)$/i.test(k))) return u.href;
  } catch {}
}
export function normalizeTrackMetadata(data, key) {
  const out = {};
  const queue = [data?.resultado ?? data];
  const seen = new Set();
  while (queue.length && seen.size < 60) {
    const x = queue.shift();
    if (!x || typeof x !== 'object' || seen.has(x)) continue;
    seen.add(x);
    if (Array.isArray(x)) { queue.push(...x.slice(0, 10)); continue; }
    out.title ||= metadataText(x.name_music ?? x.track_name ?? x.title ?? x.nome ?? x.titulo ?? x.name);
    out.artist ||= artistText(x.artists ?? x.artistas ?? x.autor ?? x.author ?? x.artist ?? x.artist_name);
    if (typeof x.release_date === 'string' && /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(x.release_date)) out.releaseDate ||= x.release_date;
    if (Number.isInteger(x.track_number) && x.track_number > 0) out.trackNumber ||= x.track_number;
    if (typeof x.explicit === 'boolean' && out.explicit === undefined) out.explicit = x.explicit;
    if (typeof x.id === 'string' && /^[A-Za-z0-9]{22}$/.test(x.id)) out.spotifyUrl ||= 'https://open.spotify.com/track/' + x.id;
    out.album ||= metadataText(typeof x.album === 'object' ? x.album?.name ?? x.album?.title : x.album ?? x.album_name);
    const duration = x.duration_ms ?? x.durationMs ?? x.duracao_ms;
    const label = x.time ?? x.duration ?? x.duracao;
    if (!out.durationLabel && Number.isFinite(Number(duration)) && Number(duration) > 0) {
      out.durationMs ||= Number(duration);
      const s = Math.floor(Number(duration)/1000);
      out.durationLabel = Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
    }
    if (!out.durationLabel && typeof label === 'string' && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(label.trim())) out.durationLabel = label.trim();
    const images = [x.album?.images, x.images].flatMap(a => Array.isArray(a) ? a : []).filter(Boolean).sort((a,b) => (Number(b.width)||0)-(Number(a.width)||0));
    const candidates = [x.cover, x.capa_url, x.cover_url, x.coverUrl, x.album_cover, x.album_image, x.image_url, x.url_image, x.url_img, x.image, x.thumbnail, x.artwork, x.artwork_url, x.artworkUrl, x.picture, ...images, x.album?.image, x.album?.cover];
    out.cover ||= trackCover(x,key);
    for (const c of candidates) {
      out.cover ||= coverUrl(typeof c === 'object' ? c?.url ?? c?.src : c, key);
    }
    for (const k of ['resultado','result','data','track','tracks','item','items','metadata','spotify','info']) if (x[k]) queue.push(x[k]);
  }
  return Object.fromEntries(Object.entries(out).filter(([,v])=>v !== undefined && v !== null && v !== ''));
}
// Artwork fallback is public metadata only: it never requests or downloads audio.
const artworkCache=new Map(),ART_TTL=6*60*60*1000,ART_MISS=120000;
export async function publicTrackArtwork(url,fetcher=fetch){
 const content=spotifyContent(url,'track');if(!content)return {};
 const cached=artworkCache.get(content.url);if(cached&&cached.until>Date.now())return cached.value;
 let value={};
 try{
  const endpoint=new URL('https://open.spotify.com/oembed');endpoint.searchParams.set('url',content.url);
  const response=await fetcher(endpoint,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(4500)});
  if(response.ok){
   const d=await response.json(),cover=spotifyCover(d?.thumbnail_url);
   if(cover)value={cover,title:metadataText(d.title)};
  }
 }catch{}
 if(artworkCache.size>=1000)artworkCache.delete(artworkCache.keys().next().value);
 artworkCache.set(content.url,{value,until:Date.now()+(value.cover?ART_TTL:ART_MISS)});
 return value;
}
async function artworkBatch(raw,res){
 if(!Array.isArray(raw.urls)||raw.urls.length<1||raw.urls.length>12||raw.urls.some(u=>!spotifyContent(u,'track')))return res.status(400).json({error:'Informe de 1 a 12 links de faixa.',retryable:false});
 const urls=[...new Set(raw.urls.map(u=>spotifyContent(u,'track').url))],items=[];
 for(let i=0;i<urls.length;i+=4){
  items.push(...await Promise.all(urls.slice(i,i+4).map(async url=>({url,...await publicTrackArtwork(url)}))));
 }
 return res.json({items});
}
async function fetchTrackMetadata(url, key) {
  try {
    const u = new URL(endpoint + '/track');
    u.searchParams.set('apikey', key);
    u.searchParams.set('url', url);
    const r = await fetch(u, {headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(6500)});
    if (!r.ok) { console.warn('Okarun metadata HTTP',{status:r.status}); return {}; }
    const raw = await r.json();
    if (raw?.status === false) return {};
    const meta = normalizeTrackMetadata(raw, key);
    if (!meta.cover) console.warn('Okarun metadata cover not recognized',{fields:Object.keys(raw ?? {}).slice(0,25), nestedFields:Object.keys(raw?.resultado ?? raw?.data ?? raw?.result ?? raw?.track ?? {}).slice(0,30)});
    return meta.cover?meta:{...await publicTrackArtwork(url),...meta};
  } catch(e) { console.warn('Okarun metadata unavailable',{name:e?.name}); return publicTrackArtwork(url); }
}

const zeroOrigin='https://zero-two-apis.store';

async function providerResponse(response){
 if(response.ok)return response;
 await response.body?.cancel().catch(()=>{});
 throw Object.assign(Error('upstream'),{upstreamStatus:response.status});
}

async function findTrack(query,key,zeroKey){
 let searched=false,lastError;
 for(const [origin,params] of [
  [endpoint,{query,types:'track',apikey:key}],
  [zeroOrigin,{q:query,type:'track',apikey:zeroKey}]
 ]){
  if(!params.apikey)continue;
  try{
   const url=new URL('/api/spotify/search',origin);
   url.search=new URLSearchParams({...params,limit:'5'});
   const response=await providerResponse(await fetch(url,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000)}));
   const data=await response.json();
   if(data?.error||data?.status===false||data?.success===false)throw Error('search');
   const [first]=normalizeResults('spotify',data,params.apikey);
   if(first)return first;
   searched=true;
  }catch(error){lastError=error;}
 }
 if(!searched)throw lastError;
}

function trackFailure(res,error){
 if(error.name==='R2ConfigurationError'||error.name==='SpotifyStorageError')
  return res.status(503).json({error:'Armazenamento temporário da VimoBR indisponível.'});
 return res.status(error.upstreamStatus===429?429:502).json({error:'Não foi possível preparar a faixa Spotify.',upstreamStatus:error.upstreamStatus});
}

function normalizeTrackAudio(track,key,origin){
 const files=[track?.audios,track?.medias,track?.midias].filter(Array.isArray).flat();
 for(const file of files){
  if(file?.type&&!/^(audio|mp3)$/i.test(file.type)||file?.tipo&&!/^(audio|mp3)$/i.test(file.tipo))continue;
  if(file?.extension&&!/^mp3$/i.test(file.extension))continue;
  const raw=typeof file==='string'?file:file?.url;
  const audio=safeAudio(raw,key,origin);
  if(audio)return {audio};
 }
 const audio=track?.tipo==='audio'&&safeAudio(track.videoUrl,key,origin);
 return audio?{audio}:normalizeSpotifyResponse(track,key,origin);
}

// Keep time for R2 and a second provider even if the first CDN stalls.
async function prepareTrack(link,{key,zeroKey,play=false,refresh=false,selected,deadline=Date.now()+85000}){
 const details=!play&&key?fetchTrackMetadata(link,key):Promise.resolve({});
 let lastError;
 for(const [source,credential] of [['okarun',key],['zero-two',zeroKey]]){
  if(!credential)continue;
  const primary=source==='okarun';
  const url=new URL('/api/dl/spotify',primary?endpoint:zeroOrigin);
  url.search=new URLSearchParams({url:link,apikey:credential});
  if(primary){url.searchParams.set('limit','1');if(refresh)url.searchParams.set('refresh','true');}
  const remaining=deadline-Date.now();
  if(remaining<=0)break;
  const budget=primary&&zeroKey?Math.min(35000,remaining):remaining;
  const signal=AbortSignal.timeout(budget);
  let stage='request',host;
  try{
   const accept='application/json, audio/mpeg;q=0.9';
   const response=await providerResponse(primary&&!play
    ?await tokitoFetch(url,accept,{timeoutMs:budget})
    :await fetch(url,{headers:{Accept:accept},redirect:'error',signal}));
   const direct=/^(audio\/|application\/octet-stream)/i.test(response.headers.get('content-type')||'');
   let track,normalized;
   if(!direct){
    stage='payload';
    const data=await response.json();
    if(!data||data.status===false||data.success===false||data.error)throw Error('provider');
    const payload=data.resultado??data.resultados??data.data??data.result??data;
    track=Array.isArray(payload)?payload[0]:payload;
    normalized=normalizeTrackAudio(track,credential,url.origin);
    if(!normalized?.audio)throw Error('missing audio');
    host=new URL(normalized.audio).hostname;
   }
   const metadata={...normalizeTrackMetadata(track,credential),...await details};
   for(const [field,value] of Object.entries(metadata)){
    if(typeof value==='string'&&[key,zeroKey].some(secret=>secret&&value.includes(secret)))delete metadata[field];
   }
   metadata.title=selected?.title||metadata.title||'Faixa Spotify';
   stage='audio';
   const options={play,track:true,signal};
   const stored=direct?await storeSpotifyResponse(response,metadata.title,options)
    :await storeSpotifyDownload(normalized.audio,metadata.title,options);
   if(!play&&!metadata.cover)metadata.cover=(await publicTrackArtwork(link)).cover;
   return {metadata,stored,source};
  }catch(error){
   if(error.name==='R2ConfigurationError'||error.name==='SpotifyStorageError')throw error;
   const reason=/^(Spotify |Incomplete Spotify |Invalid MP3 |missing audio$|provider$)/.test(error.message)?error.message:error.name;
   console.warn('Spotify track unavailable',{source,stage,host,status:error.upstreamStatus,reason});
   lastError=error;
  }
 }
 throw lastError||Error('timeout');
}

export default async function handler(req, res) {
 if(['search','dl','play','mp3'].includes(req.query?.action))return okarunDocs(req,res,req.query.action);
 if(!await featureAllowed(req,res,'spotify'))return;
 if(typeof req.query?.stored==='string'||new URL(req.url||'/','http://localhost').searchParams.has('stored'))return deliverStoredSpotifyDownload(req,res);
 if(requestedTicket(req)!==null)return deliverDownload(req,res,'spotify');
 let rawBody;try{rawBody=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{}
 const artwork=req.method==='POST'&&rawBody?.action==='artwork';
 if(!guardRequest(req,res,artwork?'spotify-artwork':'spotify'))return;
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método inválido.' });
  if(artwork)return artworkBatch(rawBody,res);
  const key = process.env.OKARUN_API_KEY?.trim();
  const zeroKey=process.env.ZERO_TWO_API_KEY?.trim();
  let url, refresh, kind, limit=20, complete=false;
  try {
    const raw = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const content=spotifyContent(raw?.url);
    if(!content)throw Error();
    url=content.url;kind=content.kind;
    refresh = raw.refresh === true;
    if(kind==='playlist'){limit=playlistLimit(raw.limit??20);complete=raw.complete===true;}
  } catch { return res.status(400).json({ error: 'Informe um link válido de faixa, álbum ou playlist (limite de 1 a 1000).' }); }

  if(!key&&!(kind==='track'&&zeroKey))return res.status(503).json({error:'Provedor Spotify não configurado.'});
  if(kind==='track'){
    try{
      const {metadata,stored,source}=await prepareTrack(url,{key,zeroKey,refresh});
      return res.json({...metadata,download:stored,source});
    }catch(error){return trackFailure(res,error);}
  }
  try {
    const upstream = kind==='playlist'?playlistEndpoint(url,key,limit,complete):albumEndpoint(url,key);
    upstream.searchParams.set('apikey', key);
    upstream.searchParams.set('url', url);
    if (refresh&&kind!=='playlist') upstream.searchParams.set('refresh', 'true');
    const r=await tokitoFetch(upstream,'application/json');
    if (!r.ok) {
      const retryAfter = r.headers.get('retry-after');
      if (retryAfter) res.setHeader('Retry-After', retryAfter);
      const challenge = r.headers.get('cf-mitigated') === 'challenge';
      const ray = r.headers.get('cf-ray');
      console.warn('Okarun Spotify upstream', { status: r.status, challenge, ray, region: process.env.VERCEL_REGION || 'local' });
      const errors = {
        401: 'Token da Okarun não autorizado (401).',
        403: 'A Okarun recusou a solicitação (403).',
        429: 'Limite de requisições da Okarun atingido (429).'
      };
      return res.status(502).json({ error: errors[r.status] || 'A Okarun retornou HTTP ' + r.status + '.', source: 'okarun', upstreamStatus: r.status, challenge, reference: ray || undefined });
    }
    let data;
    try { data = await r.json(); }
    catch { return res.status(502).json({ error: 'A Okarun não retornou JSON nem áudio.', source: 'okarun' }); }
    if (data?.success === false || data?.status === false || data?.error) {
      return res.status(502).json({ error: 'A Okarun não conseguiu preparar a faixa.', source: 'okarun', retryable: false });
    }
    if(kind==='playlist'){
      const playlist=normalizePlaylist(data,key,url,limit);
      if(!playlist)return res.status(502).json({error:'A Okarun não retornou uma lista de faixas reconhecida.',source:'okarun',retryable:false});
      if(complete&&!playlist.complete)return res.status(502).json({error:'Não foi possível confirmar a listagem completa.',source:'okarun',retryable:false});
      return res.json(playlist);
    }
    if(kind==='album'){
      const album=normalizeAlbum(data,key,url);
      if(!album)return res.status(502).json({error:'A Okarun não retornou faixas ou um arquivo de álbum reconhecido.',source:'okarun',retryable:false});
      const archiveDownload=album.archive?await storeSpotifyDownload(album.archive,'vimobr-album'):null;
      const tracks=await Promise.all(album.tracks.map(async({audio,...track})=>({...track,download:audio?await storeSpotifyDownload(audio,track.title):null})));
      const {archive,...albumData}=album;
      return res.json({...albumData,archiveDownload,tracks});
    }
  } catch (err) {
    if(err?.name==='R2ConfigurationError')return res.status(503).json({error:'Armazenamento de downloads da Vimo não configurado.'});

    console.warn('Okarun Spotify connection failed', { name: err?.name, region: process.env.VERCEL_REGION || 'local' });
    return res.status(502).json({ error: err?.name === 'TimeoutError' ? 'A Okarun demorou demais para responder.' : 'Não foi possível conectar à Okarun.', source: 'okarun' });
  }
}

async function okarunDocs(req,res,action){
 if(!guardRequest(req,res,'spotify-docs'))return;
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método inválido.'});
 const auth=req.method==='POST'?await authorizeDocsAccess(req):await authorizeApiKey(req.query?.apikey);
 if(!auth.ok)return res.status(auth.status).json({error:auth.error});
 const key=process.env.OKARUN_API_KEY?.trim();
 const zeroKey=process.env.ZERO_TWO_API_KEY?.trim();
 if(!key&&(!zeroKey||!['dl','play'].includes(action)))return res.status(503).json({error:'Provedor não configurado.'});
 let p;try{p=req.method==='POST'?(typeof req.body==='string'?JSON.parse(req.body):req.body):req.query;}catch{return res.status(400).json({error:'JSON inválido.'});}
 async function call(path,params){
  const u=new URL(path,'https://api.okarunsystem.com.br');u.search=new URLSearchParams({...params,apikey:key});
  const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(40000),headers:{Accept:path==='/api/dl/spotify'?'application/json,audio/mpeg;q=0.9':'application/json'}});
  if(!r.ok){console.warn('Okarun docs upstream',{status:r.status});await r.body?.cancel();const e=Error('upstream');e.upstreamStatus=r.status;throw e;}
  const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
  if(path==='/api/dl/spotify'&&type.startsWith('audio/')){
   const chunks=[];let size=0;for await(const chunk of r.body){size+=chunk.byteLength;if(size>100*1048576)throw Error('size');chunks.push(Buffer.from(chunk));}
   if(!size)throw Error('empty');return {directBytes:Buffer.concat(chunks,size),contentType:type};
  }
  const d=await r.json();if(d?.status===false||d?.success===false||d?.error)throw Error('upstream');return d.resultado??d.resultados??d.data??d.result??d;
 }
 try{
  if(action==='mp3'){
   const trackUrl=value=>spotifyContent(value,'track')?.url||'';
   const input=typeof p?.q==='string'?p.q.trim():'';
   let link=trackUrl(p?.url)||trackUrl(input);
   if(!link){
    const query=input|| (typeof p?.url==='string'?p.url.trim():'');
    if(query.length<2||query.length>500)return res.status(400).json({error:'Informe o nome ou link de uma faixa Spotify.'});
    if(/^https?:\/\//i.test(query))return res.status(400).json({error:'Link de faixa Spotify inválido.'});
    const matches=await call('/api/spotify/search',{query,types:'track',limit:'5'});
    const selected=normalizeResults('spotify',matches,key)[0];
    if(!selected)return res.status(404).json({error:'Nenhuma música encontrada.'});
    link=trackUrl(selected.url||selected.spotify_url||selected.spotifyUrl||selected.external_urls?.spotify);
    if(!link&&/^[A-Za-z0-9]{22}$/.test(String(selected.id||'')))link=trackUrl('https://open.spotify.com/track/'+selected.id);
    if(!link)return res.status(502).json({error:'Primeiro resultado sem link válido.'});
   }
   const payload=await call('/api/dl/spotify',{url:link});
   if(payload.directBytes){
    if(payload.contentType!=='audio/mpeg')return res.status(502).json({error:'A Okarun não retornou MP3.'});
    res.setHeader('Content-Type','audio/mpeg');res.setHeader('Content-Disposition','attachment; filename="spotify-audio.mp3"');return res.status(200).send(payload.directBytes);
   }
   const normalized=normalizeSpotifyResponse(payload,key);
   if(!normalized?.audio)return res.status(502).json({error:'A Okarun não retornou um arquivo de áudio válido.'});
   if(!['api.okarunsystem.com.br','rapid.spotifydown.app','rapid.spotidown.app'].includes(new URL(normalized.audio).hostname))return res.status(502).json({error:'Origem de áudio não reconhecida.'});
   const fileResponse=await fetch(normalized.audio,{redirect:'error',signal:AbortSignal.timeout(60000),headers:{Accept:'audio/mpeg,audio/*;q=0.9,application/octet-stream;q=0.8'}});
   if(!fileResponse.ok)return res.status(502).json({error:'Não foi possível obter o arquivo MP3.',upstreamStatus:fileResponse.status});
   const contentType=(fileResponse.headers.get('content-type')||'').toLowerCase();
   const chunks=[];let size=0;
   for await(const chunk of fileResponse.body){
    size+=chunk.byteLength;
    if(size>100*1048576){try{await fileResponse.body?.cancel();}catch{}return res.status(413).json({error:'Arquivo MP3 excede o limite de 100 MiB.'});}
    chunks.push(Buffer.from(chunk));
   }
   if(!size)return res.status(502).json({error:'O arquivo MP3 retornado está vazio.'});
   const buffer=Buffer.concat(chunks,size);
   const isMp3=buffer.length>=3&&(buffer.subarray(0,3).toString('ascii')==='ID3'||(buffer[0]===0xff&&(buffer[1]&0xe0)===0xe0));
   if(!contentType.startsWith('audio/')&&!isMp3&&!/\.mp3(?:$|\?)/i.test(new URL(normalized.audio).pathname))return res.status(502).json({error:'O provedor não retornou um arquivo MP3.'});
   const filename=(metadataText(normalized.title)||'spotify-audio').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'spotify-audio';
   res.setHeader('Content-Type','audio/mpeg');
   res.setHeader('Content-Length',String(size));
   res.setHeader('Content-Disposition',`attachment; filename="${filename}.mp3"`);
   res.setHeader('Cache-Control','no-store');
   return res.status(200).send(buffer);
  }
  if(action==='search'){
   if(typeof p?.q!=='string'||p.q.trim().length<2||p.q.length>100)return res.status(400).json({error:'Informe q de 2 a 100 caracteres.'});
   const rows=await call('/api/spotify/search',{query:p.q.trim(),types:'track',limit:'5'});
   return res.json({items:normalizeResults('spotify',rows,key)});
  }
  const input=action==='play'?p?.q:p?.url;
  const deadline=Date.now()+85000;
  let link=spotifyContent(input,'track')?.url,selected;
  if(!link){
   if(action==='dl'||typeof input!=='string'||input.trim().length<2||input.length>500||/^https?:\/\//i.test(input.trim()))
    return res.status(400).json({error:'Informe uma faixa Spotify válida.'});
   selected=await findTrack(input.trim(),key,zeroKey);
   if(!selected)return res.status(404).json({error:'Nenhuma música encontrada.'});
   link=selected.url;
  }
  const {metadata,stored}=await prepareTrack(link,{key,zeroKey,play:true,selected,deadline});
  const audio=new URL(stored,'https://www.vimobr.space').href;
  const result={link,audio,download:audio,expiresIn:300};
  if(action==='dl')return res.json({...metadata,status:true,...result});
  return res.json({title:metadata.title,artist:selected?.subtitle||metadata.artist,album:metadata.album,
   duration:metadata.durationLabel,cover:selected?.thumbnail||metadata.cover,...result});
 }catch(e){
  if(action==='play'||action==='dl')return trackFailure(res,e);
  return res.status(e.upstreamStatus===429?429:502).json({error:'Okarun indisponível.',upstreamStatus:e.upstreamStatus||undefined});
 }
}
