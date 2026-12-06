import {makeWav,MAX_SAMPLE_BYTES} from './shazam-sample.js';
const el=id=>document.getElementById(id);
const form=el('shazam-form'),file=el('shazam-file'),consent=el('shazam-consent'),start=el('shazam-start'),submit=el('shazam-submit'),cancel=el('shazam-cancel'),result=el('shazam-result'),status=el('shazam-status');
let serial=0,controller=null,busy=false;
function report(s){status.textContent=s}
function sync(){submit.disabled=busy||!consent.checked||!file.files?.[0];cancel.hidden=!busy;file.disabled=busy;start.disabled=busy;consent.disabled=busy;form.setAttribute('aria-busy',String(busy));submit.textContent=busy?'Reconhecendo…':'Reconhecer música ↗'}
function abort(){if(!busy)return;serial++;controller?.abort();busy=false;sync();report('Reconhecimento cancelado. O fornecedor pode já ter recebido o trecho.')}
file.addEventListener('change',()=>{result.hidden=true;const f=file.files?.[0];el('shazam-file-name').textContent=f?f.name:'Selecionar áudio ou vídeo';report(f?'Selecione o início do trecho e autorize o envio.':'Escolha um arquivo para começar.');sync()});
consent.addEventListener('change',sync);cancel.addEventListener('click',abort);
document.addEventListener('spoti:tool',()=>{if(window.SpotiNavigation?.current()!=='shazam')abort()});
window.addEventListener('pagehide',abort);
function base64(bytes){let out='';for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(out)}
async function sample(f,offset){
 if(!f.size||f.size>25_000_000)throw Error('Selecione um arquivo de até 25 MB.');
 const Context=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Context)throw Error('Este navegador não suporta extração local de áudio.');
 let audio;try{audio=await new Context(1,1,16000).decodeAudioData(await f.arrayBuffer())}catch{throw Error('Não foi possível extrair o áudio deste formato. Experimente um MP3, WAV ou MP4 compatível.')}
 if(offset>=audio.duration)throw Error('O início escolhido está depois do final do áudio.');
 const n=Math.min(Math.floor((audio.duration-offset)*16000),320000);if(n<16000)throw Error('Escolha um trecho de pelo menos um segundo.');
 const samples=new Float32Array(n),pos=Math.floor(offset*audio.sampleRate),channels=audio.numberOfChannels;
 for(let c=0;c<channels;c++){const data=audio.getChannelData(c);for(let i=0;i<n;i++)samples[i]+=(data[pos+i]||0)/channels}
 return makeWav(samples);
}
function detail(label,value){if(!value)return;const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;el('shazam-details').append(dt,dd)}
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!file.files?.[0]||!consent.checked)return;
 const f=file.files[0],offset=Number(start.value);if(!Number.isFinite(offset)||offset<0||offset>600)return;
 const id=++serial;controller=new AbortController();const signal=controller.signal;busy=true;result.hidden=true;sync();report('Preparando trecho no dispositivo…');
 let timer;
 try{
  const bytes=await sample(f,offset);if(id!==serial||signal.aborted)return;if(bytes.length>MAX_SAMPLE_BYTES)throw Error('Trecho muito grande.');
  report('Identificando a música…');timer=setTimeout(()=>controller.abort(),110000);
  const r=await fetch('/api/shazam',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({audio:base64(bytes),consent:true}),signal,cache:'no-store'});
  const d=await r.json();if(id!==serial)return;
  if(!r.ok)throw Error(d.error||'Não foi possível reconhecer a música.');
  if(!d.track?.title){report('Nenhuma música identificada. Tente outro trecho.');return;}
  const t=d.track;el('shazam-title').textContent=t.title;el('shazam-artist').textContent=t.artist||'Artista não informado';el('shazam-details').replaceChildren();
  detail('Álbum',t.album);detail('Lançamento',t.release);detail('Gênero',t.genre);
  el('shazam-listen').href='https://open.spotify.com/search/'+encodeURIComponent([t.title,t.artist].filter(Boolean).join(' '));result.hidden=false;report('Música reconhecida.');
 }catch(err){if(id===serial)report(err.name==='AbortError'?'A pesquisa demorou demais. Tente outro trecho.':err.message||'Erro ao reconhecer música.')}
 finally{clearTimeout(timer);if(id===serial){busy=false;sync()}}
});sync();
