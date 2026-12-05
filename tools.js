(()=>{
'use strict';
const el=id=>document.getElementById(id);
const tabs=[...document.querySelectorAll('[role="tab"][data-tool]')],categories=[...document.querySelectorAll('.category-tab')];
const remembered=new Map();let activeTab=tabs.find(t=>t.getAttribute('aria-selected')==='true');
function activate(tab,focus=false){
 if(!tab)return;
 const previous=activeTab;activeTab=tab;remembered.set(tab.dataset.category,tab.dataset.tool);
 for(const c of categories)c.setAttribute('aria-pressed',String(c.dataset.category===tab.dataset.category));
 for(const t of tabs){
  const active=t===tab,panel=el(t.getAttribute('aria-controls'));t.hidden=t.dataset.category!==tab.dataset.category;
  t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;panel.hidden=!active;
  if(!active){for(const media of panel.querySelectorAll('audio,video'))media.pause();if(window.gsap){window.gsap.killTweensOf(panel);window.gsap.set(panel,{clearProps:'opacity,transform'});}}
 }
 if(previous!==tab&&window.gsap&&document.documentElement.dataset.motion==='playing'&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  window.gsap.fromTo(el(tab.getAttribute('aria-controls')),{y:9,opacity:.78},{y:0,opacity:1,duration:.36,ease:'power2.out',overwrite:'auto',clearProps:'opacity,transform'});
 if(focus)tab.focus();document.dispatchEvent(new Event('spoti:tool'));
}
window.SpotiNavigation=Object.freeze({open:id=>{const t=tabs.find(t=>t.dataset.tool===id);if(!t)return false;activate(t);return true;},current:()=>activeTab?.dataset.tool});
categories.forEach(c=>c.addEventListener('click',()=>{const group=tabs.filter(t=>t.dataset.category===c.dataset.category);activate(group.find(t=>t.dataset.tool===remembered.get(c.dataset.category))||group[0]);}));
tabs.forEach(tab=>{tab.addEventListener('click',()=>activate(tab));tab.addEventListener('keydown',event=>{const group=tabs.filter(t=>!t.hidden),i=group.indexOf(tab);let next;if(event.key==='ArrowRight')next=(i+1)%group.length;else if(event.key==='ArrowLeft')next=(i+group.length-1)%group.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=group.length-1;else return;event.preventDefault();activate(group[next],true);});});
document.addEventListener('spoti:motion',()=>{if(document.documentElement.dataset.motion!=='playing'&&window.gsap){for(const t of tabs){const p=el(t.getAttribute('aria-controls'));window.gsap.killTweensOf(p);window.gsap.set(p,{clearProps:'opacity,transform'});}}});
const form=el('insta-form'),input=el('insta-url'),submit=el('insta-submit'),status=el('insta-status'),retry=el('insta-retry'),result=el('insta-result'),player=el('insta-player'),download=el('insta-download');
let objectUrl=null,failedUrl=null,downloading=false,videoBlob=null,audioUrl=null,generation=0;
const extractButton=el('insta-extract'),audioResult=el('insta-audio-result'),audioPlayer=el('insta-audio-player'),audioDownload=el('insta-audio-download'),audioStatus=el('insta-audio-status');
function resetAudio(){generation++;audioPlayer.pause();audioPlayer.removeAttribute('src');audioPlayer.load();audioDownload.removeAttribute('href');audioResult.hidden=true;audioStatus.textContent='';extractButton.disabled=false;extractButton.querySelector('span').textContent='Extrair áudio';if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=null;}videoBlob=null;}
const MAX_VIDEO_BYTES=100*1024*1024;
async function receiveVideo(response,onProgress){
 const declared=response.headers.get('Content-Length'),encoding=response.headers.get('Content-Encoding');
 const expected=declared&&/^\d+$/.test(declared)&&(!encoding||encoding.toLowerCase()==='identity')?Number(declared):null;
 if(expected!==null&&(!Number.isSafeInteger(expected)||expected>MAX_VIDEO_BYTES)){await response.body?.cancel().catch(()=>{});throw Error('O vídeo excede o limite de 100 MiB.');}
 if(!response.body)throw Error('O fornecedor retornou um vídeo vazio.');
 const reader=response.body.getReader(),parts=[];let received=0,lastUpdate=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   received+=value.byteLength;
   if(received>MAX_VIDEO_BYTES){await reader.cancel();throw Error('O vídeo excede o limite de 100 MiB.');}
   parts.push(value);
   const now=Date.now();
   if(now-lastUpdate>=200){onProgress(received,expected);lastUpdate=now;}
  }
  if(!received||(expected!==null&&received!==expected))throw Object.assign(Error('A transferência do vídeo ficou incompleta. Tente novamente.'),{retryable:true});
  onProgress(received,expected);
  return new Blob(parts,{type:'video/mp4'});
 }catch(error){try{await reader.cancel();}catch{}throw error;}
 finally{reader.releaseLock();}
}

async function prepare(url){
 if(submit.disabled)return;
 resetAudio();
 failedUrl=null;retry.hidden=true;submit.disabled=true;input.readOnly=true;input.removeAttribute('aria-invalid');form.setAttribute('aria-busy','true');el('insta-submit-label').textContent='Preparando…';status.textContent='Preparando vídeo…';
 result.hidden=true;el('insta-open').hidden=true;el('insta-open').removeAttribute('href');player.pause();player.removeAttribute('src');player.load();download.removeAttribute('href');
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 try{
  const prepared=await postSpotiRequest('/api/instagram',{url},()=>{status.textContent='Preparando vídeo…';},{timeoutMs:125000,consume:async response=>{
   if((response.headers.get('Content-Type')||'').toLowerCase().startsWith('video/mp4')){
    status.textContent='Recebendo vídeo…';
    const blob=await receiveVideo(response,(bytes,total)=>{status.textContent=total?'Recebendo vídeo… '+Math.min(100,Math.floor(bytes/total*100))+'%':'Recebendo vídeo… '+(bytes/1048576).toFixed(1)+' MiB';});
    return {blob,title:'Vídeo preparado'};
   }
   const data=await response.json();if(typeof data?.video!=='string')throw Object.assign(Error('Vídeo indisponível.'),{retryable:true});
   const u=new URL(data.video);if(u.protocol!=='https:'||u.username||u.password)throw Error('Link de vídeo inválido.');
   return {video:u.href,title:typeof data.title==='string'&&data.title.trim()?data.title:'Vídeo preparado'};
  }});
  if(prepared.blob){videoBlob=prepared.blob;objectUrl=URL.createObjectURL(videoBlob);}
  const video=prepared.blob?objectUrl:prepared.video,title=prepared.title;
  el('insta-title').textContent=title;player.src=video;download.href=video;el('insta-open').href=video;result.hidden=false;status.textContent='Vídeo pronto.';
 }catch(error){
  status.textContent=error.name==='TimeoutError'?'O serviço demorou demais para responder.':error instanceof TypeError?'A conexão foi interrompida durante a transferência. Tente novamente.':error.message||'Não foi possível preparar o vídeo.';
  if(error.allowManualRetry===false){if(error.invalid)input.setAttribute('aria-invalid','true');}else{failedUrl=url;retry.hidden=false;}
 }finally{input.readOnly=false;submit.disabled=false;el('insta-submit-label').textContent='Preparar vídeo';form.removeAttribute('aria-busy');}
}
form.addEventListener('submit',e=>{e.preventDefault();prepare(input.value.trim());});
retry.addEventListener('click',()=>{if(failedUrl)prepare(failedUrl);});
input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');failedUrl=null;retry.hidden=true;status.textContent='';});
download.addEventListener('click',async e=>{
 const href=download.getAttribute('href');
 if(!href||href.startsWith('blob:'))return;
 e.preventDefault();if(downloading)return;downloading=true;download.setAttribute('aria-busy','true');
 const original=download.lastChild;const previous=original?.textContent;if(original?.nodeType===3)original.textContent=' Baixando…';
 let temporary;
 try{
  // Use only the public media URL supplied by the service, with ordinary browser CORS.
  const r=await fetch(href,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
  if(!r.ok||!/^video\/mp4(?:;|$)/i.test(r.headers.get('Content-Type')||''))throw Error('Download direto indisponível.');
  const blob=await receiveVideo(r,()=>{});temporary=URL.createObjectURL(blob);const a=document.createElement('a');a.href=temporary;a.download='spoti-instagram.mp4';document.body.append(a);a.click();a.remove();
  const saved=temporary;setTimeout(()=>URL.revokeObjectURL(saved),60000);temporary=null;
  if(download.getAttribute('href')===href)status.textContent='Download solicitado.';
 }catch{
  if(temporary)URL.revokeObjectURL(temporary);
  if(download.getAttribute('href')===href){status.textContent='O servidor não permite baixar diretamente. Use “Abrir vídeo” e salve pelo navegador, se disponível.';el('insta-open').hidden=false;}
 }finally{downloading=false;download.removeAttribute('aria-busy');if(original?.nodeType===3)original.textContent=previous;}
});
extractButton.addEventListener('click',async()=>{
 if(extractButton.disabled||result.hidden)return;
 const version=generation;
 if(audioUrl){audioResult.hidden=false;audioDownload.focus();return;}
 if(Number.isFinite(player.duration)&&player.duration>300){audioStatus.textContent='A extração local aceita vídeos de até 5 minutos.';return;}
 extractButton.disabled=true;extractButton.querySelector('span').textContent='Extraindo…';audioStatus.textContent='Extraindo áudio no navegador…';
 try{
  const {extractAudio}=await import('/audio-extract.js');
  let source=videoBlob;
  if(!source){
   const href=download.getAttribute('href');
   if(!href||!href.startsWith('https://'))throw Error('Vídeo indisponível.');
   let response;
   try{response=await fetch(href,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)});}catch{throw Error('O servidor do vídeo não permite a leitura direta do arquivo para extrair o áudio.');}
   if(!response.ok||!/^video\/mp4(?:;|$)/i.test(response.headers.get('Content-Type')||''))throw Error('O arquivo de vídeo não está disponível para extração.');
   source=await receiveVideo(response,()=>{});
   if(version!==generation)return;
   videoBlob=source;
  }
  if(version!==generation)return;
  const wav=await extractAudio(source);
  if(version!==generation)return;
  audioUrl=URL.createObjectURL(wav);audioPlayer.src=audioUrl;audioDownload.href=audioUrl;audioResult.hidden=false;
  audioStatus.textContent='Áudio pronto para ouvir e baixar.';
 }catch(error){if(version===generation)audioStatus.textContent=error.message||'Não foi possível extrair o áudio.';}
 finally{if(version===generation){extractButton.disabled=false;extractButton.querySelector('span').textContent=audioUrl?'Áudio extraído':'Extrair áudio';}}
});
audioPlayer.addEventListener('play',()=>player.pause());
player.addEventListener('play',()=>audioPlayer.pause());

player.addEventListener('error',()=>{if(!result.hidden)status.textContent='Não foi possível reproduzir o vídeo neste navegador. O link pode ter expirado.';});

const localFile=el('local-audio-file'),localForm=el('local-audio-form'),localSubmit=el('local-audio-submit'),localStatus=el('local-audio-status'),localResult=el('local-audio-result'),localPlayer=el('local-audio-player'),localDownload=el('local-audio-download');
let localUrl=null,localBusy=false;
function clearLocal(){localPlayer.pause();localPlayer.removeAttribute('src');localPlayer.load();localDownload.removeAttribute('href');localResult.hidden=true;if(localUrl){URL.revokeObjectURL(localUrl);localUrl=null;}}
localFile.addEventListener('change',()=>{clearLocal();const f=localFile.files[0];el('local-file-name').textContent=f?f.name:'';localSubmit.disabled=!f||f.size>MAX_VIDEO_BYTES;localStatus.textContent=f&&f.size>MAX_VIDEO_BYTES?'O arquivo excede 100 MiB.':'';});
localForm.addEventListener('submit',async e=>{e.preventDefault();const f=localFile.files[0];if(localBusy||!f||f.size>MAX_VIDEO_BYTES)return;clearLocal();localBusy=true;localSubmit.disabled=true;localFile.disabled=true;localForm.setAttribute('aria-busy','true');localStatus.textContent='Extraindo áudio no navegador…';try{const {extractAudio}=await import('/audio-extract.js');const wav=await extractAudio(f);localUrl=URL.createObjectURL(wav);localPlayer.src=localUrl;localDownload.href=localUrl;localResult.hidden=false;localStatus.textContent='Áudio pronto.';}catch(error){localStatus.textContent=error.message||'Não foi possível extrair o áudio.';}finally{localBusy=false;localFile.disabled=false;localSubmit.disabled=false;localForm.removeAttribute('aria-busy');}});
})();
