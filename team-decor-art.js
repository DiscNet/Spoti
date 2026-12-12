const NS='http://www.w3.org/2000/svg';
function el(tag,attrs={},parent){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(parent)parent.append(e);return e}
const root=(cls,view='0 0 120 120')=>el('svg',{class:cls,viewBox:view,'aria-hidden':'true',focusable:'false'});
const path=(p,d,a={})=>el('path',{d,fill:'none',stroke:'currentColor','stroke-width':1.5,'stroke-linecap':'round','stroke-linejoin':'round',...a},p);
const circle=(p,cx,cy,r,a={})=>el('circle',{cx,cy,r,fill:'none',stroke:'currentColor','stroke-width':1.2,...a},p);
const star=(p,x,y,r)=>path(p,'M'+x+' '+(y-r)+'Q'+x+' '+y+' '+(x+r)+' '+y+'Q'+x+' '+y+' '+x+' '+(y+r)+'Q'+x+' '+y+' '+(x-r)+' '+y+'Q'+x+' '+y+' '+x+' '+(y-r)+'Z',{fill:'currentColor','stroke-width':.7});
const diamond=(p,x,y,r)=>path(p,'M'+x+' '+(y-r)+' '+(x+r*.65)+' '+y+' '+x+' '+(y+r)+' '+(x-r*.65)+' '+y+'Z',{fill:'currentColor','fill-opacity':.25});
function flower(p,x,y,r,n=5){const g=el('g',{transform:'translate('+x+' '+y+') scale('+r/10+')'},p);for(let i=0;i<n;i++)el('ellipse',{cx:0,cy:-6,rx:3.9,ry:6,transform:'rotate('+i*360/n+')',fill:'currentColor',opacity:.85},g);circle(g,0,0,2,{fill:'currentColor',stroke:'none'})}
export function cloverFive(){
 const s=root('team-name-prefix','0 0 40 40');s.setAttribute('role','img');s.removeAttribute('aria-hidden');s.setAttribute('aria-label','Trevo de cinco folhas');
 const g=el('g',{transform:'translate(20 18)'},s);
 for(let i=0;i<5;i++){const leaf=el('g',{transform:'rotate('+i*72+')'},g);path(leaf,'M0 1 C-5 -3 -10 -8 -7 -13 C-5 -17 -1 -16 0 -13 C2 -17 7 -16 8 -12 C10 -7 5 -3 0 1Z',{fill:'currentColor',stroke:'none'});path(leaf,'M0 0 Q-1 -7 0 -12',{'stroke-width':.6,stroke:'hsl(150 30% 15%)','stroke-opacity':.55})}
 path(s,'M20 20 Q22 29 29 35',{'stroke-width':2.2});return s;
}
export function ornamentArt(k){
 const s=root('team-ornament-art');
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
export function profileFrame(k){if(!['intaglio','botanical','film','blueprint','astral','lacquer','prism'].includes(k))return null;const layer=document.createElement('div');layer.className='team-profile-frame';layer.setAttribute('aria-hidden','true');for(let i=0;i<4;i++){const c=frameCorner(k);c.dataset.corner=String(i);layer.append(c)}return layer}
export function effectArt(k){
 if(k==='none')return null;
 const s=root('team-effect-art','0 0 320 160');s.setAttribute('preserveAspectRatio','xMidYMid slice');
 if(k==='comet'){for(let i=0;i<5;i++)path(s,'M'+(-80+i*15)+' '+(160-i*16)+'Q110 15 360 -28',{'stroke-width':i===0?2:.8,opacity:1-i*.14});star(s,244,25,8)}
 else if(k==='shutter'){for(let i=0;i<6;i++){const g=el('g',{transform:'rotate('+i*60+' 160 80)'},s);path(g,'M160 80 42 -60 206 -18 230 20Z',{fill:'currentColor','fill-opacity':.16,'stroke-width':.8})}}
 else if(k==='petals'){for(let i=0;i<11;i++){const g=el('g',{transform:'translate('+((i*73+17)%320)+' '+((i*41+11)%160)+') rotate('+i*29+')'},s);path(g,'M0 -7Q10 -5 6 4Q0 10 -5 2Q-7 -4 0 -7Z',{fill:'currentColor','fill-opacity':.72})}}
 else if(k==='spectrum'){for(let i=0;i<5;i++)path(s,'M'+(i*48-110)+' 160 '+(i*48+45)+' 0',{'stroke-width':15,opacity:.18+i*.045})}
 else if(k==='ink'){for(let i=0;i<5;i++)el('ellipse',{cx:30+i*60,cy:150-i%2*20,rx:65,ry:40+i*7,fill:'currentColor',opacity:.14},s);path(s,'M-10 148Q80 25 145 130T340 90',{'stroke-width':4,opacity:.5})}
 else if(k==='stardust'){for(let i=0;i<18;i++){let x=(i*73+13)%320,y=(i*53+9)%160;if(i%3===0)star(s,x,y,3+i%4);else circle(s,x,y,1+i%3*.5,{fill:'currentColor',stroke:'none'})}}
 else if(k==='scan'){for(let i=0;i<9;i++)path(s,'M0 '+i*20+'H320',{'stroke-width':.55,opacity:.4});path(s,'M0 80H320',{'stroke-width':2.5});path(s,'M15 34V15H34M286 15H305V34M15 126V145H34M286 145H305V126')}
 return s;
}
