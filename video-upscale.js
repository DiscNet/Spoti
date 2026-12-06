const el=id=>document.getElementById(id);
const form=el('video-upscale-form'),input=el('video-upscale-url'),submit=el('video-upscale-submit'),cancel=el('video-upscale-cancel'),check=el('video-upscale-check'),player=el('video-upscale-player'),actions=el('video-upscale-actions'),download=el('video-upscale-download'),open=el('video-upscale-open'),message=el('video-upscale-message'),phase=el('video-upscale-phase'),jobLabel=el('video-upscale-job');
let active=null,ticket=null,output=null,timer=null,polls=0;
const fileInput=el('video-upscale-file'),fileTab=el('video-source-file'),urlTab=el('video-source-url'),drop=el('video-upscale-drop'),original=el('video-original'),consent=el('video-upload-consent');
const uploadProgress=el('video-upload-progress'),meter=el('video-upload-meter'),percent=el('video-upload-percent');
const TYPES={'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'};
let sourceMode='file',selected=null,originalURL=null;
function switchSource(mode){
 if(active||timer||ticket)return;
 sourceMode=mode;el('video-file-panel').hidden=mode!=='file';el('video-url-panel').hidden=mode!=='url';
 fileTab.setAttribute('aria-pressed',String(mode==='file'));urlTab.setAttribute('aria-pressed',String(mode==='url'));
 input.disabled=mode!=='url';input.required=mode==='url';consent.disabled=mode!=='file';consent.required=mode==='file';fileInput.disabled=mode!=='file';
 if(mode==='url')original.pause();
 document.dispatchEvent(new Event('spoti:video-source'));
}
fileTab.addEventListener('click',()=>switchSource('file'));urlTab.addEventListener('click',()=>switchSource('url'));
function clearOriginal(){
 original.pause();original.removeAttribute('src');original.load();original.hidden=true;
 if(originalURL)URL.revokeObjectURL(originalURL);originalURL=null;
}
function choose(file){
 if(active||timer||ticket)return;
 clearOriginal();selected=null;consent.checked=false;reset();
 el('video-file-name').textContent='Selecionar ou arrastar vídeo';el('video-file-info').textContent='MP4, WebM ou MOV · até 25 MB';
 if(!file)return;
 const ext=file.name.split('.').pop().toLowerCase(),type=Object.hasOwn(TYPES,file.type)?file.type:({'mp4':'video/mp4','webm':'video/webm','mov':'video/quicktime'})[ext];
 if(!type||!file.size||file.size>25000000){report('ARQUIVO INVÁLIDO','Selecione MP4, WebM ou MOV de até 25 MB.','error');return}
 selected={file,type};originalURL=URL.createObjectURL(file);original.src=originalURL;original.hidden=false;
 el('video-file-name').textContent=file.name;el('video-file-info').textContent=(file.size/1000000).toFixed(2)+' MB · '+TYPES[type].toUpperCase();
 report('PRONTO','Vídeo selecionado. Confirme a autorização e inicie.');
}
fileInput.addEventListener('change',()=>choose(fileInput.files[0]));
drop.addEventListener('dragover',e=>{e.preventDefault();if(!active&&!ticket&&!timer)drop.classList.add('is-dragging')});
drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-dragging');if(!active&&!ticket&&!timer){fileInput.value='';choose(e.dataTransfer.files[0])}});
original.addEventListener('loadedmetadata',()=>{if(selected&&original.videoWidth)el('video-file-info').textContent=original.videoWidth+' × '+original.videoHeight+' · '+(selected.file.size/1000000).toFixed(2)+' MB'});
original.addEventListener('error',()=>{if(selected&&originalURL)report('PRONTO','Prévia indisponível neste navegador. O serviço pode aceitar o arquivo.');});
function uploadFile(url,file,type,signal){
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open('PUT',url);xhr.setRequestHeader('Content-Type',type);xhr.timeout=10*60*1000;
  const abort=()=>xhr.abort();signal.addEventListener('abort',abort,{once:true});
  const done=()=>signal.removeEventListener('abort',abort);
  xhr.upload.onprogress=e=>{if(e.lengthComputable&&!signal.aborted){const p=Math.min(100,Math.round(100*e.loaded/e.total));meter.value=p;percent.textContent=p+'%'}};
  xhr.onload=()=>{done();if(xhr.status>=200&&xhr.status<300)resolve();else reject(Error('O armazenamento recusou o envio ('+xhr.status+').'))};
  xhr.onerror=()=>{done();reject(Error('Não foi possível enviar o vídeo. Verifique a conexão.'))};xhr.ontimeout=()=>{done();reject(Error('O envio demorou demais.'))};xhr.onabort=()=>{done();reject(Error('Envio cancelado.'))};
  if(signal.aborted){done();reject(Error('Envio cancelado.'));return;}xhr.send(file);
 });
}
function report(label,text,state='idle'){phase.textContent=label;message.textContent=text;message.parentElement.dataset.state=state}
function sync(){const busy=!!active||!!timer;submit.disabled=busy||!!ticket;input.readOnly=busy||!!ticket;fileTab.disabled=busy||!!ticket;urlTab.disabled=busy||!!ticket;fileInput.disabled=busy||!!ticket||sourceMode!=='file';consent.disabled=busy||!!ticket||sourceMode!=='file';cancel.hidden=!busy&&!ticket;check.hidden=!ticket||busy;form.setAttribute('aria-busy',String(busy));submit.querySelector('span').textContent=busy?'Processando…':'Melhorar vídeo'}
function reset(){ticket=null;output=null;polls=0;jobLabel.hidden=true;jobLabel.textContent='';player.pause();player.removeAttribute('src');player.load();player.hidden=true;actions.hidden=true;download.removeAttribute('href');open.removeAttribute('href');el('video-upscale-empty').hidden=false;el('video-upscale-meta').textContent=''}
function stop(){clearTimeout(timer);timer=null;uploadProgress.hidden=true;if(active)active.abort();active=null;const wasPending=!!ticket;ticket=null;sync();report('ACOMPANHAMENTO ENCERRADO',wasPending?'A consulta foi interrompida. O serviço pode continuar processando o vídeo.':'Solicitação interrompida nesta página. O serviço pode já ter recebido o pedido.')}
function schedule(){if(!ticket||polls>=30){sync();if(ticket)report('AGUARDANDO','O acompanhamento automático atingiu o limite. Use Consultar status para continuar.');return;}timer=setTimeout(()=>{timer=null;poll()},8000);sync()}
function show(url){
 const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Link inválido.');
 output=u.href;ticket=null;player.src=output;player.hidden=false;el('video-upscale-empty').hidden=true;actions.hidden=false;download.href=output;open.href=output;
 report('CONCLUÍDO','Vídeo retornado pelo serviço. Você pode assistir e baixar.','ready');
}
async function request(payload,controller){
 const r=await fetch('/api/video-upscale',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',signal:controller.signal});
 let d;try{d=await r.json()}catch{throw Error('Resposta inesperada do servidor.')}
 if(!r.ok)throw Error(d.error||'Falha no processamento.');
 return d;
}
function accept(d){
 if(d.state==='ready'&&d.url){show(d.url);return false}
 if(d.state!=='pending')throw Error('Resultado inesperado.');
 ticket=typeof d.ticket==='string'?d.ticket:null;
 if(d.job){jobLabel.textContent='Tarefa: '+d.job;jobLabel.hidden=false}
 report('PROCESSAMENTO INICIADO',ticket?'Aguardando o serviço concluir o vídeo.':'A API retornou um processamento pendente, mas não informou um endereço de consulta reconhecido. Não reenvie o pedido para evitar duplicidade.','working');
 return !!ticket;
}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(active||timer||ticket)return;if(sourceMode==='file'&&(!selected||!consent.checked)){report('ATENÇÃO','Selecione um vídeo e confirme a autorização.','error');return;}reset();
 const c=new AbortController();active=c;sync();report('ENVIANDO','Enviando o vídeo para processamento…','working');let again=false;
 try{
  let payload={url:input.value.trim()};
  if(sourceMode==='file'){
   const file=selected.file,type=selected.type;report('PREPARANDO ENVIO','Preparando endereço temporário para o vídeo…','working');
   const session=await request({action:'upload',type,size:file.size,consent:true},c);if(active!==c)return;
   const u=new URL(session.uploadUrl);if(u.protocol!=='https:'||!u.hostname.endsWith('.blob.vercel-storage.com')||u.username||u.password||typeof session.uploadTicket!=='string')throw Error('Endereço de envio inválido.');
   uploadProgress.hidden=false;meter.value=0;percent.textContent='0%';report('ENVIANDO','Enviando vídeo do dispositivo…','working');
   await uploadFile(u.href,file,type,c.signal);if(active!==c)return;
   uploadProgress.hidden=true;payload={uploadTicket:session.uploadTicket};report('PROCESSANDO','Arquivo enviado. Iniciando melhoria pela Okarun…','working');
  }
  const d=await request(payload,c);if(active!==c)return;again=accept(d);
 }
 catch(e){if(active===c)report('ERRO',e.message||'Falha ao iniciar.','error')}
 finally{if(active===c){uploadProgress.hidden=true;active=null;if(again)schedule();else sync()}}
});
async function poll(){
 if(active||!ticket)return;const c=new AbortController();active=c;polls++;sync();let again=false;
 try{const d=await request({ticket},c);if(active!==c)return;again=accept(d)}
 catch(e){if(active===c)report('CONSULTA INTERROMPIDA',e.message+' Você pode consultar novamente.','error')}
 finally{if(active===c){active=null;if(again)schedule();else sync()}}
}
check.addEventListener('click',()=>{polls=0;poll()});cancel.addEventListener('click',stop);
player.addEventListener('loadedmetadata',()=>{if(output&&player.videoWidth)el('video-upscale-meta').textContent=player.videoWidth+' × '+player.videoHeight});
player.addEventListener('error',()=>{if(output)report('RESULTADO DISPONÍVEL','A prévia não carregou. Abra o arquivo para verificar o resultado.','ready')});
download.addEventListener('click',async e=>{
 if(!output)return;e.preventDefault();if(active)return;
 const c=new AbortController();active=c;sync();report('BAIXANDO','Recebendo vídeo…','working');
 try{
  const r=await fetch(output,{credentials:'omit',referrerPolicy:'no-referrer',signal:c.signal});
  const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase(),ext=({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'})[type];
  if(!r.ok||!ext){await r.body?.cancel();throw Error('Formato ou download direto indisponível.')}
  const max=100*1024*1024;if(Number(r.headers.get('content-length')||0)>max){await r.body?.cancel();throw Error('Vídeo acima de 100 MiB.')}
  const reader=r.body?.getReader();if(!reader)throw Error('Arquivo vazio.');let size=0;const parts=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('Vídeo acima de 100 MiB.')}parts.push(value)}}finally{reader.releaseLock()}
  if(active!==c||!size)return;
  const url=URL.createObjectURL(new Blob(parts,{type})),a=document.createElement('a');a.href=url;a.download='spoti-upscale.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);report('CONCLUÍDO','Download solicitado.','ready');
 }catch(e){if(active===c)report('RESULTADO DISPONÍVEL','Não foi possível baixar diretamente. Use Abrir resultado para salvar, se disponível.','ready')}
 finally{if(active===c){active=null;sync()}}
});
window.addEventListener('pagehide',e=>{if(!e.persisted){clearTimeout(timer);active?.abort();clearOriginal();}});
switchSource('file');sync();
