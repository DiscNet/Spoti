import {S3Client,GetObjectCommand} from '@aws-sdk/client-s3';
import {loadImage} from '@napi-rs/canvas';
const keyPattern=/^[0-9a-f]{1,6}(?:-[0-9a-f]{1,6}){0,31}$/;
export const licensedEmojiError=()=>Object.assign(Error('Licensed emoji unavailable'),{name:'LicensedEmojiUnavailable'});
// Only a server-configured private bucket is supported. Never accept an asset URL from callers.
export function createLicensedEmojiSource(env=process.env,makeClient=opts=>new S3Client(opts)){
 const bucket=String(env.BRAT_APPLE_EMOJI_BUCKET||'').trim();
 if(!bucket)return null;
 const account=String(env.R2_ACCOUNT_ID||'').trim().match(/^(?:https:\/\/)?([a-f0-9]{32})(?:\.r2\.cloudflarestorage\.com\/?)?$/i)?.[1];
 const accessKeyId=String(env.BRAT_APPLE_EMOJI_ACCESS_KEY_ID||'').trim(),secretAccessKey=String(env.BRAT_APPLE_EMOJI_SECRET_ACCESS_KEY||'').trim();
 if(!account||!accessKeyId||!secretAccessKey||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)||bucket===String(env.R2_BUCKET_NAME||'').trim())throw licensedEmojiError();
 let client;
 return {async load(keys){
  const unique=[...new Set(keys)];if(!unique.length)return new Map();
  if(unique.some(k=>!keyPattern.test(k)))throw licensedEmojiError();
  const signal=AbortSignal.timeout(8000),out=new Map();let cursor=0;
  client=makeClient({region:'auto',endpoint:'https://'+account+'.r2.cloudflarestorage.com',forcePathStyle:true,credentials:{accessKeyId,secretAccessKey},maxAttempts:1,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
  async function worker(){
   while(cursor<unique.length){
    const code=unique[cursor++];
    const r=await client.send(new GetObjectCommand({Bucket:bucket,Key:'apple-emoji/'+code+'.png'}),{abortSignal:signal});
    if(!r.Body||Number(r.ContentLength)>1048576||r.ContentType!=='image/png'){r.Body?.destroy?.();throw licensedEmojiError()}
    const chunks=[];let total=0;
    for await(const chunk of r.Body){if(signal.aborted||(total+=chunk.length)>1048576)throw licensedEmojiError();chunks.push(Buffer.from(chunk))}
    const png=Buffer.concat(chunks);
    if(png.length<24||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||png.toString('ascii',12,16)!=='IHDR')throw licensedEmojiError();
    const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
    if(w<1||h<1||w>1024||h>1024)throw licensedEmojiError();
    out.set('licensed:'+code,await loadImage(png));
   }
  }
  try{await Promise.all(Array.from({length:Math.min(8,unique.length)},worker));return out}catch{throw licensedEmojiError()}finally{client.destroy?.()}
 }};
}
