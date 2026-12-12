import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function parseColor(s){
 if(s[0]==='#'){let h=s.slice(1);if(h.length===3||h.length===4)h=[...h].map(v=>v+v).join('');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6),16)/255:1]}
 const v=s.match(/[\d.]+%?/g);if(!v||v.length<3||v.length>4)return null;
 return [0,1,2].map(i=>v[i].endsWith('%')?parseFloat(v[i])*2.55:parseFloat(v[i])).concat(v[3]?(v[3].endsWith('%')?parseFloat(v[3])/100:parseFloat(v[3])):1);
}
function hsl([R,G,B]){
 const [r,g,b]=[R,G,B].map(x=>clamp(x/255)),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
 let h=0;if(d){h=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;h*=60}
 return [h,d?d/(1-Math.abs(2*l-1)):0,l,d];
}
function rgb(h,s,l){
 h=((h%360)+360)%360;const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(h/60%2-1)),m=l-c/2;
 const t=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return t.map(v=>v+m)
}
const lum=a=>a.slice(0,3).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
export function accentColor(value,accent){
 const parsed=parseColor(value);if(!parsed)return null;
 const [h,s,l,d]=hsl(parsed);
 // Recolor violet chroma, not reds, greens, neutrals, warning or success colors.
 if(h<250||h>315||s<.055||d<.011||parsed[3]===0)return null;
 const hue=(accent==='green'?151:343)+(h-280)*.27,sat=s*(accent==='green'?.78:.84);
 const target=lum(parsed.map((v,i)=>i<3?v/255:v));let low=0,high=1;
 for(let i=0;i<18;i++){const mid=(low+high)/2;if(lum(rgb(hue,sat,mid))<target)low=mid;else high=mid}
 const channels=rgb(hue,sat,(low+high)/2).map(v=>Math.round(clamp(v)*255));
 return 'rgba('+channels.join(',')+','+Number(clamp(parsed[3]).toFixed(4))+')';
}
const colorRE=/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![\w-])|\brgba?\(\s*\d+(?:\.\d+)?%?\s*[, ]\s*\d+(?:\.\d+)?%?\s*[, ]\s*\d+(?:\.\d+)?%?(?:\s*[,/]\s*(?:\d*\.?\d+)%?)?\s*\)/gi;
export function rewriteAccentCSS(css,tokens){
 function declaration(segment){
  // Comments preceding a declaration must not prevent it from being themed.
  const m=segment.match(/^((?:\s|\/\*[\s\S]*?\*\/)*(?:--[\w-]+|[\w-]+)\s*:\s*)([\s\S]*)$/);if(!m)return segment;
  const prop=m[1].replace(/\/\*[\s\S]*?\*\//g,'').trim().split(':')[0];
  if(!/^(?:--[\w-]+|color|background(?:-color|-image)?|border(?:-[\w-]+)?|outline(?:-color)?|box-shadow|text-shadow|fill|stroke|stop-color|flood-color|lighting-color|accent-color|caret-color|scrollbar-color|text-decoration-color|filter|backdrop-filter|-webkit-backdrop-filter)$/.test(prop))return segment;
  // Protect only the URL, comments and quoted spans, not the other layers of a background.
  // This handles url("..."), url('...'), and unquoted URLs including escaped parentheses.
  const value=m[2],protectedSpans=/url\s*\(\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:\\.|[^)\\])*)\s*\)|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gi;
  const convert=part=>part.replace(colorRE,v=>{
   const green=accentColor(v,'green'),wine=accentColor(v,'wine');if(!green||!wine)return v;
   const key='--vimo-tone-'+createHash('sha256').update(v.toLowerCase()).digest('hex').slice(0,12);
   tokens.set(key,{green,wine});return 'var('+key+','+v+')'
  });
  let out='',last=0;
  for(const span of value.matchAll(protectedSpans)){out+=convert(value.slice(last,span.index))+span[0];last=span.index+span[0].length}
  return m[1]+out+convert(value.slice(last));
 }
 let result='',start=0,quote='',paren=0,comment=false;
 for(let i=0;i<css.length;i++){const c=css[i],n=css[i+1];
  if(comment){if(c==='*'&&n==='/'){comment=false;i++}continue}
  if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue}
  if(c==='/'&&n==='*'){comment=true;i++;continue}
  if(c==='"'||c==="'"){quote=c;continue}
  if(c==='('||c==='['){paren++;continue}if(c===')'||c===']'){paren=Math.max(0,paren-1);continue}
  if(!paren&&(c===';'||c==='}'||c==='{')){
   const segment=css.slice(start,i);result+=(c==='{'?segment:declaration(segment))+c;start=i+1;
  }
 }
 return result+css.slice(start)
}
export async function compileAccentStyles(out){
 const tokens=new Map(),changed=new Map();
 for(const entry of (await readdir(out,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  if(!entry.isFile()||!entry.name.endsWith('.css')||entry.name==='accent-palette.css')continue;
  const file=join(out,entry.name),source=await readFile(file,'utf8'),css=rewriteAccentCSS(source,tokens);
  if(css!==source){await writeFile(file,css);changed.set(entry.name,createHash('sha256').update(css).digest('hex').slice(0,12))}
 }
 const palette=join(out,'accent-palette.css');let css=await readFile(palette,'utf8');
 for(const accent of ['green','wine'])css+='\nhtml[data-vimo-accent="'+accent+'"]{'+[...tokens].map(([key,v])=>key+':'+v[accent]+';').join('')+'}\n';
 await writeFile(palette,css);changed.set('accent-palette.css',createHash('sha256').update(css).digest('hex').slice(0,12));
 // Invalidate all transformed CSS in clients without changing existing version parameters.
 for(const entry of await readdir(out,{withFileTypes:true})){
  if(!entry.isFile()||!entry.name.endsWith('.html'))continue;
  const file=join(out,entry.name),html=await readFile(file,'utf8');
  await writeFile(file,html.replace(/(<link\b[^>]*\bhref=")(\/?)([\w.-]+\.css)([^"]*)(")/gi,(all,a,slash,name,query,end)=>changed.has(name)?a+slash+name+query+(query.includes('?')?'&amp;':'?')+'palette='+changed.get(name)+end:all));
 }
 console.log('Accent palette: '+tokens.size+' optical color tokens, '+changed.size+' stylesheets');
}
