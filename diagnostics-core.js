// Diagnostics are computed on-device; no fingerprinting, uploads or analytics.
export const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export function bytes(v){if(number(v)===null)return 'Indisponível';const units=['B','KiB','MiB','GiB','TiB'];let i=0;while(v>=1024&&i<units.length-1){v/=1024;i++}return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:i?2:0}).format(v)+' '+units[i]}
export function ms(v){return number(v)===null?'Indisponível':Math.round(v).toLocaleString('pt-BR')+' ms'}
export function percent(used,total){return number(used)!==null&&number(total)!==null&&total>0?Math.max(0,Math.min(100,used/total*100)):null}
export function navigationStats(n){return {ttfb:n&&n.responseStart>0?number(n.responseStart-n.startTime):null,dom:n&&n.domContentLoadedEventEnd>0?number(n.domContentLoadedEventEnd-n.startTime):null,load:n&&n.loadEventEnd>0?number(n.loadEventEnd-n.startTime):null,protocol:n?.nextHopProtocol||null}}
export function resourceStats(entries,origin){
 let count=0,transfer=0,decoded=0,cached=0,opaque=0,known=0;
 for(const r of entries){count++;let same=false;try{same=new URL(r.name).origin===origin}catch{}
  if(!same&&!r.transferSize&&!r.decodedBodySize){opaque++;continue}
  known++;transfer+=number(r.transferSize)??0;decoded+=number(r.decodedBodySize)??0;if(r.transferSize===0&&r.decodedBodySize>0)cached++;
 }return {count,transfer:known?transfer:null,decoded:known?decoded:null,cached,opaque};
}
export function frameRate(frames,elapsed){return number(frames)!==null&&elapsed>0?Math.round(frames*1000/elapsed):null}
export function validBuild(v){return !!v&&v.schema===1&&typeof v.builtAt==='string'&&Number.isFinite(Date.parse(v.builtAt))&&Number.isSafeInteger(v.files)&&v.files>=0&&Number.isSafeInteger(v.bytes)&&v.bytes>=0&&['site','assets','games','vendor'].every(k=>Number.isSafeInteger(v.groups?.[k])&&v.groups[k]>=0)&&Object.values(v.groups).reduce((a,b)=>a+b,0)===v.bytes}
