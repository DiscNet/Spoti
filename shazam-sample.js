export const MAX_SAMPLE_BYTES=640044;
export function makeWav(samples){
 if(!(samples instanceof Float32Array)||samples.length<16000||samples.length>320000)throw Error('Trecho inválido.');
 const bytes=new Uint8Array(44+samples.length*2),v=new DataView(bytes.buffer);
 const tag=(at,s)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i)};
 tag(0,'RIFF');v.setUint32(4,bytes.length-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const s=Math.max(-1,Math.min(1,samples[i]||0));v.setInt16(44+i*2,s<0?s*32768:s*32767,true)}
 return bytes;
}
export function validSample(bytes){
 if(!bytes||bytes.length<32044||bytes.length>MAX_SAMPLE_BYTES||bytes.length%2)return false;
 const tag=(i,s)=>[...s].every((c,j)=>bytes[i+j]===c.charCodeAt(0));
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 return tag(0,'RIFF')&&tag(8,'WAVE')&&tag(12,'fmt ')&&tag(36,'data')&&v.getUint32(4,true)===bytes.length-8&&v.getUint32(16,true)===16&&v.getUint16(20,true)===1&&v.getUint16(22,true)===1&&v.getUint32(24,true)===16000&&v.getUint32(28,true)===32000&&v.getUint16(32,true)===2&&v.getUint16(34,true)===16&&v.getUint32(40,true)===bytes.length-44;
}
