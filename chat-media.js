// Explicit media requests run through fixed same-origin APIs, not AI-generated code.
(()=>{
'use strict';
const MAX=100*1024*1024;
const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function classify(raw){
 try{
  const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  if(u.hostname==='open.spotify.com'&&/^\/(?:intl-[a-z-]+\/)?track\/[A-Za-z0-9]{22}\/?$/.test(u.pathname))return {platform:'spotify',url:'https://open.spotify.com/track/'+u.pathname.split('/').filter(Boolean).at(-1)};
  if(['instagram.com','www.instagram.com','m.instagram.com'].includes(u.hostname)){
   const m=u.pathname.match(/^\/(?:[A-Za-z0-9._]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{3,80})\/?$/);
   if(m)return {platform:'instagram',url:'https://www.instagram.com/'+(m[1]==='reels'?'reel':m[1])+'/'+m[2]+'/'};
  }
 }catch{}return null;
}
function plan(message,latest){
 const t=normal(message);
 if(/^(como|por que|porque|o que|qual|quais|explique|ensine|da para|tem como|nao)\b/.test(t)||/\bnao (?:baixe|baixar|baixa|extraia|extraia|prepare)\b/.test(t))return null;
 const links=String(message||'').match(/https:\/\/[^\s<>"'\\]+/g)||[];
 const unique=new Map();
 for(const raw of links){const hit=classify(raw.replace(/[),.;!?\]]+$/,''));if(hit)unique.set(hit.url,hit);}
 const command=/^(?:(?:por favor|pode|voce pode|quero|eu quero|me ajuda a|consegue)\s+)*(?:baixar|baixa|baixe|preparar|prepara|prepare|download|salvar|salva|salve|extrair|extrai|extraia|converter|converte|converta)\b/.test(t);
 if(!command)return null;
 const wantsAudio=/\b(audio|som|wav|mp3)\b/.test(t);
 if(unique.size>1)return {id:'notice',reply:'Envie um link por vez para preparar o arquivo na conversa.'};
 if(unique.size===1){
  const source=[...unique.values()][0];
  return {id:'prepare',...source,extract:source.platform==='instagram'&&wantsAudio,requestedMp3:/\bmp3\b/.test(t)};
 }
 if(links.length)return null;
 if(!latest)return null;
 if(/\b(arquivo local|meu arquivo|meu computador|meu celular|spotify|instagram)\b/.test(t))return null;
 if(wantsAudio&&latest.kind==='video')return {id:'extract',source:latest,requestedMp3:/\bmp3\b/.test(t)};
 if(wantsAudio&&latest.kind==='audio'||/\b(video|arquivo|faixa|isso|ele)\b/.test(t)&&!/^(?:extrair|extrai|extraia|converter|converte|converta)\b/.test(t))return {id:'reuse',source:latest};
 return null;
}
async function readBlob(response,kind,onProgress=()=>{}){
 const type=kind==='video'?'video/mp4':(response.headers.get('content-type')||'audio/mpeg').split(';')[0];
 const size=response.headers.get('content-length'),enc=response.headers.get('content-encoding');
 const expected=size&&/^\d+$/.test(size)&&(!enc||enc==='identity')?Number(size):null;
 if(expected!==null&&(!Number.isSafeInteger(expected)||expected>MAX)){await response.body?.cancel().catch(()=>{});throw Error('O arquivo excede 100 MiB.');}
 if(!response.body)throw Object.assign(Error('Arquivo vazio.'),{retryable:true});
 const reader=response.body.getReader(),parts=[];let total=0,last=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX)throw Error('O arquivo excede 100 MiB.');parts.push(value);const now=Date.now();if(now-last>=250){onProgress(total,expected);last=now;}}
  if(!total||expected!==null&&total!==expected)throw Object.assign(Error('Transferência incompleta.'),{retryable:true});
  onProgress(total,expected);return new Blob(parts,{type});
 }catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
}
function safeRemote(value){
 if(typeof value!=='string')throw Error('Link de mídia indisponível.');
 const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Link de mídia inválido.');return u.href;
}
function fileName(kind,format){return kind==='video'?'vimobr-instagram.mp4':'vimobr-audio.'+format;}
function fileFormat(type){return /wav/i.test(type)?'wav':/ogg/i.test(type)?'ogg':/mp4|aac/i.test(type)?'m4a':'mp3';}
function asset(data){
 const href=data.blob?URL.createObjectURL(data.blob):data.remote;
 return {...data,href,name:fileName(data.kind,data.format),disposed:false};
}
function dispose(a){if(!a||a.disposed)return;a.disposed=true;if(a.blob)URL.revokeObjectURL(a.href);a.blob=null;}
async function prepare(action,progress){
 if(!['spotify','instagram'].includes(action.platform)||classify(action.url)?.platform!==action.platform)throw Error('Link não reconhecido.');
 const kind=action.platform==='instagram'?'video':'audio';
 const out=await postSpotiRequest(kind==='video'?'/api/instagram':'/api/spotify',{url:action.url},()=>progress('Preparando novamente…'),{
 timeoutMs:kind==='video'?125000:65000,
 consume:async response=>{
  const type=(response.headers.get('content-type')||'').toLowerCase();
  if(kind==='video'&&type.startsWith('video/mp4')||kind==='audio'&&type.startsWith('audio/')){
   const blob=await readBlob(response,kind,(bytes,total)=>progress(total?'Recebendo '+Math.min(100,Math.floor(bytes/total*100))+'%…':'Recebendo '+(bytes/1048576).toFixed(1)+' MiB…'));
   return {blob,kind,format:kind==='video'?'mp4':fileFormat(type),title:kind==='video'?'Vídeo do Instagram':'Áudio do Spotify'};
  }
  const data=await response.json();if(kind==='video'&&Array.isArray(data.items)&&(data.items.length!==1||data.items[0]?.type!=='video'))throw Error('Para fotos e carrosséis, abra Downloads → Instagram, onde você pode visualizar e baixar cada mídia.');const value=kind==='video'?data?.video:data?.audio;
  if(typeof value!=='string')throw Object.assign(Error('O fornecedor não retornou o arquivo.'),{retryable:true});
  return {remote:safeRemote(value),alternative:kind==='video'&&data.items?.[0]?.alternative?safeRemote(data.items[0].alternative):null,kind,format:kind==='video'?'mp4':'mp3',title:typeof data.title==='string'?data.title.slice(0,180):kind==='video'?'Vídeo do Instagram':'Áudio do Spotify'};
 }});
 return asset(out);
}
async function loadAsset(a,progress=()=>{}){
 if(a.disposed)throw Error('Este arquivo não está mais disponível.');
 if(a.blob)return a.blob;
 for(const url of [...new Set([a.remote,a.alternative].filter(Boolean))]){
  try{
   const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)});
   const type=response.headers.get('content-type')||'';
   if(!response.ok||!(a.kind==='video'?/^video\/mp4(?:;|$)/i.test(type):/^audio\//i.test(type))){await response.body?.cancel();continue;}
   return await readBlob(response,a.kind,(bytes,total)=>progress(total?'Recebendo '+Math.min(100,Math.floor(bytes/total*100))+'%…':'Recebendo '+(bytes/1048576).toFixed(1)+' MiB…'));
  }catch{}
 }
 throw Error('O servidor do arquivo não permite leitura direta pelo navegador.');

}
async function extract(a,progress){
 if(a.kind!=='video')throw Error('Selecione um vídeo preparado.');
 progress('Extraindo áudio…');
 const source=await loadAsset(a,progress);
 const {extractAudio}=await import('/audio-extract.js');
 const blob=await extractAudio(source);
 return asset({blob,kind:'audio',format:'mp3',title:'Áudio extraído'});
}
window.SpotiChatMedia=Object.freeze({plan,prepare,extract,loadAsset,dispose,classify,readBlob});
})();
