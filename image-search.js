import {load} from './image-tools.js';
const el=id=>document.getElementById(id);
const local=el('lab-local-source'),search=el('lab-search-source'),localTab=el('lab-source-local'),searchTab=el('lab-source-search'),form=el('lab-search-form'),query=el('lab-search-query'),submit=el('lab-search-submit'),status=el('lab-search-status'),count=el('lab-search-count'),results=el('lab-search-results');
let searchController=null,importController=null,generation=0,selection=0,selected=null;
function setSource(mode){
 const online=mode==='search';
 local.hidden=online;search.hidden=!online;
 localTab.setAttribute('aria-pressed',String(!online));searchTab.setAttribute('aria-pressed',String(online));
 if(!online){importController?.abort();selection++;for(const b of results.querySelectorAll('button'))b.disabled=false;}
 document.dispatchEvent(new Event('spoti:image-source'));
}
localTab.addEventListener('click',()=>setSource('local'));
searchTab.addEventListener('click',()=>{setSource('search');query.focus()});
function report(message){status.textContent=message}
function render(items){
 selected=null;results.replaceChildren();count.hidden=false;count.textContent=items.length+' / 7';
 for(const [i,item] of items.slice(0,7).entries()){
  const b=document.createElement('button');b.type='button';b.className='lab-search-result';b.setAttribute('aria-label','Editar imagem '+(i+1));b.setAttribute('aria-pressed','false');
  const img=document.createElement('img');img.alt='Resultado '+(i+1);img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src=item.thumbnail||item.url;
  img.addEventListener('error',()=>{if(img.dataset.retried)return;img.dataset.retried='1';img.src=item.url;});
  const label=document.createElement('span');label.textContent='Editar '+(i+1)+' ↗';
  b.append(img,label);b.addEventListener('click',()=>choose(item,b,i));results.append(b);
 }
}
async function choose(item,b,i){
 importController?.abort();const controller=new AbortController();importController=controller;const id=++selection;
 for(const button of results.querySelectorAll('button'))button.disabled=true;
 report('Abrindo imagem '+(i+1)+'…');
 try{
  const response=await fetch('/api/pinterest?image='+encodeURIComponent(item.url),{signal:controller.signal,cache:'no-store'});
  if(!response.ok){let error;try{error=(await response.json()).error}catch{}throw Error(error||'Imagem indisponível. Escolha outra.')}
  const blob=await response.blob();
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
form.addEventListener('submit',async e=>{
 e.preventDefault();const term=query.value.trim();if(term.length<2||term.length>100)return;
 searchController?.abort();importController?.abort();selection++;
 const controller=new AbortController();searchController=controller;const id=++generation;
 results.replaceChildren();count.hidden=true;submit.disabled=true;submit.textContent='Buscando…';report('Pesquisando imagens no Pinterest…');
 try{
  const r=await fetch('/api/pinterest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q:term}),signal:controller.signal,cache:'no-store'});
  const data=await r.json();if(id!==generation)return;
  if(!r.ok)throw Error(data.error||'A pesquisa falhou.');
  const items=Array.isArray(data.images)?data.images.slice(0,7):[];render(items);
  report(items.length?'Selecione uma imagem para começar a editar.':'Nenhuma imagem encontrada. Tente outro termo.');
 }catch(e){if(id===generation&&e.name!=='AbortError')report(e.message||'Não foi possível pesquisar imagens.')}
 finally{if(id===generation){submit.disabled=false;submit.textContent='Buscar'}}
});
el('lab-file').addEventListener('change',()=>{importController?.abort();selection++});
document.addEventListener('spoti:tool',()=>{if(window.SpotiNavigation?.current()!=='image-lab'){importController?.abort();selection++;for(const b of results.querySelectorAll('button'))b.disabled=false;}});
