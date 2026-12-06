import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

// Only trust a byte count for uncompressed bodies. Fetch may decode compression.
export function videoLength(response){
 const value=response.headers.get('content-length');
 const encoding=response.headers.get('content-encoding');
 if(!value||!/^\d+$/.test(value)||(encoding&&encoding.toLowerCase()!=='identity'))return null;
 const n=Number(value);
 return Number.isSafeInteger(n)&&n>=0?n:null;
}

export async function streamVideo(response,res,filename='spoti-instagram.mp4'){
 if(!response.body){return res.status(502).json({error:'O fornecedor retornou um vídeo vazio.'});}
 const expected=videoLength(response);
 if(expected!==null&&(expected===0||expected>MAX_VIDEO_BYTES)){
  await response.body.cancel().catch(()=>{});
  return res.status(expected===0?502:413).json({error:expected===0?'O fornecedor retornou um vídeo vazio.':'O vídeo excede o limite de 100 MiB.'});
 }
 const declared=response.headers.get('content-length');
 if(declared&&/^\d+$/.test(declared)&&Number(declared)>MAX_VIDEO_BYTES){
  await response.body.cancel().catch(()=>{});
  return res.status(413).json({error:'O vídeo excede o limite de 100 MiB.'});
 }
 let bytes=0;
 const limiter=new Transform({
  transform(chunk,encoding,callback){
   bytes+=chunk.length;
   if(bytes>MAX_VIDEO_BYTES)return callback(new Error('VIDEO_TOO_LARGE'));
   if(expected!==null&&bytes>expected)return callback(new Error('VIDEO_LENGTH_MISMATCH'));
   callback(null,chunk);
  },
  flush(callback){
   if(!bytes||expected!==null&&bytes!==expected)return callback(new Error('VIDEO_INCOMPLETE'));
   callback();
  }
 });
 res.status(200);
 res.setHeader('Content-Type','video/mp4');
 res.setHeader('Cache-Control','no-store, no-transform');
 res.setHeader('Content-Disposition','inline; filename="'+filename.replace(/[^a-zA-Z0-9._-]/g,'_')+'"');
 if(expected!==null)res.setHeader('Content-Length',String(expected));
 // pipeline applies backpressure and cancels the upstream stream on disconnect.
 // Do not use res.send(), arrayBuffer() or Buffer.concat() here.
 await pipeline(Readable.fromWeb(response.body),limiter,res);
}
