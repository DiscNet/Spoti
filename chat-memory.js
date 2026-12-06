// Local, deterministic retrieval. No separate model call and no cross-chat sharing.
const stop=new Set('a o os as um uma de do da dos das em no na nos nas por para com que e ou se eu me meu minha voce isso esse essa este esta sobre como qual quais foi ser tem tenho mais muito ao aos ja nao sim the and for with this that what how is are'.split(' '));
export const MAX_RECENT=12,MAX_MEMORY=6,MAX_ENCODED_CONTEXT=4800;
export function tokens(s){return new Set(String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z0-9]{3,}/g)?.filter(x=>!stop.has(x))||[])}
const bounded=(m,i)=>({role:m.role,content:m.content.slice(0,1800),index:i});
const encoded=v=>new URLSearchParams({text:JSON.stringify(v)}).toString().length;
export function buildContext(history,useMemory=true){
 const source=history.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string'&&m.content.trim());
 const last=source.at(-1);if(!last||last.role!=='user')return {messages:[],memory:[]};
 const messages=[bounded(last,source.length-1)],memory=[];
 const result={messages,memory};
 const fits=()=>encoded(result)<=MAX_ENCODED_CONTEXT;
 // Preserve the full recent request; older replies can be abbreviated.
 const latestWords=tokens(last.content);
 for(let i=source.length-2;i>=Math.max(0,source.length-6);i--){
  const item=bounded(source[i],i);item.content=item.content.slice(0,900);messages.unshift(item);
  if(!fits()){messages.shift();break}
 }
 if(useMemory){
  const boundary=messages[0].index;
  const candidates=[];
  for(let i=0;i<boundary;i++){
   const m=source[i];if(m.role!=='user')continue;
   const words=tokens(m.content);let overlap=0;for(const w of latestWords)if(words.has(w))overlap++;
   const explicit=/\b(lembre|memorize|guarde|meu nome|minha prefer[eê]ncia|prefiro|meu projeto|remember|my name)\b/i.test(m.content);
   if(overlap||explicit)candidates.push({i,score:overlap*3+(explicit?5:0)+i/Math.max(1,boundary)});
  }
  candidates.sort((a,b)=>b.score-a.score);
  for(const {i} of candidates){if(memory.length>=MAX_MEMORY)break;const item=bounded(source[i],i);item.content=item.content.slice(0,650);memory.push(item);if(!fits())memory.pop()}
 }
 // Use remaining space for nearby messages, without duplicating retrieved items.
 for(let i=messages[0].index-1;i>=0&&messages.length<MAX_RECENT;i--){
  if(memory.some(m=>m.index===i))continue;
  const item=bounded(source[i],i);item.content=item.content.slice(0,650);messages.unshift(item);if(!fits()){messages.shift();break}
 }
 memory.sort((a,b)=>a.index-b.index);
 return result;
}
