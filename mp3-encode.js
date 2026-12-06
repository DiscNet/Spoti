import {Mp3Encoder} from './vendor/lamejs.js';
export function encodeMp3({channels,rate,bitrate=192}){
 const count=channels.length,frames=channels[0]?.length;
 if(![1,2].includes(count)||!Number.isInteger(frames)||frames<1||!Number.isInteger(rate)||![32000,44100,48000].includes(rate)||frames/rate>300||channels.some(c=>!(c instanceof Float32Array)||c.length!==frames))throw Error('Formato ou duração de áudio incompatível.');
 const encoder=new Mp3Encoder(count,rate,bitrate),parts=[];
 const block=1152,left=new Int16Array(block),right=count===2?new Int16Array(block):null;
 const pcm=value=>{const v=Number.isFinite(value)?Math.max(-1,Math.min(1,value)):0;return Math.round(v*(v<0?32768:32767));};
 for(let offset=0;offset<frames;offset+=block){
  const length=Math.min(block,frames-offset);
  for(let i=0;i<length;i++){left[i]=pcm(channels[0][offset+i]);if(right)right[i]=pcm(channels[1][offset+i]);}
  const bytes=right?encoder.encodeBuffer(left.subarray(0,length),right.subarray(0,length)):encoder.encodeBuffer(left.subarray(0,length));
  if(bytes.length)parts.push(new Uint8Array(bytes));
 }
 const tail=encoder.flush();if(tail.length)parts.push(new Uint8Array(tail));
 const blob=new Blob(parts,{type:'audio/mpeg'});
 if(!blob.size)throw Error('O codificador retornou um MP3 vazio.');
 return blob;
}
