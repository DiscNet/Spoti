const NS='http://www.w3.org/2000/svg';
function el(tag,attrs={},parent){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(parent)parent.append(e);return e}
const root=(cls,view='0 0 120 120')=>el('svg',{class:cls,viewBox:view,'aria-hidden':'true',focusable:'false'});
const path=(p,d,a={})=>el('path',{d,fill:'none',stroke:'currentColor','stroke-width':1.5,'stroke-linecap':'round','stroke-linejoin':'round',...a},p);
const circle=(p,cx,cy,r,a={})=>el('circle',{cx,cy,r,fill:'none',stroke:'currentColor','stroke-width':1.2,...a},p);
const star=(p,x,y,r)=>path(p,'M'+x+' '+(y-r)+'Q'+x+' '+y+' '+(x+r)+' '+y+'Q'+x+' '+y+' '+x+' '+(y+r)+'Q'+x+' '+y+' '+(x-r)+' '+y+'Q'+x+' '+y+' '+x+' '+(y-r)+'Z',{fill:'currentColor','stroke-width':.7});
const diamond=(p,x,y,r)=>path(p,'M'+x+' '+(y-r)+' '+(x+r*.65)+' '+y+' '+x+' '+(y+r)+' '+(x-r*.65)+' '+y+'Z',{fill:'currentColor','fill-opacity':.25});
function flower(p,x,y,r,n=5){const g=el('g',{transform:'translate('+x+' '+y+') scale('+r/10+')'},p);for(let i=0;i<n;i++)el('ellipse',{cx:0,cy:-6,rx:3.9,ry:6,transform:'rotate('+i*360/n+')',fill:'currentColor',opacity:.85},g);circle(g,0,0,2,{fill:'currentColor',stroke:'none'})}
export function cloverFive(){
 const s=root('team-name-prefix','0 0 40 40');s.setAttribute('role','img');s.removeAttribute('aria-hidden');s.setAttribute('aria-label','Trevo negro de cinco folhas');
 const g=el('g',{transform:'translate(20 17.8)'},s);
 for(let i=0;i<5;i++){const leaf=el('g',{transform:'rotate('+i*72+')'},g);path(leaf,'M0 .8C-2.8 -2.7 -10.8 -6.1 -10 -12C-9.1 -17.6 -3.3 -18.2 0 -14.6C3.3 -18.2 9.1 -17.6 10 -12C10.8 -6.1 2.8 -2.7 0 .8Z',{fill:'#080708',stroke:'none','data-clover-leaf':i+1})}
 path(s,'M18.8 18.8C20.6 24.8 18.9 30.8 16.7 36.5L20.3 36.5C22.1 30.5 23.2 25.2 21.1 19.1Z',{fill:'#080708',stroke:'none'});return s;
}
export function ornamentArt(k){
 if(k==='machineVisor'||k==='sunLantern')return gameOrnament(k);
 const s=root('team-ornament-art');
 if(DARK_ORNAMENTS.includes(k)||k==='crystal')return shadowOrnament(k,s);
 if(k==='laurel'||k==='wings'){
  for(const flip of [1,-1]){const g=el('g',{transform:flip===1?'':'translate(120 0) scale(-1 1)'},s);
   if(k==='laurel'){path(g,'M59 111Q12 102 11 61Q9 28 37 13');for(let i=0;i<7;i++){const y=29+i*10,x=14+Math.pow((y-61)/38,2)*18;const b=el('g',{transform:'translate('+x+' '+y+') rotate('+(-35+i*13)+')'},g);path(b,'M0 0Q-17 -10 -12 -20Q0 -17 0 0Z M1 0Q13 -11 13 -20Q1 -17 1 0Z',{fill:'currentColor','stroke-width':.6})}}
   else{path(g,'M35 88C9 79 1 44 4 22C13 42 31 39 33 55Q36 72 35 88Z',{fill:'currentColor','fill-opacity':.2});for(let i=0;i<6;i++)path(g,'M'+(34-i*2)+' '+(82-i*3)+'Q'+(8-i)+' '+(74-i*8)+' '+(5+i*3)+' '+(24+i*8));path(g,'M34 87Q18 99 12 104Q36 104 47 102')}}diamond(s,60,110,6)
 }else if(k==='eclipse'){path(s,'M18 91A52 52 0 0 1 83 9M102 29A52 52 0 0 1 38 110',{'stroke-width':3});path(s,'M14 91A56 56 0 0 1 83 5M106 29A56 56 0 0 1 38 114',{'stroke-width':.8});circle(s,101,29,8,{fill:'currentColor'});star(s,92,10,7);star(s,24,108,5)}
 else if(k==='clover'){circle(s,60,60,53,{'stroke-dasharray':'2 6'});for(let i=0;i<5;i++){let a=i*Math.PI*2/5;flower(s,60+52*Math.sin(a),60-52*Math.cos(a),7,5)}}
 else if(k==='crystal'){for(const [x,y,r] of [[15,27,17],[104,20,11],[107,92,16],[17,101,10],[90,108,6]]){diamond(s,x,y,r);path(s,'M'+x+' '+(y-r)+' '+x+' '+(y+r),{'stroke-width':.7})}star(s,35,8,5);star(s,90,84,6)}
 else if(k==='rune'){circle(s,60,60,52,{'stroke-width':2});circle(s,60,60,56,{'stroke-dasharray':'1 4'});for(let i=0;i<8;i++){const g=el('g',{transform:'rotate('+i*45+' 60 60)'},s);diamond(g,60,9,6);path(g,'M60 3V15',{'stroke-width':.65})}}
 else if(k==='petal'){for(const [x,y,r] of [[13,29,10],[21,10,7],[104,87,11],[109,106,7],[8,86,6],[94,12,6]])flower(s,x,y,r)}
 else if(k==='circuit'){for(let i=0;i<4;i++){const g=el('g',{transform:'rotate('+i*90+' 60 60)'},s);path(g,'M8 42V21L21 8H42M16 43V26L26 16H43');circle(g,8,44,2.6,{fill:'currentColor'});circle(g,44,8,2.6,{fill:'currentColor'});path(g,'M27 8V3H36M8 27H3V36',{'stroke-width':.8})}}
 return s;
}
export function frameCorner(k){
 const s=root('team-frame-corner','0 0 48 48');
 const shapes={intaglio:'M2 47V10Q2 2 10 2H47M7 32V14Q7 7 14 7H32M9 25Q20 10 35 9M9 16Q21 22 25 9',botanical:'M2 47Q9 18 47 2M7 30Q18 27 26 11',blueprint:'M2 40V2H40M8 26V8H26M2 16H13M16 2V13',astral:'M3 44 11 19 32 4 47 3',lacquer:'M2 48V7L7 2H48M7 37V11L11 7H37M10 22 22 10',prism:'M2 46V12L12 2H46L17 17ZM2 12 17 17 12 2M17 17 2 46M17 17 46 2',film:'M2 47V2H47'};
 path(s,shapes[k]||'M2 47V2H47',{...(k==='astral'?{'stroke-dasharray':'2 3'}:{}),...(k==='prism'?{fill:'currentColor','fill-opacity':.13}:{})});
 if(k==='intaglio')diamond(s,10,10,3.6);
 if(k==='botanical')for(const [x,y] of [[8,31],[14,21],[23,14],[33,8]])path(s,'M'+x+' '+y+'q-11 -10 -3 -15q10 2 3 15q6 -11 13 -4q-1 9 -13 4',{fill:'currentColor','fill-opacity':.65,'stroke-width':.6});
 if(k==='blueprint')circle(s,8,8,4);
 if(k==='astral'){star(s,11,19,4);star(s,32,4,3);star(s,4,41,2.5)}
 if(k==='film')for(let i=0;i<4;i++){el('rect',{x:5,y:5+i*10,width:4,height:6,fill:'currentColor'},s);el('rect',{x:15+i*8,y:5,width:5,height:4,fill:'currentColor'},s)}
 return s;
}
export function profileFrame(k){if(k==='machineTerminal'||k==='refugeWindow')return gameFrame(k);if(DARK_FRAMES.includes(k)){const layer=document.createElement('div');layer.className='team-profile-frame team-dark-frame';layer.dataset.frameKind=k;layer.setAttribute('aria-hidden','true');for(const side of ['top','right','bottom','left'])layer.append(darkEdge(k,side));return layer}if(!['intaglio','botanical','film','blueprint','astral','lacquer','prism'].includes(k))return null;const layer=document.createElement('div');layer.className='team-profile-frame';layer.setAttribute('aria-hidden','true');for(let i=0;i<4;i++){const c=frameCorner(k);c.dataset.corner=String(i);layer.append(c)}return layer}
export function effectArt(k){
 if(k==='none')return null;
 if(k==='terminalBoot'||k==='worldPixels')return gameEffect(k);
 const s=root('team-effect-art','0 0 320 160');s.setAttribute('preserveAspectRatio','xMidYMid slice');
 if(DARK_EFFECTS.includes(k))return shadowEffect(k,s);
 if(k==='comet'){for(let i=0;i<5;i++)path(s,'M'+(-80+i*15)+' '+(160-i*16)+'Q110 15 360 -28',{'stroke-width':i===0?2:.8,opacity:1-i*.14});star(s,244,25,8)}
 else if(k==='shutter'){for(let i=0;i<6;i++){const g=el('g',{transform:'rotate('+i*60+' 160 80)'},s);path(g,'M160 80 42 -60 206 -18 230 20Z',{fill:'currentColor','fill-opacity':.16,'stroke-width':.8})}}
 else if(k==='petals'){for(let i=0;i<11;i++){const g=el('g',{transform:'translate('+((i*73+17)%320)+' '+((i*41+11)%160)+') rotate('+i*29+')'},s);path(g,'M0 -7Q10 -5 6 4Q0 10 -5 2Q-7 -4 0 -7Z',{fill:'currentColor','fill-opacity':.72})}}
 else if(k==='spectrum'){for(let i=0;i<5;i++)path(s,'M'+(i*48-110)+' 160 '+(i*48+45)+' 0',{'stroke-width':15,opacity:.18+i*.045})}
 else if(k==='ink'){for(let i=0;i<5;i++)el('ellipse',{cx:30+i*60,cy:150-i%2*20,rx:65,ry:40+i*7,fill:'currentColor',opacity:.14},s);path(s,'M-10 148Q80 25 145 130T340 90',{'stroke-width':4,opacity:.5})}
 else if(k==='stardust'){for(let i=0;i<18;i++){let x=(i*73+13)%320,y=(i*53+9)%160;if(i%3===0)star(s,x,y,3+i%4);else circle(s,x,y,1+i%3*.5,{fill:'currentColor',stroke:'none'})}}
 else if(k==='scan'){for(let i=0;i<9;i++)path(s,'M0 '+i*20+'H320',{'stroke-width':.55,opacity:.4});path(s,'M0 80H320',{'stroke-width':2.5});path(s,'M15 34V15H34M286 15H305V34M15 126V145H34M286 145H305V126')}
 return s;
}

const DARK_FRAMES=['obsidian','grimoire','thorn','eclipseFrame','rift','burned','sigil'];
const DARK_ORNAMENTS=['shadowHalo','blackCrest','thornRing','inkBurst','grimoireSeal'];
const DARK_EFFECTS=['redMist','emberVein','shadowSweep','inkPulse','voidArc'];
const INK='hsl(335 20% 7%)',COAL='hsl(335 12% 15%)',WINE='hsl(348 65% 28%)',EMBER='hsl(353 76% 53%)',ASH='hsl(28 15% 66%)';
let serial=0;
function paint(s,stops,radial=false){
 const id='vimo-decor-paint-'+(++serial),defs=el('defs',{},s),g=el(radial?'radialGradient':'linearGradient',radial?{id,cx:'46%',cy:'50%',r:'53%'}:{id,x1:'0%',x2:'100%',y1:'0%',y2:'100%'},defs);
 for(const [offset,color,opacity=1] of stops)el('stop',{offset,'stop-color':color,'stop-opacity':opacity},g);return 'url(#'+id+')';
}
function solid(s,d,fill,attrs={}){return path(s,d,{fill,stroke:'none',...attrs})}
function grain(s,w,h,count,seed,color=ASH,opacity=.23){
 let n=seed>>>0;const rnd=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296};let d='';
 for(let i=0;i<count;i++){const x=(rnd()*w).toFixed(1),y=(rnd()*h).toFixed(1),r=(.3+rnd()*1.1).toFixed(2);d+='M'+x+' '+y+'h'+r+'v.65h-'+r+'Z'}solid(s,d,color,{opacity})
}
const edges={
 obsidian:'M0 0H320V5L284 8 270 4 230 12 192 6 164 8 131 4 104 14 73 9 35 19 17 11 0 24Z',
 grimoire:'M0 0H320V12L305 8 298 12 244 7 204 10 170 5 147 11 110 7 62 11 48 17 20 11 0 25Z',
 thorn:'M0 1Q75 -3 125 4T239 3L320 0V4Q246 8 198 4T78 7L0 13Z',
 eclipseFrame:'M0 0H320V3L256 7 224 4 192 2 128 2 96 4 64 7 0 4Z',
 rift:'M0 0H320V4L293 2 275 10 251 5 216 9 198 3 151 11 129 3 93 8 73 2 36 20 24 11 0 18Z',
 burned:'M0 0H320V7L309 5 298 13 286 7 274 8 260 4 249 15 231 7 222 12 209 5 197 7 179 3 158 11 146 7 129 13 112 5 91 9 74 4 57 13 39 9 30 19 13 8 0 26Z',
 sigil:'M0 0H320V4H221L211 10 203 3H117L109 10 99 4H0Z'
};
function darkEdge(k,side){
 const vertical=side==='left'||side==='right',s=root('team-frame-edge',vertical?'0 0 30 320':'0 0 320 30');s.dataset.edge=side;s.setAttribute('preserveAspectRatio','none');
 const oriented=el('g',{transform:vertical?'translate(30 0) rotate(90)':''},s),g=el('g',{transform:side==='bottom'||side==='right'?'translate(320 0) scale(-1 1)':''},oriented);
 const metal=paint(s,[[0,INK],[.28,COAL],[.47,WINE],[.72,INK],[1,COAL]]);
 solid(g,edges[k],metal);
 if(k==='obsidian'){solid(g,'M0 0H75L35 19 17 11 0 24Z',INK);solid(g,'M104 14 131 4 164 8 134 11Z',WINE);path(g,'M0 24 17 11 35 19 73 9 104 14M192 6 230 12 270 4 284 8 320 5',{stroke:ASH,'stroke-opacity':.52,'stroke-width':.9})}
 if(k==='grimoire'){path(g,'M0 21 20 8 48 13 62 7 110 4 147 8 170 3 204 7 244 4 298 9 305 4 320 8',{stroke:ASH,'stroke-opacity':.65,'stroke-width':1});for(const x of [22,47,84,153,224,291]){solid(g,'M'+x+' 2l9 0 -4 5 -3 -1 -2 4Z',WINE);path(g,'M'+x+' 3l5 1 -2 4',{stroke:ASH,'stroke-opacity':.44,'stroke-width':.65})}}
 if(k==='thorn'){for(const [x,y,h] of [[8,4,20],[41,2,10],[79,4,18],[146,4,8],[192,4,18],[262,2,11],[307,4,20]])solid(g,'M'+x+' '+y+'q17 3 20 '+h+'q-10 -8 -24 -5Z',metal);path(g,'M0 11Q59 0 132 5T251 4L320 3',{stroke:WINE,'stroke-width':1.8})}
 if(k==='eclipseFrame'){solid(g,'M0 0H65Q28 4 0 25Z',metal);solid(g,'M320 0H279Q306 6 320 18Z',metal);path(g,'M1 21Q29 1 65 2M279 2Q303 7 319 17',{stroke:EMBER,'stroke-width':1.5,'stroke-opacity':.74});path(g,'M75 2H250',{stroke:WINE,'stroke-width':1,'stroke-dasharray':'34 7 2 9'})}
 if(k==='rift'){path(g,'M0 17 24 11 36 20 73 2 93 8 129 3 151 11 198 3 216 9 251 5 275 10 293 2 320 4',{stroke:EMBER,'stroke-width':1.3,'stroke-opacity':.82});path(g,'M36 20 44 27 50 18 57 19M151 11l-6 9 4 7M275 10l-7 10 2 7',{stroke:WINE,'stroke-width':1})}
 if(k==='burned')path(g,'M0 25 13 8 30 19 39 9 57 13 74 4 91 9 112 5 129 13 146 7 158 11 179 3 197 7 209 5 222 12 231 7 249 15 260 4 274 8 286 7 298 13 309 5 320 7',{stroke:WINE,'stroke-width':1.7});
 if(k==='sigil'){path(g,'M0 3H93L109 12 122 3H198L211 12 227 3H320',{stroke:ASH,'stroke-width':.85});for(const x of [32,84,160,239,288]){path(g,'M'+(x-5)+' 2l5 7 5 -7M'+x+' 1v12',{stroke:WINE,'stroke-width':1.4});solid(g,'M'+(x-2)+' 12l2 4 2 -4Z',COAL)}}
 if(k==='grimoire'||k==='burned')grain(g,320,8,k==='burned'?115:82,17,ASH,.19);
 return s;
}
function shadowOrnament(k,s){
 const metal=paint(s,[[0,COAL],[.26,INK],[.52,WINE],[.74,INK],[1,COAL]]),rim=paint(s,[[0,ASH],[.35,WINE],[.72,EMBER],[1,COAL]]);
 const shapes={
 shadowHalo:['M22 98C-1 78 1 33 27 13 43 1 60 2 75 6L67 13C42 11 22 24 16 49 10 69 18 87 29 95L43 110 26 107Z','M87 13 101 16 111 32 116 49 111 75 100 92 84 104 71 108 86 96C104 78 111 61 102 39Z'],
 blackCrest:['M6 65 2 27 19 37 23 5 35 24 49 6 53 20 33 27 18 51 17 82 36 110 22 107 10 89Z','M115 64 118 30 103 40 100 10 87 29 77 13 75 26 92 34 104 57 103 84 84 107 99 101 111 83Z','M31 101 43 105 60 116 76 105 91 100 83 115 60 119 39 115Z'],
 thornRing:['M17 89C1 71 3 42 19 24 32 9 48 5 59 7L54 12C25 19 14 41 14 61 14 79 24 91 34 99L28 108Z','M72 8C98 12 117 36 114 65 112 89 95 108 70 113L66 106C89 99 104 84 106 63 108 39 91 21 72 17Z'],
 inkBurst:['M4 65 15 55 1 43 16 39 5 21 25 25 28 4 39 20 56 6 50 17 31 25 20 45 20 72 34 93 50 104 31 101 24 118 18 95 3 99 12 80Z','M87 15 106 9 101 25 119 29 107 43 120 55 110 65 117 85 101 81 107 103 90 97 75 116 75 104 94 89 101 66 99 43Z'],
 grimoireSeal:['M16 25 32 7 85 7 104 26 110 81 88 109 31 109 10 82Z M23 33 19 77 35 100 84 100 101 77 95 33 80 16 37 16Z']
 };
 if(k==='crystal'){for(const [x,y,r,tilt] of [[13,27,17,-12],[103,20,12,19],[107,89,20,11],[17,102,11,-18]]){const g=el('g',{transform:'translate('+x+' '+y+') rotate('+tilt+') scale('+r/17+')'},s);solid(g,'M-8 -10 1 -18 11 -3 7 13 -1 18 -12 5Z',metal);solid(g,'M1 -18 3 0 7 13 11 -3Z',COAL);solid(g,'M-12 5 3 0 -1 18Z',WINE);path(g,'M-8 -10 1 -18 11 -3 7 13 -1 18 -12 5Z M1 -18 3 0 -1 18',{stroke:rim,'stroke-width':.9})}return s}
 for(const d of shapes[k]){solid(s,d,metal,{'fill-rule':'evenodd'});path(s,d,{stroke:rim,'stroke-width':.85,'stroke-opacity':.8})}
 if(k==='shadowHalo'){solid(s,'M17 34 6 20 24 25 34 9 35 20ZM99 82 117 89 104 92 91 112 91 100Z',WINE)}
 if(k==='thornRing')for(const [x,y,r] of [[15,32,-35],[8,60,-70],[24,92,-125],[89,18,40],[111,45,75],[102,91,125],[62,110,180]]){const g=el('g',{transform:'translate('+x+' '+y+') rotate('+r+')'},s);solid(g,'M-7 4Q-14 -7 -4 -23Q-4 -9 8 2Z',INK);path(g,'M-7 4Q-14 -7 -4 -23',{stroke:WINE,'stroke-width':1.15})}
 if(k==='grimoireSeal')for(const [x,y] of [[17,32],[100,32],[17,82],[100,82],[60,9],[60,108]]){solid(s,'M'+x+' '+(y-4)+'l4 4 -4 4 -4 -4Z',COAL);path(s,'M'+x+' '+(y-3)+'v6',{stroke:ASH,'stroke-opacity':.7,'stroke-width':.8})}
 if(k==='inkBurst'||k==='shadowHalo')grain(s,120,120,55,42,WINE,.28);
 return s;
}
function shadowEffect(k,s){
 if(k==='redMist'){const fog=paint(s,[[0,EMBER,.62],[.35,WINE,.48],[.72,INK,.22],[1,INK,0]],true);for(const [cx,cy,rx,ry] of [[9,110,106,57],[100,98,93,45],[210,127,135,53],[296,48,82,62]])el('ellipse',{cx,cy,rx,ry,fill:fog},s);solid(s,'M-20 146Q53 102 115 133T245 110L350 127V175H-20Z',INK,{opacity:.55})}
 else if(k==='emberVein'){for(const d of ['M-10 130 37 98 56 114 87 66 123 76 141 31 192 51 221 13 261 35 330 -8','M87 66 74 27 93 10','M141 31 150 8 170 0','M221 13 236 72 271 88 330 79','M37 98 12 77 -10 80']){path(s,d,{stroke:WINE,'stroke-width':8,'stroke-opacity':.38});path(s,d,{stroke:EMBER,'stroke-width':1.65});path(s,d,{stroke:ASH,'stroke-width':.5,'stroke-opacity':.72})}}
 else if(k==='shadowSweep'){solid(s,'M-70 -15 41 -12 112 33 91 55 145 67 99 104 134 120 73 175H-70Z',INK,{opacity:.95});solid(s,'M41 -12 112 33 91 55 145 67 99 104 134 120 73 175 91 174 157 118 115 103 163 65 104 53 130 31 62 -12Z',WINE,{opacity:.8})}
 else if(k==='inkPulse'){solid(s,'M0 0 68 0 92 28 78 49 122 71 84 82 99 109 62 124 83 160H0Z M320 0H272L245 32 258 58 217 83 245 99 225 125 252 160H320Z',INK,{opacity:.93})}
 else{path(s,'M-30 145C35 -23 214 -57 346 78',{stroke:INK,'stroke-width':29,'stroke-opacity':.92});path(s,'M-30 145C35 -23 214 -57 346 78',{stroke:WINE,'stroke-width':8});path(s,'M-30 145C35 -23 214 -57 346 78',{stroke:EMBER,'stroke-width':1.5});path(s,'M-8 153C67 15 225 -25 328 89',{stroke:ASH,'stroke-width':.7,'stroke-opacity':.5})}
 grain(s,320,160,85,19,EMBER,.32);return s;
}

const gameRect=(p,x,y,w,h,fill)=>el('rect',{x,y,width:w,height:h,fill},p);
function gameOrnament(k){
 const s=root('team-ornament-art');s.setAttribute('shape-rendering','crispEdges');
 if(k==='machineVisor'){
  for(const flip of [false,true]){
   const g=el('g',{transform:flip?'translate(120 0) scale(-1 1)':''},s);
   path(g,'M7 78V36L18 18H36L46 7H55V16H48L38 27H23L16 39V75L24 85V102H39V110H16V89Z',{fill:'#242b31',stroke:'#808f91','stroke-width':2,'stroke-linejoin':'miter'});
   path(g,'M10 41V74L19 83V98M20 31H35L47 20H54',{stroke:'#e0bd55','stroke-width':3,'stroke-linecap':'square'});
   for(let i=0;i<4;i++)gameRect(g,3,43+i*7,4,4,'#bf4e39');
   gameRect(g,24,19,8,5,'#d9d6b8');gameRect(g,26,91,8,5,'#63b9c7');
  }
  gameRect(s,43,111,34,5,'#252b2d');for(let i=0;i<5;i++)gameRect(s,47+i*6,112,3,3,i<4?'#e6c45f':'#454f53');
 }else{
  path(s,'M8 40H14V22H22V14H40V8H56V12H42V18H25V26H18V42H14V78H19V95H27V103H48V108H24V100H13V82H8Z',{fill:'#423257',stroke:'none'});
  path(s,'M112 40H106V22H98V14H80V8H64V12H78V18H95V26H102V42H106V74H112Z',{fill:'#8d6382',stroke:'none'});
  const g=el('g',{transform:'translate(81 81)'},s);
  path(g,'M10 0H24V4H30V10H34V23H30V29H25V35H9V29H4V23H0V10H4V4H10Z',{fill:'#3c2c48',stroke:'none'});
  path(g,'M11 3H23V7H29V12H31V21H27V27H22V30H12V27H7V21H3V12H7V7H11Z',{fill:'#e8aa56',stroke:'none'});
  path(g,'M11 7H22V10H26V22H21V26H12V23H8V11H11Z',{fill:'#fff0a1',stroke:'none'});
  gameRect(g,13,10,7,6,'#fff9d4');gameRect(g,12,32,10,3,'#9e755a');
  for(const [x,y] of [[4,5],[111,8],[6,99],[74,111],[99,69]])gameRect(s,x,y,3,3,'#e4c17d');
 }return s;
}
function gameFrame(k){
 const layer=document.createElement('div');layer.className='team-profile-frame game-card-frame';layer.dataset.frameKind=k;layer.setAttribute('aria-hidden','true');
 for(let i=0;i<4;i++){
  const s=root('team-frame-corner','0 0 48 48');s.dataset.corner=String(i);s.setAttribute('shape-rendering','crispEdges');
  if(k==='machineTerminal'){
   path(s,'M0 0H48V5H22L16 11H10V25L5 30V48H0Z',{fill:'#22292c',stroke:'none'});
   path(s,'M1 47V3H45M7 31V12H16L24 5H40',{stroke:'#889093','stroke-width':1,'stroke-linejoin':'miter'});
   for(let j=0;j<4;j++)path(s,'M'+(24+j*5)+' 1h3l-5 4h-3Z',{fill:'#d1ae4e',stroke:'none'});
   gameRect(s,2,12,3,3,'#d9bd6a');gameRect(s,2,37,3,7,'#994139');
  }else{
   path(s,'M0 0H48V4H14V8H8V14H4V48H0Z',{fill:'#876887',stroke:'none'});
   path(s,'M4 4H13V9H9V13H4Z',{fill:'#e9c685',stroke:'none'});
   gameRect(s,15,3,5,1,'#e6ba77');gameRect(s,3,15,1,5,'#e6ba77');
  }layer.append(s);
 }return layer;
}
function gameEffect(k){
 const s=root('team-effect-art','0 0 320 160');s.setAttribute('preserveAspectRatio','xMidYMid slice');s.setAttribute('shape-rendering','crispEdges');
 if(k==='terminalBoot'){
  for(let y=0;y<160;y+=5)gameRect(s,0,y,320,1,'#769d9b35');
  for(let i=0;i<8;i++)gameRect(s,15,18+i*8,12+(i*19)%48,2,i===3?'#e6bd5a':'#7db5b3');
  gameRect(s,0,78,320,3,'#e6d38b');gameRect(s,0,81,320,8,'#d6b95c30');
  path(s,'M8 23V8H34M286 8H312V23M8 137V152H34M286 152H312V137',{stroke:'#c7c6a0','stroke-width':2,'stroke-linecap':'square'});
 }else{
  for(let i=0;i<36;i++){const x=(i*83+17)%320,y=(i*47+13)%160,r=i%5===0?4:2;gameRect(s,x,y,r,r,i%3===0?'#e7ad69':'#fff0ad');if(i%7===0){gameRect(s,x-3,y+1,9,1,'#e7ad69');gameRect(s,x+1,y-3,1,9,'#e7ad69')}}
 }return s;
}
