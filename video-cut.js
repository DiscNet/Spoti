import {dimensions,geometry,trimBounds,MAX_AREA} from './video-cut-math.js';
const el=id=>document.getElementById(id),panel=el('panel-video-cut'),file=el('video-cut-file'),source=el('cut-source'),canvas=el('cut-canvas'),workspace=el('video-cut-workspace'),start=el('cut-start'),end=el('cut-end'),sr=el('cut-start-range'),er=el('cut-end-range'),seek=el('cut-seek'),play=el('cut-play'),width=el('cut-width'),height=el('cut-height'),format=el('cut-format'),status=el('cut-status'),exportButton=el('cut-export'),cancel=el('cut-cancel'),result=el('cut-result'),resultPlayer=el('cut-result-player'),meter=el('cut-meter');
let sourceURL=null,resultURL=null,original=null,job=null,frame=0,loaded=false;
const report=s=>{status.textContent=s};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function clock(t){t=Math.max(0,t||0);return Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0')}
function values(){const w=Number(width.value),h=Number(height.value);if(!Number.isInteger(w)||!Number.isInteger(h)||w%2||h%2||w<64||h<64||w>1920||h>1920||w*h>MAX_AREA)throw Error('Use dimensões pares de 64 a 1920 px, com até 2.073.600 pixels no total.');return [w,h]}
function settings(){const [w,h]=values();return {w,h,mode:el('cut-fit').value,zoom:Number(el('cut-zoom').value),x:Number(el('cut-x').value),y:Number(el('cut-y').value)}}
function bounds(){return trimBounds(Number(start.value),Number(end.value),source.duration)}
function draw(video,target,s){
 if(video.readyState<2)return;
 const ctx=target.getContext('2d',{alpha:false}),g=geometry(video.videoWidth,video.videoHeight,target.width,target.height,s.mode,s.zoom,s.x,s.y);
 ctx.fillStyle='#000';ctx.fillRect(0,0,target.width,target.height);ctx.drawImage(video,g.x,g.y,g.w,g.h);
}
function render(){
 if(!loaded)return;
 try{const s=settings(),scale=Math.min(1,720/s.w,720/s.h);const w=Math.max(2,Math.round(s.w*scale)),h=Math.max(2,Math.round(s.h*scale));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}draw(source,canvas,s);el('cut-resolution').textContent=s.w+' × '+s.h;el('cut-zoom-value').textContent=s.zoom.toFixed(2)+'×'}catch{}
}
function timeUI(){
 if(!loaded)return;const [a,b]=bounds(),d=source.duration;
 if(document.activeElement!==start)start.value=String(a);if(document.activeElement!==end)end.value=String(b);sr.value=String(a);er.value=String(b);
 el('cut-duration').textContent=clock(b-a)+' / '+clock(d);
 el('cut-selection').style.left=(100*a/d)+'%';el('cut-selection').style.width=(100*(b-a)/d)+'%';
 seek.value=String(source.currentTime);el('cut-clock').textContent=clock(source.currentTime);el('cut-playhead').style.left=(100*source.currentTime/d)+'%';
}
function loop(){render();timeUI();if(!source.paused&&!source.ended){if(source.currentTime>=bounds()[1]){source.pause();source.currentTime=bounds()[1]}else frame=requestAnimationFrame(loop)}}
source.addEventListener('play',()=>{play.textContent='Ⅱ';play.setAttribute('aria-label','Pausar');cancelAnimationFrame(frame);loop()});
source.addEventListener('pause',()=>{cancelAnimationFrame(frame);play.textContent='▶';play.setAttribute('aria-label','Reproduzir trecho');render();timeUI()});
for(const event of ['seeked','loadeddata','timeupdate'])source.addEventListener(event,()=>{render();if(loaded)timeUI()});
play.addEventListener('click',async()=>{if(job||!loaded)return;if(!source.paused){source.pause();return}const [a,b]=bounds();if(source.currentTime<a||source.currentTime>=b-.02)source.currentTime=a;try{await source.play()}catch{report('Não foi possível reproduzir o vídeo.')}});
seek.addEventListener('input',()=>{source.pause();source.currentTime=Number(seek.value)});
function setTrim(which,v,move=true){if(!loaded||job||!Number.isFinite(v))return;source.pause();let [a,b]=bounds();const gap=Math.min(.1,source.duration);if(which==='start')a=clamp(v,0,b-gap);else b=clamp(v,a+gap,source.duration);start.value=String(a);end.value=String(b);if(move)source.currentTime=which==='start'?a:b;timeUI();}
for(const n of [start,end])n.addEventListener('focus',()=>source.pause());
for(const [n,which] of [[start,'start'],[end,'end'],[sr,'start'],[er,'end']])n.addEventListener(n.type==='range'?'input':'change',()=>setTrim(which,Number(n.value)));
el('cut-start-here').addEventListener('click',()=>setTrim('start',source.currentTime,false));el('cut-end-here').addEventListener('click',()=>setTrim('end',source.currentTime,false));
el('cut-reset-time').addEventListener('click',()=>{source.pause();start.value='0';end.value=String(source.duration);source.currentTime=0;timeUI()});
function setRatio(value){if(!original||value==='custom')return;const ratio=value==='original'?original.w/original.h:value.split(':').map(Number).reduce((a,b)=>a/b);const [w,h]=value==='original'?dimensions(original.w,original.h):dimensions(1920,1920,ratio);width.value=String(w);height.value=String(h);render()}
for(const n of panel.querySelectorAll('[name=cut-ratio]'))n.addEventListener('change',()=>setRatio(n.value));
for(const n of [width,height])n.addEventListener('change',()=>{panel.querySelector('[name=cut-ratio][value=custom]').checked=true;try{values();render()}catch(e){report(e.message)}});
for(const id of ['cut-fit','cut-zoom','cut-x','cut-y'])el(id).addEventListener('input',render);
el('cut-center').addEventListener('click',()=>{el('cut-x').value=el('cut-y').value='.5';el('cut-zoom').value='1';render()});
function clearResult(){result.hidden=true;resultPlayer.pause();resultPlayer.removeAttribute('src');resultPlayer.load();el('cut-download').removeAttribute('href');if(resultURL)URL.revokeObjectURL(resultURL);resultURL=null}
function clearSource(){loaded=false;source.pause();source.removeAttribute('src');source.load();if(sourceURL)URL.revokeObjectURL(sourceURL);sourceURL=null;original=null;workspace.hidden=true;clearResult()}
function choose(f){if(job)return;clearSource();if(!f)return;if(!f.size||f.size>100*1048576||(!f.type.startsWith('video/')&&!/\.(mp4|webm|mov|m4v)$/i.test(f.name))){report('Escolha um vídeo de até 100 MiB.');return}sourceURL=URL.createObjectURL(f);el('video-cut-name').textContent=f.name;el('video-cut-info').textContent=(f.size/1048576).toFixed(1)+' MiB';report('Lendo vídeo…');source.src=sourceURL;}
source.addEventListener('loadedmetadata',()=>{if(!sourceURL)return;const d=source.duration;if(!Number.isFinite(d)||d<=0||!source.videoWidth||!source.videoHeight){report('Não foi possível identificar duração e dimensões do vídeo.');return}original={w:source.videoWidth,h:source.videoHeight};loaded=true;workspace.hidden=false;for(const n of [start,end,sr,er,seek])n.max=String(d);start.value='0';end.value=String(d);panel.querySelector('[name=cut-ratio][value=original]').checked=true;const [w,h]=dimensions(original.w,original.h);width.value=String(w);height.value=String(h);el('cut-fit').value='crop';el('cut-x').value=el('cut-y').value='.5';el('cut-zoom').value='1';render();timeUI();el('video-cut-info').textContent=original.w+' × '+original.h+' · '+clock(d);report('Ajuste o trecho e o enquadramento.');});
source.addEventListener('error',()=>{if(sourceURL){loaded=false;workspace.hidden=true;report('O navegador não conseguiu abrir este vídeo. Tente MP4 ou WebM.')}});
file.addEventListener('change',()=>choose(file.files[0]));const drop=el('video-cut-drop');
drop.addEventListener('dragover',e=>{e.preventDefault();if(!job)drop.classList.add('is-dragging')});drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-dragging');if(!job){file.value='';choose(e.dataTransfer.files[0])}});
const options=[['video/mp4;codecs=avc1.42001f,mp4a.40.2','MP4 (H.264)'],['video/mp4','MP4'],['video/webm;codecs=vp9,opus','WebM (VP9)'],['video/webm;codecs=vp8,opus','WebM (VP8)'],['video/webm','WebM']];
const available=typeof MediaRecorder==='function'&&typeof canvas.captureStream==='function'&&!!(window.AudioContext||window.webkitAudioContext)?options.filter(([m])=>MediaRecorder.isTypeSupported(m)):[];
for(const [mime,label] of available){if([...format.options].some(o=>o.textContent===label))continue;format.add(new Option(label,mime))}
if(!available.length){format.add(new Option('Exportação indisponível neste navegador',''));exportButton.disabled=true}
function busy(on){for(const n of workspace.querySelectorAll('input,select,button'))if(n!==cancel)n.disabled=on;file.disabled=on;cancel.hidden=!on;el('cut-progress').hidden=!on;exportButton.disabled=on||!available.length;workspace.setAttribute('aria-busy',String(on))}
function waitEvent(target,event,signal,ms=15000){return new Promise((resolve,reject)=>{const cleanup=()=>{clearTimeout(timer);target.removeEventListener(event,ok);target.removeEventListener('error',fail);signal.removeEventListener('abort',abort)};const ok=()=>{cleanup();resolve()};const fail=()=>{cleanup();reject(Error('Não foi possível ler o vídeo.'))};const abort=()=>{cleanup();reject(Error('Exportação cancelada.'))};const timer=setTimeout(()=>{cleanup();reject(Error('O vídeo demorou demais para carregar.'))},ms);target.addEventListener(event,ok,{once:true});target.addEventListener('error',fail,{once:true});signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort()})}
cancel.addEventListener('click',()=>job?.abort());
document.addEventListener('visibilitychange',()=>{if(document.hidden)job?.abort()});
document.addEventListener('spoti:tool',()=>{if(window.SpotiNavigation?.current()!=='video-cut')job?.abort()});
exportButton.addEventListener('click',async()=>{
 if(job||!loaded||!available.length)return;
 let s,a,b;try{s=settings();[a,b]=bounds();if(b-a>300)throw Error('Selecione um trecho de até 5 minutos.');if(document.hidden)throw Error('Mantenha a aba visível.')}catch(e){report(e.message);return}
 const c=new AbortController();job=c;source.pause();clearResult();busy(true);meter.value=0;el('cut-percent').textContent='0%';report('Preparando exportação local…');
 let video,ac,dest,node,stream,rec,interval,watchdog;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;ac=new Audio();await ac.resume();if(c.signal.aborted)throw Error('Exportação cancelada.');
  video=document.createElement('video');video.playsInline=true;video.preload='auto';video.className='cut-offscreen';video.setAttribute('aria-hidden','true');panel.append(video);
  const ready=waitEvent(video,'loadeddata',c.signal);video.src=sourceURL;await ready;
  if(Math.abs(video.currentTime-a)>.001){const seeking=waitEvent(video,'seeked',c.signal);video.currentTime=a;await seeking}
  const target=document.createElement('canvas');target.width=s.w;target.height=s.h;draw(video,target,s);
  dest=ac.createMediaStreamDestination();node=ac.createMediaElementSource(video);node.connect(dest);
  stream=target.captureStream(30);for(const t of dest.stream.getAudioTracks())stream.addTrack(t);
  rec=new MediaRecorder(stream,{mimeType:format.value,videoBitsPerSecond:5_000_000,audioBitsPerSecond:128000});
  const parts=[];let bytes=0,failed=null;
  const completion=new Promise((resolve,reject)=>{
   const stop=()=>{if(rec.state!=='inactive')rec.stop()};
   const abort=()=>{failed=Error('Exportação cancelada.');video.pause();stop()};
   c.signal.addEventListener('abort',abort,{once:true});
   rec.ondataavailable=e=>{if(e.data.size){bytes+=e.data.size;if(bytes>220*1048576){failed=Error('O resultado excede o limite de memória.');video.pause();stop()}else parts.push(e.data)}};
   rec.onerror=()=>{failed=Error('Falha ao codificar vídeo.');video.pause();stop();reject(failed)};
   rec.onstop=()=>{c.signal.removeEventListener('abort',abort);if(failed||c.signal.aborted)reject(failed||Error('Exportação cancelada.'));else resolve(new Blob(parts,{type:rec.mimeType.split(';')[0]}))};
   video.addEventListener('ended',stop,{once:true});
   rec.start(500);
   video.play().catch(()=>{failed=Error('O navegador bloqueou a reprodução durante a exportação.');stop()});
   let lastTime=video.currentTime,lastAdvance=performance.now();
   interval=setInterval(()=>{
    if(c.signal.aborted)return;
    if(video.currentTime>lastTime+.001){lastTime=video.currentTime;lastAdvance=performance.now()}
    if(performance.now()-lastAdvance>10000){failed=Error('A reprodução foi interrompida durante a exportação.');video.pause();stop();return}
    draw(video,target,s);
    const p=clamp((video.currentTime-a)/(b-a)*100,0,100);meter.value=p;el('cut-percent').textContent=Math.floor(p)+'%';
    if(video.currentTime>=b||video.ended){video.pause();stop()}
   },16);
   watchdog=setTimeout(()=>{failed=Error('A exportação excedeu o tempo limite.');video.pause();stop()},(b-a+30)*1000);
  });
  report('Exportando em tempo real. Mantenha esta aba visível.');
  const blob=await completion;if(c.signal.aborted||!blob.size)throw Error('Exportação cancelada ou vazia.');
  resultURL=URL.createObjectURL(blob);resultPlayer.src=resultURL;const link=el('cut-download');link.href=resultURL;link.download='vimobr-corte.'+(blob.type==='video/mp4'?'mp4':'webm');el('cut-result-info').textContent=s.w+' × '+s.h+' · '+(blob.size/1048576).toFixed(1)+' MiB · '+(blob.type==='video/mp4'?'MP4':'WebM');result.hidden=false;report('Vídeo exportado. Confira a prévia e baixe o resultado.');
 }catch(e){report(e.message||'Não foi possível exportar.')}
 finally{clearInterval(interval);clearTimeout(watchdog);if(rec?.state==='recording')rec.stop();if(video){video.pause();video.removeAttribute('src');video.load();video.remove()}stream?.getTracks().forEach(t=>t.stop());node?.disconnect();if(ac&&ac.state!=='closed')await ac.close().catch(()=>{});job=null;busy(false)}
});
window.addEventListener('pagehide',e=>{if(!e.persisted){job?.abort();clearSource()}});
