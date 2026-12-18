import {authorizeApiKey} from '../server/account/api-keys.js';
import {authorizeDocsAccess} from '../server/account/docs-access.js';
import {normalizeResults} from './media-search.js';
import {requestedTicket,deliverDownload} from '../lib/media-download.js';
import {storeSpotifyBytes,storeSpotifyDownload,deliverStoredSpotifyDownload} from '../lib/spotify-storage.js';
import {featureAllowed} from '../server/account/admin-console.js';
import {guardRequest} from '../lib/request-guard.js';
import { tokitoFetch } from '../lib/tokito.js';
import { spotifyContent, albumEndpoint, normalizeAlbum, playlistEndpoint, normalizePlaylist, playlistLimit, spotifyCover, trackCover } from '../lib/spotify-album.js';

const endpoint = 'https://api.okarunsystem.com.br/api/dl/spotify';
const audioFields = ['url_audio_mp3', 'url_audio', 'download', 'downloadUrl', 'download_url', 'downloadLink', 'download_link', 'mp3', 'mp3Url', 'mp3_url', 'audio', 'audioUrl', 'audio_url', 'streamUrl', 'stream_url'];
const containerFields = ['resultado', 'result', 'data', 'results', 'items', 'tracks', 'track', 'song', 'songs', 'downloads', 'files', 'midias', 'medias', 'audios'];

function safeAudio(value, key) {
  if (typeof value !== 'string' || (key && value.includes(key))) return null;
  try {
    if (!/^https:\/\//i.test(value) && !/^\/(?!\/)/.test(value)) return null;
    const url = new URL(value, 'https://api.okarunsystem.com.br');
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname.startsWith('/api/') ||
        /(^|\.)spotify\.com$/i.test(url.hostname) || url.searchParams.has('apikey') ||
        url.searchParams.has('api_key') || /\.(?:png|jpe?g|webp|gif|svg|avif|mp4|webm)(?:$)/i.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}

export function normalizeSpotifyResponse(data, key) {
  if (!data || data.status === false || data.success === false || data.error) return null;
  const queue = [{ value: data, title: '', depth: 0 }];
  const visited = new Set();
  let fallback;
  while (queue.length && visited.size < 100) {
    const { value, title, depth } = queue.shift();
    if (!value || depth > 7) continue;
    if (typeof value === 'string') {
      const audio = safeAudio(value, key);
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
      const audio = safeAudio(candidate, key) || safeAudio(candidate?.url, key) || safeAudio(candidate?.link, key);
      if (audio) return { audio, title: name || 'Faixa preparada' };
      if (candidate && typeof candidate === 'object') queue.push({ value: candidate, title: name, depth: depth + 1 });
    }
    // Some providers put a direct audio URL in "url" or "link".
    for (const field of ['url', 'link']) {
      const audio = safeAudio(value[field], key);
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
    out.artist ||= artistText(x.artists ?? x.artistas ?? x.author ?? x.artist ?? x.artist_name);
    if (typeof x.release_date === 'string' && /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(x.release_date)) out.releaseDate ||= x.release_date;
    if (Number.isInteger(x.track_number) && x.track_number > 0) out.trackNumber ||= x.track_number;
    if (typeof x.explicit === 'boolean' && out.explicit === undefined) out.explicit = x.explicit;
    if (typeof x.id === 'string' && /^[A-Za-z0-9]{22}$/.test(x.id)) out.spotifyUrl ||= 'https://open.spotify.com/track/' + x.id;
    if (typeof x.duration_ms === 'number' && x.duration_ms > 0 && Number.isFinite(x.duration_ms)) out.durationMs ||= x.duration_ms;
    out.album ||= metadataText(typeof x.album === 'object' ? x.album?.name ?? x.album?.title : x.album ?? x.album_name);
    const duration = x.duration_ms ?? x.durationMs ?? x.duracao_ms;
    const label = x.time ?? x.duration ?? x.duracao;
    if (!out.durationLabel && Number.isFinite(Number(duration)) && Number(duration) > 0) {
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
  async function fallback(){
    if(kind!=='track'||!zeroKey)return null;
    try{
      const u=new URL('https://zero-two-apis.store/api/dl/spotify');
      u.search=new URLSearchParams({url,apikey:zeroKey});
      const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(40000),headers:{Accept:'application/json'}});
      if(!r.ok){await r.body?.cancel();return null;}
      const data=await r.json();
      if(data.status!==true)return null;
      const payload=data.resultados??data.resultado;
      const x=Array.isArray(payload)?payload[0]:payload;
      if(!x)return null;
      const candidates=[...(Array.isArray(x.audios)?x.audios:[]),...(Array.isArray(x.medias)?x.medias.filter(m=>m?.type==='audio'):[])];
      const audio=candidates.filter(m=>!m?.extension||String(m.extension).toLowerCase()==='mp3').map(m=>safeAudio(m?.url,zeroKey)).find(Boolean);
      if(!audio)return null;
      const metadata=normalizeTrackMetadata({...x,title:x.nome||x.titulo||x.title,artists:x.artistas||x.autor||x.artists,thumbnail:x.capa_url||x.thumbnail,duration_ms:x.duracao_ms,time:x.duracao},zeroKey);
      const title=metadata.title||'Faixa preparada';
      const download=await storeSpotifyDownload(audio,title);
      return res.json({...metadata,title,source:'zero-two',download});
    }catch(e){if(e?.name==='R2ConfigurationError')return res.status(503).json({error:'Armazenamento de downloads da Vimo não configurado.'});console.warn('Zero Two Spotify unavailable',{name:e?.name});return null;}
  }
  if(!key){return await fallback()||res.status(502).json({error:'Zero Two indisponível.'});}
  try {
    const upstream = kind==='playlist'?playlistEndpoint(url,key,limit,complete):kind==='album'?albumEndpoint(url,key):new URL(endpoint);
    upstream.searchParams.set('apikey', key);
    upstream.searchParams.set('url', url);
    if(kind==='track')upstream.searchParams.set('limit', '1');
    if (refresh&&kind!=='playlist') upstream.searchParams.set('refresh', 'true');
    const metadataPromise = kind==='track'?fetchTrackMetadata(url, key):Promise.resolve({});
    const r = await tokitoFetch(upstream, kind!=='track'?'application/json':'application/json, audio/mpeg, audio/*;q=0.9');
    if (!r.ok) {
      if(kind==='track'&&zeroKey){const result=await fallback();if(result)return result;}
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
    const type = r.headers.get('content-type') || '';
    if (kind==='track' && type.startsWith('audio/')) {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of r.body) {
        bytes += chunk.byteLength;
        if (bytes > 100 * 1048576) {
          try { await r.body?.cancel(); } catch {}
          return res.status(413).json({ error: 'Arquivo excede o limite de 100 MiB.' });
        }
        chunks.push(Buffer.from(chunk));
      }
      const metadata=await metadataPromise;
      const download=await storeSpotifyBytes(Buffer.concat(chunks,bytes),type,'spoti');
      return res.json({...metadata,download});
    }
    let data;
    try { data = await r.json(); }
    catch { const result=await fallback();if(result)return result;return res.status(502).json({ error: 'A Okarun não retornou JSON nem áudio.', source: 'okarun' }); }
    if (data?.success === false || data?.status === false || data?.error) {
      const result=await fallback();if(result)return result;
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
    const normalized = normalizeSpotifyResponse(data, key);
    if (!normalized) {
      const result=await fallback();if(result)return result;
      console.warn('Okarun Spotify response not recognized', { fields: Object.keys(data && typeof data === 'object' ? data : {}).slice(0, 30) });
      return res.status(502).json({ error: 'A resposta da Okarun não contém um link de áudio reconhecido.', source: 'okarun' });
    }
    const artistValue = data?.author ?? data?.artist ?? data?.data?.author ?? data?.result?.author;
    const artist = typeof artistValue === 'string' ? artistValue.trim().slice(0, 180) : undefined;
    const durationValue = data?.time ?? data?.data?.time ?? data?.result?.time;
    const durationLabel = typeof durationValue === 'string' && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(durationValue.trim()) ? durationValue.trim() : undefined;
    const ownMetadata=normalizeTrackMetadata(data,key),metadata=await metadataPromise;
    const cover=metadata.cover||ownMetadata.cover||(await publicTrackArtwork(url)).cover;
    const download=await storeSpotifyDownload(normalized.audio,normalized.title);
    const {audio,...track}=normalized;
    return res.json({ ...track, artist, durationLabel, ...ownMetadata, ...metadata, cover, download });
  } catch (err) {
    if(err?.name==='R2ConfigurationError')return res.status(503).json({error:'Armazenamento de downloads da Vimo não configurado.'});
    const result=await fallback();if(result)return result;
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
 if(!key)return res.status(503).json({error:'Provedor não configurado.'});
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
  if(action==='play'){
   const input=typeof p?.q==='string'?p.q.trim():'';
   if(input.length<2||input.length>500)return res.status(400).json({error:'Informe o nome ou link de uma faixa.'});
   const trackUrl=value=>{try{const u=new URL(String(value));const id=u.protocol==='https:'&&u.hostname==='open.spotify.com'&&u.pathname.match(/^\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})\/?$/i)?.[1];return id?'https://open.spotify.com/track/'+id:'';}catch{return '';}};
   let link=trackUrl(input),selected;
   if(!link){
    if(/^https?:\/\//i.test(input))return res.status(400).json({error:'Link de faixa Spotify inválido.'});
    const matches=await call('/api/spotify/search',{query:input,types:'track',limit:'5'});
    selected=normalizeResults('spotify',matches,key)[0];
    if(!selected)return res.status(404).json({error:'Nenhuma música encontrada.'});
    link=trackUrl(selected.url||selected.spotify_url||selected.spotifyUrl||selected.external_urls?.spotify)||(/^[A-Za-z0-9]{22}$/.test(String(selected.id||''))?trackUrl('https://open.spotify.com/track/'+selected.id):'');
    if(!link)return res.status(502).json({error:'Primeiro resultado sem link válido.'});
   }
   const payload=await call('/api/dl/spotify',{url:link});
   const track=Array.isArray(payload)?payload[0]:payload;
   const candidates=[
    ...(Array.isArray(track?.audios)?track.audios:[]),
    ...(Array.isArray(track?.medias)?track.medias.filter(item=>item?.type==='audio'):[])
   ];
   const source=candidates.filter(item=>!item?.extension||String(item.extension).toLowerCase()==='mp3')
    .map(item=>safeAudio(item?.url,key)).find(Boolean) ||
    safeAudio(track?.tipo==='audio'?track.videoUrl:null,key) || normalizeSpotifyResponse(track,key)?.audio;
   if(!source&&!payload.directBytes)return res.status(502).json({error:'O provedor não retornou um áudio disponível.'});
   const metadata=normalizeTrackMetadata(track,key);
   const title=metadataText(selected?.title||selected?.nome||track?.nome||track?.titulo)||metadata.title||'Faixa Spotify';
   let stored;
   try{
    stored=payload.directBytes?await storeSpotifyBytes(payload.directBytes,payload.contentType,title,{play:true}):await storeSpotifyDownload(source,title,{play:true});
   }catch(error){
    return res.status(502).json({error:'Não foi possível preparar o arquivo temporário na VimoBR.',upstreamStatus:error.upstreamStatus});
   }
   const audio=new URL(stored,'https://www.vimobr.space').href;
   return res.json({title,artist:artistText(selected?.subtitle||selected?.artist||selected?.artistas||track?.artistas)||metadata.artist,
    album:metadataText(selected?.album)||metadata.album,duration:metadataText(selected?.duracao)||metadata.durationLabel,
    cover:coverUrl(selected?.thumbnail||selected?.cover||selected?.capa_url,key)||metadata.cover,link,audio,download:audio,expiresIn:300});
  }
  let url,items;
  if(action!=='dl'){
   if(typeof p?.q!=='string'||p.q.trim().length<2||p.q.length>100)return res.status(400).json({error:'Informe q de 2 a 100 caracteres.'});
   const rows=await call('/api/spotify/search',{query:p.q.trim(),types:'track',limit:'5'});
   items=normalizeResults('spotify',rows,key);
   if(action==='search')return res.json({items});
   url=items[0]?.url;if(!url)return res.status(404).json({error:'Nenhuma faixa encontrada.'});
  }else url=spotifyContent(p?.url,'track')?.url;
  if(!url)return res.status(400).json({error:'Informe uma faixa Spotify válida.'});
  const payload=await call('/api/dl/spotify',{url});
  const normalized=normalizeSpotifyResponse(payload,key);
  if(!normalized?.audio&&!payload.directBytes)return res.status(502).json({error:'Áudio indisponível.'});
  const meta=normalizeTrackMetadata(payload,key),title=meta.title||normalized?.title||'Faixa Spotify';
  const stored=payload.directBytes?await storeSpotifyBytes(payload.directBytes,payload.contentType,title,{play:true}):await storeSpotifyDownload(normalized.audio,title,{play:true});
  const audio=new URL(stored,'https://www.vimobr.space').href;
  return res.json({...meta,title,status:true,link:url,audio,download:audio,expiresIn:300});
 }catch(e){return res.status(e.upstreamStatus===429?429:502).json({error:'Okarun indisponível.',upstreamStatus:e.upstreamStatus||undefined});}
}
