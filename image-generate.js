import {load} from './image-tools.js';
const el=id=>document.getElementById(id),form=el('lab-ai-form'),prompt=el('lab-ai-prompt'),submit=el('lab-ai-submit'),cancel=el('lab-ai-cancel'),status=el('lab-ai-status'),result=el('lab-ai-result'),preview=el('lab-ai-preview'),download=el('lab-ai-download'),edit=el('lab-ai-edit');
const types={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
let controller=null,serial=0,blob=null,objectUrl=null,importing=false;
const workspace=el('lab-ai-source'),inlineHost=el('lab-ai-inline-host'),standaloneHost=el('lab-ai-standalone-host');
function syncWorkspace(){
 const tool=window.SpotiNavigation?.current();
 if(tool==='image-generator'){
  if(workspace.parentElement!==standaloneHost)standaloneHost.append(workspace);
  workspace.hidden=false;
 }else{
  if(workspace.parentElement!==inlineHost)inlineHost.append(workspace);
  workspace.hidden=el('lab-source-ai').getAttribute('aria-pressed')!=='true';
  if(tool!=='image-lab'||workspace.hidden)stop();
 }
}
function report(s){status.textContent=s}
function busy(on){submit.disabled=on||importing;cancel.hidden=!on;prompt.readOnly=on;form.setAttribute('aria-busy',String(on));submit.querySelector('span').textContent=on?'Gerando…':'Gerar imagem';edit.disabled=on||importing}
function stop(){if(!controller)return;serial++;controller.abort();controller=null;busy(false);report('Geração cancelada nesta página. O serviço pode já ter recebido o pedido.')}
prompt.addEventListener('input',()=>{el('lab-ai-count').textContent=prompt.value.length+' / 800'});
cancel.addEventListener('click',stop);
form.addEventListener('submit',async e=>{
  e.preventDefault();if(controller||importing)return;const description=prompt.value.trim();if(description.length<3||description.length>800){report('Escreva uma descrição de 3 a 800 caracteres.');return;}
  const current=new AbortController();controller=current;const id=++serial;busy(true);report('Traduzindo para inglês e gerando sua imagem…');
  try{
    const r=await fetch('/api/ai?action=imagine',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:description}),cache:'no-store',signal:current.signal});
    if(!r.ok){let info;try{info=await r.json()}catch{}throw Error(info?.error||'Não foi possível gerar a imagem.')}
    const next=await r.blob();if(!types[next.type]||!next.size||next.size>4000000)throw Error('Imagem inválida ou acima do limite de 4 MB.');
    const bitmap=await createImageBitmap(next);const w=bitmap.width,h=bitmap.height;bitmap.close();
    if(w*h>32000000)throw Error('A imagem excede 32 megapixels.');
    if(id!==serial||current.signal.aborted)return;
    if(objectUrl)URL.revokeObjectURL(objectUrl);blob=next;objectUrl=URL.createObjectURL(blob);
    preview.src=objectUrl;download.href=objectUrl;download.download='vimobr-midjourney.'+types[blob.type];
    el('lab-ai-meta').textContent=w+' × '+h+' · '+types[blob.type].toUpperCase();
    const source=r.headers.get('X-Spoti-Translation');let used='';try{used=decodeURIComponent(r.headers.get('X-Spoti-English-Prompt')||'')}catch{}
    el('lab-ai-english').textContent=used;el('lab-ai-translation').hidden=!used;el('lab-ai-translation').open=false;
    result.hidden=false;report(source==='original'?'Imagem pronta. Tradução indisponível; foi usado o prompt original.':'Imagem pronta. Baixe o original ou use no editor.');
  }catch(e){if(id===serial&&e.name!=='AbortError')report(e.message||'Não foi possível gerar a imagem.')}
  finally{if(id===serial){controller=null;busy(false)}}
});
edit.addEventListener('click',async()=>{
  if(!blob||controller||importing)return;importing=true;busy(false);report('Abrindo no editor…');
  try{const ok=await load(new File([blob],'vimobr-midjourney.'+types[blob.type],{type:blob.type}));if(!ok)throw Error('Não foi possível abrir a imagem no editor.');report('Imagem carregada no editor.');window.SpotiNavigation?.open('image-lab');el('lab-source-local').click();document.querySelector('.lab-output')?.scrollIntoView({block:'start',behavior:'instant'});}
  catch(e){report(e.message||'Não foi possível abrir a imagem.')}finally{importing=false;busy(false)}
});
document.addEventListener('spoti:image-source',syncWorkspace);
document.addEventListener('spoti:tool',syncWorkspace);
syncWorkspace();
window.addEventListener('pagehide',e=>{if(!e.persisted){stop();if(objectUrl)URL.revokeObjectURL(objectUrl)}});
