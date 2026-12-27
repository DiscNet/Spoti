(()=>{
'use strict';
const el=id=>document.getElementById(id);
const tabs=[...document.querySelectorAll('[role="tab"][data-tool]')],categories=[...document.querySelectorAll('.category-tab')];
const remembered=new Map();let activeTab=tabs.find(t=>t.getAttribute('aria-selected')==='true');
const defaultTab=activeTab;
const onWorkspace=/^\/ferramentas(?:\.html)?\/?$/.test(location.pathname);
const tabFor=id=>tabs.find(tab=>tab.dataset.tool===id);

// The URL stores a tab identifier, never an input, search term or local file.
function writeTool(tab,replace){
 if(!onWorkspace||!window.history)return;
 const params=new URLSearchParams(location.search);
 if(params.get('tool')===tab.dataset.tool)return;
 params.set('tool',tab.dataset.tool);
 const path=location.pathname+'?'+params+(location.hash||'');
 try{
  const history=window.history;
  if(replace)history.replaceState(history.state,'',path);
  else history.pushState(history.state,'',path);
 }catch{
  // Sandboxed embeds and rapid key repeats may restrict History API writes.
  // The selected editor must still be usable.
 }
}
function restoreTool(){
 const selected=new URLSearchParams(location.search).get('tool');
 const target=tabFor(selected)||defaultTab;
 if(!target||target===activeTab)return;
 const previousPanel=activeTab&&el(activeTab.getAttribute('aria-controls'));
 const picker=el('work-picker');
 const moveFocus=tabs.includes(document.activeElement)||previousPanel?.contains(document.activeElement)||picker?.open;
 if(picker?.open)picker.close();
 activate(target,false,'restore');
 if(moveFocus){
  const compact=el('work-tool');
  const control=compact?.getClientRects().length?compact:target;
  control.focus({preventScroll:true});
 }
}
function navigate(tab){if(tab&&tab!==activeTab)activate(tab)}
function activate(tab,focus=false,route='push'){
 if(!tab)return;
 const motion=window.VimoToolMotion;
 const previous=activeTab;
 const userChange=previous!==tab&&route!=='restore';
 const continuity=userChange?motion?.capture():null;
 activeTab=tab;
 remembered.set(tab.dataset.category,tab.dataset.tool);
 if(userChange)writeTool(tab,route==='replace');
 for(const c of categories)c.setAttribute('aria-pressed',String(c.dataset.category===tab.dataset.category));
 for(const t of tabs){
  const active=t===tab,panel=el(t.getAttribute('aria-controls'));t.hidden=t.dataset.category!==tab.dataset.category;
  t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;if(panel.hidden===active)panel.hidden=!active;
  if(!active){window.VimoToolMotion?.stop(panel);for(const media of panel.querySelectorAll('audio,video'))if(media.id!=='player')media.pause();if(window.gsap){window.gsap.killTweensOf(panel);window.gsap.set(panel,{clearProps:'opacity,transform'});}}
 }
 if(userChange&&document.documentElement.dataset.motion==='playing'&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const panel=el(tab.getAttribute('aria-controls'));
  if(motion)motion.enterPanel(panel,continuity);
  else if(window.gsap)window.gsap.fromTo(panel,{y:5,opacity:.64},{y:0,opacity:1,duration:.48,ease:'power3.out',overwrite:'auto',clearProps:'opacity,transform'});
 }
 if(focus)tab.focus();document.dispatchEvent(new Event('spoti:tool'));
}
window.SpotiNavigation=Object.freeze({open:id=>{const t=tabFor(id);if(!t)return false;activate(t);return true;},current:()=>activeTab?.dataset.tool});
if(onWorkspace){
 restoreTool();
 window.addEventListener?.('popstate',restoreTool);
}
categories.forEach(c=>c.addEventListener('click',()=>{const group=tabs.filter(t=>t.dataset.category===c.dataset.category);navigate(group.find(t=>t.dataset.tool===remembered.get(c.dataset.category))||group[0]);}));
tabs.forEach(tab=>{
 tab.addEventListener('click',()=>navigate(tab));
 tab.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
  const group=tabs.filter(t=>!t.hidden),i=group.indexOf(tab);
  let next;
  if(event.key==='ArrowRight')next=(i+1)%group.length;
  else if(event.key==='ArrowLeft')next=(i+group.length-1)%group.length;
  else if(event.key==='Home')next=0;
  else if(event.key==='End')next=group.length-1;
  else return;
  event.preventDefault();
  // Holding an arrow should not add every intermediate tab to browser history.
  activate(group[next],true,event.repeat?'replace':'push');
 });
});
document.addEventListener('spoti:motion',()=>{if(document.documentElement.dataset.motion!=='playing'&&window.gsap){for(const t of tabs){const p=el(t.getAttribute('aria-controls'));window.gsap.killTweensOf(p);window.gsap.set(p,{clearProps:'opacity,transform'});}}});
const form=el('insta-form'),input=el('insta-url'),submit=el('insta-submit'),status=el('insta-status'),retry=el('insta-retry'),result=el('insta-result'),player=el('insta-player'),download=el('insta-download');
let objectUrl=null,failedUrl=null,downloading=false,videoBlob=null,audioUrl=null,generation=0;
const photo=el('insta-image'),nav=el('insta-media-nav');let items=[],index=0,active=null,previewFallback=false;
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

function safeMedia(raw){if(typeof raw!=='string')return null;try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:null}catch{return null}}
function showMedia(i){
 if(!items[i])return;
 resetAudio();index=i;active=items[i];previewFallback=false;
 player.pause();player.removeAttribute('src');player.load();photo.removeAttribute('src');
 player.hidden=active.type!=='video';photo.hidden=active.type!=='image';extractButton.hidden=active.type!=='video';
 el('insta-title').textContent=(active.type==='video'?'Vídeo':'Imagem')+(items.length>1?' do carrossel':'');
 nav.hidden=items.length<2;el('insta-media-index').textContent=(i+1)+' / '+items.length;el('insta-prev').disabled=i===0;el('insta-next').disabled=i===items.length-1;
 download.href=active.url;download.download=active.name||'spoti-instagram';download.lastChild.textContent=active.type==='video'?' Baixar vídeo':' Baixar imagem';
 el('insta-open').href=active.alternative||active.url;el('insta-open').textContent='Abrir mídia ↗';el('insta-open').hidden=true;
 if(active.type==='video')player.src=active.url;else photo.src=active.url;
 status.textContent=items.length>1?items.length+' mídias disponíveis. Navegue para baixar cada arquivo.':active.type==='video'?'Vídeo pronto.':'Imagem pronta.';
}
function previewError(){
 if(result.hidden||!active)return;
 const node=active.type==='video'?player:photo;
 if(node.hidden)return;
 if(!previewFallback&&active.alternative&&active.alternative!==active.url){previewFallback=true;node.src=active.alternative;download.href=active.alternative;return;}
 el('insta-open').hidden=false;status.textContent='A prévia não carregou. Abra a mídia pelo link alternativo ou prepare novamente.';
}
el('insta-prev').addEventListener('click',()=>showMedia(index-1));el('insta-next').addEventListener('click',()=>showMedia(index+1));photo.addEventListener('error',previewError);
async function prepare(url){
 if(submit.disabled)return;
 result.hidden=true;active=null;items=[];resetAudio();
 failedUrl=null;retry.hidden=true;submit.disabled=true;input.readOnly=true;input.removeAttribute('aria-invalid');form.setAttribute('aria-busy','true');el('insta-submit-label').textContent='Preparando…';status.textContent='Preparando conteúdo…';
 el('insta-open').hidden=true;el('insta-open').removeAttribute('href');player.pause();player.removeAttribute('src');player.load();photo.removeAttribute('src');download.removeAttribute('href');
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 try{
  const trimmed=url.trim();
  const isUsername=/^@?[A-Za-z0-9._]{1,30}$/.test(trimmed);
  const requestBody=isUsername?{username:trimmed.replace(/^@/,'')}:{url:trimmed};
  const prepared=await postSpotiRequest('/api/instagram',requestBody,()=>{status.textContent='Preparando conteúdo…';},{timeoutMs:115000,consume:async response=>{
    const data=await response.json();const list=Array.isArray(data.items)?data.items:[];
    const valid=list.filter(x=>['video','image'].includes(x.type)&&safeMedia(x.url)).map(x=>({...x,url:safeMedia(x.url),alternative:safeMedia(x.alternative)}));
    if(!valid.length)throw Error('Nenhuma mídia disponível.');
    return valid;
  }});
  items=prepared;result.hidden=false;showMedia(0);
 }catch(error){
  status.textContent=error.name==='TimeoutError'?'O serviço demorou demais para responder.':error instanceof TypeError?'A conexão foi interrompida. Tente novamente.':error.message||'Não foi possível preparar o conteúdo.';
  if(error.allowManualRetry===false){if(error.invalid)input.setAttribute('aria-invalid','true');}else{failedUrl=url;retry.hidden=false;}
 }finally{input.readOnly=false;submit.disabled=false;el('insta-submit-label').textContent='Preparar mídia';form.removeAttribute('aria-busy');}
}
form.addEventListener('submit',e=>{e.preventDefault();prepare(input.value.trim());});
retry.addEventListener('click',()=>{if(failedUrl)prepare(failedUrl);});
input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');failedUrl=null;retry.hidden=true;status.textContent='';});
async function receiveMedia(item,onProgress=()=>{}){
 for(const url of [...new Set([item.download,item.alternativeDownload,item.url,item.alternative].filter(Boolean))]){
  try{
   const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)});
   const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
   if(!r.ok||!(item.type==='video'?type==='video/mp4':/^image\/(?:jpeg|png|webp|heic|heif|avif|gif)$/.test(type))){await r.body?.cancel();continue;}
   if(item.type==='video')return {blob:await receiveVideo(r,onProgress),ext:'mp4'};
   const limit=20*1024*1024;if(Number(r.headers.get('content-length')||0)>limit){await r.body?.cancel();throw Error('Imagem acima de 20 MiB.')}
   const reader=r.body?.getReader();if(!reader)continue;let size=0;const parts=[];
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Imagem acima de 20 MiB.')}parts.push(value)}}finally{reader.releaseLock()}
   if(!size)continue;return {blob:new Blob(parts,{type}),ext:type==='image/jpeg'?'jpg':type.split('/')[1]};
  }catch{}
 }
 throw Error('Não foi possível receber o arquivo. Prepare a mídia novamente.');
}
download.addEventListener('click',async e=>{
 if(!active)return;e.preventDefault();if(downloading)return;downloading=true;download.setAttribute('aria-busy','true');
 const item=active,version=generation;let temporary;
 try{
  const out=await receiveMedia(item,(received,expected)=>{if(version===generation)status.textContent='Recebendo '+(received/1048576).toFixed(1)+' MiB'+(expected?' de '+(expected/1048576).toFixed(1)+' MiB':'')+'…'});if(version!==generation)return;
  temporary=URL.createObjectURL(out.blob);const a=document.createElement('a');a.href=temporary;a.download=(item.name||'spoti-instagram').replace(/\.[a-z0-9]{1,8}$/i,'')+'.'+out.ext;document.body.append(a);a.click();a.remove();
  const saved=temporary;setTimeout(()=>URL.revokeObjectURL(saved),60000);temporary=null;status.textContent='Download solicitado.';
 }catch(e){if(version===generation){status.textContent=e.message;el('insta-open').hidden=false;}}
 finally{if(temporary)URL.revokeObjectURL(temporary);downloading=false;download.removeAttribute('aria-busy');}
});
extractButton.addEventListener('click',async()=>{
 if(extractButton.disabled||result.hidden||active?.type!=='video')return;
 const version=generation;
 if(audioUrl){audioResult.hidden=false;audioDownload.focus();return;}
 if(Number.isFinite(player.duration)&&player.duration>300){audioStatus.textContent='A extração local aceita vídeos de até 5 minutos.';return;}
 extractButton.disabled=true;extractButton.querySelector('span').textContent='Extraindo…';audioStatus.textContent='Convertendo para MP3 no navegador…';
 try{
  const {extractAudio}=await import('/audio-extract.js');
  let source=videoBlob;
  if(!source){
   source=(await receiveMedia(active)).blob;
   if(version!==generation)return;
   videoBlob=source;
  }
  if(version!==generation)return;
  const mp3=await extractAudio(source);
  if(version!==generation)return;
  audioUrl=URL.createObjectURL(mp3);audioPlayer.src=audioUrl;audioDownload.href=audioUrl;audioResult.hidden=false;
  audioStatus.textContent='MP3 pronto para ouvir e baixar.';
 }catch(error){if(version===generation)audioStatus.textContent=error.message||'Não foi possível extrair o áudio.';}
 finally{if(version===generation){extractButton.disabled=false;extractButton.querySelector('span').textContent=audioUrl?'Áudio extraído':'Extrair áudio';}}
});
audioPlayer.addEventListener('play',()=>player.pause());
player.addEventListener('play',()=>audioPlayer.pause());

player.addEventListener('error',()=>{if(active?.type==='video')previewError()});

const localFile=el('local-audio-file'),localForm=el('local-audio-form'),localSubmit=el('local-audio-submit'),localStatus=el('local-audio-status'),localResult=el('local-audio-result'),localPlayer=el('local-audio-player'),localDownload=el('local-audio-download');
let localUrl=null,localBusy=false;
function clearLocal(){localPlayer.pause();localPlayer.removeAttribute('src');localPlayer.load();localDownload.removeAttribute('href');localResult.hidden=true;if(localUrl){URL.revokeObjectURL(localUrl);localUrl=null;}}
localFile.addEventListener('change',()=>{clearLocal();const f=localFile.files[0];el('local-file-name').textContent=f?f.name:'';localSubmit.disabled=!f||f.size>MAX_VIDEO_BYTES;localStatus.textContent=f&&f.size>MAX_VIDEO_BYTES?'O arquivo excede 100 MiB.':'';});
localForm.addEventListener('submit',async e=>{e.preventDefault();const f=localFile.files[0];if(localBusy||!f||f.size>MAX_VIDEO_BYTES)return;clearLocal();localBusy=true;localSubmit.disabled=true;localFile.disabled=true;localForm.setAttribute('aria-busy','true');localStatus.textContent='Extraindo áudio no navegador…';try{const {extractAudio}=await import('/audio-extract.js');const mp3=await extractAudio(f);localUrl=URL.createObjectURL(mp3);localPlayer.src=localUrl;localDownload.href=localUrl;localResult.hidden=false;localStatus.textContent='Áudio pronto.';}catch(error){localStatus.textContent=error.message||'Não foi possível extrair o áudio.';}finally{localBusy=false;localFile.disabled=false;localSubmit.disabled=false;localForm.removeAttribute('aria-busy');}});
})();
