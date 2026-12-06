import {load} from './image-tools.js';
const el=id=>document.getElementById(id),form=el('upscale-form'),input=el('upscale-url'),submit=el('upscale-submit'),cancel=el('upscale-cancel'),status=el('upscale-status'),image=el('upscale-image'),actions=el('upscale-actions'),download=el('upscale-download'),edit=el('upscale-edit'),meta=el('upscale-meta');
const types={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
let controller=null,serial=0,blob=null,objectUrl=null,importing=false,external=null;
function report(s){status.textContent=s}
function busy(on){submit.disabled=on||importing;input.readOnly=on;cancel.hidden=!on;form.setAttribute('aria-busy',String(on));for(const radio of form.querySelectorAll('[name=upscale-scale]'))radio.disabled=on;submit.querySelector('span').textContent=on?'Melhorando…':'Melhorar imagem';edit.disabled=on||importing||!blob}
function clear(){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;blob=null;external=null;image.hidden=true;image.removeAttribute('src');actions.hidden=true;el('upscale-empty').hidden=false;meta.textContent=''}
function stop(){if(!controller)return;serial++;controller.abort();controller=null;busy(false);report('Solicitação cancelada nesta página. O serviço pode já ter recebido o pedido.')}
async function inspect(file){if(!types[file.type]||!file.size||file.size>4000000)throw Error('Imagem inválida ou acima de 4 MB.');const b=await createImageBitmap(file);const w=b.width,h=b.height;b.close();if(w*h>64000000)throw Error('Imagem acima de 64 megapixels.');return [w,h]}
cancel.addEventListener('click',stop);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(controller||importing)return;
 const url=input.value.trim(),scale=Number(form.querySelector('[name=upscale-scale]:checked').value);
 const c=new AbortController(),id=++serial;controller=c;busy(true);report('Processando a imagem em '+scale+'×…');
 try{
  const r=await fetch('/api/upscale',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,scale}),cache:'no-store',signal:c.signal});
  if(!r.ok){let data;try{data=await r.json()}catch{}throw Error(data?.error||'Falha no processamento.')}
  let next=null,remote=null,dimensions=null;
  const contentType=(r.headers.get('content-type')||'').split(';')[0];
  if(types[contentType]){next=await r.blob();dimensions=await inspect(next);}
  else{
   const data=await r.json();const u=new URL(data.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('Link de resultado inválido.');remote=u.href;
   // No server-side proxy of arbitrary output URLs. Import if ordinary browser CORS permits.
   try{const rr=await fetch(remote,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any([c.signal,AbortSignal.timeout(15000)])});if(rr.ok&&types[(rr.headers.get('content-type')||'').split(';')[0]]&&Number(rr.headers.get('content-length')||0)<=4000000){const file=await rr.blob();dimensions=await inspect(file);next=file;}}catch{}
  }
  if(id!==serial||c.signal.aborted)return;
  if(!next&&!remote)throw Error('Resultado indisponível.');
  clear();blob=next;external=remote;
  if(blob){objectUrl=URL.createObjectURL(blob);image.src=objectUrl;download.href=objectUrl;download.download='spoti-upscale.'+types[blob.type];download.textContent='Baixar imagem ↓';meta.textContent=dimensions.join(' × ')+' · '+scale+'× solicitado';}
  else{image.src=external;download.href=external;download.removeAttribute('download');download.textContent='Abrir imagem ↗';meta.textContent=scale+'× solicitado';}
  image.hidden=false;el('upscale-empty').hidden=true;actions.hidden=false;
  report(blob?'Imagem pronta. Baixe ou abra no editor.':'Imagem pronta por link externo. Se a prévia não carregar, abra o resultado. A edição depende da permissão do servidor.');
 }catch(e){if(id===serial&&e.name!=='AbortError')report(e.message||'Não foi possível melhorar a imagem.')}
 finally{if(id===serial){controller=null;busy(false)}}
});
image.addEventListener('error',()=>{if(external&&!blob){image.hidden=true;el('upscale-empty').hidden=false;report('O serviço retornou um link, mas a prévia não carregou. Tente abrir a imagem.')}});
edit.addEventListener('click',async()=>{if(!blob||controller||importing)return;importing=true;busy(false);try{const ok=await load(new File([blob],'spoti-upscale.'+types[blob.type],{type:blob.type}));if(!ok)throw Error('Imagem incompatível com o editor.');report('Imagem aberta no editor.');window.SpotiNavigation?.open('image-lab');el('lab-source-local').click();document.querySelector('.lab-output')?.scrollIntoView({block:'start',behavior:'instant'});}catch(e){report(e.message||'Falha ao abrir imagem.')}finally{importing=false;busy(false)}});
window.addEventListener('pagehide',e=>{if(!e.persisted){stop();if(objectUrl)URL.revokeObjectURL(objectUrl)}});
busy(false);
