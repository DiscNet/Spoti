import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const palettes=Object.freeze({white:['#ffffff',[0,0,0]],green:['#8ace00',[0,0,0]],black:['#101010',[255,255,255]]});
const family='VimoBr Brat';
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
 const number=(value,fallback,min,max,integer=false)=>{
  if(value===undefined)return fallback;
  if(typeof value!=='string'||!/^\d+(?:\.\d+)?$/.test(value))throw Error('Parâmetro numérico inválido.');
  const n=Number(value);if(!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n))throw Error('Parâmetro numérico fora do limite.');return n
 };
 const size=number(query.size,512,256,1024,true),blur=number(query.blur,1.5,0,5);
 const background=query.background===undefined?'white':query.background;
 if(typeof background!=='string'||!Object.hasOwn(palettes,background))throw Error('Use background=white, green ou black.');
 return {text,size,blur,background};
}
const compressed=.88;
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
    for(const c of Array.from(word)){if(part&&measure(part+c,font)*compressed>width){pieces.push(part);part=''}part+=c}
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
function blurAlpha(pixels,size,radius){
 if(!radius)return;
 let src=new Uint8ClampedArray(size*size),tmp=new Uint8ClampedArray(src.length);
 for(let i=0;i<src.length;i++)src[i]=pixels[i*4+3];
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
 for(let i=0;i<src.length;i++)pixels[i*4+3]=src[i];
}
export async function renderBrat(options){
 const {text,size,blur,background}=options;prepareFont();
 const layer=createCanvas(size,size),ctx=layer.getContext('2d');
 let measuredFont=0;
 const fontSpec=n=>n+'px "'+family+'"';
 const measure=(s,n)=>{if(measuredFont!==n){ctx.font=fontSpec(n);measuredFont=n}return ctx.measureText(s).width};
 const layout=layoutBrat(text,size,measure),{font,lineHeight,lines,margin,width,top}=layout;
 ctx.font=fontSpec(font);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.direction='ltr';
 const metrics=ctx.measureText('Ágj'),ascent=metrics.actualBoundingBoxAscent||font*.78,descent=metrics.actualBoundingBoxDescent||font*.2;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],baseline=top+i*lineHeight+(lineHeight-ascent-descent)/2+ascent;
  for(const word of positionBratLine(line,margin,width)){
   ctx.save();ctx.translate(word.x,baseline);ctx.scale(compressed,1);ctx.fillText(word.text,0,0);ctx.restore();
  }
 }
 const pixels=ctx.getImageData(0,0,size,size);
 blurAlpha(pixels.data,size,blur===0?0:Math.max(1,Math.round(blur*size/512)));
 const [bg,ink]=palettes[background];
 for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=ink[0];pixels.data[i+1]=ink[1];pixels.data[i+2]=ink[2]}
 ctx.putImageData(pixels,0,0);
 const canvas=createCanvas(size,size),out=canvas.getContext('2d');out.fillStyle=bg;out.fillRect(0,0,size,size);out.drawImage(layer,0,0);
 return canvas.encode('png');
}
