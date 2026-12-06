// Decode on the device; encode actual MPEG Layer III in a worker.
export const MAX_AUDIO_SECONDS=300;
export const MP3_BITRATE=192;
const MAX_INPUT_BYTES=100*1024*1024;
export async function extractAudio(blob){
 if(!blob?.size||blob.size>MAX_INPUT_BYTES)throw Error('O arquivo excede 100 MiB ou está vazio.');
 const Context=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
 if(!Context)throw Error('Este navegador não oferece extração de áudio local.');
 const context=new Context(2,1,44100);
 let decoded;
 try{decoded=await context.decodeAudioData(await blob.arrayBuffer());}
 catch{throw Error('Não foi possível decodificar o áudio. O arquivo pode estar sem som ou usar um codec não compatível.');
 }
 if(decoded.duration>MAX_AUDIO_SECONDS)throw Error('A extração local aceita áudios de até 5 minutos.');
 if(decoded.numberOfChannels<1||decoded.numberOfChannels>2)throw Error('A conversão aceita áudio mono ou estéreo.');
 const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i).slice());
 const payload={channels,rate:decoded.sampleRate,bitrate:MP3_BITRATE};
 if(typeof Worker!=='function'){
  const {encodeMp3}=await import('./mp3-encode.js');
  return encodeMp3(payload);
 }
 return new Promise((resolve,reject)=>{
  let worker;try{worker=new Worker(new URL('./mp3-worker.js',import.meta.url),{type:'module'})}catch{import('./mp3-encode.js').then(m=>resolve(m.encodeMp3(payload))).catch(reject);return;}
  const cleanup=()=>{clearTimeout(timer);worker.terminate()};
  const timer=setTimeout(()=>{cleanup();reject(Error('A conversão MP3 demorou demais. Tente um arquivo menor.'))},180000);
  worker.onmessage=event=>{cleanup();if(event.data?.blob instanceof Blob&&event.data.blob.type==='audio/mpeg'&&event.data.blob.size)resolve(event.data.blob);else reject(Error(event.data?.error||'Não foi possível codificar MP3.'));};
  worker.onerror=()=>{cleanup();reject(Error('Não foi possível carregar o codificador MP3. Recarregue a página.'));};
  worker.onmessageerror=()=>{cleanup();reject(Error('Falha ao receber o MP3.'));};
  try{worker.postMessage(payload,channels.map(c=>c.buffer))}catch{cleanup();reject(Error('Falha ao iniciar a conversão.'))}
 });
}
