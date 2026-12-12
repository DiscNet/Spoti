const $=id=>document.getElementById(id);
const ui={file:$('upload-file'),drop:$('upload-drop'),preview:$('upload-preview'),image:$('upload-image'),name:$('upload-name'),size:$('upload-size'),clear:$('upload-clear'),consent:$('upload-public'),submit:$('upload-submit'),progress:$('upload-progress'),empty:$('upload-empty'),result:$('upload-result'),resultImage:$('upload-result-image'),format:$('upload-format'),url:$('upload-url'),copy:$('upload-copy'),open:$('upload-open'),status:$('upload-status'),login:$('upload-login'),list:$('upload-list'),historyEmpty:$('upload-history-empty'),count:$('upload-count')};
const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'},max=3*1024*1024;
let file=null,extension='',previewUrl=null,items=[],current=null,authenticated=false,busy=false,selection=0;
const sizeLabel=n=>n>=1048576?(n/1048576).toFixed(2)+' MiB':Math.max(1,Math.round(n/1024))+' KiB';
function notice(message,error=false){ui.status.textContent=message;ui.status.dataset.error=String(error)}
function sync(){ui.submit.disabled=!authenticated||busy||!file||!ui.consent.checked||items.length>=30;ui.file.disabled=busy;ui.clear.disabled=busy;ui.consent.disabled=busy;for(const b of ui.list.querySelectorAll('[data-delete]'))b.disabled=busy;ui.progress.hidden=!busy}
async function request(action,payload={}){
 const run=async()=>{
  const response=await fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...payload}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){authenticated=false;ui.login.hidden=false;items=[];renderList();clearResult();sync();throw Error('Entre na sua conta para continuar.')}
  if(!response.ok)throw Error(data.error||'Não foi possível concluir a operação.');
  authenticated=true;ui.login.hidden=true;return data;
 };
 return navigator.locks?.request?navigator.locks.request('vimo-session',run):run();
}
function validItem(item){
 if(!item||!(/^[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif)$/).test(item.id))return false;
 try{const url=new URL(item.url);return url.protocol==='https:'&&(url.hostname.endsWith('.public.blob.vercel-storage.com')||/^pub-[a-z0-9]+\.r2\.dev$/.test(url.hostname)||url.hostname==='cdn.vimobr.space'||((url.hostname==='www.vimobr.space'||url.hostname==='vimobr.space')&&/^\/uploaded\/[a-f0-9]{32}\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif)$/.test(url.pathname)))&&url.pathname.endsWith('/'+item.id)&&!url.search&&!url.hash}catch{return false}
}
function resetFile(){selection++;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;file=null;extension='';ui.file.value='';ui.image.removeAttribute('src');ui.preview.hidden=true;ui.consent.checked=false;sync()}
async function choose(candidate){
 resetFile();
 if(!candidate)return;
 const id=selection,ext=candidate.name.split('.').pop().toLowerCase();
 if(!Object.hasOwn(types,ext)||candidate.type&&candidate.type!==types[ext]||!candidate.size||candidate.size>max){notice('Selecione uma imagem PNG, JPG, WebP ou GIF de até 3 MiB.',true);return}
 const url=URL.createObjectURL(candidate),probe=new Image();
 try{probe.src=url;await probe.decode();if(selection!==id){URL.revokeObjectURL(url);return}
 if(!probe.naturalWidth||!probe.naturalHeight||probe.naturalWidth*probe.naturalHeight>40e6)throw Error('Invalid dimensions');
 }catch{URL.revokeObjectURL(url);if(selection===id)notice('Não foi possível abrir a imagem. Confira o formato e as dimensões.',true);return}
 file=candidate;extension=ext;previewUrl=url;ui.image.src=url;ui.name.textContent=candidate.name;ui.size.textContent=sizeLabel(candidate.size)+' · '+ext.toUpperCase();ui.preview.hidden=false;notice('Imagem pronta para envio. Confirme a publicação.');sync()
}
function toBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Não foi possível ler a imagem.'));reader.readAsDataURL(blob)})}
function clearResult(){current=null;ui.result.hidden=true;ui.empty.hidden=false;ui.url.value='';ui.resultImage.removeAttribute('src');ui.open.removeAttribute('href');ui.format.textContent='—'}
function showResult(item){if(!validItem(item))return;current=item;ui.resultImage.src=item.url;ui.url.value=item.url;ui.open.href=item.url;ui.format.textContent=item.id.split('.').pop().toUpperCase();ui.result.hidden=false;ui.empty.hidden=true}
async function copy(field){try{await navigator.clipboard.writeText(field.value);notice('Link copiado.')}catch{field.focus();field.select();notice('Selecione e copie o endereço manualmente.')}} 
function element(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function renderList(){
 ui.list.replaceChildren();ui.count.textContent=items.length+' / 30';ui.historyEmpty.hidden=items.length>0;
 for(const item of items){
  const article=element('article','upload-item'),img=element('img'),info=element('div','upload-item-info'),meta=element('small','',item.id.split('.').pop().toUpperCase()+' · '+sizeLabel(item.size)),field=element('input'),actions=element('div','upload-item-actions'),copyButton=element('button','','Copiar'),open=element('a','','Abrir ↗'),remove=element('button','','Excluir');
  img.src=item.url;img.alt='Imagem enviada';img.loading='lazy';img.referrerPolicy='no-referrer';field.value=item.url;field.readOnly=true;field.setAttribute('aria-label','Link direto da imagem');copyButton.type='button';copyButton.addEventListener('click',()=>copy(field));open.href=item.url;open.target='_blank';open.rel='noopener noreferrer';remove.type='button';remove.dataset.delete='';remove.disabled=busy;remove.addEventListener('click',()=>deleteItem(item));actions.append(copyButton,open,remove);info.append(meta,field,actions);article.append(img,info);ui.list.append(article)
 }
 sync()
}
async function refresh(){try{const result=await request('image-upload-list');items=(result.items||[]).filter(validItem);renderList();notice('Selecione uma imagem para gerar um link.')}catch(e){notice(e.message,true)}finally{sync()}}
async function publish(){
 if(!file||!ui.consent.checked||busy||!authenticated)return;
 busy=true;sync();notice('Enviando imagem…');
 try{const data=await request('image-upload-create',{extension,type:types[extension],base64:await toBase64(file),public:true});if(!validItem(data.item))throw Error('O servidor não retornou um link válido.');
 items=[data.item,...items.filter(i=>i.id!==data.item.id)];showResult(data.item);resetFile();renderList();notice('Imagem publicada. O link está pronto para copiar.')
 }catch(e){notice(e.message,true)}finally{busy=false;sync()}
}
async function deleteItem(item){
 if(busy||!authenticated||!confirm('Excluir esta imagem pública? O link deixará de funcionar após a atualização do cache.'))return;
 busy=true;sync();notice('Excluindo imagem…');
 try{await request('image-upload-delete',{id:item.id});items=items.filter(i=>i.id!==item.id);if(current?.id===item.id)clearResult();renderList();notice('Imagem excluída.')}catch(e){notice(e.message,true)}finally{busy=false;sync()}
}
ui.file.addEventListener('change',()=>choose(ui.file.files[0]));ui.clear.addEventListener('click',()=>{resetFile();notice('Seleção removida.')} );ui.consent.addEventListener('change',sync);ui.submit.addEventListener('click',publish);ui.copy.addEventListener('click',()=>copy(ui.url));
for(const name of ['dragenter','dragover'])ui.drop.addEventListener(name,e=>{e.preventDefault();if(!busy)ui.drop.dataset.drag='true'});
for(const name of ['dragleave','drop'])ui.drop.addEventListener(name,e=>{e.preventDefault();delete ui.drop.dataset.drag;if(name==='drop'&&!busy)choose(e.dataTransfer.files[0])});
window.addEventListener('pagehide',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl)});
refresh();
