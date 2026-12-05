(()=>{
'use strict';
const el=id=>document.getElementById(id);
const tabs=[...document.querySelectorAll('[role="tab"][data-tool]')];
function activate(tab,focus=false){
 for(const t of tabs){
  const active=t===tab,panel=el(t.getAttribute('aria-controls'));
  t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;panel.hidden=!active;
  if(!active)for(const media of panel.querySelectorAll('audio,video'))media.pause();
 }
 if(focus)tab.focus();
}
tabs.forEach((tab,i)=>{
 tab.addEventListener('click',()=>activate(tab));
 tab.addEventListener('keydown',event=>{
  let next;if(event.key==='ArrowRight')next=(i+1)%tabs.length;else if(event.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;
  event.preventDefault();activate(tabs[next],true);
 });
});
const form=el('insta-form'),input=el('insta-url'),submit=el('insta-submit'),status=el('insta-status'),retry=el('insta-retry'),result=el('insta-result'),player=el('insta-player'),download=el('insta-download');
let objectUrl=null,failedUrl=null,downloading=false;
async function prepare(url){
 if(submit.disabled)return;
 failedUrl=null;retry.hidden=true;submit.disabled=true;input.readOnly=true;input.removeAttribute('aria-invalid');form.setAttribute('aria-busy','true');el('insta-submit-label').textContent='Preparando…';status.textContent='Preparando vídeo…';
 result.hidden=true;el('insta-open').hidden=true;el('insta-open').removeAttribute('href');player.pause();player.removeAttribute('src');player.load();download.removeAttribute('href');
 if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
 try{
  const response=await postSpotiRequest('/api/instagram',{url},()=>{status.textContent='Preparando vídeo…';});
  let video,title='Vídeo preparado';
  if((response.headers.get('Content-Type')||'').startsWith('video/')){objectUrl=URL.createObjectURL(await response.blob());video=objectUrl;}
  else{const data=await response.json();if(typeof data?.video!=='string')throw Error('Vídeo indisponível.');const u=new URL(data.video);if(u.protocol!=='https:'||u.username||u.password)throw Error('Link de vídeo inválido.');video=u.href;if(typeof data.title==='string'&&data.title.trim())title=data.title;}
  el('insta-title').textContent=title;player.src=video;download.href=video;el('insta-open').href=video;result.hidden=false;status.textContent='Vídeo pronto.';
 }catch(error){
  status.textContent=error.name==='TimeoutError'?'O serviço demorou demais para responder.':error.message||'Não foi possível preparar o vídeo.';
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
  const blob=await r.blob();temporary=URL.createObjectURL(blob);const a=document.createElement('a');a.href=temporary;a.download='spoti-instagram.mp4';document.body.append(a);a.click();a.remove();
  const saved=temporary;setTimeout(()=>URL.revokeObjectURL(saved),60000);temporary=null;
  if(download.getAttribute('href')===href)status.textContent='Download solicitado.';
 }catch{
  if(temporary)URL.revokeObjectURL(temporary);
  if(download.getAttribute('href')===href){status.textContent='O servidor não permite baixar diretamente. Use “Abrir vídeo” e salve pelo navegador, se disponível.';el('insta-open').hidden=false;}
 }finally{downloading=false;download.removeAttribute('aria-busy');if(original?.nodeType===3)original.textContent=previous;}
});
player.addEventListener('error',()=>{if(!result.hidden)status.textContent='Não foi possível reproduzir o vídeo neste navegador. O link pode ter expirado.';});
})();
