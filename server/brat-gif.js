import {createRequire} from 'node:module';
import {createCanvas} from '@napi-rs/canvas';
import {prepareBrat} from './brat-render.js';
const require=createRequire(import.meta.url);
const {GIFEncoder,quantize,applyPalette}=require('gifenc');
export const GIF_MAX_FRAMES=24;
export const GIF_WORD_DELAY=700,GIF_FINAL_DELAY=1800;
export const GIF_MAX_BYTES=4*1024*1024;
// Every word gets its own frame; reject overly long animations instead of skipping words.
export function bratFramePlan(count){
 if(!Number.isSafeInteger(count)||count<1)throw Error('Invalid BRAT frame count');
 if(count>GIF_MAX_FRAMES)throw Object.assign(Error('Too many words'),{name:'BratGifTooManyWords'});
 if(count===1)return [{visible:1,opacity:.24,delay:240},{visible:1,opacity:.52,delay:240},{visible:1,opacity:.78,delay:240},{visible:1,opacity:1,delay:GIF_FINAL_DELAY}];
 return Array.from({length:count},(_,i)=>({visible:i+1,opacity:1,delay:i===count-1?GIF_FINAL_DELAY:GIF_WORD_DELAY}));
}
export async function renderBratGif(options,dependencies){
 const words=options.text.trim().split(/\s+/u),wordCount=words.length;
 const plan=bratFramePlan(wordCount);
 const prepared=await prepareBrat(options,dependencies),{size}=prepared;
 const encoder=GIFEncoder(),format='rgb565';
 const canvas=createCanvas(size,size),ctx=canvas.getContext('2d');
 const background={white:'#ffffff',green:'#8ace00',black:'#101010'}[options.background];
 // Load emoji only once; reflow text from scratch for every accumulated word.
 let single=null;
 for(const frame of plan){
  const image=wordCount===1?(single??=prepared.draw()):prepared.drawPrefix(words.slice(0,frame.visible).join(' '));
  ctx.globalAlpha=1;ctx.fillStyle=background;ctx.fillRect(0,0,size,size);
  ctx.globalAlpha=frame.opacity;ctx.drawImage(image,0,0);ctx.globalAlpha=1;
  const rgba=ctx.getImageData(0,0,size,size).data;
  const palette=quantize(rgba,256,{format});
  encoder.writeFrame(applyPalette(rgba,palette,format),size,size,{palette,delay:frame.delay,repeat:0,dispose:1});
 }
 encoder.finish();
 const bytes=Buffer.from(encoder.bytes());
 if(bytes.length>GIF_MAX_BYTES)throw Object.assign(Error('GIF too large'),{name:'BratGifTooLarge'});
 return bytes;
}
