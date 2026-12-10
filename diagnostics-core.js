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

export function segments(values){const nums=values.map(number);if(nums.some(v=>v===null))return null;const total=nums.reduce((a,b)=>a+b,0);if(total<=0)return null;return nums.map(v=>100*v/total)}
export function barRatios(values){const nums=values.map(number),max=Math.max(0,...nums.filter(v=>v!==null));return nums.map(v=>v===null?null:max>0?100*v/max:0)}
export function resourceGroups(entries,origin){
 const groups={Scripts:0,Estilos:0,Imagens:0,Mídia:0,API:0,Outros:0};let known=0;
 for(const r of entries){let same=false;try{same=new URL(r.name).origin===origin}catch{}if(!same&&!r.transferSize&&!r.decodedBodySize)continue;const size=number(r.transferSize);if(size===null)continue;known++;const type=r.initiatorType||'',k=type==='script'?'Scripts':type==='css'||type==='link'&&/\.css(?:[?#]|$)/i.test(r.name)?'Estilos':type==='img'||type==='image'?'Imagens':['audio','video'].includes(type)?'Mídia':['fetch','xmlhttprequest'].includes(type)?'API':'Outros';groups[k]+=size}
 return known?groups:null
}
export function seriesPoints(values,width,height){const nums=values.map(number);if(!nums.length||nums.some(v=>v===null))return [];const top=Math.max(1,...nums);return nums.map((v,i)=>[i*width/Math.max(1,nums.length-1),height-2-v/top*(height-4)])}

export function isDiagnosticsRoute(path){return /^\/diagnostico\/?$/.test(path)}
export function ringArcs(values){const parts=segments(values);if(!parts)return null;let offset=0;return parts.map(p=>{const arc={length:p,offset:-offset};offset+=p;return arc})}
export function sampleIndex(value,length){return length>0?Math.max(0,Math.min(length-1,Math.round(Number(value)||0))):-1}
