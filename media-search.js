import {prepareSource} from './media-prepare-source.js';
const el=id=>document.getElementById(id);
for(const platform of ['spotify','youtube']){
 const details=el(platform+'-search'),form=el(platform+'-search-form'),input=el(platform+'-search-input'),status=el(platform+'-search-status'),results=el(platform+'-search-results'),cancel=el(platform+'-search-cancel'),button=form.querySelector('button');
 const prepareForm=el(platform==='spotify'?'form':'youtube-form'),prepareInput=el(platform==='spotify'?'url':'youtube-url'),prepareButton=el(platform==='spotify'?'submit':'youtube-submit'),prepareStatus=el(platform==='spotify'?'status':'youtube-status');
 let controller=null,serial=0;
 function clearSelection(){for(const item of results.querySelectorAll('button'))item.setAttribute('aria-pressed','false')}
 function busy(value){button.disabled=value;button.textContent=value?'Buscando…':'Buscar';cancel.hidden=!value;form.setAttribute('aria-busy',String(value))}
 function stop(){if(!controller)return;serial++;controller.abort();controller=null;busy(false);status.textContent='Pesquisa cancelada.'}
 cancel.addEventListener('click',stop);details.addEventListener('toggle',()=>{if(!details.open){stop();clearSelection()}});document.addEventListener('spoti:tool',()=>{if(window.SpotiNavigation?.current()!==platform){stop();clearSelection()}});
 function select(item,source,control){
  if(prepareButton.disabled||prepareInput.readOnly){status.textContent='Aguarde a preparação atual ou cancele-a antes de selecionar outro resultado.';return}
  if(!window.confirm('Prepare apenas conteúdo próprio ou que você tenha autorização para reproduzir e baixar. Você tem essa autorização?'))return;
  clearSelection();control.setAttribute('aria-pressed','true');
  prepareInput.value=source;prepareInput.dispatchEvent(new Event('input',{bubbles:true}));prepareInput.dispatchEvent(new Event('change',{bubbles:true}));
  prepareForm.requestSubmit(prepareButton);
  status.textContent='Resultado enviado ao player do VimoBr. Acompanhe a preparação.';
  prepareStatus.scrollIntoView({block:'nearest',behavior:'instant'});
 }
 function append(item){const source=prepareSource(platform,item.url);if(!source)return;const link=document.createElement('button');link.type='button';link.className='media-search-item';link.setAttribute('aria-pressed','false');const art=document.createElement('span');art.className='media-search-art';art.textContent=platform==='spotify'?'♫':'▶';if(item.thumbnail){const img=document.createElement('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=item.thumbnail;img.addEventListener('error',()=>img.remove(),{once:true});art.append(img)}const copy=document.createElement('span');copy.className='media-search-copy';const title=document.createElement('strong');title.textContent=item.title;const sub=document.createElement('small');sub.textContent=item.subtitle||(platform==='spotify'?'Spotify':'YouTube');copy.append(title,sub);const arrow=document.createElement('span');arrow.className='media-search-arrow';arrow.textContent='▶';arrow.setAttribute('aria-hidden','true');link.setAttribute('aria-label','Reproduzir '+item.title);link.append(art,copy,arrow);link.addEventListener('click',()=>select(item,source,link));results.append(link)}
 form.addEventListener('submit',async e=>{e.preventDefault();const q=input.value.trim();if(q.length<2||q.length>100)return;controller?.abort();const c=new AbortController(),id=++serial;controller=c;clearSelection();results.replaceChildren();busy(true);status.textContent='Pesquisando…';const timer=setTimeout(()=>c.abort(),28000);
 try{const r=await fetch('/api/media-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform,q}),signal:c.signal,cache:'no-store'});const d=await r.json();if(id!==serial)return;if(!r.ok)throw Error(d.error||'Pesquisa indisponível.');const items=Array.isArray(d.items)?d.items:[];for(const item of items)append(item);const count=results.children.length;status.textContent=count?count+' resultado(s) · selecione para reproduzir':'Nenhum resultado encontrado.'}catch(err){if(id===serial)status.textContent=err.name==='AbortError'?'A pesquisa demorou demais.':err.message||'Falha na pesquisa.'}finally{clearTimeout(timer);if(id===serial){controller=null;busy(false)}}});
}
