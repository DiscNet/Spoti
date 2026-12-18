const el=id=>document.getElementById(id);
const panel=el('panel-download-other'),tools=[...panel.querySelectorAll('[data-download-tool]')],panels=[...panel.querySelectorAll('[data-download-panel]')];
for(const b of tools)b.addEventListener('click',()=>{const key=b.dataset.downloadTool;for(const t of tools)t.setAttribute('aria-pressed',String(t===b));for(const p of panels)p.hidden=p.dataset.downloadPanel!==key});
const form=el('tiktok-form'),input=el('tiktok-url'),submit=el('tiktok-submit'),status=el('tiktok-status'),cancel=el('tiktok-cancel'),result=el('tiktok-result'),player=el('tiktok-player'),image=el('tiktok-image'),audio=el('tiktok-audio'),download=el('tiktok-download'),downloadAudio=el('tiktok-download-audio'),open=el('tiktok-open'),prev=el('tiktok-prev'),next=el('tiktok-next');
let job=null,asset=null,index=0,mp3=null;
const types={'video/mp4':'mp4','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/heic':'heic','image/heif':'heif','audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/flac':'flac'};
function report(s){status.textContent=s}
function safe(raw){if(!raw)return null;try{const u=new URL(raw);return u.protocol==='https:'&&!u.port&&(u.origin==='https://api.okarunsystem.com.br'||['tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','tiktokv.com','tikwm.com','tiktokcdn-in.com','muscdn.com','ibytedtos.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))&&!u.username&&!u.password&&!u.pathname.startsWith('/api/')?u.href:null}catch{return null}}
function active(){return asset?.items[index]}
function sync(){const busy=!!job;submit.disabled=busy;input.readOnly=busy;cancel.hidden=!busy;form.setAttribute('aria-busy',String(busy));submit.querySelector('span').textContent=job?.kind==='prepare'?'Preparando…':'Preparar';download.disabled=busy||!active();downloadAudio.disabled=busy||!asset;prev.disabled=busy||index===0;next.disabled=busy||index>=(asset?.items.length||0)-1;}
function start(kind){job={kind,controller:new AbortController()};sync();return job}
function live(j){return j===job&&!j.controller.signal.aborted}
function finish(j){if(job===j){job=null;sync()}}
function stop(){if(!job)return;job.controller.abort();job=null;sync();report('Operação cancelada nesta página.')}
function clearMedia(){player.pause();audio.pause();player.removeAttribute('src');audio.removeAttribute('src');image.removeAttribute('src');player.load();audio.load();player.hidden=true;audio.hidden=true;image.hidden=true;open.hidden=true;open.removeAttribute('href')}
function reset(){asset=null;mp3=null;index=0;result.hidden=true;clearMedia();sync()}
function show(i=0){
 clearMedia();index=i;const item=active();result.hidden=false;el('tiktok-title').textContent=asset.title;
 el('tiktok-meta').textContent=asset.items.length>1?'Carrossel · '+asset.items.length+' arquivos':item?.type==='image'?'Imagem':item?.type==='video'?'Vídeo'+(asset.duration?' · '+Math.floor(asset.duration/60)+':'+String(Math.floor(asset.duration%60)).padStart(2,'0'):''):'Áudio';
 el('tiktok-nav').hidden=asset.items.length<2;el('tiktok-index').textContent=(i+1)+' / '+asset.items.length;
 download.hidden=!item;download.textContent=item?.type==='image'?'Baixar imagem ↓':'Baixar vídeo ↓';
 if(item?.type==='video'){player.hidden=false;player.src=item.url}
 else if(item?.type==='image'){image.hidden=false;image.src=item.url}
 if(!item&&asset.audio){audio.hidden=false;audio.src=asset.audio}
 sync();
}
async function request(url,type,j){
 const r=await fetch('/api/tiktok',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,type}),cache:'no-store',signal:j.controller.signal});
 let d;try{d=await r.json()}catch{throw Error('Resposta inesperada do servidor.')}
 if(!r.ok)throw Error(d?.error||'Falha ao preparar a mídia.');
 const items=Array.isArray(d.items)?d.items.filter(x=>['video','image'].includes(x?.type)&&safe(x.url)).map(x=>({type:x.type,url:safe(x.url),download:x.download||null})):[];
 const sound=safe(d.audio);if(!items.length&&!sound)throw Error('Nenhum arquivo reconhecido.');
 return {title:typeof d.title==='string'?d.title:'Publicação do TikTok',items,audio:sound,audioDownload:d.audioDownload||null,duration:Number.isFinite(d.duration)&&d.duration>0?d.duration:null,url};
}
async function preparePublication(url){
 if(job||typeof url!=='string')return;reset();const j=start('prepare');report('Preparando publicação…');
 try{const out=await request(url,'media',j);if(!live(j))return;asset=out;show(0);report('Mídia pronta. Escolha o arquivo para baixar.')}
 catch(e){if(live(j))report(e.message||'Não foi possível preparar o TikTok.')}finally{finish(j)}
}
form.addEventListener('submit',e=>{e.preventDefault();preparePublication(input.value.trim())});
form.addEventListener('vimo:prepare',e=>preparePublication(e.detail?.url));
cancel.addEventListener('click',stop);prev.addEventListener('click',()=>{if(!job&&index>0)show(index-1)});next.addEventListener('click',()=>{if(!job&&index+1<asset.items.length)show(index+1)});
async function read(url,kind,j,downloadURL){
 if(downloadURL&&downloadURL.startsWith('/api/tiktok?ticket='))try{return await read(downloadURL,kind,j)}catch(e){if(j.controller.signal.aborted)throw e;}

 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:j.controller.signal});
 const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase(),limit=(kind==='image'?20:100)*1048576;
 if(!r.ok||!types[type]||!type.startsWith(kind+'/')){await r.body?.cancel();throw Error('Formato de mídia indisponível.')}
 if(Number(r.headers.get('content-length')||0)>limit){await r.body?.cancel();throw Error('O arquivo excede o limite de tamanho.')}
 const reader=r.body?.getReader();if(!reader)throw Error('Arquivo vazio.');let count=0,last=0;const parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();throw Error('O arquivo excede o limite de tamanho.')}parts.push(value);const now=Date.now();if(live(j)&&now-last>250){report('Recebendo '+(count/1048576).toFixed(1)+' MiB…');last=now}}if(!count)throw Error('Arquivo vazio.');return new Blob(parts,{type})}
 catch(e){try{await reader.cancel()}catch{}throw e}finally{reader.releaseLock()}
}
function save(blob,name){const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000)}
function fallback(url){if(safe(url)){open.href=url;open.hidden=false}}
download.addEventListener('click',async()=>{
 if(job||!active())return;const item=active(),j=start('download');report('Preparando download…');
 try{const blob=await read(item.url,item.type,j,item.download);if(!live(j))return;save(blob,'vimobr-tiktok-'+(index+1)+'.'+types[blob.type]);report('Download solicitado.')}
 catch(e){if(live(j)){report('Não foi possível receber o arquivo. Prepare a publicação novamente.');fallback(item.url)}}finally{finish(j)}
});
downloadAudio.addEventListener('click',async()=>{
 if(job||!asset)return;const a=asset,j=start('audio');report('Preparando áudio MP3…');
 try{
  if(!mp3){
   let sound=a.audio;
   if(!sound){const out=await request(a.url,'audio',j);if(!live(j))return;sound=out.audio;if(sound){a.audio=sound;a.audioDownload=out.audioDownload;}}
   let blob;if(sound)blob=await read(sound,'audio',j,a.audioDownload);else{const video=a.items.find(x=>x.type==='video');if(!video)throw Error('A API não retornou áudio para esta publicação.');if((Number.isFinite(player.duration)&&player.duration>300)||(Number.isFinite(a.duration)&&a.duration>300))throw Error('A conversão local aceita vídeos de até 5 minutos.');blob=await read(video.url,'video',j,video.download);}
   if(!live(j))return;
   if(blob.type!=='audio/mpeg'){const {extractAudio}=await import('/audio-extract.js');report('Convertendo para MP3 no dispositivo…');blob=await extractAudio(blob);}
   if(!live(j))return;mp3=blob;
  }
  save(mp3,'vimobr-tiktok.mp3');report('Download MP3 solicitado.');
 }catch(e){if(live(j)){report(e.message||'Não foi possível preparar o áudio.');if(a.audio)fallback(a.audio)}}finally{finish(j)}
});
for(const node of [player,image,audio])node.addEventListener('error',()=>{if(asset&&!result.hidden&&!node.hidden){fallback(node===audio?asset.audio:active()?.url);if(!job)report('A prévia não carregou. O arquivo temporário pode ter expirado.')}})
window.addEventListener('pagehide',e=>{if(!e.persisted){stop();reset()}});
sync();
