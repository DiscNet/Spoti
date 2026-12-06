import {makeRenderer,outputSize,clamp} from './video-lab-effects.js';
const el=id=>document.getElementById(id),panel=el('panel-video-lab'),file=el('vl-file'),source=el('vl-source'),canvas=el('vl-canvas'),workspace=el('vl-workspace'),seek=el('vl-seek'),play=el('vl-play'),compare=el('vl-compare'),format=el('vl-format'),result=el('vl-result'),resultPlayer=el('vl-result-player'),exportButton=el('vl-export'),cancel=el('vl-cancel');
let url=null,resultURL=null,loaded=false,job=null,frame=0,last=0,original=false;
const render=makeRenderer(),report=s=>el('vl-status').textContent=s;
const ranges={'vl-speed':v=>v.toFixed(2)+'×','vl-blur-amount':v=>String(v),'vl-angle':v=>v+'°','vl-center-x':v=>v+'%','vl-center-y':v=>v+'%','vl-density':v=>String(v),'vl-opacity':v=>v+'%','vl-threshold':v=>v+'%','vl-glow':v=>String(v)};
const defaults={'vl-speed':1,'vl-blur-amount':12,'vl-angle':0,'vl-center-x':50,'vl-center-y':50,'vl-density':50,'vl-opacity':85,'vl-threshold':20,'vl-glow':2,'vl-layer':'overlay','vl-mask':'all','vl-color':'white','vl-ink':'#fff3d8','vl-chars':'.e/+*=2','vl-size':'720'};
const n=id=>Number(el(id).value);
function settings(){return {speed:n('vl-speed'),blur:panel.querySelector('[name=vl-blur]:checked').value,amount:n('vl-blur-amount'),angle:n('vl-angle'),cx:n('vl-center-x')/100,cy:n('vl-center-y')/100,ascii:el('vl-ascii').checked,layer:el('vl-layer').value,cols:n('vl-density'),opacity:n('vl-opacity')/100,threshold:n('vl-threshold')/100,glow:n('vl-glow'),mask:el('vl-mask').value,color:el('vl-color').value,ink:el('vl-ink').value,chars:el('vl-chars').value.trim(),pitch:el('vl-pitch').checked,original}}
function clock(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
function draw(){if(!loaded||source.readyState<2||panel.hidden)return;try{render(source,canvas,settings())}catch{source.pause();report('Não foi possível renderizar os efeitos neste navegador.');return;}seek.value=String(source.currentTime);el('vl-clock').textContent=clock(source.currentTime)+' / '+clock(source.duration)}
function loop(t){if(!loaded||source.paused||source.ended||panel.hidden)return;if(t-last>=33){draw();last=t}frame=requestAnimationFrame(loop)}
source.addEventListener('play',()=>{play.textContent='Ⅱ';play.setAttribute('aria-label','Pausar');cancelAnimationFrame(frame);frame=requestAnimationFrame(loop)});
source.addEventListener('pause',()=>{cancelAnimationFrame(frame);play.textContent='▶';play.setAttribute('aria-label','Reproduzir');draw()});
for(const name of ['loadeddata','seeked','ended'])source.addEventListener(name,draw);
function sync(){
 const s=settings();for(const [id,fn] of Object.entries(ranges))el(id+'-value').textContent=fn(n(id));
 for(const b of panel.querySelectorAll('[data-vl-speed]'))b.setAttribute('aria-pressed',String(Number(b.dataset.vlSpeed)===s.speed));
 el('vl-blur-settings').hidden=s.blur==='none';el('vl-motion-settings').hidden=s.blur!=='motion';el('vl-radial-settings').hidden=s.blur!=='radial';el('vl-ascii-settings').hidden=!s.ascii;el('vl-custom-color').hidden=s.color!=='custom';
 source.playbackRate=s.speed;source.preservesPitch=s.pitch;
 if(loaded){el('vl-estimated').textContent='SAÍDA ≈ '+clock(source.duration/s.speed);const [w,h]=outputSize(source.videoWidth,source.videoHeight,Number(el('vl-size').value));el('vl-dimensions').textContent=w+' × '+h;draw()}
}
for(const control of workspace.querySelectorAll('input:not(#vl-seek),select'))control.addEventListener('input',sync);
for(const b of panel.querySelectorAll('[data-vl-speed]'))b.addEventListener('click',()=>{el('vl-speed').value=b.dataset.vlSpeed;sync()});
function preset(){el('vl-ascii').checked=true;panel.querySelector('[name=vl-blur][value=gaussian]').checked=true;for(const [id,v] of Object.entries({'vl-blur-amount':12,'vl-layer':'overlay','vl-mask':'warm','vl-density':48,'vl-opacity':85,'vl-threshold':15,'vl-glow':2,'vl-color':'white','vl-chars':'.e/+*=2'}))el(id).value=v;original=false;compare.setAttribute('aria-pressed','false');sync()}
el('vl-ascii-preset').addEventListener('click',preset);
el('vl-reset').addEventListener('click',()=>{for(const [id,v] of Object.entries(defaults))el(id).value=v;panel.querySelector('[name=vl-blur][value=none]').checked=true;el('vl-ascii').checked=false;el('vl-pitch').checked=true;original=false;compare.setAttribute('aria-pressed','false');sync()});
compare.addEventListener('click',()=>{original=!original;compare.setAttribute('aria-pressed',String(original));draw()});
play.addEventListener('click',async()=>{if(!loaded||job)return;if(!source.paused){source.pause();return}if(source.ended)source.currentTime=0;try{await source.play()}catch{report('Não foi possível reproduzir o vídeo.')}});
seek.addEventListener('input',()=>{source.pause();source.currentTime=Number(seek.value)});
function clearResult(){result.hidden=true;resultPlayer.pause();resultPlayer.removeAttribute('src');resultPlayer.load();if(resultURL)URL.revokeObjectURL(resultURL);resultURL=null;el('vl-download').removeAttribute('href')}
function clearSource(){loaded=false;source.pause();cancelAnimationFrame(frame);source.removeAttribute('src');source.load();if(url)URL.revokeObjectURL(url);url=null;workspace.hidden=true;clearResult()}
function choose(f){if(job||!f)return;if(!f.size||f.size>100*1048576||(!f.type.startsWith('video/')&&!/\.(mp4|webm|mov|m4v)$/i.test(f.name))){report('Selecione um vídeo compatível de até 100 MiB.');return}clearSource();url=URL.createObjectURL(f);el('vl-name').textContent=f.name;el('vl-info').textContent=(f.size/1048576).toFixed(1)+' MiB';report('Lendo vídeo…');source.src=url;}
file.addEventListener('change',()=>choose(file.files[0]));const drop=el('vl-drop');drop.addEventListener('dragover',e=>{e.preventDefault();if(!job)drop.classList.add('is-dragging')});drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-dragging');if(!job){file.value='';choose(e.dataTransfer.files[0])}});
source.addEventListener('loadedmetadata',()=>{if(!url||!Number.isFinite(source.duration)||source.duration<=0||!source.videoWidth){report('Vídeo sem duração ou dimensões reconhecidas.');return}loaded=true;workspace.hidden=false;seek.max=String(source.duration);seek.value='0';[canvas.width,canvas.height]=outputSize(source.videoWidth,source.videoHeight,640);el('vl-info').textContent=source.videoWidth+' × '+source.videoHeight+' · '+clock(source.duration);sync();report('Ajuste os efeitos e exporte o vídeo quando estiver pronto.')});
source.addEventListener('error',()=>{if(url){loaded=false;workspace.hidden=true;report('O navegador não conseguiu abrir o vídeo. Tente MP4 ou WebM.')}});
const types=[['video/mp4;codecs=avc1.42001f,mp4a.40.2','MP4 (H.264)'],['video/mp4','MP4'],['video/webm;codecs=vp8,opus','WebM (VP8)'],['video/webm;codecs=vp9,opus','WebM (VP9)'],['video/webm','WebM']];
const available=typeof MediaRecorder==='function'&&typeof canvas.captureStream==='function'&&!!(window.AudioContext||window.webkitAudioContext)?types.filter(([m])=>MediaRecorder.isTypeSupported(m)):[];
for(const [m,l] of available)format.add(new Option(l,m));if(!available.length){format.add(new Option('Exportação indisponível',''));exportButton.disabled=true}
function busy(on){for(const control of workspace.querySelectorAll('button,input,select'))if(control!==cancel)control.disabled=on;file.disabled=on;cancel.hidden=!on;el('vl-progress').hidden=!on;exportButton.disabled=on||!available.length;workspace.setAttribute('aria-busy',String(on))}
function wait(target,event,signal){return new Promise((resolve,reject)=>{const cleanup=()=>{clearTimeout(timer);target.removeEventListener(event,ok);target.removeEventListener('error',fail);signal.removeEventListener('abort',abort)};const ok=()=>{cleanup();resolve()};const fail=()=>{cleanup();reject(Error('Falha ao ler vídeo.'))};const abort=()=>{cleanup();reject(Error('Exportação cancelada.'))};const timer=setTimeout(()=>{cleanup();reject(Error('Tempo limite ao carregar vídeo.'))},15000);target.addEventListener(event,ok,{once:true});target.addEventListener('error',fail,{once:true});signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort()})}
cancel.addEventListener('click',()=>job?.abort());
document.addEventListener('visibilitychange',()=>{if(document.hidden){source.pause();job?.abort()}});
document.addEventListener('spoti:tool',()=>{if(window.SpotiNavigation?.current()!=='video-lab'){source.pause();resultPlayer.pause();job?.abort()}else draw()});
exportButton.addEventListener('click',async()=>{
 if(job||!loaded||!available.length)return;
 const s={...settings(),original:false},duration=source.duration/s.speed;
 if(duration>300){report('A saída excede 5 minutos. Use Corte antes de importar ou aumente a velocidade.');return}
 const c=new AbortController();job=c;source.pause();clearResult();busy(true);el('vl-meter').value=0;el('vl-percent').textContent='0%';report('Preparando exportação local…');
 let ac,video,stream,dest,node,rec,interval,watchdog;
 try{
  ac=new (window.AudioContext||window.webkitAudioContext)();await ac.resume();if(c.signal.aborted)throw Error('Exportação cancelada.');
  video=document.createElement('video');video.playsInline=true;video.preload='auto';video.className='cut-offscreen';video.setAttribute('aria-hidden','true');panel.append(video);const ready=wait(video,'loadeddata',c.signal);video.src=url;await ready;
  video.playbackRate=s.speed;video.preservesPitch=s.pitch;
  const target=document.createElement('canvas');[target.width,target.height]=outputSize(source.videoWidth,source.videoHeight,Number(el('vl-size').value));const drawFrame=makeRenderer();drawFrame(video,target,s);
  node=ac.createMediaElementSource(video);dest=ac.createMediaStreamDestination();node.connect(dest);stream=target.captureStream(24);for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
  rec=new MediaRecorder(stream,{mimeType:format.value,videoBitsPerSecond:4_000_000,audioBitsPerSecond:128000});const parts=[];let bytes=0,failed=null;
  const blob=await new Promise((resolve,reject)=>{
   const stop=()=>{video.pause();if(rec.state!=='inactive')rec.stop()};
   const fail=m=>{failed=Error(m);stop()};
   const abort=()=>fail('Exportação cancelada.');c.signal.addEventListener('abort',abort,{once:true});
   rec.ondataavailable=e=>{if(e.data.size){bytes+=e.data.size;if(bytes>180*1048576)fail('Resultado acima do limite de memória.');else parts.push(e.data)}};
   rec.onerror=()=>fail('Falha ao codificar vídeo.');
   rec.onstop=()=>{c.signal.removeEventListener('abort',abort);if(failed||c.signal.aborted)reject(failed||Error('Exportação cancelada.'));else resolve(new Blob(parts,{type:rec.mimeType.split(';')[0]}))};
   video.addEventListener('ended',stop,{once:true});if(c.signal.aborted){reject(Error('Exportação cancelada.'));return}
   rec.start(500);video.play().catch(()=>fail('O navegador bloqueou a reprodução.'));
   let previous=-1,lastAdvance=performance.now();interval=setInterval(()=>{
    if(c.signal.aborted)return;
    if(video.currentTime!==previous){previous=video.currentTime;lastAdvance=performance.now();try{drawFrame(video,target,s)}catch{fail('Não foi possível renderizar os efeitos.');return}}
    if(performance.now()-lastAdvance>10000){fail('A reprodução foi interrompida.');return}
    const percent=clamp(video.currentTime/video.duration)*100;el('vl-meter').value=percent;el('vl-percent').textContent=Math.floor(percent)+'%';
   },1000/24);
   watchdog=setTimeout(()=>fail('Tempo limite de exportação.'),(duration+30)*1000);
   report('Exportando vídeo com efeitos. Mantenha a aba visível.');
  });
  if(c.signal.aborted||!blob.size)throw Error('Exportação cancelada ou vazia.');
  resultURL=URL.createObjectURL(blob);resultPlayer.src=resultURL;el('vl-download').href=resultURL;const ext=blob.type==='video/mp4'?'mp4':'webm';el('vl-download').download='vimobr-video-lab.'+ext;el('vl-result-info').textContent=target.width+' × '+target.height+' · '+ext.toUpperCase()+' · '+(blob.size/1048576).toFixed(1)+' MiB';result.hidden=false;report('Vídeo exportado. Confira o resultado e baixe o arquivo.');
 }catch(e){report(e.message||'Não foi possível exportar.')}
 finally{clearInterval(interval);clearTimeout(watchdog);if(rec&&rec.state!=='inactive')rec.stop();if(video){video.pause();video.removeAttribute('src');video.load();video.remove()}stream?.getTracks().forEach(t=>t.stop());dest?.stream.getTracks().forEach(t=>t.stop());node?.disconnect();if(ac&&ac.state!=='closed')await ac.close().catch(()=>{});job=null;busy(false)}
});
window.addEventListener('pagehide',e=>{if(!e.persisted){job?.abort();clearSource()}});
sync();
