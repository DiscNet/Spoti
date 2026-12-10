import {number,bytes,ms,percent,navigationStats,resourceStats,frameRate,validBuild,segments,barRatios,resourceGroups,seriesPoints} from './diagnostics-core.js?v=2';
const panel=document.getElementById('panel-diagnostics');
if(panel){
 const menu=document.getElementById('vimo-side-menu'),toggle=document.getElementById('vimo-side-toggle');
 toggle.addEventListener('click',()=>{if(!menu.open){menu.showModal();toggle.setAttribute('aria-expanded','true')}});
 document.getElementById('vimo-side-close').addEventListener('click',()=>menu.close());
 menu.addEventListener('close',()=>toggle.setAttribute('aria-expanded','false'));
 document.getElementById('vimo-open-diagnostics').addEventListener('click',()=>{menu.close();if(!panel.open)panel.showModal();sync()});
 document.getElementById('diag-close').addEventListener('click',()=>panel.close());
 panel.addEventListener('close',()=>{sync();toggle.focus()});
 for(const d of [menu,panel])d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()});
 for(const button of menu.querySelectorAll('[data-side-tool]'))button.addEventListener('click',()=>{menu.close();window.SpotiNavigation?.open(button.dataset.sideTool)});
 const fields=new Map([...panel.querySelectorAll('[data-diag]')].map(x=>[x.dataset.diag,x]));
 const set=(k,v)=>{const node=fields.get(k),s=v??'Indisponível';if(node&&node.textContent!==String(s))node.textContent=s};
 const meter=(k,v)=>{const node=panel.querySelector('[data-meter="'+k+'"]');if(node)node.style.width=(v??0)+'%'};
 const state=document.getElementById('diag-state'),pause=document.getElementById('diag-pause'),refresh=document.getElementById('diag-refresh'),line=document.querySelector('#diag-fps-chart polyline');
 let active=false,paused=false,raf=0,timer=0,frames=0,start=0,history=[],heapHistory=[],generation=0,longTasks=0,errors=0,observer=null,controller=null,storagePending=false;
 const activeNow=()=>panel.open&&!document.hidden&&!paused;
 const palette=['#b69ae9','#78bfb2','#e0b880','#7799d5','#c58eaf','#82758f'];
 function ring(id,values,label,colors=palette){const node=document.getElementById(id),parts=segments(values);if(!parts){node.style.background='';node.setAttribute('aria-label',label+': indisponível');return}let at=0;const stops=parts.map((v,i)=>{const start=at;at+=v;return colors[i%colors.length]+' '+start+'% '+at+'%'});node.style.background='conic-gradient('+stops.join(',')+')';node.setAttribute('aria-label',label+': '+parts.map(v=>v.toFixed(1)+'%').join(' / '))}
 function ratioRing(id,key,used,total,label){const pct=percent(used,total);set(key,pct===null?'—':pct.toFixed(1).replace('.',',')+'%');ring(id,pct===null?[null]:[pct,100-pct],label,['#b69ae9','#3a3048'])}
 function bars(id,rows,format){const node=document.getElementById(id),ratios=barRatios(rows.map(r=>r[1]));node.replaceChildren();rows.forEach(([label,value],i)=>{const row=document.createElement('div'),head=document.createElement('div'),name=document.createElement('span'),num=document.createElement('strong'),track=document.createElement('div'),fill=document.createElement('i');row.className='diag-bar-row';name.textContent=label;num.textContent=value===null?'Indisponível':format(value);head.append(name,num);track.className='diag-bar-track';fill.style.width=(ratios[i]??0)+'%';fill.style.background=palette[i%palette.length];track.append(fill);row.append(head,track);node.append(row)})}
 function buildChart(b){const names=['Site principal','Assets','Jogos e emuladores','Bibliotecas'],vals=['site','assets','games','vendor'].map(k=>b.groups[k]),parts=segments(vals),legend=document.getElementById('diag-build-legend');ring('diag-build-ring',vals,'Distribuição dos arquivos publicados');set('buildRingTotal',bytes(b.bytes));legend.replaceChildren();names.forEach((name,i)=>{const row=document.createElement('div'),dot=document.createElement('i'),label=document.createElement('span'),value=document.createElement('strong');dot.style.background=palette[i];label.textContent=name;value.textContent=bytes(vals[i])+(parts?' · '+parts[i].toFixed(1).replace('.',',')+'%':'');row.append(dot,label,value);legend.append(row)})}
 function heapChart(heap){set('heapHistoryValue',bytes(heap));if(heap===null){heapHistory=[];document.getElementById('diag-heap-note').textContent='Heap não exposto neste navegador.'}else{heapHistory.push(heap);heapHistory=heapHistory.slice(-30);document.getElementById('diag-heap-note').textContent='Amostras a cada 2 segundos · escala relativa ao pico observado.'}const points=seriesPoints(heapHistory,600,112);document.getElementById('diag-heap-line').setAttribute('points',points.map(p=>p.join(',')).join(' '));document.getElementById('diag-heap-area').setAttribute('d',points.length>1?'M'+points[0][0]+',112 L'+points.map(p=>p.join(',')).join(' L')+' L'+points.at(-1)[0]+',112 Z':'')}
 function sample(){
  const p=performance,n=navigator,m=p.memory,c=n.connection;
  const heap=number(m?.usedJSHeapSize),limit=number(m?.jsHeapSizeLimit);
  set('heap',bytes(heap));set('heapLimit',limit===null?'Heap não exposto neste navegador':'Limite do heap: '+bytes(limit));meter('heap',percent(heap,limit));ratioRing('diag-heap-ring','heapPct',heap,limit,'Heap JavaScript');heapChart(heap);
  set('ram',number(n.deviceMemory)===null?'Indisponível':n.deviceMemory+' GiB (aprox.)');set('cores',number(n.hardwareConcurrency));set('viewport',innerWidth+' × '+innerHeight+' px');set('dpr',number(devicePixelRatio));set('wasm',typeof WebAssembly==='object'?'Suportado':'Indisponível');set('secure',isSecureContext?'HTTPS / seguro':'Não seguro');
  const sec=Math.floor(p.now()/1000);set('uptime',Math.floor(sec/60)+' min '+sec%60+' s');set('online',n.onLine?'Online (navegador)':'Offline');set('network',c?.effectiveType?.toUpperCase());set('downlink',number(c?.downlink)===null?null:c.downlink+' Mb/s');set('rtt',ms(number(c?.rtt)));
  const nav=navigationStats(p.getEntriesByType('navigation')[0]);set('protocol',nav.protocol);set('ttfb',ms(nav.ttfb));set('dom',ms(nav.dom));set('load',ms(nav.load));bars('diag-load-bars',[['Primeiro byte',nav.ttfb],['DOM pronto',nav.dom],['Carga completa',nav.load]],ms);
  const r=resourceStats(p.getEntriesByType('resource'),location.origin);set('requests',r.count);set('transfer',bytes(r.transfer));set('decoded',bytes(r.decoded));set('cached',r.cached);set('opaque',r.opaque);set('nodes',document.getElementsByTagName('*').length);set('longTasks',observer?longTasks:'Indisponível');set('errors',errors);const groups=resourceGroups(p.getEntriesByType('resource'),location.origin);bars('diag-resource-bars',Object.entries(groups||{Scripts:null,Estilos:null,Imagens:null,Mídia:null,API:null,Outros:null}),bytes);
  if(!storagePending){storagePending=true;const gen=generation;Promise.resolve().then(()=>n.storage?.estimate?.()).then(s=>{if(gen!==generation||!active)return;const used=number(s?.usage),quota=number(s?.quota);set('storage',bytes(used));set('quota',quota===null?'Cota não informada':'Cota estimada: '+bytes(quota));meter('storage',percent(used,quota));ratioRing('diag-storage-ring','storagePct',used,quota,'Armazenamento local')}).catch(()=>{if(gen===generation){set('storage','Indisponível');set('quota','Cota não informada');meter('storage',null);ratioRing('diag-storage-ring','storagePct',null,null,'Armazenamento local')}}).finally(()=>{storagePending=false})}
 }
 function tick(t){if(!active)return;if(!start)start=t;frames++;if(t-start>=1000){const fps=frameRate(Math.max(0,frames-1),t-start);set('fps',fps===null?null:fps+' FPS');history.push(fps||0);history=history.slice(-30);const top=Math.max(60,...history);line.setAttribute('points',history.map((v,i)=>[i*240/29,44-v/top*42].join(',')).join(' '));start=t;frames=1}raf=requestAnimationFrame(tick)}
 const error=()=>{errors++};
 async function loadBuild(){
  controller?.abort();const ctl=new AbortController();controller=ctl;const gen=generation,begin=performance.now();const timeout=setTimeout(()=>ctl.abort(),8000);
  try{const r=await fetch('/site-diagnostics.json',{cache:'no-store',credentials:'omit',signal:ctl.signal});if(!r.ok)throw Error('HTTP '+r.status);const b=await r.json();if(!validBuild(b))throw Error('Manifesto inválido');if(gen!==generation||ctl.signal.aborted)return;
   set('ping',ms(performance.now()-begin));set('pingNote','Requisição HTTPS concluída');set('version',b.version||'Build local');set('buildDate',new Date(b.builtAt).toISOString().replace('T',' ').slice(0,19));set('files',b.files);set('buildBytes',bytes(b.bytes));for(const k of ['site','assets','games','vendor'])set(k+'Bytes',bytes(b.groups[k]));buildChart(b);
  }catch{if(gen===generation){set('ping','Indisponível');set('pingNote','Manifesto não acessível')}}finally{clearTimeout(timeout)}
 }
 function stop(){if(!active)return;active=false;generation++;cancelAnimationFrame(raf);clearInterval(timer);controller?.abort();observer?.disconnect();observer=null;window.removeEventListener('error',error);window.removeEventListener('unhandledrejection',error);state.textContent=paused?'Pausado':'Em espera';state.dataset.live='false'}
 function startLive(){if(active)return;active=true;generation++;frames=0;start=0;history=[];heapHistory=[];line.setAttribute('points','');set('fps','Medindo…');state.textContent='Ao vivo';state.dataset.live='true';
  try{if(PerformanceObserver.supportedEntryTypes.includes('longtask')){observer=new PerformanceObserver(list=>{longTasks+=list.getEntries().length});observer.observe({entryTypes:['longtask']})}}catch{observer=null}
  window.addEventListener('error',error);window.addEventListener('unhandledrejection',error);sample();raf=requestAnimationFrame(tick);timer=setInterval(sample,2000);loadBuild()
 }
 function sync(){if(activeNow())startLive();else stop()}
 pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Retomar':'Pausar';pause.setAttribute('aria-pressed',String(paused));sync()});
 refresh.addEventListener('click',()=>{if(paused){paused=false;pause.textContent='Pausar';pause.setAttribute('aria-pressed','false');sync()}else if(active){sample();loadBuild()}});
 document.addEventListener('spoti:tool',sync);document.addEventListener('visibilitychange',sync);window.addEventListener('pagehide',stop);window.addEventListener('pageshow',sync);sync()
}
