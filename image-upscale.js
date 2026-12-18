import {load} from './image-tools.js';
const el=id=>document.getElementById(id),form=el('upscale-form'),input=el('upscale-url'),submit=el('upscale-submit'),cancel=el('upscale-cancel'),status=el('upscale-status'),image=el('upscale-image'),actions=el('upscale-actions'),download=el('upscale-download'),edit=el('upscale-edit'),meta=el('upscale-meta');
const types={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
let controller=null,serial=0,blob=null,objectUrl=null,importing=false,external=null,externalDownload=null;
const fileInput=el('upscale-file'),original=el('upscale-original'),fileTab=el('upscale-source-file'),urlTab=el('upscale-source-url');
let source='file',selected=null,originalUrl=null,fileSerial=0;
function report(s){status.textContent=s}
function busy(on){submit.disabled=on||importing;input.readOnly=on;fileInput.disabled=on;fileTab.disabled=on;urlTab.disabled=on;cancel.hidden=!on;form.setAttribute('aria-busy',String(on));for(const radio of form.querySelectorAll('[name=upscale-scale]'))radio.disabled=on;submit.querySelector('span').textContent=on?'Melhorando…':'Melhorar imagem';edit.disabled=on||importing||!blob}
function clear(){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;blob=null;external=null;externalDownload=null;image.hidden=true;image.removeAttribute('src');actions.hidden=true;el('upscale-empty').hidden=false;meta.textContent=''}
function stop(){if(!controller)return;serial++;controller.abort();controller=null;busy(false);report('Solicitação cancelada nesta página. O serviço pode já ter recebido o pedido.')}
async function inspect(file){if(!types[file.type]||!file.size||file.size>16000000)throw Error('Imagem inválida ou acima de 16 MB.');const b=await createImageBitmap(file);const w=b.width,h=b.height;b.close();if(w*h>64000000)throw Error('Imagem acima de 64 megapixels.');return [w,h]}
function switchSource(mode){if(controller)return;source=mode;el('upscale-file-panel').hidden=mode!=='file';el('upscale-url-panel').hidden=mode!=='url';fileTab.setAttribute('aria-pressed',String(mode==='file'));urlTab.setAttribute('aria-pressed',String(mode==='url'));input.disabled=mode!=='url';input.required=mode==='url';fileInput.required=false;}
fileTab.addEventListener('click',()=>switchSource('file'));urlTab.addEventListener('click',()=>switchSource('url'));
async function chooseFile(file){
 const version=++fileSerial;selected=null;if(originalUrl)URL.revokeObjectURL(originalUrl);originalUrl=null;original.hidden=true;original.removeAttribute('src');el('upscale-file-name').textContent='Selecionar imagem';el('upscale-file-info').textContent='PNG, JPG ou WebP de até 3 MB';
 if(!file)return;
 try{
  if(!types[file.type]||file.size>3000000||!file.size)throw Error('Escolha PNG, JPG ou WebP de até 3 MB.');
  const dimensions=await inspect(file);if(version!==fileSerial)return;
  selected=file;originalUrl=URL.createObjectURL(file);original.src=originalUrl;original.hidden=false;
  el('upscale-file-name').textContent=file.name;el('upscale-file-info').textContent=dimensions.join(' × ')+', '+(file.size/1000000).toFixed(2)+' MB';report('Imagem selecionada. Escolha a escala.');
 }catch(e){if(version===fileSerial)report(e.message||'Não foi possível abrir o arquivo.')}
}
fileInput.addEventListener('change',()=>chooseFile(fileInput.files[0]));
const drop=el('upscale-drop');
drop.addEventListener('dragover',e=>{e.preventDefault();if(!controller)drop.classList.add('is-dragging')});
drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-dragging');if(!controller){fileInput.value='';chooseFile(e.dataTransfer.files[0])}});
function base64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Não foi possível ler a imagem.'));reader.readAsDataURL(file)})}
cancel.addEventListener('click',stop);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(controller||importing)return;
 const url=input.value.trim(),scale=Number(form.querySelector('[name=upscale-scale]:checked').value),file=source==='file'?selected:null;
 if(source==='file'&&!file){report('Selecione uma imagem do dispositivo.');return;}if(source==='url'&&!url){report('Informe um link público.');return;}
 const c=new AbortController(),id=++serial;controller=c;busy(true);report('Processando a imagem em '+scale+'×…');
 try{
  const payload=file?{file:await base64(file),type:file.type,scale}:{url,scale};if(id!==serial||c.signal.aborted)return;
  let localFallback=false;
  let r=await fetch('/api/ai?action=upscale',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',signal:c.signal});
  if(!r.ok&&r.status>=500){
   const sourceFile=file||await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal}).then(x=>x.blob());
   const bitmap=await createImageBitmap(sourceFile);
   try{
    const w=bitmap.width*scale,h=bitmap.height*scale;
    if(w*h>16000000||Math.max(w,h)>8192)throw Error('A ampliação local excede o limite. Tente 2× ou uma imagem menor.');
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,w,h);
    for(let y=0;y<h;y+=128){
     if(c.signal.aborted)return;
     const top=Math.max(0,y-1),bottom=Math.min(h,y+129),part=ctx.getImageData(0,top,w,bottom-top),a=part.data,b=a.slice(),stride=w*4;
     for(let i=stride+4;i<a.length-stride-4;i+=4){
      if(i%stride===0||i%stride===stride-4)continue;
      for(let j=i;j<i+3;j++)a[j]=b[j]+.32*(4*b[j]-b[j-4]-b[j+4]-b[j-stride]-b[j+stride]);
     }
     ctx.putImageData(part,0,top,0,y-top,w,128);
     if(y%512===0)await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    const output=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.92));
    if(!output)throw Error('Falha ao exportar a ampliação local.');
    r=new Response(output);localFallback=true;
   }finally{bitmap.close()}
  }
  if(!r.ok){let data;try{data=await r.json()}catch{}throw Error(data?.error||'Falha no processamento.')}
  let next=null,remote=null,dimensions=null,ticket=null;
  const contentType=(r.headers.get('content-type')||'').split(';')[0];
  if(types[contentType]){next=await r.blob();dimensions=await inspect(next);}
  else{
   const data=await r.json();const u=new URL(data.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('Link de resultado inválido.');remote=u.href;ticket=typeof data.download==='string'&&data.download.startsWith('/api/ai?action=upscale&ticket=')?data.download:null;
   // No server-side proxy of arbitrary output URLs. Import if ordinary browser CORS permits.
   try{const rr=await fetch(remote,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any([c.signal,AbortSignal.timeout(15000)])});if(rr.ok&&types[(rr.headers.get('content-type')||'').split(';')[0]]&&Number(rr.headers.get('content-length')||0)<=4000000){const file=await rr.blob();dimensions=await inspect(file);next=file;}}catch{}
  }
  if(id!==serial||c.signal.aborted)return;
  if(!next&&!remote)throw Error('Resultado indisponível.');
  clear();blob=next;external=remote;externalDownload=ticket;
  if(blob){objectUrl=URL.createObjectURL(blob);image.src=objectUrl;download.href=objectUrl;download.download='vimobr-upscale.'+types[blob.type];download.textContent='Baixar imagem ↓';meta.textContent=dimensions.join(' × ')+', '+scale+'× solicitado';}
  else{image.src=external;download.href=externalDownload||external;if(externalDownload){download.download='';download.removeAttribute('target');download.textContent='Baixar imagem ↓';}else{download.removeAttribute('download');download.textContent='Abrir imagem ↗';}meta.textContent=scale+'× solicitado';}
  image.hidden=false;el('upscale-empty').hidden=true;actions.hidden=false;
  report(localFallback?'Unblur indisponível. Ampliação e nitidez aplicadas no dispositivo.':blob?'Imagem pronta. Baixe ou abra no editor.':'Imagem pronta por link externo. Se a prévia não carregar, abra o resultado. A edição depende da permissão do servidor.');
 }catch(e){if(id===serial&&e.name!=='AbortError')report(e.message||'Não foi possível melhorar a imagem.')}
 finally{if(id===serial){controller=null;busy(false)}}
});
image.addEventListener('error',()=>{if(external&&!blob){image.hidden=true;el('upscale-empty').hidden=false;report('O serviço retornou um link, mas a prévia não carregou. Tente abrir a imagem.')}});
edit.addEventListener('click',async()=>{if(!blob||controller||importing)return;importing=true;busy(false);try{const ok=await load(new File([blob],'vimobr-upscale.'+types[blob.type],{type:blob.type}));if(!ok)throw Error('Imagem incompatível com o editor.');report('Imagem aberta no editor.');window.SpotiNavigation?.open('image-lab');el('lab-source-local').click();document.querySelector('.lab-output')?.scrollIntoView({block:'start',behavior:'instant'});}catch(e){report(e.message||'Falha ao abrir imagem.')}finally{importing=false;busy(false)}});
window.addEventListener('pagehide',e=>{if(!e.persisted){stop();if(objectUrl)URL.revokeObjectURL(objectUrl);if(originalUrl)URL.revokeObjectURL(originalUrl)}});
busy(false);

switchSource('file');
