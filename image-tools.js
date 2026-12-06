import {renderPixelGradient} from './pixel-gradient.js';
import {renderDataMosaic} from './data-mosaic.js';
import {renderGlyphMatrix} from './glyph-matrix.js';
import {luminance,rgb,coverage,quantize,escapeHtml,fit,paletteInk,bayerMatrix,orderedPixel,ledGrid,ledLevel,ledStops} from './image-engine.js';
const el=id=>document.getElementById(id),form=el('lab-form'),canvas=el('lab-canvas'),original=el('lab-original'),status=el('lab-status'),fileInput=el('lab-file');
const modes=[...form.querySelectorAll('[name="lab-mode"]')],effectButtons=[...form.querySelectorAll('[data-lab-effect]')],numberInputs=[...form.querySelectorAll('[data-lab-number]')],exportIds=['lab-png','lab-svg','lab-txt','lab-html','lab-copy'];
const charsets={advanced:" .'\u0060,:;!iIl1|/\\()[]{}?_-+~<>rcvunxzjftLCJQ0OZmwqpdbkhao*#MW&8%B@$",simple:' .:-=+*#%@',blocks:' ░▒▓█',binary:' 01'};
const presets={pixelgradient:{'print-method':'pixelgradient'},pgPastel:{'print-method':'pixelgradient','pg-paper':'#e4ddd1','pg-green':'#94adca','pg-cyan':'#7d9ba7','pg-warm':'#f7c9a7','pg-coral':'#d9a5ba','pg-dark':'#5d5889','pg-grain':.07},pgImage:{'print-method':'pixelgradient','pg-source':'image'},datamosaic:{'print-method':'datamosaic'},dataSource:{'print-method':'datamosaic','data-palette':'source'},dataClean:{'print-method':'datamosaic','data-grain':0,'data-scan':0,'data-fringe':0,'data-bloom':.45,'data-soft':0},glyph:{'print-method':'glyph','matrix-columns':42,'matrix-size':.72,'matrix-bloom':1.05,'matrix-soft':.3,'matrix-shadow':.045,'matrix-gain':1.1,'matrix-cutoff':.06,'matrix-fringe':.15,'matrix-palette':'spectral',contrast:1,brightness:0,gamma:1},glyphSource:{'print-method':'glyph','matrix-palette':'source'},glyphMono:{'print-method':'glyph','matrix-palette':'mono'},led:{'print-method':'led','led-columns':120,'led-radius':.24,'led-glow':.65,'led-off':.035,'led-gain':1.2,'led-cutoff':.09,contrast:1.28,brightness:-.025,gamma:1},cyber:{'print-method':'bayer',pixel:4,matrix:4,strength:1,blackpoint:.12,midpoint:.48,whitepoint:.88,contrast:1.45,brightness:-.025,gamma:1,'cool-accent':true},newspaper:{cell:8,contrast:1.15},poster:{cell:14,density:1.25,contrast:1.6},purple:{cell:7,ink:'#d5b6ff',bg:'#15121b',contrast:1.2},color:{cell:9,density:1.2,color:true,bg:'#ffffff'},terminal:{columns:110,charset:'simple',ink:'#8ff0b0',bg:'#101812'},detail:{columns:180,charset:'advanced',ink:'#e9d8ff',bg:'#15121b',dither:true},block:{columns:95,charset:'blocks'},rainbow:{columns:130,charset:'advanced',ink:'#ffffff',bg:'#15121b',color:true}};
const palettes={"violet-orange":{"id":"violet-orange","label":"Roxo + laranja","group":"Contraste","ink":"#391765","bg":"#FF9B36"},"teal-orange":{"id":"teal-orange","label":"Teal & Orange","group":"Contraste","ink":"#07565B","bg":"#FFB36B"},"blue-orange":{"id":"blue-orange","label":"Azul + laranja","group":"Contraste","ink":"#153A91","bg":"#FFAC45"},"purple-yellow":{"id":"purple-yellow","label":"Roxo + amarelo","group":"Contraste","ink":"#54228A","bg":"#FFE16B"},"red-green":{"id":"red-green","label":"Vermelho + verde","group":"Contraste","ink":"#841D37","bg":"#B4E2A1"},"cyan-magenta":{"id":"cyan-magenta","label":"Ciano + magenta","group":"Contraste","ink":"#7C146D","bg":"#74F0EC"},"navy-pink":{"id":"navy-pink","label":"Azul-marinho + rosa","group":"Editorial","ink":"#192D54","bg":"#F7B9D2"},"black-cream":{"id":"black-cream","label":"Preto + creme","group":"Editorial","ink":"#191919","bg":"#F6E9D0"},"burgundy-cream":{"id":"burgundy-cream","label":"Bordô + creme","group":"Editorial","ink":"#641B35","bg":"#F8E6C5"},"forest-sage":{"id":"forest-sage","label":"Verde-floresta + sálvia","group":"Análogas / monocromáticas","ink":"#163E33","bg":"#C7D9AD"},"blue-mono":{"id":"blue-mono","label":"Azul monocromático","group":"Análogas / monocromáticas","ink":"#122C62","bg":"#C4DDF9"},"warm":{"id":"warm","label":"Terracota + pêssego","group":"Análogas / monocromáticas","ink":"#94382A","bg":"#FFD5AD"},"sunset":{"id":"sunset","label":"Sunset · tritom","group":"Tritons","ink":"#431A75","mid":"#E94B83","bg":"#FFCF72"},"vaporwave":{"id":"vaporwave","label":"Vaporwave · tritom","group":"Tritons","ink":"#352065","mid":"#DE55B5","bg":"#A1F5F0"},"retro":{"id":"retro","label":"Retro · tritom","group":"Tritons","ink":"#224A50","mid":"#B84E32","bg":"#F8DDA2"},"neon":{"id":"neon","label":"Neon · tritom","group":"Tritons","ink":"#D5FB62","mid":"#9F69FF","bg":"#15121B"}};
const choices={halftone:[['newspaper','Jornal'],['cyber','Cyber Print · dithering'],['led','LED Matrix · âmbar'],['glyph','Glyph Matrix · espectral'],['glyphSource','Glyph Matrix · original'],['glyphMono','Glyph Matrix · mono'],['datamosaic','Data Mosaic · abissal'],['dataSource','Data Mosaic · original'],['dataClean','Data Mosaic · nítido'],['pixelgradient','Pixel Gradient · referência'],['pgPastel','Pixel Gradient · pastel'],['pgImage','Pixel Gradient · imagem'],['poster','Pôster'],['purple','Purple print'],['color','Impressão colorida']],ascii:[['detail','Detalhado'],['terminal','Terminal'],['block','Block art'],['rainbow','ASCII colorido']]};

const pixelPalettes={
 cyber:['#0d0222','#df2b6d','#30c5d8','#d0f9fe'],
 'violet-orange':['#210c3d','#7b31bb','#f0782a','#ffd18a'],
 'teal-orange':['#08292f','#147c83','#e87837','#ffe0b0'],
 mono:['#111111','#777777','#777777','#ffffff']
};
const pixelKeys=['shadow','mid','accent','light'];
function applyPixelPalette(name){const colors=pixelPalettes[name];if(!colors)return;el('lab-pixel-preset').value=name;for(let i=0;i<4;i++)el('lab-pixel-'+pixelKeys[i]).value=colors[i];}


const ledPalettes={amber:['#ff982f','#fff0b8','#030202'],red:['#f13230','#ffd2b0','#070202'],green:['#4de378','#dcffe0','#020704'],ice:['#41b9ff','#e1faff','#020509'],purple:['#a96aff','#f1dcff','#060309'],white:['#ffd5a0','#fffdf0','#040302']};
function applyLedPalette(name){const p=ledPalettes[name];if(!p)return;el('lab-led-palette').value=name;for(const [i,key] of ['color','core','bg'].entries())el('lab-led-'+key).value=p[i];}

let bitmap=null,revision=0,loading=false,queued=null,output=null,middleInk=null;
const mode=()=>modes.find(n=>n.checked).value,val=id=>el('lab-'+id).value,num=id=>Number(val(id)),checked=id=>el('lab-'+id).checked;
const proceduralGradient=()=>mode()!=='ascii'&&val('print-method')==='pixelgradient'&&val('pg-source')==='procedural';
const canRender=()=>!!bitmap||proceduralGradient();
function controls(){const ink=val('ink'),bg=val('bg');return {pixelGradient:{"columns":num('pg-columns'),"steps":num('pg-steps'),"edge":num('pg-edge'),"slope":num('pg-slope'),"wave":num('pg-wave'),"feather":num('pg-feather'),"pixel":num('pg-pixel'),"softness":num('pg-softness'),"grain":num('pg-grain'),"grain-size":num('pg-grain-size'),"grid":num('pg-grid'),"line":num('pg-line'),"variation":num('pg-variation'),"seed":num('pg-seed'),"source":val('pg-source'),"ratio":val('pg-ratio'),"resolution":num('pg-resolution'),"paper":val('pg-paper'),"green":val('pg-green'),"cyan":val('pg-cyan'),"warm":val('pg-warm'),"coral":val('pg-coral'),"dark":val('pg-dark'),"grid-color":val('pg-grid-color'),"threshold":num('pg-threshold')},dataMosaic:{"columns":num('data-columns'),"levels":num('data-levels'),"gap":num('data-gap'),"blocks":num('data-blocks'),"cutoff":num('data-cutoff'),"gain":num('data-gain'),"density":num('data-density'),"size":num('data-size'),"text-opacity":num('data-text-opacity'),"text-cutoff":num('data-text-cutoff'),"variety":num('data-variety'),"seed":num('data-seed'),"bloom":num('data-bloom'),"radius":num('data-radius'),"soft":num('data-soft'),"ambient":num('data-ambient'),"grain":num('data-grain'),"scan":num('data-scan'),"fringe":num('data-fringe'),"vignette":num('data-vignette'),palette:val('data-palette'),bg:val('data-bg'),shadow:val('data-shadow'),mid:val('data-mid'),light:val('data-light'),chars:val('data-chars'),layout:val('data-layout'),textMode:val('data-text-mode'),ink:val('data-ink'),contrast:num('contrast'),brightness:num('brightness'),gamma:num('gamma'),invert:checked('invert')},glyph:{columns:num('matrix-columns'),size:num('matrix-size'),bloom:num('matrix-bloom'),soft:num('matrix-soft'),shadow:num('matrix-shadow'),gain:num('matrix-gain'),cutoff:num('matrix-cutoff'),fringe:num('matrix-fringe'),palette:val('matrix-palette'),ink:val('matrix-ink'),contrast:num('contrast'),brightness:num('brightness'),gamma:num('gamma'),invert:checked('invert')},led:{columns:num('led-columns'),radius:num('led-radius'),glow:num('led-glow'),off:num('led-off'),gain:num('led-gain'),cutoff:num('led-cutoff'),emission:val('led-color'),core:val('led-core'),bg:val('led-bg'),contrast:num('contrast'),brightness:num('brightness'),gamma:num('gamma'),invert:checked('invert')},printMethod:val('print-method'),pixel:num('pixel'),matrix:num('matrix'),strength:num('strength'),blackpoint:num('blackpoint'),midpoint:num('midpoint'),whitepoint:num('whitepoint'),coolAccent:checked('cool-accent'),pixelColors:pixelKeys.map(k=>val('pixel-'+k)),ink,bg,mid:checked('color')?null:middleInk,dark:luminance(...rgb(bg))<luminance(...rgb(ink)),color:checked('color'),invert:checked('invert'),contrast:num('contrast'),brightness:num('brightness'),gamma:num('gamma'),cell:num('cell'),density:num('density'),shape:val('shape'),columns:num('columns'),aspect:num('aspect'),charset:val('charset'),custom:val('custom'),dither:checked('dither')};}

function updatePalette(){
 const swatches=el('lab-swatches'),colors=[val('ink'),...(middleInk&&!checked('color')?[middleInk]:[]),val('bg')];
 swatches.replaceChildren(...colors.map(color=>{const n=document.createElement('span');n.style.backgroundColor=color;n.title=color.toUpperCase();n.setAttribute('aria-label',color.toUpperCase());return n;}));
 const p=palettes[val('palette')];
 el('lab-palette-description').textContent=checked('color')?'Cores originais da imagem':p?(p.mid?'Tritom · tinta intermediária':'Duotone · duas cores'):'Cores personalizadas';
}
function applyPalette(){
 const p=palettes[val('palette')];middleInk=p?.mid||null;
 if(p){el('lab-ink').value=p.ink;el('lab-bg').value=p.bg;el('lab-color').checked=false;}
 updatePalette();
}
function customPalette(){el('lab-palette').value='custom';middleInk=null;updatePalette();}

function sync(){form.hidden=!canRender()||loading;document.getElementById("panel-image-lab").dataset.workspaceReady=String(canRender()&&!loading);updatePalette();const ascii=mode()==='ascii',bayer=!ascii&&val('print-method')==='bayer',led=!ascii&&val('print-method')==='led',glyph=!ascii&&val('print-method')==='glyph',dataMosaic=!ascii&&val('print-method')==='datamosaic',pg=!ascii&&val('print-method')==='pixelgradient';el('lab-pg-controls').hidden=!pg;el('lab-pg-procedural').hidden=val('pg-source')!=='procedural';el('lab-pg-image-settings').hidden=val('pg-source')!=='image';el('lab-data-controls').hidden=!dataMosaic;el('lab-data-colors').hidden=val('data-palette')!=='custom';el('lab-data-ink-wrap').hidden=val('data-text-mode')!=='custom';el('lab-matrix-controls').hidden=!glyph;el('lab-matrix-ink-wrap').hidden=val('matrix-palette')!=='mono';el('lab-bayer-controls').hidden=!bayer;el('lab-led-controls').hidden=!led;el('lab-dot-controls').hidden=bayer||led||glyph||dataMosaic||pg;for(const id of ['lab-standard-palette','lab-standard-colors','lab-original-colors'])el(id).hidden=bayer||led||glyph||dataMosaic||pg;el('lab-half-controls').hidden=ascii;el('lab-ascii-controls').hidden=!ascii;el('lab-custom-wrap').hidden=val('charset')!=='custom';for(const id of ['lab-txt','lab-html','lab-copy'])el(id).hidden=!ascii;el('lab-svg').hidden=ascii||glyph||dataMosaic||pg;for(const id of exportIds)el(id).disabled=!output||loading;el('lab-generate').disabled=!canRender()||loading;el('lab-show-original').disabled=!bitmap||loading;el('lab-show-result').disabled=!output||loading;el('lab-color-section').hidden=bayer||led||glyph||dataMosaic||pg;document.dispatchEvent(new Event('spoti:inspector'));const active=ascii?'ascii':val('print-method');for(const button of effectButtons)button.setAttribute('aria-pressed',String(button.dataset.labEffect===active));for(const i of form.querySelectorAll('input[type="range"]')){el(i.id+'-value').textContent=i.value;i.style.setProperty('--lab-progress',((Number(i.value)-Number(i.min))/(Number(i.max)-Number(i.min))*100)+'%');}for(const field of numberInputs){if(document.activeElement!==field)field.value=el(field.dataset.labNumber).value;}}
function view(wantsOriginal){const show=wantsOriginal&&!!bitmap;canvas.hidden=show||!output;original.hidden=!show;el('lab-empty').hidden=!!bitmap||!!output||proceduralGradient();el('lab-show-original').setAttribute('aria-pressed',String(show));el('lab-show-result').setAttribute('aria-pressed',String(!show));}
function setPreset(name){const defaults={"pg-columns":40,"pg-steps":1,"pg-edge":0.49,"pg-slope":0.45,"pg-wave":0.45,"pg-feather":0.035,"pg-pixel":0.16,"pg-softness":0.65,"pg-grain":0.12,"pg-grain-size":1,"pg-grid":0.16,"pg-line":0.65,"pg-variation":0.18,"pg-seed":23,"pg-source":"procedural","pg-ratio":"3:2","pg-resolution":"1800","pg-paper":"#a7a7a3","pg-green":"#21c34d","pg-cyan":"#278e8b","pg-warm":"#ffbd82","pg-coral":"#e9867c","pg-dark":"#0c365b","pg-grid-color":"#727b7a","pg-threshold":0.57,"data-columns":32,"data-levels":12,"data-gap":0,"data-blocks":0.85,"data-cutoff":0.12,"data-gain":1.15,"data-density":0.68,"data-size":0.78,"data-text-opacity":0.68,"data-text-cutoff":0.08,"data-variety":0.22,"data-seed":17,"data-bloom":1.1,"data-radius":1.5,"data-soft":0.3,"data-ambient":0.32,"data-grain":0.035,"data-scan":0.045,"data-fringe":0.15,"data-vignette":0.3,"data-palette":"ocean","data-bg":"#020611","data-shadow":"#072345","data-mid":"#328eaa","data-light":"#eefaff","data-chars":"088989SSX1234567%@","data-layout":"double","data-text-mode":"adaptive","data-ink":"#a4e3ef","matrix-columns":42,"matrix-size":0.72,"matrix-bloom":1.05,"matrix-soft":0.3,"matrix-shadow":0.045,"matrix-gain":1.1,"matrix-cutoff":0.06,"matrix-fringe":0.15,"matrix-palette":"spectral","matrix-ink":"#55caff",'print-method':'dots','led-columns':120,'led-radius':.24,'led-glow':.65,'led-off':.035,'led-gain':1.2,'led-cutoff':.09,pixel:4,matrix:4,strength:1,blackpoint:.12,midpoint:.48,whitepoint:.88,'cool-accent':true,contrast:1,brightness:0,gamma:1,cell:8,density:1,shape:'circle',columns:120,aspect:.55,charset:'advanced',ink:'#17131c',bg:'#f6f1e8',color:false,invert:false,dither:false};for(const [key,value] of Object.entries({...defaults,...presets[name]})){const n=el('lab-'+key);if(n.type==='checkbox')n.checked=value;else n.value=String(value);}if(name==='cyber')applyPixelPalette('cyber');if(name==='led')applyLedPalette('amber');if(val('palette')!=='custom')applyPalette();else middleInk=null;sync();}
function modeChanged(){const select=el('lab-preset');select.replaceChildren(...choices[mode()].map(([value,label])=>{const n=document.createElement('option');n.value=value;n.textContent=label;return n;}));setPreset(select.value);schedule();}
function sample(w,h,bg){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,w,h);return ctx.getImageData(0,0,w,h).data;}
function colorAt(data,i,o){return o.color?'rgb('+data[i]+','+data[i+1]+','+data[i+2]+')':paletteInk(luminance(data[i],data[i+1],data[i+2]),o);}
function halftone(o){
 const [w,h]=fit(bitmap.width,bitmap.height,1800),cols=Math.ceil(w/o.cell),rows=Math.ceil(h/o.cell),data=sample(cols,rows,o.bg),ctx=canvas.getContext('2d');
 canvas.width=w;canvas.height=h;ctx.fillStyle=o.bg;ctx.fillRect(0,0,w,h);
 const shapes=[],sx=w/cols,sy=h/rows,unit=Math.min(sx,sy),fmt=n=>n.toFixed(2);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=(y*cols+x)*4,t=coverage(luminance(data[i],data[i+1],data[i+2]),o),r=Math.sqrt(t)*unit*.5*o.density;if(r<.12)continue;const cx=(x+.5)*sx,cy=(y+.5)*sy,fill=colorAt(data,i,o);ctx.fillStyle=fill;
 if(o.shape==='circle'){ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();shapes.push('<circle cx="'+fmt(cx)+'" cy="'+fmt(cy)+'" r="'+fmt(r)+'" fill="'+fill+'"/>');}
 else{const rw=o.shape==='line'?sx:2*r,rh=o.shape==='line'?Math.min(sy,2*r):2*r;ctx.fillRect(cx-rw/2,cy-rh/2,rw,rh);shapes.push('<rect x="'+fmt(cx-rw/2)+'" y="'+fmt(cy-rh/2)+'" width="'+fmt(rw)+'" height="'+fmt(rh)+'" fill="'+fill+'"/>');}}
 return {mode:'halftone',svg:'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" fill="'+o.bg+'"/>'+shapes.join('')+'</svg>',meta:w+' × '+h+' px'};
}

function pixelPrint(o){
 const [w,h]=fit(bitmap.width,bitmap.height,1800),cols=Math.ceil(w/o.pixel),rows=Math.ceil(h/o.pixel);
 // Source alpha is composited on the darkest ink. Output uses whole-pixel rectangles.
 const data=sample(cols,rows,o.pixelColors[0]),ctx=canvas.getContext('2d'),matrix=bayerMatrix(o.matrix);
 canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=false;ctx.fillStyle=o.pixelColors[0];ctx.fillRect(0,0,w,h);
 const colors=o.pixelColors,paths=[[],[],[],[]];
 for(let y=0;y<rows;y++){
  let previous=-1,start=0;
  for(let x=0;x<=cols;x++){
   const i=(y*cols+x)*4,k=x===cols?-1:orderedPixel(data[i],data[i+1],data[i+2],x,y,o,matrix);
   if(k===previous)continue;
   if(previous>0){const xx=start*o.pixel,yy=y*o.pixel,ww=Math.min(w,x*o.pixel)-xx,hh=Math.min(o.pixel,h-yy);
    ctx.fillStyle=colors[previous];ctx.fillRect(xx,yy,ww,hh);
    paths[previous].push('M'+xx+' '+yy+'h'+ww+'v'+hh+'h-'+ww+'z');
   }
   previous=k;start=x;
  }
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="'+colors[0]+'"/>'+paths.slice(1).map((p,i)=>p.length?'<path fill="'+colors[i+1]+'" d="'+p.join('')+'"/>':'').join('')+'</svg>';
 return {mode:'cyber-print',svg,meta:w+' × '+h+' px · Bayer '+o.matrix+' × '+o.matrix};
}


// A cached sprite for each brightness step keeps the canvas renderer fast.
// SVG uses the same radial gradient stops and the same grid coordinates.
function ledMatrix(o){
 const led=o.led,{w,h,cols,rows,pitch,stepX,stepY}=ledGrid(bitmap.width,bitmap.height,led.columns);
 const data=sample(cols,rows,led.bg),ctx=canvas.getContext('2d');
 canvas.width=w;canvas.height=h;ctx.fillStyle=led.bg;ctx.fillRect(0,0,w,h);
 const radius=pitch*.85,diameter=radius*2,precision=n=>Number(n.toFixed(3)),sprites=new Map(),defs=[],marks=[];
 function sprite(level){
  if(sprites.has(level))return sprites.get(level);
  const stops=ledStops(level,led),c=document.createElement('canvas');
  const size=Math.max(12,Math.ceil(diameter*2));c.width=size;c.height=size;
  const g=c.getContext('2d'),center=size/2,gradient=g.createRadialGradient(center,center,0,center,center,center);
  for(const s of stops){gradient.addColorStop(s.at,s.color.startsWith('#')?'rgba('+rgb(s.color).join(',')+','+s.alpha+')':s.color.replace('rgb(','rgba(').replace(')',','+s.alpha+')'));}
  g.fillStyle=gradient;g.fillRect(0,0,size,size);
  defs.push('<radialGradient id="led'+level+'">'+stops.map(s=>'<stop offset="'+precision(s.at)+'" stop-color="'+s.color+'" stop-opacity="'+precision(s.alpha)+'"/>').join('')+'</radialGradient>');
  sprites.set(level,c);return c;
 }
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const i=(y*cols+x)*4,level=ledLevel(luminance(data[i],data[i+1],data[i+2]),led);
  if(level===0&&led.off===0)continue;
  const cx=(x+.5)*stepX,cy=(y+.5)*stepY;
  ctx.drawImage(sprite(level),cx-radius,cy-radius,diameter,diameter);
  marks.push('<circle cx="'+precision(cx)+'" cy="'+precision(cy)+'" r="'+precision(radius)+'" fill="url(#led'+level+')"/>');
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><defs>'+defs.join('')+'</defs><rect width="100%" height="100%" fill="'+led.bg+'"/>'+marks.join('')+'</svg>';
 return {mode:'led-matrix',svg,meta:cols+' × '+rows+' LEDs · '+w+' × '+h+' px'};
}

const glyphCache=new Map();
function glyphs(chars){
 if(glyphCache.has(chars))return glyphCache.get(chars);
 const unique=[...new Set(Array.from(chars).filter(c=>c===' '||(!/\s/.test(c)&&c.codePointAt(0)>=32&&c.codePointAt(0)<=0xffff)))].slice(0,96);
 if(!unique.includes(' '))unique.unshift(' ');if(unique.length<2)throw Error('Escolha pelo menos dois caracteres diferentes.');
 const c=document.createElement('canvas');c.width=40;c.height=48;const ctx=c.getContext('2d',{willReadFrequently:true});
 const entries=unique.map(char=>{ctx.clearRect(0,0,40,48);ctx.fillStyle='#fff';ctx.font='36px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(char,20,24);const data=ctx.getImageData(0,0,40,48).data;let total=0;for(let i=3;i<data.length;i+=4)total+=data[i];return {char,density:total/(40*48*255)};}).sort((a,b)=>a.density-b.density);
 const max=entries.at(-1).density||1,levels=entries.map(g=>({...g,density:g.density/max}));if(glyphCache.size>12)glyphCache.clear();glyphCache.set(chars,levels);return levels;
}
function ascii(o){
 const cols=Math.min(o.columns,Math.max(1,Math.floor(240*bitmap.width/bitmap.height/o.aspect))),rows=Math.max(1,Math.min(240,Math.round(bitmap.height/bitmap.width*cols*o.aspect)));
 const data=sample(cols,rows,o.bg),levels=glyphs(o.charset==='custom'?o.custom:charsets[o.charset]),values=[];
 for(let i=0;i<data.length;i+=4)values.push(coverage(luminance(data[i],data[i+1],data[i+2]),o));
 const lines=quantize(values,cols,rows,levels,o.dither),text=lines.map(row=>row.join('')).join('\n');
 const ctx=canvas.getContext('2d'),fontSize=14;ctx.font=fontSize+'px monospace';const cw=ctx.measureText('M').width,lh=cw/o.aspect;canvas.width=Math.ceil(cols*cw+20);canvas.height=Math.ceil(rows*lh+20);
 ctx.fillStyle=o.bg;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.font=fontSize+'px monospace';ctx.textBaseline='middle';
 const markup=[];for(let y=0;y<rows;y++){const row=[];for(let x=0;x<cols;x++){const ch=lines[y][x],color=colorAt(data,(y*cols+x)*4,o);ctx.fillStyle=color;ctx.fillText(ch,10+x*cw,10+(y+.5)*lh);const safe=escapeHtml(ch);row.push(o.color||o.mid?'<span style="color:'+color+'">'+safe+'</span>':safe);}markup.push(row.join(''));}
 const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Spoti ASCII</title><style>body{margin:0;padding:10px;background:'+o.bg+';color:'+o.ink+'}pre{margin:0;font:14px/'+(lh/fontSize).toFixed(3)+' monospace;white-space:pre}</style><pre>'+markup.join('\n')+'</pre></html>';
 return {mode:'ascii',text,html,meta:cols+' × '+rows+' caracteres'};
}
function render(){if(!canRender()||loading)return;try{const o=controls();output=mode()==='ascii'?ascii(o):o.printMethod==='bayer'?pixelPrint(o):o.printMethod==='led'?ledMatrix(o):o.printMethod==='glyph'?renderGlyphMatrix(bitmap,canvas,o.glyph):o.printMethod==='datamosaic'?renderDataMosaic(bitmap,canvas,o.dataMosaic):o.printMethod==='pixelgradient'?renderPixelGradient(bitmap,canvas,o.pixelGradient):halftone(o);el('lab-meta').textContent=output.meta;status.textContent='Arte pronta.';view(false);}catch(e){output=null;status.textContent=e.message||'Não foi possível gerar a arte.';view(true);}sync();}
function schedule(){clearTimeout(queued);if(loading)return;output=null;if(!canRender()){sync();view(false);el('lab-meta').textContent='';status.textContent='Selecione uma imagem para começar.';return;}sync();status.textContent='Atualizando prévia…';queued=setTimeout(render,150);}
export async function load(file){
 const token=++revision;clearTimeout(queued);loading=true;output=null;if(bitmap){bitmap.close();bitmap=null;}el('lab-meta').textContent='';el('lab-file-label').textContent='Selecionar imagem';sync();view(false);
 try{if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20000000)throw Error('Escolha PNG, JPG ou WebP de até 20 MB.');
 status.textContent='Abrindo imagem…';const b=await createImageBitmap(file);if(token!==revision){b.close();return false;}if(b.width*b.height>32000000){b.close();throw Error('A imagem excede 32 megapixels.');}bitmap=b;const [w,h]=fit(b.width,b.height,1800);original.width=w;original.height=h;original.getContext('2d').drawImage(b,0,0,w,h);el('lab-file-label').textContent=file.name;loading=false;render();return true;}
 catch(e){if(token!==revision)return false;loading=false;status.textContent=e.message||'Não foi possível abrir a imagem.';sync();view(false);return false;}
}
function save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
form.addEventListener('submit',e=>{e.preventDefault();clearTimeout(queued);render();});fileInput.addEventListener('change',()=>{if(fileInput.files[0])load(fileInput.files[0]);});
const drop=el('lab-drop');drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('is-dragging');});drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-dragging');if(e.dataTransfer.files[0])load(e.dataTransfer.files[0]);});
modes.forEach(n=>n.addEventListener('change',modeChanged));el('lab-preset').addEventListener('change',()=>{setPreset(val('preset'));schedule();});form.addEventListener('input',e=>{if(e.target===fileInput||modes.includes(e.target)||e.target===el('lab-preset')||e.target.matches('[data-lab-number]'))return;sync();schedule();});
el('lab-show-original').addEventListener('click',()=>view(true));el('lab-show-result').addEventListener('click',()=>view(false));
el('lab-png').addEventListener('click',()=>{if(!output)return;const name=output.mode;canvas.toBlob(b=>{if(b)save(b,'spoti-'+name+'.png');else status.textContent='Não foi possível exportar PNG.';},'image/png');});
for(const [id,key,type] of [['lab-svg','svg','image/svg+xml'],['lab-txt','text','text/plain;charset=utf-8'],['lab-html','html','text/html;charset=utf-8']])el(id).addEventListener('click',()=>{if(output?.[key])save(new Blob([output[key]],{type}),'spoti-'+output.mode+'.'+(key==='text'?'txt':key));});
el('lab-copy').addEventListener('click',async()=>{if(!output?.text)return;try{await navigator.clipboard.writeText(output.text);status.textContent='ASCII copiado.';}catch{status.textContent='Não foi possível copiar. Use o arquivo TXT.';}});
el('lab-led-palette').addEventListener('change',()=>{applyLedPalette(val('led-palette'));schedule();});
for(const key of ['color','core','bg'])el('lab-led-'+key).addEventListener('input',()=>{el('lab-led-palette').value='custom';});
el('lab-pixel-preset').addEventListener('change',()=>{applyPixelPalette(val('pixel-preset'));schedule();});
for(const key of pixelKeys)el('lab-pixel-'+key).addEventListener('input',()=>{el('lab-pixel-preset').value='custom';});
el('lab-palette').addEventListener('change',()=>{applyPalette();schedule();});
el('lab-swap').addEventListener('click',()=>{const ink=val('ink');el('lab-ink').value=val('bg');el('lab-bg').value=ink;el('lab-color').checked=false;customPalette();schedule();});
for(const id of ['lab-ink','lab-bg','lab-color'])el(id).addEventListener('input',customPalette);
// Native ranges remain the source of truth for pointer, touch and keyboard input.
for(const field of numberInputs){
 const commit=()=>{const range=el(field.dataset.labNumber),value=field.valueAsNumber;if(Number.isFinite(value))range.value=String(value);field.value=range.value;sync();schedule();};
 field.addEventListener('change',commit);
 field.addEventListener('blur',()=>{field.value=el(field.dataset.labNumber).value;});
 field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();field.blur();}if(e.key==='Escape'){e.preventDefault();field.value=el(field.dataset.labNumber).value;field.blur();}});
}
const effectPresets={dots:'newspaper',bayer:'cyber',led:'led',glyph:'glyph',datamosaic:'datamosaic',pixelgradient:'pixelgradient',ascii:'detail'};
for(const button of effectButtons)button.addEventListener('click',()=>{
 const effect=button.dataset.labEffect,target=effect==='ascii'?'ascii':'halftone';
 if(mode()===target&&(target==='ascii'||val('print-method')===effect))return;
 if(mode()!==target){modes.find(n=>n.value===target).checked=true;modeChanged();}
 el('lab-preset').value=effectPresets[effect];setPreset(effectPresets[effect]);schedule();
});
el('lab-reset').addEventListener('click',()=>{setPreset(val('preset'));schedule();});
modeChanged();sync();
