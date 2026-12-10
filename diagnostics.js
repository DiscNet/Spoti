import {number,bytes,ms,percent,navigationStats,resourceStats,frameRate,validBuild} from './diagnostics-core.js?v=1';
const panel=document.getElementById('panel-diagnostics');
if(panel){
 const fields=new Map([...panel.querySelectorAll('[data-diag]')].map(x=>[x.dataset.diag,x]));
 const set=(k,v)=>{const node=fields.get(k),s=v??'Indisponível';if(node&&node.textContent!==String(s))node.textContent=s};
 const meter=(k,v)=>{const node=panel.querySelector('[data-meter="'+k+'"]');if(node)node.style.width=(v??0)+'%'};
 const state=document.getElementById('diag-state'),pause=document.getElementById('diag-pause'),refresh=document.getElementById('diag-refresh'),line=document.querySelector('#diag-fps-chart polyline');
 let active=false,paused=false,raf=0,timer=0,frames=0,start=0,history=[],generation=0,longTasks=0,errors=0,observer=null,controller=null,storagePending=false;
 const activeNow=()=>!panel.hidden&&!document.hidden&&!paused;
 function sample(){
  const p=performance,n=navigator,m=p.memory,c=n.connection;
  const heap=number(m?.usedJSHeapSize),limit=number(m?.jsHeapSizeLimit);
  set('heap',bytes(heap));set('heapLimit',limit===null?'Heap não exposto neste navegador':'Limite do heap: '+bytes(limit));meter('heap',percent(heap,limit));
  set('ram',number(n.deviceMemory)===null?'Indisponível':n.deviceMemory+' GiB (aprox.)');set('cores',number(n.hardwareConcurrency));set('viewport',innerWidth+' × '+innerHeight+' px');set('dpr',number(devicePixelRatio));set('wasm',typeof WebAssembly==='object'?'Suportado':'Indisponível');set('secure',isSecureContext?'HTTPS / seguro':'Não seguro');
  const sec=Math.floor(p.now()/1000);set('uptime',Math.floor(sec/60)+' min '+sec%60+' s');set('online',n.onLine?'Online (navegador)':'Offline');set('network',c?.effectiveType?.toUpperCase());set('downlink',number(c?.downlink)===null?null:c.downlink+' Mb/s');set('rtt',ms(number(c?.rtt)));
  const nav=navigationStats(p.getEntriesByType('navigation')[0]);set('protocol',nav.protocol);set('ttfb',ms(nav.ttfb));set('dom',ms(nav.dom));set('load',ms(nav.load));
  const r=resourceStats(p.getEntriesByType('resource'),location.origin);set('requests',r.count);set('transfer',bytes(r.transfer));set('decoded',bytes(r.decoded));set('cached',r.cached);set('opaque',r.opaque);set('nodes',document.getElementsByTagName('*').length);set('longTasks',observer?longTasks:'Indisponível');set('errors',errors);
  if(!storagePending){storagePending=true;const gen=generation;Promise.resolve().then(()=>n.storage?.estimate?.()).then(s=>{if(gen!==generation||!active)return;const used=number(s?.usage),quota=number(s?.quota);set('storage',bytes(used));set('quota',quota===null?'Cota não informada':'Cota estimada: '+bytes(quota));meter('storage',percent(used,quota))}).catch(()=>{if(gen===generation){set('storage','Indisponível');set('quota','Cota não informada');meter('storage',null)}}).finally(()=>{storagePending=false})}
 }
 function tick(t){if(!active)return;if(!start)start=t;frames++;if(t-start>=1000){const fps=frameRate(Math.max(0,frames-1),t-start);set('fps',fps===null?null:fps+' FPS');history.push(fps||0);history=history.slice(-30);const top=Math.max(60,...history);line.setAttribute('points',history.map((v,i)=>[i*240/29,44-v/top*42].join(',')).join(' '));start=t;frames=1}raf=requestAnimationFrame(tick)}
 const error=()=>{errors++};
 async function loadBuild(){
  controller?.abort();const ctl=new AbortController();controller=ctl;const gen=generation,begin=performance.now();const timeout=setTimeout(()=>ctl.abort(),8000);
  try{const r=await fetch('/site-diagnostics.json',{cache:'no-store',credentials:'omit',signal:ctl.signal});if(!r.ok)throw Error('HTTP '+r.status);const b=await r.json();if(!validBuild(b))throw Error('Manifesto inválido');if(gen!==generation||ctl.signal.aborted)return;
   set('ping',ms(performance.now()-begin));set('pingNote','Requisição HTTPS concluída');set('version',b.version||'Build local');set('buildDate',new Date(b.builtAt).toISOString().replace('T',' ').slice(0,19));set('files',b.files);set('buildBytes',bytes(b.bytes));for(const k of ['site','assets','games','vendor'])set(k+'Bytes',bytes(b.groups[k]));
  }catch{if(gen===generation){set('ping','Indisponível');set('pingNote','Manifesto não acessível')}}finally{clearTimeout(timeout)}
 }
 function stop(){if(!active)return;active=false;generation++;cancelAnimationFrame(raf);clearInterval(timer);controller?.abort();observer?.disconnect();observer=null;window.removeEventListener('error',error);window.removeEventListener('unhandledrejection',error);state.textContent=paused?'Pausado':'Em espera';state.dataset.live='false'}
 function startLive(){if(active)return;active=true;generation++;frames=0;start=0;history=[];line.setAttribute('points','');set('fps','Medindo…');state.textContent='Ao vivo';state.dataset.live='true';
  try{if(PerformanceObserver.supportedEntryTypes.includes('longtask')){observer=new PerformanceObserver(list=>{longTasks+=list.getEntries().length});observer.observe({entryTypes:['longtask']})}}catch{observer=null}
  window.addEventListener('error',error);window.addEventListener('unhandledrejection',error);sample();raf=requestAnimationFrame(tick);timer=setInterval(sample,2000);loadBuild()
 }
 function sync(){if(activeNow())startLive();else stop()}
 pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Retomar':'Pausar';pause.setAttribute('aria-pressed',String(paused));sync()});
 refresh.addEventListener('click',()=>{if(paused){paused=false;pause.textContent='Pausar';pause.setAttribute('aria-pressed','false');sync()}else if(active){sample();loadBuild()}});
 document.addEventListener('spoti:tool',sync);document.addEventListener('visibilitychange',sync);window.addEventListener('pagehide',stop);window.addEventListener('pageshow',sync);sync()
}
