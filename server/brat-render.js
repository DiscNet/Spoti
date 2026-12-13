import {createCanvas,GlobalFonts,loadImage} from '@napi-rs/canvas';
import {createLicensedEmojiSource,licensedEmojiError} from './brat-licensed-emoji.js';
import {readdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const palettes=Object.freeze({white:['#ffffff',[0,0,0]],green:['#8ace00',[0,0,0]],black:['#101010',[255,255,255]]});
const family='VimoBr Brat';
export const BRAT_SIZE=512,BRAT_BLUR=1.5;
let fontReady=false;
function prepareFont(){
 if(fontReady)return;
 const path=require.resolve('@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf');
 if(!GlobalFonts.registerFromPath(path,family))throw Error('Brat font unavailable');
 fontReady=true;
}
export function parseBratQuery(query={}){
 if(typeof query.text!=='string'||query.text.length>600)throw Error('Informe o texto (até 240 caracteres).');
 const text=query.text.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/gu,' ').trim().toLocaleLowerCase('pt-BR');
 if(!text||Array.from(text).length>240)throw Error('Informe o texto (até 240 caracteres).');
 // Legacy size and blur query parameters are ignored to preserve old links.
 const size=BRAT_SIZE,blur=BRAT_BLUR;
 const background=query.background===undefined?'white':query.background;
 if(typeof background!=='string'||!Object.hasOwn(palettes,background))throw Error('Use background=white, green ou black.');
 return {text,size,blur,background};
}
const compressed=.88;
const segmenter=new Intl.Segmenter('und',{granularity:'grapheme'});
export const graphemes=value=>Array.from(segmenter.segment(value),part=>part.segment);
let emojiIndex;
function getEmojiIndex(){
 if(emojiIndex)return emojiIndex;
 const root=join(dirname(require.resolve('emoji-datasource-apple/package.json')),'img','apple','64');
 const files=new Map();
 for(const file of readdirSync(root)){
  if(!/^[0-9a-f]+(?:-[0-9a-f]+)*\.png$/.test(file))continue;
  const key=file.slice(0,-4).split('-').filter(x=>x!=='fe0f').map(x=>Number.parseInt(x,16).toString(16)).join('-');
  files.set(key,join(root,file));
 }
 if(!files.size)throw Error('Emoji assets unavailable');
 return emojiIndex=files;
}
export function emojiKey(value){
 if(value.includes('\ufe0e')||!/[\p{Extended_Pictographic}\p{Emoji_Presentation}\u20e3]/u.test(value))return null;
 return Array.from(value).filter(x=>x!=='\ufe0f').map(x=>x.codePointAt(0).toString(16)).join('-');
}
export function emojiAsset(value){
 const key=emojiKey(value);if(!key)return null;
 return getEmojiIndex().get(key)||null;
}
export function licensedEmojiAsset(value){const key=emojiKey(value);return key?'licensed:'+key:null}
export function splitBratRuns(value,resolveAsset=emojiAsset){
 const runs=[];
 for(const cluster of graphemes(value)){
  const asset=resolveAsset(cluster);
  if(!asset&&emojiKey(cluster))throw licensedEmojiError();
  if(asset)runs.push({text:cluster,asset});
  else if(runs.length&&!runs[runs.length-1].asset)runs[runs.length-1].text+=cluster;
  else runs.push({text:cluster,asset:null});
 }
 return runs;
}
export function layoutBrat(text,size,measure){
 const margin=Math.round(size*.055),width=size-margin*2,height=size-margin*2,words=text.split(' ');
 const trySize=(font,split=false)=>{
  const lineHeight=font*1.02,space=measure(' ',font)*compressed;
  const lines=[];let line=[],used=0;
  const push=()=>{if(line.length)lines.push({words:line,width:used});line=[];used=0};
  for(const word of words){
   let pieces=[word];
   if(measure(word,font)*compressed>width){
    if(!split)return null;
    pieces=[];let part='';
    for(const c of graphemes(word)){if(part&&measure(part+c,font)*compressed>width){pieces.push(part);part=''}part+=c}
    if(part)pieces.push(part);
   }
   for(const piece of pieces){
    const w=measure(piece,font)*compressed;
    if(w>width)return null;
    if(line.length&&used+space+w>width)push();
    used+=(line.length?space:0)+w;line.push({text:piece,width:w});
    if(pieces.length>1)push();
   }
  }
  push();
  if(!lines.length||lines.length*lineHeight>height)return null;
  return {font,lineHeight,lines,margin,width,top:(size-lines.length*lineHeight)/2};
 };
 let lo=8,hi=Math.floor(size*.85),best=null;
 while(lo<=hi){const mid=(lo+hi)>>1,result=trySize(mid);if(result){best=result;lo=mid+1}else hi=mid-1}
 if(!best){lo=5;hi=8;while(lo<=hi){const mid=(lo+hi)>>1,result=trySize(mid,true);if(result){best=result;lo=mid+1}else hi=mid-1}}
 if(!best)throw Error('Texto muito longo para o tamanho selecionado.');
 return best;
}
// Every line starts at the same left margin. Justification distributes only
// the spaces between words; a single word is never centered or stretched.
export function positionBratLine(line,margin,width){
 const total=line.words.reduce((sum,w)=>sum+w.width,0);
 const gap=line.words.length>1?Math.max(0,(width-total)/(line.words.length-1)):0;
 let x=margin;
 return line.words.map(word=>{const placed={...word,x};x+=word.width+gap;return placed});
}
// Two separable box passes approximate a soft Gaussian blur without relying on
// browser filters, platform fonts, or external network requests.
function blurPlane(src,size,radius){
 if(!radius)return;
 const tmp=new Uint8ClampedArray(src.length);
 const window=2*radius+1;
 for(let pass=0;pass<2;pass++){
  for(let y=0;y<size;y++){
   const row=y*size;let sum=0;
   for(let k=-radius;k<=radius;k++)if(k>=0&&k<size)sum+=src[row+k];
   for(let x=0;x<size;x++){tmp[row+x]=sum/window;const a=x-radius,b=x+radius+1;if(a>=0)sum-=src[row+a];if(b<size)sum+=src[row+b]}
  }
  for(let x=0;x<size;x++){
   let sum=0;for(let k=-radius;k<=radius;k++)if(k>=0&&k<size)sum+=tmp[k*size+x];
   for(let y=0;y<size;y++){src[y*size+x]=sum/window;const a=y-radius,b=y+radius+1;if(a>=0)sum-=tmp[a*size+x];if(b<size)sum+=tmp[b*size+x]}
  }
 }
}
// Blur text and color emoji separately; preserve native emoji shading and transparency.
function blurAlpha(pixels,size,radius){
 const src=new Uint8ClampedArray(size*size);
 for(let i=0;i<src.length;i++)src[i]=pixels[i*4+3];
 blurPlane(src,size,radius);
 for(let i=0;i<src.length;i++)pixels[i*4+3]=src[i];
}
// Premultiplied RGB filtering avoids dark halos on transparent emoji edges.
export function blurEmoji(pixels,size,radius){
 if(!radius)return;
 const count=size*size,alpha=new Uint8ClampedArray(count),plane=new Uint8ClampedArray(count);
 for(let i=0;i<count;i++)alpha[i]=pixels[i*4+3];
 blurPlane(alpha,size,radius);
 for(let c=0;c<3;c++){
  for(let i=0;i<count;i++)plane[i]=pixels[i*4+c]*pixels[i*4+3]/255;
  blurPlane(plane,size,radius);
  for(let i=0;i<count;i++)pixels[i*4+c]=alpha[i]?Math.min(255,plane[i]*255/alpha[i]):0;
 }
 for(let i=0;i<count;i++)pixels[i*4+3]=alpha[i];
}
export async function prepareBrat(options,{licensedSource=createLicensedEmojiSource()}={}){
 const {text,background}=options,size=BRAT_SIZE,blur=BRAT_BLUR;prepareFont();
 const layer=createCanvas(size,size),ctx=layer.getContext('2d');
 let measuredFont=0;
 const fontSpec=n=>n+'px "'+family+'"';
 const runsCache=new Map();let images=new Map();
 const resolveAsset=licensedSource?licensedEmojiAsset:emojiAsset;
 const runs=s=>{if(!runsCache.has(s))runsCache.set(s,splitBratRuns(s,resolveAsset));return runsCache.get(s)};
 const assets=[...new Set(runs(text).filter(part=>part.asset).map(part=>part.asset))];
 if(licensedSource){
  images=await licensedSource.load(assets.map(a=>a.slice(9)));
  if(assets.some(a=>!images.has(a)))throw licensedEmojiError();
 }else for(const asset of assets)images.set(asset,await loadImage(asset));
 const emojiAdvance=n=>n*.98/compressed;
 const measure=(s,n)=>{if(measuredFont!==n){ctx.font=fontSpec(n);measuredFont=n}return runs(s).reduce((sum,part)=>sum+(part.asset?emojiAdvance(n):ctx.measureText(part.text).width),0)};
 const emojiLayer=images.size?createCanvas(size,size):null,emojiCtx=emojiLayer?.getContext('2d');
 if(emojiCtx){emojiCtx.imageSmoothingEnabled=true;emojiCtx.imageSmoothingQuality='high'}
 const finalLayout=layoutBrat(text,size,measure);
 const wordCount=finalLayout.lines.reduce((sum,line)=>sum+line.words.length,0);
 function draw(visible=wordCount,frameText=text){
 // Recalculate the full layout for each accumulated prefix, reusing loaded glyphs.
 // Reset font tracking because the previous draw may have changed the canvas font.
 measuredFont=0;
 const {font,lineHeight,lines,margin,width,top}=frameText===text?finalLayout:layoutBrat(frameText,size,measure);
 ctx.clearRect(0,0,size,size);emojiCtx?.clearRect(0,0,size,size);
 ctx.font=fontSpec(font);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.direction='ltr';
 const metrics=ctx.measureText('Ágj'),ascent=metrics.actualBoundingBoxAscent||font*.78,descent=metrics.actualBoundingBoxDescent||font*.2;
 let placed=0;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],baseline=top+i*lineHeight+(lineHeight-ascent-descent)/2+ascent;
  for(const word of positionBratLine(line,margin,width)){
   if(placed++>=visible)continue;
   let x=word.x;
   for(const part of runs(word.text)){
    if(part.asset){
     const edge=font*.94;
     const image=images.get(part.asset);
     // A complete grapheme is a single square inline object, not a split glyph.
     emojiCtx.drawImage(image,x+(font*.98-edge)/2,top+i*lineHeight+(lineHeight-edge)/2,edge,edge);
     x+=emojiAdvance(font)*compressed;
    }else{
     ctx.save();ctx.translate(x,baseline);ctx.scale(compressed,1);ctx.fillText(part.text,0,0);ctx.restore();
     x+=ctx.measureText(part.text).width*compressed;
    }
   }
  }
 }
 const pixels=ctx.getImageData(0,0,size,size);
 const radius=blur===0?0:Math.max(1,Math.round(blur*size/512));
 blurAlpha(pixels.data,size,radius);
 const [bg,ink]=palettes[background];
 for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=ink[0];pixels.data[i+1]=ink[1];pixels.data[i+2]=ink[2]}
 ctx.putImageData(pixels,0,0);
 const canvas=createCanvas(size,size),out=canvas.getContext('2d');out.fillStyle=bg;out.fillRect(0,0,size,size);out.drawImage(layer,0,0);
 if(emojiLayer){
  const colorPixels=emojiCtx.getImageData(0,0,size,size);
  // Fixed, softer blur for both bundled Apple and private licensed assets.
  blurEmoji(colorPixels.data,size,Math.max(1,radius-1));
  emojiCtx.putImageData(colorPixels,0,0);out.drawImage(emojiLayer,0,0);
 }
 return canvas;
 }
 return {size,wordCount,draw,drawPrefix:prefix=>draw(Infinity,prefix)};
}
export async function renderBrat(options,dependencies){
 const prepared=await prepareBrat(options,dependencies);
 return prepared.draw().encode('png');
}
