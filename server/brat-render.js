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
// Original high-resolution shaded expressions, independent of platform emoji fonts.
const shadedFaces=new Set(['1f621','1f620','1f610','1f611','1f612','1f614','1f615','1f641','1f642','1f60a','1f603','1f604','1f600']);
function createShadedFace(code){
 const c=createCanvas(256,256),g=c.getContext('2d');g.scale(2.56,2.56);
 const angry=code==='1f621'||code==='1f620',rage=code==='1f621';
 const grad=g.createLinearGradient(0,3,0,97);
 grad.addColorStop(0,rage?'#ffb33e':'#ffe780');grad.addColorStop(.31,rage?'#ffd173':'#ffdb59');grad.addColorStop(.66,rage?'#ff8b24':'#ffbf26');grad.addColorStop(1,rage?'#e94c04':'#ed8c08');
 g.beginPath();g.arc(50,50,47.5,0,Math.PI*2);g.fillStyle=grad;g.fill();
 const shine=g.createRadialGradient(38,19,1,45,43,51);shine.addColorStop(0,'rgba(255,250,210,.24)');shine.addColorStop(1,'rgba(255,180,0,0)');g.fillStyle=shine;g.fill();
 g.strokeStyle=rage?'#ee7918':'#edac20';g.lineWidth=1.1;g.stroke();
 const ink=rage?'#763316':'#633909';g.fillStyle=ink;g.strokeStyle=ink;g.lineCap='round';g.lineJoin='round';
 const closed=code==='1f611'||code==='1f614'||code==='1f60a'||code==='1f604';
 for(const x of [34,66]){
  g.beginPath();
  if(closed){g.lineWidth=3.7;g.moveTo(x-6,54);g.quadraticCurveTo(x,code==='1f614'?59:47,x+6,54);g.stroke()}
  else{g.ellipse(x,56,4.9,8.1,0,0,Math.PI*2);g.fill()}
 }
 if(angry){g.lineWidth=4.3;g.beginPath();g.moveTo(21,43);g.quadraticCurveTo(30,41,41,51);g.moveTo(79,43);g.quadraticCurveTo(70,41,59,51);g.stroke()}
 else if(['1f612','1f615','1f614'].includes(code)){g.lineWidth=2.6;g.beginPath();g.moveTo(25,42);g.quadraticCurveTo(34,38,41,42);g.moveTo(59,42);g.quadraticCurveTo(66,38,75,42);g.stroke()}
 g.beginPath();
 if(['1f600','1f603','1f604'].includes(code)){g.moveTo(30,64);g.quadraticCurveTo(50,72,70,64);g.quadraticCurveTo(67,88,50,88);g.quadraticCurveTo(33,88,30,64);g.fill();g.save();g.clip();g.fillStyle='#fffdf4';g.fillRect(28,64,44,8);g.restore()}
 else if(['1f642','1f60a'].includes(code)){g.lineWidth=3.6;g.moveTo(37,69);g.quadraticCurveTo(50,82,63,69);g.stroke()}
 else if(['1f610','1f611'].includes(code)){g.lineWidth=3.6;g.moveTo(39,73);g.lineTo(61,73);g.stroke()}
 else if(code==='1f615'||code==='1f612'){g.lineWidth=4;g.moveTo(38,76);g.lineTo(62,69);g.stroke()}
 else{g.lineWidth=4.5;g.moveTo(37,77);g.quadraticCurveTo(50,63,63,77);g.stroke()}
 return c;
}
let emojiIndex;
function getEmojiIndex(){
 if(emojiIndex)return emojiIndex;
 const root=join(dirname(require.resolve('emoji-datasource-google/package.json')),'img','google','64');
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
 return shadedFaces.has(key)?'brat-face:'+key:getEmojiIndex().get(key)||null;
}
export function licensedEmojiAsset(value){const key=emojiKey(value);return key?'licensed:'+key:null}
export function splitBratRuns(value,resolveAsset=emojiAsset){
 const runs=[];
 for(const cluster of graphemes(value)){
  const asset=resolveAsset(cluster);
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
// Text and emoji layers are blurred independently; use premultiplied color to avoid dark fringes.
function blurAlpha(pixels,size,radius){
 const src=new Uint8ClampedArray(size*size);
 for(let i=0;i<src.length;i++)src[i]=pixels[i*4+3];
 blurPlane(src,size,radius);
 for(let i=0;i<src.length;i++)pixels[i*4+3]=src[i];
}
function blurEmoji(pixels,size,radius){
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
export async function renderBrat(options,{licensedSource=createLicensedEmojiSource()}={}){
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
 }else for(const asset of assets)images.set(asset,asset.startsWith('brat-face:')?createShadedFace(asset.slice(10)):await loadImage(asset));
 const emojiAdvance=n=>n*.98/compressed;
 const measure=(s,n)=>{if(measuredFont!==n){ctx.font=fontSpec(n);measuredFont=n}return runs(s).reduce((sum,part)=>sum+(part.asset?emojiAdvance(n):ctx.measureText(part.text).width),0)};
 const emojiLayer=images.size?createCanvas(size,size):null,emojiCtx=emojiLayer?.getContext('2d');
 if(emojiCtx){emojiCtx.imageSmoothingEnabled=true;emojiCtx.imageSmoothingQuality='high'}
 const layout=layoutBrat(text,size,measure),{font,lineHeight,lines,margin,width,top}=layout;
 ctx.font=fontSpec(font);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.direction='ltr';
 const metrics=ctx.measureText('Ágj'),ascent=metrics.actualBoundingBoxAscent||font*.78,descent=metrics.actualBoundingBoxDescent||font*.2;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],baseline=top+i*lineHeight+(lineHeight-ascent-descent)/2+ascent;
  for(const word of positionBratLine(line,margin,width)){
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
 if(emojiLayer){const colorPixels=emojiCtx.getImageData(0,0,size,size);blurEmoji(colorPixels.data,size,licensedSource?0:Math.max(1,radius-1));emojiCtx.putImageData(colorPixels,0,0);out.drawImage(emojiLayer,0,0);}
 return canvas.encode('png');
}
