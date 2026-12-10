export const MAX_TRACKS=200,MAX_AUDIO=50*1024*1024;
export function spotifyTrack(raw){try{const u=new URL(raw);return u.origin==='https://open.spotify.com'&&/^\/track\/[A-Za-z0-9]{22}$/.test(u.pathname)?u.origin+u.pathname:null}catch{return null}}
export function savedReference(track){const url=spotifyTrack(track?.url);if(!url)return null;return {id:url,kind:'spotify',url,title:String(track.title||'Faixa').slice(0,300),artist:String(track.artist||'').slice(0,300),cover:safeCover(track.cover)}}
export function safeCover(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function nextLocal(items,current,step=1){const list=items.filter(v=>v.kind==='local');if(!list.length)return null;const i=list.findIndex(v=>v.id===current);return list[i<0?(step<0?list.length-1:0):(i+step+list.length)%list.length]}
export function audioAllowed(file){return !!file&&file.size>0&&file.size<=MAX_AUDIO&&(String(file.type).startsWith('audio/')||/\.(mp3|m4a|ogg|wav|flac|aac|opus)$/i.test(file.name||''))}

// Store only a legitimately prepared MP3, not a transient remote audio URL.
// No proxy, credential forwarding or bypass of the media origin's CORS policy.
export async function verifyMp3(blob){
 if(!(blob instanceof Blob)||blob.size<4||blob.size>MAX_AUDIO)throw Error('Arquivo vazio ou maior que 50 MiB.');
 const bytes=new Uint8Array(await blob.slice(0,4).arrayBuffer());
 const id3=bytes[0]===73&&bytes[1]===68&&bytes[2]===51;
 const frame=bytes[0]===255&&(bytes[1]&224)===224&&(bytes[1]&6)===2&&(bytes[1]&24)!==8&&(bytes[2]&240)!==240;
 if(!id3&&!frame)throw Error('O áudio recebido não é um MP3 válido.');
 return blob.type==='audio/mpeg'?blob:new Blob([blob],{type:'audio/mpeg'});
}
export async function readPreparedMp3(source,fetcher=fetch){
 if(source?.blob)return verifyMp3(source.blob);
 let u;try{u=new URL(source?.audio)}catch{throw Error('Áudio não disponível.')}
 if(u.protocol!=='https:'||u.username||u.password)throw Error('Endereço de áudio inválido.');
 let response;try{response=await fetcher(u.href,{mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)})}catch{throw Error('O servidor não permite salvar diretamente. Importe o MP3 autorizado pelo dispositivo.')}
 if(!response.ok||!response.body)throw Error('Não foi possível obter o arquivo de áudio.');
 const size=Number(response.headers.get('content-length'));if(size>MAX_AUDIO){await response.body.cancel();throw Error('Arquivo maior que 50 MiB.')}
 const reader=response.body.getReader(),parts=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_AUDIO){await reader.cancel();throw Error('Arquivo maior que 50 MiB.')}parts.push(value)}}finally{reader.releaseLock()}
 return verifyMp3(new Blob(parts,{type:response.headers.get('content-type')||''}));
}
export async function savedMp3(track,source,fetcher=fetch){
 const meta=savedReference(track);if(!meta||source?.id!==track.id)throw Error('Selecione uma faixa preparada.');
 const blob=await readPreparedMp3(source,fetcher);
 return {...meta,kind:'local',blob};
}
