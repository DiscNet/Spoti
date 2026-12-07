import {COLORS,DEFAULTS,settings,nextColor,step} from './logic.js';
const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d'),keys=new Set(),choices=[0,1];let screen='home',prefs;try{prefs=settings(JSON.parse(localStorage.getItem('vimo:jelly:settings')))}catch{prefs={...DEFAULTS}}let width=innerWidth,height=innerHeight,bodies=[],last=performance.now(),audio=null,padPrevious=[],jumpPrev=[false,false];
function size(){width=innerWidth;height=innerHeight;const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);if(screen==='arena')spawn()}addEventListener('resize',size);size();
function apply(){document.body.classList.toggle('reduced',prefs.reduce);$('volume').value=prefs.volume;$('volume-value').textContent=prefs.volume+'%';$('sound').checked=prefs.sound;$('reduce').checked=prefs.reduce;try{localStorage.setItem('vimo:jelly:settings',JSON.stringify(prefs))}catch{}}
function tone(freq=440){if(!prefs.sound||!prefs.volume)return;try{audio??=new AudioContext();audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*.8,t+.09);g.gain.setValueAtTime(.045*prefs.volume/100,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.13)}catch{}}
function avatars(){choices.forEach((n,i)=>{const c=COLORS[n];$('p'+(i+1)+'-name').textContent=c.name;$('avatar'+(i+1)).innerHTML='<svg viewBox="0 0 110 85" aria-hidden="true"><path d="M8 64Q0 45 19 19Q39 -1 65 5Q99 12 103 49Q109 72 85 78Q45 90 8 64Z" fill="'+c.color+'" stroke="#231a34" stroke-width="4"/><ellipse cx="38" cy="39" rx="5" ry="8" fill="#2b2140"/><ellipse cx="73" cy="39" rx="5" ry="8" fill="#2b2140"/><path d="M49 55q7 8 14 0" stroke="#2b2140" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'})}
function show(id){if(!['home','setup','settings','controls','arena'].includes(id))return;screen=id;keys.clear();jumpPrev=[false,false];for(const s of document.querySelectorAll('.screen')){s.hidden=s.id!==id;s.classList.toggle('active',s.id===id)}$('footer-hint').textContent=id==='arena'?'WASD / SETAS · ESC VOLTAR':'↑ ↓ SELECIONAR · ENTER CONFIRMAR';if(id==='arena')spawn();else requestAnimationFrame(()=>document.querySelector('#'+id+' button:not([disabled])')?.focus({preventScroll:true}));tone(520)}
function spawn(){const r=Math.max(9,Math.min(26,height*.028,width*.035));bodies=choices.map((n,i)=>({x:width*(i?.67:.33),y:floor()-r,vx:0,vy:0,r,grounded:true,seat:i,color:window.jellyPlayerColor?.(i)||document.querySelector('.j-slot[data-seat="'+i+'"]')?.dataset.jSelectedColor||COLORS[n].color,spriteAtlas:window.jellyPlayerAtlas?.(i)||null,spriteSource:window.jellyLocalBoplAtlas||null,facing:1,animState:'idle',animClock:0,trail:[],trailX:null,trailGrounded:true}))}function floor(){return height*(matchMedia('(pointer:coarse)').matches?.72:.79)}
document.addEventListener('click',e=>{const el=e.target.closest('[data-go],[data-color]');if(!el)return;if(el.dataset.go)show(el.dataset.go);else{const i=Number(el.dataset.color);choices[i]=nextColor(choices[i],Number(el.dataset.dir),choices[1-i]);avatars();tone(620)}});
$('start').addEventListener('click',()=>show('arena'));$('volume').addEventListener('input',e=>{prefs.volume=Number(e.target.value);apply()});$('volume').addEventListener('change',()=>tone());$('sound').addEventListener('change',e=>{prefs.sound=e.target.checked;apply();tone()});$('reduce').addEventListener('change',e=>{prefs.reduce=e.target.checked;apply()});$('defaults').addEventListener('click',()=>{prefs={...DEFAULTS};apply();tone()});$('full').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('footer-hint').textContent='TELA CHEIA INDISPONÍVEL'}});document.addEventListener('fullscreenchange',()=>{$('full').setAttribute('aria-label',document.fullscreenElement?'Sair da tela cheia':'Alternar tela cheia')});
function nav(delta){const list=[...document.querySelectorAll('#'+screen+' button:not([disabled]),#'+screen+' a[href],#'+screen+' input')];const i=list.indexOf(document.activeElement);list[(i+delta+list.length)%list.length]?.focus()}
function back(){show(screen==='arena'?'setup':'home')}
addEventListener('keydown',e=>{if(e.code==='Escape'&&screen!=='home'){e.preventDefault();back();return}if(screen==='arena'){if(['KeyA','KeyD','KeyW','ArrowLeft','ArrowRight','ArrowUp'].includes(e.code)){e.preventDefault();keys.add(e.code)}return}if(e.target instanceof HTMLInputElement)return;if(e.code==='ArrowDown'||e.code==='ArrowUp'){e.preventDefault();nav(e.code==='ArrowDown'?1:-1)}});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear()});for(const btn of document.querySelectorAll('[data-key]')){btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);keys.add(btn.dataset.key)});for(const event of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(event,()=>keys.delete(btn.dataset.key))}
function pads(){try{return [...(navigator.getGamepads?.()||[])].filter(p=>p?.connected&&p.mapping==='standard').slice(0,2)}catch{return[]}}
function padInput(p){return p?{left:p.axes[0]<-.35||p.buttons[14]?.pressed,right:p.axes[0]>.35||p.buttons[15]?.pressed,jump:!!p.buttons[0]?.pressed}:{}}
function menuPad(p){const state=[!!(p?.buttons[12]?.pressed||p?.axes[1]<-.65),!!(p?.buttons[13]?.pressed||p?.axes[1]>.65),!!p?.buttons[0]?.pressed,!!p?.buttons[1]?.pressed];state.forEach((v,i)=>{if(v&&!padPrevious[i]){if(i===0)nav(-1);if(i===1)nav(1);if(i===2)document.activeElement?.click();if(i===3&&screen!=='home')back()}});padPrevious=state}
function blob(x,y,r,color,squash=1){ctx.save();ctx.translate(x,y);ctx.scale(1/squash,squash);ctx.beginPath();ctx.moveTo(-r,r*.55);ctx.bezierCurveTo(-r*1.3,-r*.3,-r*.7,-r*1.04,0,-r);ctx.bezierCurveTo(r*.8,-r*1.05,r*1.18,-r*.12,r,r*.55);ctx.bezierCurveTo(r*.72,r*1.05,-r*.72,r*1.05,-r,r*.55);ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.lineWidth=Math.max(2,r*.045);ctx.strokeStyle='#241b36';ctx.stroke();ctx.fillStyle='#292037';for(const e of [-.3,.3]){ctx.beginPath();ctx.ellipse(e*r,-.15*r,.075*r,.12*r,0,0,Math.PI*2);ctx.fill()}ctx.beginPath();ctx.arc(0,r*.19,r*.13,0,Math.PI);ctx.strokeStyle='#292037';ctx.lineWidth=Math.max(2,r*.034);ctx.lineCap='round';ctx.stroke();ctx.restore()}
// Slime residue: independently colored surface stamps, inspired by the original
// sprite-based slimeTrail objects. Distances and lifetimes are tuned for Jelly.
const TRAIL_LIMIT=160,TRAIL_LIFE=3.4;
const trailTextures=new Map();
function trailTexture(color){
 if(trailTextures.has(color))return trailTextures.get(color);
 const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
 g.fillStyle=color;g.beginPath();g.moveTo(14,51);g.bezierCurveTo(14,27,31,10,53,10);g.bezierCurveTo(75,10,85,31,85,53);g.bezierCurveTo(85,75,67,86,48,86);g.bezierCurveTo(28,86,14,73,14,51);g.fill();
 trailTextures.set(color,c);return c;
}
function updateTrail(b,dt,wasGrounded,reduce=false){
 const marks=b.trail;
 if(reduce){marks.length=0;b.trailX=null;return}
 for(const mark of marks)mark.age+=dt;
 while(marks.length&&marks[0].age>=TRAIL_LIFE)marks.shift();
 if(!b.grounded){b.trailX=null;return}
 const moving=Math.abs(b.vx)>18,spacing=Math.max(2,b.r*.28);
 if(!moving&&wasGrounded){b.trailX=null;return}
 const stamp=(x,landing=false)=>{marks.push({x,age:0,landing,color:b.color,r:b.r});if(marks.length>TRAIL_LIMIT)marks.shift()};
 if(!wasGrounded){stamp(b.x,true);b.trailX=b.x;return}
 if(b.trailX===null){stamp(b.x);b.trailX=b.x;return}
 const dx=b.x-b.trailX,n=Math.min(32,Math.floor(Math.abs(dx)/spacing));
 for(let i=0;i<n;i++){b.trailX+=Math.sign(dx)*spacing;stamp(b.trailX)}
}
function drawTrail(b,f){
 if(!b.trail.length)return;
 ctx.save();ctx.beginPath();ctx.rect(0,f-1,width,height-f+1);ctx.clip();
 for(const p of b.trail){const remain=Math.max(0,1-p.age/TRAIL_LIFE),fade=Math.min(1,remain*2.4);if(!fade)continue;
 const w=p.r*(p.landing?2.6:1.65),h=p.r*(p.landing?.65:.37),tex=trailTexture(p.color);
 ctx.globalAlpha=.76*fade;ctx.drawImage(tex,p.x-w/2,f-h*.19,w,h);
 }ctx.restore();
}
function draw(time){ctx.clearRect(0,0,width,height);ctx.fillStyle='#25213a';ctx.fillRect(0,0,width,height);const mobile=width<650,play=screen==='arena',t=prefs.reduce?0:time*.001;ctx.save();ctx.globalAlpha=.28;for(let i=0;i<8;i++){ctx.beginPath();ctx.arc(width*.8,height*.48,Math.max(width,height)*(.13+i*.09),0,Math.PI*2);ctx.strokeStyle=i%2?'#8d74bc':'#6e5b9c';ctx.lineWidth=1;ctx.stroke()}ctx.restore();if(play){const f=floor();ctx.fillStyle='#3e2e58';ctx.fillRect(0,f,width,height-f);ctx.fillStyle='#c7afea';ctx.fillRect(0,f,width,5);for(const b of bodies)drawTrail(b,f);for(const b of bodies){const source=window.jellyLocalBoplAtlas||null;if(source!==b.spriteSource||(!b.spriteAtlas&&source)){b.spriteSource=source;b.spriteAtlas=window.jellyPlayerAtlas?.(b.seat)||null}const reduced=prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches;let clip=animationFrame(b,reduced),atlas=clip.name==='idle'?b.spriteAtlas:window.jellyPlayerAtlas?.(b.seat,clip.name);if(!atlas&&clip.name==='fall'){clip={name:'air',fw:230,fh:320,cols:5,frame:16,anchor:234};atlas=window.jellyPlayerAtlas?.(b.seat,'air')}if(!atlas){clip=animationFrame({...b,animState:'idle'},reduced);atlas=b.spriteAtlas}if(atlas){const {fw,fh,cols,frame,anchor}=clip,scale=b.r*2.35/130,dw=fw*scale,dh=fh*scale;ctx.save();ctx.translate(b.x,b.y+b.r);if(b.facing<0)ctx.scale(-1,1);ctx.drawImage(atlas,(frame%cols)*fw,Math.floor(frame/cols)*fh,fw,fh,-dw/2,-anchor*scale,dw,dh);ctx.restore()}else blob(b.x,b.y,b.r,b.color,1+Math.min(.1,Math.abs(b.vy)/4000))}return}const x=mobile?width*.86:width*.76,y=mobile?height*.79:height*.62,r=mobile?width*.14:Math.min(width*.115,height*.22);ctx.globalAlpha=mobile?.45:1;ctx.fillStyle='#1d172a';ctx.beginPath();ctx.ellipse(x-r*.45,y+r*.8,r*2,r*.23,0,0,Math.PI*2);ctx.fill();blob(x-r*.9,y+Math.sin(t*1.4)*r*.05,r,'#bd9bfa',1+Math.sin(t*1.6)*.04);blob(x+r*.45,y+r*.2+Math.sin(t*1.8+2)*r*.06,r*.86,'#f8cd89',1+Math.sin(t*1.2+1)*.05);ctx.globalAlpha=1}
function animationFrame(body,reduced=false){
 const t=reduced?0:Math.max(0,body.animClock);
 switch(body.animState){
 case 'run':return {name:'run',fw:292,fh:128,cols:3,frame:Math.floor(t*14)%7,anchor:126};
 case 'jump':return {name:'air',fw:230,fh:320,cols:5,frame:Math.min(8,Math.floor(t*20)),anchor:234};
 case 'fall':{const i=Math.floor(t*20);return i<8?{name:'air',fw:230,fh:320,cols:5,frame:9+i,anchor:234}:{name:'fall',fw:230,fh:320,cols:4,frame:Math.floor((t-.4)*16)%11,anchor:234}}
 case 'land':return {name:'land',fw:377,fh:132,cols:3,frame:Math.min(5,Math.floor(t*24)),anchor:127};
 default:return {name:'idle',fw:189,fh:130,cols:4,frame:Math.floor(t*12)%12,anchor:128};
 }
}
function advanceAnimation(body,dt,wasGrounded){
 if(Math.abs(body.vx)>8)body.facing=body.vx<0?-1:1;
 let next;
 if(!body.grounded)next=body.vy<0?'jump':'fall';
 else if(!wasGrounded)next='land';
 else if(body.animState==='land'&&body.animClock+dt<6/24)next='land';
 else next=Math.abs(body.vx)>18?'run':'idle';
 if(next!==body.animState){body.animState=next;body.animClock=0}else body.animClock+=dt;
}
function loop(now){const dt=Math.min(.033,(now-last)/1000);last=now;const gamepads=pads();if(screen==='arena'){const f=floor();bodies.forEach((b,i)=>{const p=padInput(gamepads[i]),jump=keys.has(i?'ArrowUp':'KeyW')||p.jump;const wasGrounded=b.grounded;step(b,{left:keys.has(i?'ArrowLeft':'KeyA')||p.left,right:keys.has(i?'ArrowRight':'KeyD')||p.right,jump:jump&&!jumpPrev[i]},dt,width,f);advanceAnimation(b,dt,wasGrounded);updateTrail(b,dt,wasGrounded,prefs.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches);jumpPrev[i]=!!jump});}else menuPad(gamepads[0]);draw(now);requestAnimationFrame(loop)}apply();avatars();requestAnimationFrame(loop);