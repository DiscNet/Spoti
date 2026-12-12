// Provider album JSON is normalized server-side; never expose the API credential.
const base='https://open.spotify.com/',idRE=/^[A-Za-z0-9]{22}$/;
export function spotifyContent(raw,kind){
 if(typeof raw!=='string')return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.hostname!=='open.spotify.com'||u.username||u.password||u.port)return null;
 const m=u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|album)\/([A-Za-z0-9]{22})\/?$/);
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
 if(type==='cover')return /^(?:i\.scdn\.co|image-cdn-ak\.spotifycdn\.com|image-cdn-fa\.spotifycdn\.com)$/i.test(u.hostname)?u.href:undefined;
 if(/(^|\.)spotify\.com$/i.test(u.hostname))return undefined;
 if(type==='archive')return /\.(zip|tar\.gz)$/i.test(u.pathname)?u.href:undefined;
 return /\.(mp3|m4a|aac|ogg|flac|wav)$/i.test(u.pathname)?u.href:undefined
 }catch{return undefined}
}
function track(item,key){
 if(!item||typeof item!=='object')return null;
 const t=item.track&&typeof item.track==='object'?{...item,...item.track}:item;
 if(t.explicit===true)return null;
 const canonical=[t.spotifyUrl,t.spotify_url,t.external_urls?.spotify,t.url_spotify,t.url,t.link,t.uri].map(v=>{
  if(typeof v==='string'&&v.startsWith('spotify:track:'))v=base+'track/'+v.slice(14);
  return spotifyContent(v,'track')
 }).find(Boolean);
 const id=[t.id,t.track_id,t.spotify_id].find(v=>typeof v==='string'&&idRE.test(v));
 const url=canonical?.url||(id?base+'track/'+id:undefined);
 const audio=[t.url_audio_mp3,t.mp3,t.mp3_url,t.audio,t.audio_url,t.download,t.downloadUrl,t.download_url,t.url,t.link].map(v=>remote(v,key,'audio')).find(Boolean);
 if(!url&&!audio)return null;
 const duration=Number(t.duration_ms??t.durationMs),time=typeof t.time==='string'&&/^\d{1,3}:\d{2}$/.test(t.time)?t.time:undefined;
 return {title:clean(t.name_music??t.track_name??t.title??t.name,key)||'Faixa',artist:artist(t.artists??t.artist??t.author,key),url,audio,durationLabel:Number.isFinite(duration)&&duration>0?Math.floor(duration/60000)+':'+String(Math.floor(duration/1000)%60).padStart(2,'0'):time,trackNumber:Number.isInteger(t.track_number)&&t.track_number>0?t.track_number:undefined};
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
 return {kind:'album',spotifyUrl:album.url,title:meta.title||'Álbum do Spotify',artist:meta.artist,cover:meta.cover,tracks,archive,totalTracks:declared??tracks.length};
}
