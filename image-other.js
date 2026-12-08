import {load} from './image-tools.js';
const el=id=>document.getElementById(id);
const otherPanel=el('panel-image-other'),tools=[...otherPanel.querySelectorAll('[data-other-tool]')],panels=[...otherPanel.querySelectorAll('[data-other-panel]')];
function openTool(name){if(!panels.some(p=>p.dataset.otherPanel===name))return;for(const b of tools)b.setAttribute('aria-pressed',String(b.dataset.otherTool===name));for(const p of panels)p.hidden=p.dataset.otherPanel!==name}
for(const b of tools)b.addEventListener('click',()=>openTool(b.dataset.otherTool));
const form=el('removebg-form'),fileInput=el('removebg-file'),input=el('removebg-url'),submit=el('removebg-submit'),cancel=el('removebg-cancel'),status=el('removebg-status'),original=el('removebg-original'),image=el('removebg-image'),download=el('removebg-download'),edit=el('removebg-edit'),actions=el('removebg-actions'),fileTab=el('removebg-source-file'),urlTab=el('removebg-source-url'),drop=el('removebg-drop');
const types=new Set(['image/png','image/jpeg','image/webp']);
let source='file',selected=null,sourceURL=null,resultURL=null,blob=null,controller=null,serial=0,fileSerial=0,importing=false;
function report(s){status.textContent=s}
function busy(on){submit.disabled=on||importing;fileInput.disabled=on||importing;fileTab.disabled=on||importing;urlTab.disabled=on||importing;input.readOnly=on||importing;cancel.hidden=!on;form.setAttribute('aria-busy',String(on));submit.querySelector('span').textContent=on?'Removendo…':'Remover fundo';edit.disabled=on||importing||!blob}
function clearResult(){if(resultURL)URL.revokeObjectURL(resultURL);resultURL=null;blob=null;image.hidden=true;image.removeAttribute('src');actions.hidden=true;el('removebg-empty').hidden=false;el('removebg-meta').textContent='';download.removeAttribute('href');edit.disabled=true}
function clearOriginal(){if(sourceURL)URL.revokeObjectURL(sourceURL);sourceURL=null;original.hidden=true;original.removeAttribute('src');el('removebg-original-empty').hidden=false}
function showOriginal(url){original.src=url;original.hidden=false;el('removebg-original-empty').hidden=true}
function switchSource(mode){if(controller||importing||mode===source)return;source=mode;fileSerial++;clearResult();clearOriginal();el('removebg-file-panel').hidden=mode!=='file';el('removebg-url-panel').hidden=mode!=='url';fileTab.setAttribute('aria-pressed',String(mode==='file'));urlTab.setAttribute('aria-pressed',String(mode==='url'));input.disabled=mode!=='url';input.required=mode==='url';if(mode==='file'){if(selected){sourceURL=URL.createObjectURL(selected);showOriginal(sourceURL)}report(selected?'Imagem selecionada.':'Selecione uma imagem.')}else report('Informe um link direto de imagem.')}
fileTab.addEventListener('click',()=>switchSource('file'));urlTab.addEventListener('click',()=>{switchSource('url');input.focus()});
async function dimensions(file,limit){if(!types.has(file.type)||!file.size||file.size>limit)throw Error('Formato ou tamanho de imagem incompatível.');const b=await createImageBitmap(file);try{if(b.width*b.height>32000000)throw Error('A imagem excede 32 megapixels.');return [b.width,b.height]}finally{b.close()}}
async function chooseFile(file){if(controller||importing||source!=='file')return;const id=++fileSerial;selected=null;clearOriginal();clearResult();el('removebg-file-name').textContent='Selecionar ou arrastar imagem';el('removebg-file-info').textContent='PNG, JPG ou WebP · até 3 MB';if(!file)return;
 try{if(!types.has(file.type)||file.size>3000000||!file.size)throw Error('Escolha PNG, JPG ou WebP de até 3 MB.');const size=await dimensions(file,3000000);if(id!==fileSerial||source!=='file')return;selected=file;sourceURL=URL.createObjectURL(file);showOriginal(sourceURL);el('removebg-file-name').textContent=file.name;el('removebg-file-info').textContent=size.join(' × ')+' · '+(file.size/1000000).toFixed(2)+' MB';report('Imagem selecionada. Remova o fundo para continuar.')}
 catch(e){if(id===fileSerial)report(e.message||'Não foi possível abrir a imagem.')}
}
fileInput.addEventListener('change',()=>chooseFile(fileInput.files[0]));
drop.addEventListener('dragover',e=>{e.preventDefault();if(!controller&&!importing)drop.classList.add('is-dragging')});
drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-dragging');if(!controller&&!importing){fileInput.value='';chooseFile(e.dataTransfer.files[0])}});
input.addEventListener('input',()=>{clearOriginal();clearResult()});
original.addEventListener('error',()=>{original.hidden=true;el('removebg-original-empty').hidden=false});
function base64(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('Não foi possível ler a imagem.'));r.readAsDataURL(file)})}
function stop(){if(!controller)return;serial++;controller.abort();controller=null;busy(false);report('Solicitação cancelada nesta página. O serviço pode já ter recebido o pedido.')}
cancel.addEventListener('click',stop);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(controller||importing)return;
 const file=source==='file'?selected:null;let url=null;
 if(source==='file'&&!file){report('Selecione uma imagem do dispositivo.');return;}
 if(source==='url'){try{const u=new URL(input.value.trim());if(u.protocol!=='https:'||u.username||u.password||/(?:^|\.)(?:youtube\.com|youtu\.be)$/i.test(u.hostname))throw Error();url=u.href}catch{report('Informe o link HTTPS direto de uma imagem.');return;}}
 const c=new AbortController(),id=++serial;controller=c;busy(true);clearResult();report('Removendo o fundo da imagem…');
 try{
  const body=file?{file:await base64(file),type:file.type}:{url};if(id!==serial||c.signal.aborted)return;
  const r=await fetch('/api/ai?action=removebg',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:c.signal});
  if(!r.ok){let data;try{data=await r.json()}catch{}throw Error(data?.error||'Não foi possível remover o fundo.')}
  const next=await r.blob();if(next.type!=='image/png')throw Error('A resposta não é PNG.');const size=await dimensions(next,4000000);
  if(id!==serial||c.signal.aborted)return;
  if(url)showOriginal(url);blob=next;resultURL=URL.createObjectURL(blob);image.src=resultURL;image.hidden=false;el('removebg-empty').hidden=true;download.href=resultURL;actions.hidden=false;el('removebg-meta').textContent=size.join(' × ')+' · PNG';report('Imagem pronta. Baixe o PNG ou continue no Image Lab.');
 }catch(e){if(id===serial&&e.name!=='AbortError')report(e.message||'Falha ao remover o fundo.')}
 finally{if(id===serial){controller=null;busy(false)}}
});
edit.addEventListener('click',async()=>{if(!blob||controller||importing)return;importing=true;busy(false);try{const ok=await load(new File([blob],'vimobr-removebg.png',{type:'image/png'}));if(!ok)throw Error('Não foi possível abrir a imagem.');report('Imagem aberta no editor.');window.SpotiNavigation?.open('image-lab');el('lab-source-local').click();document.querySelector('.lab-output')?.scrollIntoView({block:'start',behavior:'instant'})}catch(e){report(e.message||'Falha ao abrir o PNG.')}finally{importing=false;busy(false)}});
window.addEventListener('pagehide',e=>{if(!e.persisted){stop();fileSerial++;clearOriginal();clearResult()}});
busy(false);
