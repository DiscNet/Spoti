// Decode locally and encode genuine PCM WAV, without uploading the video again.
export const MAX_AUDIO_SECONDS = 300;
const MAX_WAV_BYTES = 100 * 1024 * 1024;

export function encodeWav(decoded){
 const channels=decoded.numberOfChannels,frames=decoded.length,rate=decoded.sampleRate;
 if(!Number.isInteger(channels)||channels<1||channels>2||!Number.isInteger(frames)||frames<1||!Number.isInteger(rate)||rate<8000||rate>96000)throw Error('Formato de áudio não compatível.');
 if(frames/rate>MAX_AUDIO_SECONDS)throw Error('A extração local aceita vídeos de até 5 minutos.');
 const dataBytes=frames*channels*2;
 if(dataBytes>MAX_WAV_BYTES-44)throw Error('O áudio excede o limite de tamanho.');
 const bytes=new ArrayBuffer(44+dataBytes),view=new DataView(bytes);
 const str=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
 str(0,'RIFF');view.setUint32(4,36+dataBytes,true);str(8,'WAVE');str(12,'fmt ');
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);
 view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);
 view.setUint16(32,channels*2,true);view.setUint16(34,16,true);
 str(36,'data');view.setUint32(40,dataBytes,true);
 const samples=Array.from({length:channels},(_,i)=>decoded.getChannelData(i));
 let offset=44;
 for(let i=0;i<frames;i++)for(let ch=0;ch<channels;ch++){
  const value=Number.isFinite(samples[ch][i])?Math.max(-1,Math.min(1,samples[ch][i])):0;
  view.setInt16(offset,Math.round(value*(value<0?32768:32767)),true);offset+=2;
 }
 return new Blob([bytes],{type:'audio/wav'});
}

export async function extractAudio(blob){
 const Context=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
 if(!Context)throw Error('Este navegador não oferece extração de áudio local.');
 const context=new Context(2,1,44100);
 let decoded;
 try{decoded=await context.decodeAudioData(await blob.arrayBuffer());}
 catch{throw Error('Não foi possível decodificar o áudio. O vídeo pode estar sem som ou usar um codec não compatível com este navegador.');}
 return encodeWav(decoded);
}
