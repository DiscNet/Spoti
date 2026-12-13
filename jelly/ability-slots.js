// Cooldowns and input edges belong to equipped slots, not ability IDs.
// One cast owns the character at a time; other slots continue recharging.
export function abilityInProgress(b){
 if(b.action&&b.action.slot===b.activeAbilitySlot)return true;
 switch(b.loadout?.[b.activeAbilitySlot]){
  case 3:return !!b.dash;
  case 9:return b.carryPhase==='enter'||b.carryPhase==='channel';
  case 15:return b.spikePhase==='cast'||b.spikePhase==='recover';
  case 21:return Number.isInteger(b.formState)&&b.formState>=0&&b.formState<=3;
  case 18:return !!b.magnetPhase&&b.magnetPhase!=='idle';
  case 16:return b.bowPhase==='draw'||b.bowPhase==='release';
  case 24:return ['enter','fly','return'].includes(b.rocketPhase);
  case 25:return Number.isFinite(b.holeClock)&&b.holeClock>=0;
  case 26:return ['enter','aim','fire'].includes(b.growthPhase);
  default:return false;
 }
}
export function beginAbilityTick(b,buttons,dt,blocked=false){
 b.slotCooldowns=Array.from({length:3},(_,i)=>Math.max(0,(b.slotCooldowns?.[i]||0)-dt));
 const held=Array.from({length:3},(_,i)=>!!buttons?.[i]);
 const edges=held.map((v,i)=>v&&!b.slotHeld?.[i]);
 b.slotHeld=held;b.abilityPressed=false;
 if(abilityInProgress(b))return;
 b.activeAbilitySlot=null;
 if(blocked)return;
 const i=edges.findIndex((pressed,i)=>pressed&&b.loadout?.[i]!=null&&b.slotCooldowns[i]===0);
 if(i>=0){b.activeAbilitySlot=i;b.abilityPressed=true}
}
export function abilityHeld(b,id){
 const i=b.activeAbilitySlot;
 return Number.isInteger(i)&&b.loadout?.[i]===id&&!!b.slotHeld?.[i];
}
export function chargeAbilitySlot(b,id,seconds){
 const i=b.activeAbilitySlot;
 if(!Number.isInteger(i)||i<0||i>2||b.loadout?.[i]!==id||!Number.isFinite(seconds)||seconds<0)return false;
 b.slotCooldowns??=[0,0,0];b.slotCooldowns[i]=seconds;return true;
}
export function slotAbilityBusy(b,i){return (b.slotCooldowns?.[i]||0)>0||(b.activeAbilitySlot===i&&abilityInProgress(b))}
