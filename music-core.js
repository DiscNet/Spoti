export const MAX_TRACKS=200,MAX_AUDIO=50*1024*1024;
export function spotifyTrack(raw){try{const u=new URL(raw);return u.origin==='https://open.spotify.com'&&/^\/track\/[A-Za-z0-9]{22}$/.test(u.pathname)?u.origin+u.pathname:null}catch{return null}}
export function savedReference(track){const url=spotifyTrack(track?.url);if(!url)return null;return {id:url,kind:'spotify',url,title:String(track.title||'Faixa').slice(0,300),artist:String(track.artist||'').slice(0,300),cover:safeCover(track.cover)}}
export function safeCover(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function nextLocal(items,current,step=1){const list=items.filter(v=>v.kind==='local');if(!list.length)return null;const i=list.findIndex(v=>v.id===current);return list[i<0?(step<0?list.length-1:0):(i+step+list.length)%list.length]}
export function audioAllowed(file){return !!file&&file.size>0&&file.size<=MAX_AUDIO&&(String(file.type).startsWith('audio/')||/\.(mp3|m4a|ogg|wav|flac|aac|opus)$/i.test(file.name||''))}
