import {load} from './image-tools.js';
const el=id=>document.getElementById(id);
const local=el('lab-local-source'),search=el('lab-search-source'),localTab=el('lab-source-local'),searchTab=el('lab-source-search'),form=el('lab-search-form'),query=el('lab-search-query'),submit=el('lab-search-submit'),status=el('lab-search-status'),count=el('lab-search-count'),results=el('lab-search-results');
const ai=el('lab-ai-source'),aiTab=el('lab-source-ai');
let searchController=null,importController=null,generation=0,selection=0,selected=null;
const objectUrls=new Set();
function clearResults(){results.replaceChildren();for(const url of objectUrls)URL.revokeObjectURL(url);objectUrls.clear();selected=null;}
function stopSearch(){searchController?.abort();generation++;submit.disabled=false;submit.textContent='Buscar';}
window.addEventListener('pagehide',e=>{if(!e.persisted){stopSearch();for(const url of objectUrls)URL.revokeObjectURL(url)}});
function setSource(mode){
 const online=mode==='search';
 local.hidden=mode!=='local';search.hidden=!online;if(window.SpotiNavigation?.current()!=='image-generator')ai.hidden=mode!=='ai';
 localTab.setAttribute('aria-pressed',String(mode==='local'));searchTab.setAttribute('aria-pressed',String(online));aiTab.setAttribute('aria-pressed',String(mode==='ai'));
 if(!online){stopSearch();importController?.abort();selection++;for(const b of results.querySelectorAll('button'))b.disabled=false;}
 document.dispatchEvent(new Event('spoti:image-source'));
}
localTab.addEventListener('click',()=>setSource('local'));
searchTab.addEventListener('click',()=>{setSource('search');query.focus()});
aiTab.addEventListener('click',()=>{setSource('ai');el('lab-ai-prompt').focus()});
function report(message){status.textContent=message}
function appendResult(item,i){
 count.hidden=false;count.textContent=(i+1)+' / 7';
  const b=document.createElement('button');b.type='button';b.className='lab-search-result';b.setAttribute('aria-label','Editar imagem '+(i+1));b.setAttribute('aria-pressed','false');
  const img=document.createElement('img');img.alt='Resultado '+(i+1);img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src=item.preview||item.thumbnail||item.url;
  img.addEventListener('error',()=>{if(img.dataset.retried)return;img.dataset.retried='1';if(item.url)img.src=item.url;});
  const label=document.createElement('span');label.textContent='Editar '+(i+1)+' ↗';
  b.append(img,label);b.addEventListener('click',()=>choose(item,b,i));results.append(b);
}
async function choose(item,b,i){
 importController?.abort();const controller=new AbortController();importController=controller;const id=++selection;
 for(const button of results.querySelectorAll('button'))button.disabled=true;
 report('Abrindo imagem '+(i+1)+'…');
 try{
  let blob=item.blob;
  if(!blob){
   const response=await fetch('/api/pinterest?image='+encodeURIComponent(item.url),{signal:controller.signal,cache:'no-store'});
   if(!response.ok){let error;try{error=(await response.json()).error}catch{}throw Error(error||'Imagem indisponível. Escolha outra.')}
   blob=await response.blob();
  }
  if(id!==selection||controller.signal.aborted)return;
  const suffix={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type];
  if(!suffix)throw Error('Formato de imagem não suportado.');
  const success=await load(new File([blob],'pinterest-'+(i+1)+'.'+suffix,{type:blob.type}));
  if(id!==selection)return;
  if(!success)throw Error('Não foi possível abrir esta imagem no editor.');
  selected=b;for(const button of results.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===selected));
  report('Imagem '+(i+1)+' carregada no editor.');
  document.querySelector('.lab-output')?.scrollIntoView({block:'start',behavior:'instant'});
 }catch(e){if(id===selection&&e.name!=='AbortError')report(e.message||'Não foi possível abrir a imagem.')}
 finally{if(id===selection)for(const button of results.querySelectorAll('button'))button.disabled=false}
}
const imageTypes=new Set(['image/jpeg','image/png','image/webp']);
async function imageIdentity(blob){
 const bytes=await blob.arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return 'bytes:'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
form.addEventListener('submit',async e=>{
 e.preventDefault();const term=query.value.trim();if(term.length<2||term.length>100)return;
 searchController?.abort();importController?.abort();selection++;
 const controller=new AbortController();searchController=controller;const id=++generation;
 clearResults();count.hidden=true;submit.disabled=true;submit.textContent='Buscando…';report('Pesquisando imagens no Pinterest…');
 const seen=new Set();let found=0,issue='';
 try{
  // The provider can return a single file. Bound to seven sequential calls,
  // append each distinct result immediately, and stop at any upstream refusal.
  for(let attempt=0;attempt<7&&found<7;attempt++){
   if(id!==generation||controller.signal.aborted)return;
   const r=await fetch('/api/pinterest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q:term}),signal:controller.signal,cache:'no-store'});
   const type=(r.headers.get('content-type')||'').split(';')[0];
   if(!r.ok){let data;try{data=await r.json()}catch{}throw Error(data?.error||'A pesquisa falhou.')}
   if(imageTypes.has(type)){
    const blob=await r.blob();if(blob.size>4000000)throw Error('Imagem acima de 4 MB.');
    const identity=await imageIdentity(blob);if(id!==generation||controller.signal.aborted)return;
    if(!seen.has(identity)){seen.add(identity);const preview=URL.createObjectURL(blob);objectUrls.add(preview);appendResult({blob,preview},found++);}
   }else{
    const data=await r.json();if(id!==generation)return;
    const items=Array.isArray(data.images)?data.images:[];
    for(const item of items){
     if(found>=7)break;if(typeof item.url!=='string'||seen.has(item.url))continue;
     seen.add(item.url);appendResult(item,found++);
    }
    if(!items.length)break;
   }
   if(found<7)report(found+' de 7 imagens encontradas. Buscando mais…');
  }
 }catch(e){if(id===generation&&e.name!=='AbortError')issue=e.message||'Não foi possível pesquisar imagens.'}
 finally{
  if(id===generation){
   submit.disabled=false;submit.textContent='Buscar';
   report(issue?(found?found+' imagens disponíveis. '+issue:issue):found===7?'Selecione uma imagem para começar a editar.':found?found+' imagens distintas encontradas. Selecione para editar.':'Nenhuma imagem encontrada. Tente outro termo.');
  }
 }
});
el('lab-file').addEventListener('change',()=>{importController?.abort();selection++});
document.addEventListener('spoti:tool',()=>{if(window.SpotiNavigation?.current()!=='image-lab'){stopSearch();importController?.abort();selection++;for(const b of results.querySelectorAll('button'))b.disabled=false;}});
