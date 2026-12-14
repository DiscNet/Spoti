// Logical actions are independent of device codes and equipped ability IDs.
export const BINDING_STORAGE='vimo:jelly:keyboard-mouse:v1';
export const ACTIONS=Object.freeze([['left','Mover à esquerda'],['right','Mover à direita'],['up','Mover para cima'],['down','Mover para baixo'],['jump','Pular'],['slot1','Habilidade 1'],['slot2','Habilidade 2'],['slot3','Habilidade 3']].map(Object.freeze));
export const DEFAULT_BINDINGS=Object.freeze(Object.fromEntries(Object.entries({
 left:['KeyA',null],right:['KeyD',null],up:['KeyW',null],down:['KeyS',null],jump:['Space',null],
 slot1:['Mouse0','KeyQ'],slot2:['Mouse2','KeyE'],slot3:['Mouse1','KeyR']
}).map(([action,codes])=>[action,Object.freeze(codes)])));
export const SECONDARY_BINDINGS=Object.freeze({left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown',jump:'Enter',slot1:'KeyP',slot2:'KeyO',slot3:'KeyL'});
const reserved=new Set(Object.values(SECONDARY_BINDINGS));
export function validBinding(code){
 return typeof code==='string'&&!reserved.has(code)&&/^(?:Mouse[012]|Key[A-Z]|Digit[0-9]|Numpad[0-9]|Numpad(?:Add|Subtract|Multiply|Divide|Decimal)|Space|Shift(?:Left|Right)|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|IntlBackslash|IntlRo|IntlYen)$/.test(code);
}
export function defaultBindings(){return Object.fromEntries(ACTIONS.map(([action])=>[action,[...DEFAULT_BINDINGS[action]]]));}
export function normalizeBindings(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return defaultBindings();
 const out={},seen=new Set();
 for(const [action] of ACTIONS){
  const pair=value[action];
  if(!Array.isArray(pair)||pair.length!==2||!validBinding(pair[0])||pair[1]!==null&&!validBinding(pair[1]))return defaultBindings();
  for(const code of pair){if(code===null)continue;if(seen.has(code))return defaultBindings();seen.add(code)}
  out[action]=[...pair];
 }
 return out;
}
export function changeBinding(bindings,action,index,code){
 if(!Object.hasOwn(DEFAULT_BINDINGS,action)||![0,1].includes(index))return {ok:false,reason:'Ação inválida.'};
 if(code===null&&index===0)return {ok:false,reason:'Mantenha um atalho principal para cada ação.'};
 if(code!==null&&!validBinding(code))return {ok:false,reason:reserved.has(code)?'Esta tecla está reservada ao segundo teclado.':'Este botão ou tecla não pode ser usado.'};
 for(const [other,label] of ACTIONS)for(let i=0;i<2;i++){
  if(code!==null&&bindings[other][i]===code&&(other!==action||i!==index))return {ok:false,reason:'Já atribuído a '+label+'. Escolha outro botão.'};
 }
 return {ok:true,bindings:{...bindings,[action]:bindings[action].map((value,i)=>i===index?code:value)}};
}
export function bindingLabel(code){
 if(code===null)return '—';
 const names={Mouse0:'Mouse esquerdo',Mouse1:'Mouse central',Mouse2:'Mouse direito',Space:'Espaço',ShiftLeft:'Shift esquerdo',ShiftRight:'Shift direito',Backquote:'\u0060',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',IntlBackslash:'<>',IntlRo:'Intl Ro',IntlYen:'Intl Yen'};
 return names[code]||code.replace(/^Key|^Digit/,'').replace(/^Numpad/,'Num ');
}
export class KeyboardMouseState{
 constructor(){this.held=new Set();this.taps=new Set()}
 press(code){if(!this.held.has(code)){this.held.add(code);this.taps.add(code)}}
 release(code){this.held.delete(code)}
 active(code,includeTap=false){return code!=null&&(this.held.has(code)||includeTap&&this.taps.has(code))}
 action(bindings,action,includeTap=false){return bindings[action].some(code=>this.active(code,includeTap))}
 consume(){this.taps.clear()}
 clear(){this.held.clear();this.taps.clear()}
}
export function readKeyboardActions(state,bindings,secondary=false){
 const active=(action,tap=false)=>secondary?state.active(SECONDARY_BINDINGS[action],tap):state.action(bindings,action,tap);
 return {left:active('left'),right:active('right'),up:active('up'),down:active('down'),jump:active('jump',true),slots:['slot1','slot2','slot3'].map(action=>active(action,true))};
}
export function usesBinding(bindings,code){return ACTIONS.some(([action])=>bindings[action].includes(code))}
