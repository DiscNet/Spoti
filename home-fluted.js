// Ambient effect only. No requestAnimationFrame loop, layout reads or runtime filters.
(() => {
 const hero=document.querySelector('.home-hero-shell'),button=hero?.querySelector('.home-fluted-toggle');
 if(!hero||!button)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const highContrast=matchMedia('(prefers-contrast: more), (forced-colors: active)');
 const ticker=document.querySelector('.home-ticker');
 let visible=true,tickerVisible=false,paused=false,started=false;
 function sync(){
  const enabled=document.documentElement.dataset.vimoTheme!=='light'&&!reduced.matches&&!highContrast.matches;
  button.hidden=!enabled;
  ticker?.toggleAttribute('data-playing',enabled&&tickerVisible&&!paused&&!document.hidden);
  const play=enabled&&visible&&!document.hidden&&!paused;
  if(play)started=true;
  hero.dataset.motion=!enabled||!started?'static':play?'running':'paused';
  button.dataset.paused=String(paused);
  const label=paused?'Retomar animação do fundo':'Pausar animação do fundo';
  button.setAttribute('aria-label',label);button.title=label;
 }
 button.addEventListener('click',()=>{paused=!paused;sync()});
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for (const entry of entries) {
   if(entry.target===hero)visible=entry.isIntersecting && entry.intersectionRatio>=.005;
   if(entry.target===ticker)tickerVisible=entry.isIntersecting && entry.intersectionRatio>=.005;
  }
  sync();
 },{threshold:.005}):null;
 function observe(){observer?.observe(hero);if(ticker)observer?.observe(ticker)}
 observe();
 document.addEventListener('visibilitychange',sync);
 document.addEventListener('vimo:theme',sync);
 reduced.addEventListener('change',sync);highContrast.addEventListener('change',sync);
 window.addEventListener('pagehide',()=>{observer?.disconnect();hero.dataset.motion='paused'});
 window.addEventListener('pageshow',()=>{observe();sync()});
 sync();
})();

// Refract the overhead lights through a fixed array of cylindrical lenses.
// A single short texture takes the place of two blended full-screen layers.
(() => {
 const field = document.querySelector('.home-fluted-lights');
 const glass = field?.querySelector('canvas')?.getContext('2d', {alpha:false});
 const wave = document.querySelector('.eclipse-contours')?.getContext('2d');
 if (!glass || !wave) return;
 const bell = n => Math.exp(-n*n);

 function paintGlass(width, w) {
  const h = 144;
  glass.canvas.width = w;
  glass.canvas.height = h;
  const frame = glass.createImageData(w,h);
  const pitch = Math.min(32, 11 + width/65);
  const count = Math.max(22, Math.round(width/pitch));
  const palette = new Uint32Array(256);
  const channels = new Uint8ClampedArray(palette.buffer);
  for (let i=0;i<256;i++) {
   const value = i/255;
   channels.set([191*value,171*value+54*value**2,255*value,255],4*i);
  }
  const pixels = new Uint32Array(frame.data.buffer);
  for (let x=0;x<w;x++) {
   const u = (x+.5)/w;
   const lens = count*u + .12*Math.sin(14*u);
   const rib = Math.floor(lens);
   const normal = 2*(lens-rib)-1;
   const bend = Math.tan(Math.asin(normal*.997)-Math.asin(normal/1.52));
   const ray = u+.062*bend;
   const edge = Math.abs(2*ray-1);
   const source = .14+.80*bell((edge-.68)/.29)+.28*bell((edge-.98)/.14);
   const focus = .12*Math.cos(9*u+.7)+.11*Math.sin(22*u);
   const shine = bell((bend-focus-.11)/.18);
   const crest = bell((bend-focus-.12)/.048);
   const seam = bell((normal-.82)/.085);
   const depth = Math.max(.06,.20+.58*edge+.086*bend+.04*Math.sin(rib*2.41));
   const reflection = .1+.26*shine+.28*crest+.26*seam+.10*(1-normal);
   for (let y=0;y<h;y++) {
    const travel = y/(depth*h);
    const transmission = Math.max(0,1-travel);
    const intensity = source*reflection*transmission*transmission;
    pixels[y*w+x] = palette[Math.min(255,Math.round(intensity*255))];
   }
  }
  glass.putImageData(frame,0,0);
  field.classList.add('is-lit');
 }

 // The first curve follows the SVG rim. Successive curves fan into a second
 // crest, so narrow and wide screens each retain their own wave silhouette.
 function paintContours(mobile,w) {
  const [width,height] = mobile ? [420,190] : [1200,340];
  const top = mobile
   ? [-25,150,34,149,74,49,145,48,206,47,235,115,290,115,347,115,390,63,445,70]
   : [-100,252,85,252,218,82,402,85,558,87,622,189,765,188,927,187,1073,65,1300,108];
  const bottom = mobile
   ? [-25,173,38,160,64,137,128,133,200,130,231,81,298,87,355,92,402,171,445,178]
   : [-100,294,91,261,263,240,420,235,605,229,697,120,834,118,992,115,1152,299,1300,302];
  wave.canvas.width = w;
  wave.canvas.height = Math.round(w*height/width);
  wave.scale(w/width,wave.canvas.height/height);
  const metal = wave.createLinearGradient(0,0,width,0);
  for (const [at,color] of [[0,'#637083'],[.23,'#dce5f2'],[.42,'#aa8adc'],[.57,'#8161c1'],[.71,'#e2d6fa'],[.92,'#8694a6'],[1,'#475465']]) {
   metal.addColorStop(at,color);
  }
  wave.strokeStyle = metal;
  wave.lineWidth = mobile ? .6 : .82;
  const steps = mobile ? 16 : 23;
  for (let i=1;i<=steps;i++) {
   const t = i/steps;
   const points = top.map((n,j)=>n+(bottom[j]-n)*t);
   wave.globalAlpha = .16+.45*bell(t/.22)+.34*bell((t-.96)/.09);
   wave.beginPath();
   wave.moveTo(points[0],points[1]);
   for (let j=2;j<points.length;j+=6) wave.bezierCurveTo(...points.slice(j,j+6));
   wave.stroke();
  }
 }
 let lastWidth = 0;
 function paint(width) {
  if (!width || lastWidth === width) return;
  lastWidth = width;
  const w = Math.min(2560,Math.round(width*Math.min(2,Math.max(1.5,devicePixelRatio||1))));
  paintGlass(width,w);
  paintContours(matchMedia('(max-width:760px)').matches,w);
 }
 if ('ResizeObserver' in window) {
  new ResizeObserver(([entry])=>paint(entry.contentRect.width)).observe(field);
 } else {
  const refresh = ()=>paint(field.clientWidth);
  refresh();
  window.addEventListener('resize',refresh);
  document.addEventListener('vimo:theme',refresh);
 }
})();
