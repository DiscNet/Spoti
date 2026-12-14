import {number,bytes,ms,percent,navigationStats,resourceStats,frameRate,validBuild,segments,barRatios,resourceGroups,seriesPoints,isDiagnosticsRoute,ringArcs,sampleIndex} from './diagnostics-core.js?v=3';
import {mountDiagnosticMotion} from './diagnostics-motion.js?v=2';
const panel=document.getElementById('panel-diagnostics');
if(panel){
 const menu=document.getElementById('vimo-side-menu'),toggle=document.getElementById('vimo-side-toggle'),site=document.getElementById('site-content'),back=document.getElementById('diag-back'),motionButton=document.getElementById('diag-motion');
 const baseTitle=document.title,reduce=matchMedia('(prefers-reduced-motion: reduce)');let motionPaused=false,entryTween=null;
 const canMotion=()=>!reduce.matches&&!motionPaused&&document.documentElement.dataset.motion!=='paused'&&!document.hidden;
 const motion=mountDiagnosticMotion(panel,canMotion);
 const normalClick=e=>e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey;
 function cancelEntrance(){entryTween?.kill();entryTween=null;for(const node of panel.querySelectorAll('.diag-heading,.diag-summary,.diag-chart-grid,.diag-grid')){node.style.removeProperty('opacity');node.style.removeProperty('transform')}}
 function showRoute(focus=false){
  const show=isDiagnosticsRoute(location.pathname),changed=panel.hidden===show;
  if(show){if(menu.open)menu.close();const ai=document.getElementById('ai-panel');try{if(ai?.matches(':popover-open'))ai.hidePopover()}catch{}}
  site.hidden=show;panel.hidden=!show;document.body.classList.toggle('diagnostics-route',show);document.title=show?'Diagnóstico técnico — VimoBr':baseTitle;
  if(changed){cancelEntrance();window.scrollTo(0,0);if(show){if(focus)document.getElementById('diag-title').focus({preventScroll:true});if(canMotion()&&window.gsap){entryTween=window.gsap.fromTo(panel.querySelectorAll('.diag-heading,.diag-summary,.diag-chart-grid,.diag-grid'),{x:-10,y:14,scale:.98,opacity:.25},{x:0,y:0,scale:1,opacity:1,duration:.68,stagger:.065,ease:'back.out(1.04)',overwrite:'auto',clearProps:'transform,opacity'})}}else if(focus)toggle.focus({preventScroll:true})}
  motion.sync();sync();
 }
 function openDiagnostics(e){if(!normalClick(e))return;e.preventDefault();menu.close();if(!isDiagnosticsRoute(location.pathname))window.history.pushState({vimoDiagnosticsFrom:true},'','/diagnostico');showRoute(true)}
 function closeDiagnostics(e){if(!normalClick(e))return;e.preventDefault();if(window.history.state?.vimoDiagnosticsFrom){window.history.back()}else{window.history.replaceState(null,'','/ferramentas');showRoute(true)}}
 function syncSideSelection(){const active=window.SpotiNavigation?.current();for(const b of menu.querySelectorAll('[data-side-tool]')){const selected=b.dataset.sideTool===active;if(selected)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')}}
 toggle.addEventListener('click',()=>{if(!menu.open){syncSideSelection();menu.showModal();toggle.setAttribute('aria-expanded','true')}});
 document.getElementById('vimo-side-close').addEventListener('click',()=>menu.close());
 menu.addEventListener('close',()=>toggle.setAttribute('aria-expanded','false'));
 document.getElementById('vimo-open-diagnostics').addEventListener('click',openDiagnostics);
 back.addEventListener('click',closeDiagnostics);
 window.addEventListener('popstate',()=>showRoute(true));
 menu.addEventListener('click',e=>{if(e.target!==menu)return;const r=menu.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)menu.close()});
 for(const button of menu.querySelectorAll('[data-side-tool]'))button.addEventListener('click',()=>{menu.close();window.SpotiNavigation?.open(button.dataset.sideTool)});
 function motionState(){const enabled=canMotion();panel.dataset.motion=enabled?'on':'off';motionButton.textContent=enabled?'Animações: ativas':'Animações: reduzidas';motionButton.setAttribute('aria-pressed',String(!enabled));if(!enabled)cancelEntrance();motion.sync()}
 motionButton.addEventListener('click',()=>{motionPaused=!motionPaused;motionState()});reduce.addEventListener('change',motionState);document.addEventListener('spoti:motion',motionState);
 const fields=new Map([...panel.querySelectorAll('[data-diag]')].map(x=>[x.dataset.diag,x]));
 const set=(k,v)=>{const node=fields.get(k),s=v??'Indisponível';if(node&&node.textContent!==String(s))node.textContent=s};
 const meter=(k,v)=>{const node=panel.querySelector('[data-meter="'+k+'"]');if(!node)return;const ratio=(v??0)/100;node.style.transform='scaleX('+ratio+')';node.parentElement.dataset.filled=String(v!==null&&ratio>0);node.parentElement.style.setProperty('--meter-ratio',String(ratio));};
 const state=document.getElementById('diag-state'),pause=document.getElementById('diag-pause'),refresh=document.getElementById('diag-refresh'),line=document.querySelector('#diag-fps-chart polyline');
 let active=false,paused=false,raf=0,timer=0,frames=0,start=0,history=[],heapHistory=[],generation=0,longTasks=0,errors=0,observer=null,controller=null,storagePending=false;
 const activeNow=()=>!panel.hidden&&isDiagnosticsRoute(location.pathname)&&!document.hidden&&!paused;
 const primaryTone='var(--diag-chart-violet)',trackTone='var(--diag-chart-track)',emptyTone='var(--diag-chart-track)';
 const palette=[primaryTone,'var(--diag-chart-lime)','var(--diag-chart-lavender)','var(--diag-chart-deep)','var(--diag-chart-neutral)','var(--diag-chart-olive)'];
 const loadPalette=['var(--diag-chart-lavender)',primaryTone,'var(--diag-chart-lime)'];
 const SVG='http://www.w3.org/2000/svg',ringNodes=new Map();
 function ring(id,values,label,colors=palette){
  const node=document.getElementById(id),arcs=ringArcs(values),parts=segments(values);let record=ringNodes.get(id);
  if(!record){const svg=document.createElementNS(SVG,'svg');svg.setAttribute('viewBox','0 0 120 120');svg.setAttribute('aria-hidden','true');svg.classList.add('diag-ring-svg');const track=document.createElementNS(SVG,'circle');for(const [k,v] of Object.entries({cx:60,cy:60,r:46,fill:'none',stroke:'#352c40','stroke-width':24}))track.setAttribute(k,v);track.style.stroke=trackTone;svg.append(track);node.prepend(svg);record={svg,circles:[]};ringNodes.set(id,record)}
  if(!arcs){for(const circle of record.circles)circle.setAttribute('stroke-dasharray','0 100');node.setAttribute('aria-label',label+': indisponível');return}
  arcs.forEach((arc,i)=>{let circle=record.circles[i];if(!circle){circle=document.createElementNS(SVG,'circle');for(const [k,v] of Object.entries({cx:60,cy:60,r:46,fill:'none','stroke-width':24,pathLength:100,transform:'rotate(-90 60 60)','stroke-dasharray':'0 100'}))circle.setAttribute(k,v);circle.classList.add('diag-arc');record.svg.append(circle);record.circles[i]=circle}circle.style.stroke=colors[i%colors.length];circle.setAttribute('stroke-dashoffset',String(arc.offset));circle.setAttribute('stroke-dasharray',Math.max(0,arc.length-.2)+' '+(100-Math.max(0,arc.length-.2)));});
  for(let i=arcs.length;i<record.circles.length;i++)record.circles[i].setAttribute('stroke-dasharray','0 100');
  node.setAttribute('aria-label',label+': '+parts.map(v=>v.toFixed(1)+'%').join(' / '));
 }
 function ratioRing(id,key,used,total,label){const pct=percent(used,total);set(key,pct===null?'—':pct.toFixed(1).replace('.',',')+'%');ring(id,pct===null?[null]:[pct,100-pct],label,[id==='diag-storage-ring'?'var(--diag-chart-lime)':primaryTone,emptyTone])}
 function bars(id,rows,format){
  const node=document.getElementById(id),ratios=barRatios(rows.map(r=>r[1])),vertical=node.classList.contains('diag-columns');
  if(node.children.length!==rows.length){node.replaceChildren();rows.forEach(([label],i)=>{
   const row=document.createElement('div'),head=document.createElement('div'),name=document.createElement('span'),num=document.createElement('strong'),track=document.createElement('div'),fill=document.createElement('i');
   row.className='diag-bar-row';name.textContent=label;head.append(name,num);track.className='diag-bar-track';const color=(vertical?loadPalette:palette)[i];fill.style.background=color;row.style.setProperty('--bar-accent',color);track.append(fill);row.append(head,track);node.append(row);
  })}
  rows.forEach(([label,value],i)=>{
   const row=node.children[i],num=row.querySelector('strong'),fill=row.querySelector('i'),text=value===null?'Indisponível':format(value),ratio=ratios[i];
   if(num.textContent!==text)num.textContent=text;
   row.dataset.missing=String(value===null);row.dataset.zero=String(value===0);row.title=label+': '+text;
   fill.style.transform=(vertical?'scaleY(':'scaleX(')+((ratio??0)/100)+')';
  });
 }
 let selectedSlice=-1;
 function selectSlice(index,vals,names,parts){selectedSlice=index;motion.feedback(panel.querySelector('#diag-build-ring'));const rec=ringNodes.get('diag-build-ring');rec?.circles.forEach((c,i)=>{c.style.opacity=index===-1||index===i?'1':'.22'});const ring=document.getElementById('diag-build-ring');ring.querySelector('[data-diag="buildRingTotal"]').textContent=bytes(index===-1?vals.reduce((a,b)=>a+b,0):vals[index]);ring.querySelector('div small').textContent=index===-1?'Total':names[index];for(const [i,b] of [...document.querySelectorAll('#diag-build-legend button')].entries())b.setAttribute('aria-pressed',String(i===index))}
 function buildChart(b){
  const names=['Site principal','Assets','Jogos e emuladores','Bibliotecas'],vals=['site','assets','games','vendor'].map(k=>b.groups[k]),parts=segments(vals),legend=document.getElementById('diag-build-legend');
  ring('diag-build-ring',vals,'Distribuição dos arquivos publicados');legend.replaceChildren();names.forEach((name,i)=>{const row=document.createElement('button'),dot=document.createElement('i'),label=document.createElement('span'),value=document.createElement('strong');row.type='button';dot.style.background=palette[i];label.textContent=name;value.textContent=bytes(vals[i])+(parts?' · '+parts[i].toFixed(1).replace('.',',')+'%':'');row.append(dot,label,value);row.addEventListener('click',()=>selectSlice(selectedSlice===i?-1:i,vals,names,parts));legend.append(row)});
  selectSlice(-1,vals,names,parts);
 }
 const scrub=document.getElementById('diag-heap-scrub'),detail=document.getElementById('diag-heap-detail'),live=document.getElementById('diag-heap-live');let inspectLive=true;
 function showSample(){
  const i=sampleIndex(inspectLive?heapHistory.length-1:scrub.value,heapHistory.length),points=seriesPoints(heapHistory,600,112),marker=document.getElementById('diag-heap-marker');
  scrub.disabled=i<0;scrub.max=String(Math.max(0,heapHistory.length-1));scrub.value=String(Math.max(0,i));detail.textContent=i<0?'Sem amostras':bytes(heapHistory[i])+' · '+(heapHistory.length-1-i)*2+' s atrás';live.setAttribute('aria-pressed',String(inspectLive));if(marker){marker.setAttribute('visibility',i<0?'hidden':'visible');if(i>=0){marker.setAttribute('x1',points[i][0]);marker.setAttribute('x2',points[i][0])}}
 }
 scrub.addEventListener('input',()=>{inspectLive=false;showSample()});live.addEventListener('click',()=>{inspectLive=true;showSample()});
 function heapChart(heap){set('heapHistoryValue',bytes(heap));if(heap===null){heapHistory=[];document.getElementById('diag-heap-note').textContent='Heap não exposto neste navegador.'}else{heapHistory.push(heap);heapHistory=heapHistory.slice(-30);document.getElementById('diag-heap-note').textContent='Amostras a cada 2 segundos · escala relativa ao pico observado.'}const points=seriesPoints(heapHistory,600,112);document.getElementById('diag-heap-line').setAttribute('points',points.map(p=>p.join(',')).join(' '));document.getElementById('diag-heap-area').setAttribute('d',points.length>1?'M'+points[0][0]+',112 L'+points.map(p=>p.join(',')).join(' L')+' L'+points.at(-1)[0]+',112 Z':'');showSample()}
 function sample(){
  const p=performance,n=navigator,m=p.memory,c=n.connection;
  const heap=number(m?.usedJSHeapSize),limit=number(m?.jsHeapSizeLimit);
  set('heap',bytes(heap));set('heapLimit',limit===null?'Heap não exposto neste navegador':'Limite do heap: '+bytes(limit));meter('heap',percent(heap,limit));ratioRing('diag-heap-ring','heapPct',heap,limit,'Heap JavaScript');heapChart(heap);
  set('ram',number(n.deviceMemory)===null?'Indisponível':n.deviceMemory+' GiB (aprox.)');set('cores',number(n.hardwareConcurrency));set('viewport',innerWidth+' × '+innerHeight+' px');set('dpr',number(devicePixelRatio));set('wasm',typeof WebAssembly==='object'?'Suportado':'Indisponível');set('secure',isSecureContext?'Conexão HTTPS segura':'Não seguro');
  const sec=Math.floor(p.now()/1000);set('uptime',Math.floor(sec/60)+' min '+sec%60+' s');set('online',n.onLine?'Online (navegador)':'Offline');set('network',c?.effectiveType?.toUpperCase());set('downlink',number(c?.downlink)===null?null:c.downlink+' Mb/s');set('rtt',ms(number(c?.rtt)));document.getElementById('diag-rtt-inline').textContent=ms(number(c?.rtt));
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
 function stop(){panel.dataset.measuring='off';if(!active)return;active=false;generation++;cancelAnimationFrame(raf);clearInterval(timer);controller?.abort();observer?.disconnect();observer=null;window.removeEventListener('error',error);window.removeEventListener('unhandledrejection',error);state.textContent=paused?'Pausado':'Em espera';state.dataset.live='false'}
 function startLive(){if(active)return;panel.dataset.measuring='on';active=true;generation++;frames=0;start=0;history=[];heapHistory=[];line.setAttribute('points','');set('fps','Medindo…');state.textContent='Ao vivo';state.dataset.live='true';
  try{if(PerformanceObserver.supportedEntryTypes.includes('longtask')){observer=new PerformanceObserver(list=>{longTasks+=list.getEntries().length});observer.observe({entryTypes:['longtask']})}}catch{observer=null}
  window.addEventListener('error',error);window.addEventListener('unhandledrejection',error);sample();raf=requestAnimationFrame(tick);timer=setInterval(sample,2000);loadBuild()
 }
 function sync(){if(activeNow())startLive();else stop()}
 pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Retomar':'Pausar';pause.setAttribute('aria-pressed',String(paused));sync()});
 refresh.addEventListener('click',()=>{if(paused){paused=false;pause.textContent='Pausar';pause.setAttribute('aria-pressed','false');sync()}else if(active){sample();loadBuild()}});
 document.addEventListener('spoti:tool',sync);document.addEventListener('visibilitychange',sync);window.addEventListener('pagehide',()=>{stop();motion.suspend()});window.addEventListener('pageshow',()=>{motionState();showRoute()});document.addEventListener('visibilitychange',motionState);motionState();showRoute()
}
