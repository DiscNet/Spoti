// Provider album JSON is normalized server-side; never expose the API credential.
const base='https://open.spotify.com/',idRE=/^[A-Za-z0-9]{22}$/;
export function spotifyContent(raw,kind){
 if(typeof raw!=='string')return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.hostname!=='open.spotify.com'||u.username||u.password||u.port)return null;
 const m=u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/([A-Za-z0-9]{22})\/?$/);
 return m&&(!kind||m[1]===kind)?{kind:m[1],url:base+m[1]+'/'+m[2],id:m[2]}:null}catch{return null}
}
export function albumEndpoint(url,key){
 const album=spotifyContent(url,'album');if(!album)throw Error('Invalid album');
 const u=new URL('https://api.okarunsystem.com.br/api/dl/spotify/album');u.searchParams.set('url',album.url);u.searchParams.set('apikey',key);return u
}
function clean(v,key){return typeof v==='string'&&v.trim()&&(!key||!v.includes(key))?v.trim().slice(0,180):undefined}
function artist(v,key){return clean(Array.isArray(v)?v.map(x=>typeof x==='string'?x:x?.name).filter(Boolean).join(', '):typeof v==='object'?v?.name:v,key)}
function remote(v,key,type){
 if(typeof v==='object'&&v)v=v.url??v.link??v.src;
 if(typeof v!=='string'||(key&&v.includes(key)))return undefined;
 try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||u.port||[...u.searchParams.keys()].some(k=>/^(api[_-]?key|token|access_token)$/i.test(k)))return undefined;
 if(type==='cover')return /^(?:i\.scdn\.co|mosaic\.scdn\.co|image-cdn-ak\.spotifycdn\.com|image-cdn-fa\.spotifycdn\.com|image-cdn\.spotifycdn\.com|lineup-images\.scdn\.co|wrapped-images\.spotifycdn\.com)$/i.test(u.hostname)?u.href:undefined;
 if(/(^|\.)spotify\.com$/i.test(u.hostname))return undefined;
 if(type==='archive')return /\.(zip|tar\.gz)$/i.test(u.pathname)?u.href:undefined;
 return /\.(mp3|m4a|aac|ogg|flac|wav)$/i.test(u.pathname)?u.href:undefined
 }catch{return undefined}
}
export function spotifyCover(v,key=''){return remote(v,key,'cover')}
export function trackCover(t,key=''){
 const candidates=[t?.cover,t?.cover_url,t?.coverUrl,t?.album_cover,t?.album_image,t?.image,t?.image_url,t?.url_image,t?.thumbnail,t?.thumbnail_url,t?.artwork,t?.picture,t?.album?.image,t?.album?.cover,...(Array.isArray(t?.images)?t.images:[]),...(Array.isArray(t?.album?.images)?t.album.images:[])];
 return candidates.map(v=>spotifyCover(v,key)).find(Boolean);
}
function track(item,key){
 if(!item||typeof item!=='object')return null;
 const t=item.track&&typeof item.track==='object'?{...item,...item.track}:item;
 if(t.explicit===true)return null;
 const canonical=[t.spotifyUrl,t.spotify_url,t.external_urls?.spotify,t.external_url,t.url_spotify,t.url,t.link,t.uri].map(v=>{
  if(typeof v==='string'&&v.startsWith('spotify:track:'))v=base+'track/'+v.slice(14);
  return spotifyContent(v,'track')
 }).find(Boolean);
 const id=[t.id,t.track_id,t.spotify_id].find(v=>typeof v==='string'&&idRE.test(v));
 const url=canonical?.url||(id?base+'track/'+id:undefined);
 const audio=[t.url_audio_mp3,t.mp3,t.mp3_url,t.audio,t.audio_url,t.download,t.downloadUrl,t.download_url,t.url,t.link].map(v=>remote(v,key,'audio')).find(Boolean);
 if(!url&&!audio)return null;
 const duration=Number(t.duration_ms??t.durationMs),time=[t.time,t.duration].find(v=>typeof v==='string'&&/^\d{1,3}:\d{2}$/.test(v));
 return {title:clean(t.name_music??t.track_name??t.title??t.name,key)||'Faixa',artist:artist(t.artists??t.artist??t.author,key),url,audio,cover:trackCover(t,key),album:clean(typeof t.album==='object'?t.album?.name:t.album,key),durationLabel:Number.isFinite(duration)&&duration>0?Math.floor(duration/60000)+':'+String(Math.floor(duration/1000)%60).padStart(2,'0'):time,trackNumber:Number.isInteger(t.track_number)&&t.track_number>0?t.track_number:undefined};
}
export function normalizeAlbum(data,key,source){
 const album=spotifyContent(source,'album');if(!album)return null;
 const queue=[{v:data,depth:0}],seen=new Set(),tracks=[],ids=new Set(),meta={};let archive,declared;
 const add=item=>{const t=track(item,key);if(!t)return;const identity=t.url||t.audio;if(ids.has(identity)||tracks.length>=150)return;ids.add(identity);tracks.push(t)};
 const collection=['tracks','songs','items','musics','musicas','tracklist','faixas','downloads','files'];
 while(queue.length&&seen.size<160){
  const {v,depth}=queue.shift();if(!v||typeof v!=='object'||seen.has(v)||depth>7)continue;seen.add(v);
  if(Array.isArray(v)){for(const item of v.slice(0,150))add(item);continue}
  const rootAlbum=v.album&&typeof v.album==='object'?v.album:v;
  const hasCollection=collection.some(k=>rootAlbum[k]!=null);
  if(hasCollection||v===data||v.type==='album'||rootAlbum.zip||rootAlbum.zip_url||rootAlbum.archive||rootAlbum.archive_url){
   meta.title ||= clean(rootAlbum.album_name??rootAlbum.album_title??rootAlbum.name??rootAlbum.title??(typeof v.album==='string'?v.album:undefined),key);
   meta.artist ||= artist(rootAlbum.artists??rootAlbum.artist??rootAlbum.author,key);
   for(const im of [rootAlbum.cover,rootAlbum.cover_url,rootAlbum.image,rootAlbum.thumbnail,...(Array.isArray(rootAlbum.images)?rootAlbum.images:[])])meta.cover ||= remote(im,key,'cover');
   const n=Number(rootAlbum.total_tracks??rootAlbum.tracks?.total);if(Number.isInteger(n)&&n>0)declared??=n;
  }
  for(const v2 of [rootAlbum.zip,rootAlbum.archive,rootAlbum.zip_url,rootAlbum.archive_url,rootAlbum.download,rootAlbum.download_url,rootAlbum.downloadUrl,rootAlbum.url])archive ||= remote(v2,key,'archive');
  for(const k of ['album','resultado','result','data','results',...collection]){
   const nested=v[k];if(nested&&typeof nested==='object')queue.push({v:nested,depth:depth+1});
  }
 }
 if(!tracks.length&&!archive)return null;
 return {kind:'album',spotifyUrl:album.url,title:meta.title||'Álbum do Spotify',artist:meta.artist,cover:meta.cover,tracks:tracks.map(t=>({...t,cover:t.cover||meta.cover})),archive,totalTracks:declared??tracks.length};
}

export function playlistLimit(value=20){
 if(typeof value!=='number'||!Number.isInteger(value)||value<1||value>1000)throw Error('Invalid playlist limit');
 return value;
}
export function playlistEndpoint(url,key,limit=20,complete=false){
 const playlist=spotifyContent(url,'playlist');if(!playlist)throw Error('Invalid playlist');
 const u=new URL('https://api.okarunsystem.com.br/api/dl/spotify/playlist');
 u.searchParams.set('url',playlist.url);u.searchParams.set('limit',String(playlistLimit(limit)));u.searchParams.set('apikey',key);
 if(complete===true)u.searchParams.set('complete','true');
 return u;
}
// The playlist route lists public tracks. Never treat it as an audio or archive response.
export function normalizePlaylist(data,key,source,limit=20){
 const playlist=spotifyContent(source,'playlist');if(!playlist)return null;
 const max=playlistLimit(limit),queue=[{v:data,d:0}],seen=new Set(),meta={};
 let best=null,total,confirmed=false,partial=false;
 const collection=['tracks','items','songs','musics','musicas','faixas','tracklist','entries'];
 const candidates=['playlist','resultado','result','data','results',...collection];
 function consider(a){
  if(!Array.isArray(a))return;
  const normalized=[];
  for(const item of a.slice(0,max)){
   const t=track(item,key);if(!t?.url)continue;
   // Preserve ordering and intentional repeats. Do not expose provider audio URLs here.
   normalized.push({title:t.title,artist:t.artist,url:t.url,cover:t.cover,album:t.album,durationLabel:t.durationLabel});
  }
  if(!best||normalized.length>best.length)best=normalized;
  if(a.length>max)partial=true;
 }
 while(queue.length&&seen.size<180){
  const {v,d}=queue.shift();if(!v||typeof v!=='object'||seen.has(v)||d>8)continue;seen.add(v);
  if(Array.isArray(v)){consider(v);for(const item of v.slice(0,4)){if(item&&typeof item==='object'&&candidates.some(k=>item[k]&&typeof item[k]==='object'))queue.push({v:item,d:d+1})}continue}
  const p=v.playlist&&typeof v.playlist==='object'&&!Array.isArray(v.playlist)?v.playlist:v;
  const has=collection.some(k=>p[k]!=null);
  if(has||v.type==='playlist'||p!==v||v===data){
   meta.title ||= clean(p.playlist_name??p.playlist_title??p.name??p.title??(typeof v.playlist==='string'?v.playlist:undefined),key);
   meta.artist ||= artist(p.owner?.display_name??p.owner?.name??p.owner??p.creator??p.author??p.artists,key);
   for(const im of [p.cover,p.cover_url,p.image,p.thumbnail,...(Array.isArray(p.images)?p.images:[])])meta.cover ||= remote(im,key,'cover');
  }
  for(const m of [v,p]){
   const n=m.total_tracks??m.totalTracks??m.tracks?.total??m.total;
   if(Number.isInteger(n)&&n>=0)total??=n;
   if(m.complete===true||m.isComplete===true||m.is_complete===true)confirmed=true;
   if(m.complete===false||m.isComplete===false||m.is_complete===false||m.partial===true||m.next)partial=true;
  }
  for(const k of candidates){if(v[k]&&typeof v[k]==='object')queue.push({v:v[k],d:d+1})}
 }
 if(!best&&total!==0)return null;
 const tracks=best||[];
 // A positive flag is not enough if the displayed list is shorter than the stated total.
 const complete=confirmed&&!partial&&(total==null||tracks.length>=total);
 return {kind:'playlist',spotifyUrl:playlist.url,title:meta.title||'Playlist do Spotify',artist:meta.artist,cover:meta.cover,tracks,totalTracks:total??null,limit:max,complete,partial:!complete};
}
