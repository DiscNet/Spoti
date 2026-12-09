// The picker reads the current enabled abilities from the lobby DOM.
// Random is an action, never an equipped ability or network protocol value.
export const RANDOM_ABILITY=14;
export function pickRandomAbility(enabled,loadout,slot,rng=Math.random){
 if(!Array.isArray(enabled)||!Array.isArray(loadout)||!Number.isInteger(slot)||slot<0||slot>=loadout.length)return null;
 const occupied=new Set(loadout.filter((_,i)=>i!==slot));
 let pool=[...new Set(enabled)].filter(id=>Number.isSafeInteger(id)&&id>0&&id!==RANDOM_ABILITY&&!occupied.has(id));
 if(!pool.length)return null;
 // A second click rerolls to another valid ability when possible.
 const alternatives=pool.filter(id=>id!==loadout[slot]);
 if(alternatives.length)pool=alternatives;
 const n=rng();if(!Number.isFinite(n))return null;
 return pool[Math.min(pool.length-1,Math.max(0,Math.floor(n*pool.length)))];
}
