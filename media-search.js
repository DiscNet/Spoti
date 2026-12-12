import {prepareSource,classifyInput} from './media-prepare-source.js?v=playlist1';
const el=id=>document.getElementById(id);
for(const platform of ['spotify','youtube']){
 const spotify=platform==='spotify',form=el(spotify?'form':'youtube-form'),input=el(spotify?'url':'youtube-url'),button=el(spotify?'submit':'youtube-submit'),label=el(spotify?'submit-label':'youtube-submit-label'),prepareStatus=el(spotify?'status':'youtube-status');
 const status=el(platform+'-search-status'),results=el(platform+'-search-results'),cancel=el(platform+'-search-cancel'),authorized=el(platform+'-authorized');
 let controller=null,serial=0;
 function syncLabel(){if(button.disabled||input.readOnly)return;const type=classifyInput(platform,input.value).kind;label.textContent=type==='term'?'Buscar':type==='link'?(spotify?(classifyInput(platform,input.value).value.includes('/playlist/')?'Abrir playlist':classifyInput(platform,input.value).value.includes('/album/')?'Preparar álbum':'Preparar MP3'):'Preparar'):'Buscar';}
 function clearSelection(){for(const item of results.querySelectorAll('button'))item.setAttribute('aria-pressed','false')}
 function busy(value){button.disabled=value;input.readOnly=value;cancel.hidden=!value;form.setAttribute('aria-busy',String(value));if(value)label.textContent='Buscando…';else syncLabel()}
 function stop(){if(!controller)return;serial++;controller.abort();controller=null;busy(false);status.textContent='Pesquisa cancelada.'}
 function requireAuthorization(){if(authorized.checked)return true;status.textContent='Marque a autorização nesta área para preparar o conteúdo. A pesquisa continua livre.';authorized.focus();return false}
 input.addEventListener('input',syncLabel);
 const observer=new MutationObserver(()=>{if(!button.disabled&&!input.readOnly)syncLabel()});observer.observe(button,{attributes:true,attributeFilter:['disabled']});
 // The native form remains the sole preparation path for authorized links.
 form.addEventListener('submit',e=>{
  e.preventDefault();e.stopImmediatePropagation();
  const entry=classifyInput(platform,input.value);prepareStatus.textContent='';input.removeAttribute('aria-invalid');
  if(entry.kind==='link'){if(requireAuthorization()){input.value=entry.value;form.dispatchEvent(new CustomEvent('vimo:prepare',{detail:{url:entry.value}}))}return}
  if(entry.kind==='term'){if(entry.value.length<2||entry.value.length>100){status.textContent='Informe de 2 a 100 caracteres para pesquisar.';return}search(entry.value)}
  else if(entry.kind==='invalid')status.textContent='Cole um link válido desta plataforma ou pesquise por nome.';
 },true);
 cancel.addEventListener('click',stop);document.addEventListener('spoti:tool',()=>{if(window.SpotiNavigation?.current()!==platform)stop()});
 function select(item,source,control){
  if(button.disabled||input.readOnly){status.textContent='Aguarde a preparação atual ou cancele-a antes de selecionar outro resultado.';return}
  if(!requireAuthorization())return;
  clearSelection();control.setAttribute('aria-pressed','true');
  input.value=source;input.dispatchEvent(new Event('input',{bubbles:true}));
  if(spotify){status.textContent='Preparando faixa selecionada para reproduzir…';form.dispatchEvent(new CustomEvent('vimo:prepare',{detail:{url:source,autoplay:true,metadata:{title:item.title,artist:item.subtitle,cover:item.thumbnail}}}));}
  else{form.requestSubmit(button);status.textContent='Resultado enviado ao player do VimoBr.';}
  prepareStatus.scrollIntoView({block:'nearest',behavior:'instant'});
 }
 function append(item){const source=prepareSource(platform,item.url);if(!source)return;const link=document.createElement('button');link.type='button';link.className='media-search-item';link.setAttribute('aria-pressed','false');const art=document.createElement('span');art.className='media-search-art';art.textContent=spotify?'♫':'▶';if(item.thumbnail){const img=document.createElement('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=item.thumbnail;img.addEventListener('error',()=>img.remove(),{once:true});art.append(img)}else if(spotify&&window.VimoSpotifyArtwork){window.VimoSpotifyArtwork.observe(art,source,cover=>{if(!art.isConnected||!cover)return;const img=document.createElement('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=cover;img.addEventListener('error',()=>img.remove(),{once:true});art.append(img)})}const copy=document.createElement('span');copy.className='media-search-copy';const title=document.createElement('strong');title.textContent=item.title;const sub=document.createElement('small');sub.textContent=item.subtitle||(spotify?'Spotify':'YouTube');copy.append(title,sub);const arrow=document.createElement('span');arrow.className='media-search-arrow';arrow.textContent='▶';arrow.setAttribute('aria-hidden','true');link.setAttribute('aria-label',(spotify?'Reproduzir ':'Preparar ')+item.title);link.append(art,copy,arrow);link.addEventListener('click',()=>select(item,source,link));results.append(link)}
 async function search(q){if(controller||button.disabled)return;const c=new AbortController(),id=++serial;controller=c;clearSelection();results.replaceChildren();results.hidden=true;busy(true);status.textContent='Pesquisando…';const timer=setTimeout(()=>c.abort(),28000);
 try{const r=await fetch('/api/media-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform,q}),signal:c.signal,cache:'no-store'});const d=await r.json();if(id!==serial)return;if(!r.ok)throw Error(d.error||'Pesquisa indisponível.');for(const item of Array.isArray(d.items)?d.items:[])append(item);const count=results.children.length;results.hidden=!count;status.textContent=count?count+' resultado(s) · selecione para preparar':'Nenhum resultado encontrado.'}catch(err){if(id===serial)status.textContent=err.name==='AbortError'?'A pesquisa demorou demais.':err.message||'Falha na pesquisa.'}finally{clearTimeout(timer);if(id===serial){controller=null;busy(false)}}}
 syncLabel();
}
