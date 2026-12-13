import {createRequire} from 'node:module';
import {createCanvas} from '@napi-rs/canvas';
import {prepareBrat} from './brat-render.js';
const require=createRequire(import.meta.url);
const {GIFEncoder,quantize,applyPalette}=require('gifenc');
export const GIF_MAX_FRAMES=12;
export const GIF_MAX_BYTES=4*1024*1024;
// Keep the final text layout fixed throughout the animation. Limit frames for long text.
export function bratFramePlan(count){
 if(!Number.isSafeInteger(count)||count<1)throw Error('Invalid BRAT frame count');
 if(count===1)return [{visible:1,opacity:.24,delay:160},{visible:1,opacity:.52,delay:160},{visible:1,opacity:.78,delay:160},{visible:1,opacity:1,delay:1500}];
 const frames=Math.min(count,GIF_MAX_FRAMES),plan=[];
 for(let i=1;i<=frames;i++)plan.push({visible:Math.ceil(i*count/frames),opacity:1,delay:i===frames?1500:240});
 return plan;
}
export async function renderBratGif(options,dependencies){
 const prepared=await prepareBrat(options,dependencies),{size,wordCount}=prepared;
 const plan=bratFramePlan(wordCount),encoder=GIFEncoder(),format='rgb565';
 const canvas=createCanvas(size,size),ctx=canvas.getContext('2d');
 const background={white:'#ffffff',green:'#8ace00',black:'#101010'}[options.background];
 // All frames are opaque and full size. A shared prepared layout loads emoji only once.
 let single=null;
 for(const frame of plan){
  const image=wordCount===1?(single??=prepared.draw()):prepared.draw(frame.visible);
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
