// Independent pointer input for each local touch device. No keyboard emulation.
export const TOUCH_DEADZONE=.18;
export function joystickVector(dx,dy,radius,deadzone=TOUCH_DEADZONE){
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||!(radius>0))return {x:0,y:0,knobX:0,knobY:0};
 const length=Math.hypot(dx,dy);
 if(!length)return {x:0,y:0,knobX:0,knobY:0};
 const t=Math.min(1,length/radius),m=t<=deadzone?0:(t-deadzone)/(1-deadzone),nx=dx/length,ny=dy/length;
 return {x:nx*m,y:ny*m,knobX:nx*t*radius,knobY:ny*t*radius};
}
export const TOUCH_ACTIONS=Object.freeze(['jump','slot0','slot1','slot2']);
export class TouchState{
 constructor(){this.stick=null;this.x=0;this.y=0;this.held=new Map();this.taps=new Set()}
 press(pointer,action){if(!TOUCH_ACTIONS.includes(action)||this.held.has(pointer))return false;this.held.set(pointer,action);this.taps.add(action);return true}
 release(pointer){this.held.delete(pointer)}
 active(action){return this.taps.has(action)||[...this.held.values()].includes(action)}
 read(){
  const x=Math.round(this.x*1000)/1000,y=Math.round(this.y*1000)/1000,move={x,y};
  return {left:x<-.12,right:x>.12,up:y<-.12,down:y>.12,jump:this.active('jump'),slots:[0,1,2].map(i=>this.active('slot'+i)),move,direction:x||y?move:null}
 }
 consume(){this.taps.clear()}
 clear(){this.stick=null;this.x=this.y=0;this.held.clear();this.taps.clear()}
}
export function createTouchControls(root){
 const entries=[...root.querySelectorAll('[data-touch-device]')].map(panel=>{
  const state=new TouchState(),base=panel.querySelector('.j-stick'),knob=base.querySelector('.j-stick-knob'),buttons=[...panel.querySelectorAll('[data-touch-action]')];
  const capture=(el,id)=>{try{el.setPointerCapture(id)}catch{}};
  const paint=()=>{for(const b of buttons)b.classList.toggle('pressed',[...state.held.values()].includes(b.dataset.touchAction))};
  function move(e){
   if(state.stick!==e.pointerId)return;
   const rect=base.getBoundingClientRect(),radius=Math.max(1,rect.width*.32);
   const v=joystickVector(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2,radius);
   state.x=v.x;state.y=v.y;knob.style.transform='translate('+v.knobX+'px,'+v.knobY+'px)';e.preventDefault()
  }
  function stop(e){if(state.stick!==e.pointerId)return;state.stick=null;state.x=state.y=0;knob.style.transform='';base.classList.remove('dragging')}
  base.addEventListener('pointerdown',e=>{if(panel.hidden||state.stick!==null||e.button!==0)return;state.stick=e.pointerId;capture(base,e.pointerId);base.classList.add('dragging');move(e)});
  base.addEventListener('pointermove',move);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])base.addEventListener(event,stop);
  for(const button of buttons){
   button.addEventListener('pointerdown',e=>{if(panel.hidden||e.button!==0)return;e.preventDefault();if(state.press(e.pointerId,button.dataset.touchAction)){capture(button,e.pointerId);paint()}});
   for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,e=>{state.release(e.pointerId);if(event==='pointercancel')state.taps.delete(button.dataset.touchAction);paint()})
  }
  function clear(){
   const stick=state.stick,held=[...state.held.keys()];state.clear();
   for(const id of [stick,...held])if(id!==null){for(const el of [base,...buttons])try{if(el.hasPointerCapture(id))el.releasePointerCapture(id)}catch{}}
   knob.style.transform='';base.classList.remove('dragging');paint()
  }
  return {id:panel.dataset.touchDevice,panel,state,clear}
 });
 let activeKey='';
 root.addEventListener('contextmenu',e=>e.preventDefault());
 const clear=()=>entries.forEach(e=>e.clear());
 window.addEventListener('blur',clear);
 window.addEventListener('pagehide',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 return {
  sync(devices,enabled){
   const ids=enabled?devices.filter(id=>typeof id==='string'&&id.startsWith('touch:')):[];
   const key=ids.join(',');if(key===activeKey)return;activeKey=key;
   root.hidden=!ids.length;root.classList.toggle('dual',ids.length>1);
   for(const e of entries){const visible=ids.includes(e.id);if(!visible)e.clear();e.panel.hidden=!visible}
  },
  read(id){return entries.find(e=>e.id===id)?.state.read()||null},
  consume(id){entries.find(e=>e.id===id)?.state.consume()},
  clear
 }
}
