// A random slot is a persistent lobby choice; resolve it once per round.
export const RANDOM_ABILITY=14;
export function resolveRoundLoadout(enabled,selection,rng=Math.random){
 const pool=[...new Set(enabled)].filter(id=>Number.isSafeInteger(id)&&id>0&&id!==RANDOM_ABILITY);
 const available=new Set(pool);
 return Array.from({length:3},(_,i)=>{
  const id=selection?.[i];
  if(id!==RANDOM_ABILITY)return available.has(id)?id:null;
  if(!pool.length)return null;
  const n=rng();if(!Number.isFinite(n))return null;
  return pool[Math.max(0,Math.min(pool.length-1,Math.floor(n*pool.length)))];
 });
}
