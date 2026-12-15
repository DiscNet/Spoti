const el=id=>document.getElementById(id),form=el('youtube-form'),input=el('youtube-url'),submit=el('youtube-submit'),status=el('youtube-status'),cancel=el('youtube-cancel'),result=el('youtube-result'),player=el('youtube-player'),videoButton=el('youtube-download-video'),audioButton=el('youtube-download-audio'),open=el('youtube-open');
const MAX=100*1024*1024;
let current=null,serial=0,asset=null,previewURL=null,mp3=null;
function report(s){status.textContent=s}
function safeURL(raw){if(!raw)return null;const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Link de mídia inválido.');return u.href}
function sync(){submit.disabled=!!current;input.readOnly=!!current;cancel.hidden=!current;form.setAttribute('aria-busy',String(!!current));videoButton.disabled=!!current||!(asset?.video||asset?.blob);audioButton.disabled=!!current||!asset;el('youtube-submit-label').textContent=current?.kind==='prepare'?'Preparando…':'Preparar'}
function reset(){asset=null;mp3=null;result.hidden=true;player.pause();player.removeAttribute('src');player.load();if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;open.hidden=true;open.removeAttribute('href')}
function start(kind){const c=new AbortController();const job={kind,c,id:++serial};current=job;sync();return job}
function live(job){return current===job&&!job.c.signal.aborted}
function finish(job){if(current===job){current=null;sync()}}
function stop(){if(!current)return;current.c.abort();current=null;serial++;sync();report('Operação cancelada nesta página.')}
function ext(type){return ({'video/mp4':'mp4','audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/flac':'flac'})[type]}
async function readMedia(r,kind,job){
 const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
 if(!r.ok||!ext(type)||(kind==='video'?type!=='video/mp4':!type.startsWith('audio/'))){await r.body?.cancel();throw Error('Formato de mídia não compatível.')}
 const declared=Number(r.headers.get('content-length')||0);if(declared>MAX){await r.body?.cancel();throw Error('O arquivo excede 100 MiB.')}
 const reader=r.body?.getReader();if(!reader)throw Error('Arquivo vazio.');let count=0,last=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>MAX){await reader.cancel();throw Error('O arquivo excede 100 MiB.')}chunks.push(value);const now=Date.now();if(live(job)&&now-last>250){report('Recebendo '+(count/1048576).toFixed(1)+' MiB…');last=now}}if(!count)throw Error('Arquivo vazio.');return new Blob(chunks,{type})}catch(e){try{await reader.cancel()}catch{}throw e}finally{reader.releaseLock()}
}
function save(blob,name){const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000)}
function show(a){asset=a;result.hidden=false;el('youtube-title').textContent=a.title;el('youtube-meta').textContent=a.audio?'Vídeo e áudio disponíveis':a.duration?'Duração informada: '+Math.round(a.duration)+' s':'Vídeo preparado';el('youtube-audio-format').textContent='MP3';player.hidden=!(a.video||a.blob);if(a.blob){previewURL=URL.createObjectURL(a.blob);player.src=previewURL}else if(a.video)player.src=a.video;sync()}
cancel.addEventListener('click',stop);
form.addEventListener('submit',e=>{e.preventDefault();report('Se a pesquisa não carregou, atualize a página.')});
form.addEventListener('vimo:prepare',async e=>{
 if(current||typeof e.detail?.url!=='string'||!/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(e.detail.url))return;reset();const job=start('prepare');report('Preparando conteúdo do YouTube…');
 try{
  const r=await fetch('/api/youtube',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:e.detail.url}),signal:job.c.signal,cache:'no-store'});
  if(!r.ok){let data;try{data=await r.json()}catch{}throw Error(data?.error||'Não foi possível preparar o vídeo.')}
  let next;
  if((r.headers.get('content-type')||'').startsWith('video/mp4'))next={blob:await readMedia(r,'video',job),title:'Vídeo do YouTube'};
  else{const d=await r.json();next={video:safeURL(d.video),audio:safeURL(d.audio),videoDownload:d.videoDownload,audioDownload:d.audioDownload,title:typeof d.title==='string'?d.title:'Mídia do YouTube',duration:d.duration};if(!next.video&&!next.audio)throw Error('Nenhuma mídia disponível.')}
  if(!live(job))return;show(next);report('Mídia pronta. Escolha vídeo ou áudio.');
 }catch(e){if(live(job))report(e.message||'Falha ao preparar conteúdo.')}
 finally{finish(job)}
});
async function fetchMedia(url,kind,job,ticket){if(ticket&&ticket.startsWith('/api/youtube?ticket='))try{return await fetchMedia(ticket,kind,job)}catch(e){if(job.c.signal.aborted)throw e;}const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:job.c.signal});return readMedia(r,kind,job)}
async function download(kind){
 if(!asset||current)return;const a=asset,job=start(kind);report(kind==='video'?'Preparando download…':'Preparando áudio…');open.hidden=true;
 try{
  let blob;
  if(kind==='video'){blob=a.blob||await fetchMedia(a.video,'video',job,a.videoDownload);}
  else{
   if(mp3)blob=mp3;
   else{
    const source=a.audio?await fetchMedia(a.audio,'audio',job,a.audioDownload):a.blob||await fetchMedia(a.video,'video',job,a.videoDownload);
    if(!live(job))return;
    if(source.type==='audio/mpeg')blob=source;
    else{
     if((Number.isFinite(player.duration)&&player.duration>300)||(Number.isFinite(a.duration)&&a.duration>300))throw Error('A conversão local aceita áudios de até 5 minutos.');
     const {extractAudio}=await import('/audio-extract.js');report('Convertendo para MP3 no dispositivo…');blob=await extractAudio(source);if(!live(job))return;
    }
    mp3=blob;
   }
  }
  if(!live(job))return;
  save(blob,'vimobr-youtube.'+ext(blob.type));report('Download solicitado.');
 }catch(e){if(live(job)){report(e.message||'Não foi possível baixar.');const link=kind==='audio'?a.audio:a.video;if(link){open.href=link;open.hidden=false;}}}
 finally{finish(job)}
}
videoButton.addEventListener('click',()=>download('video'));audioButton.addEventListener('click',()=>download('audio'));
player.addEventListener('error',()=>{if(asset?.video&&!result.hidden&&!player.hidden){open.href=asset.video;open.hidden=false;report('A prévia não carregou. Você ainda pode tentar baixar o arquivo.')}});
window.addEventListener('pagehide',e=>{if(!e.persisted){stop();reset()}});
sync();
