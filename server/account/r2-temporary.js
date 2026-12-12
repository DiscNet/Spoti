import {randomUUID} from 'node:crypto';
import {S3Client,PutObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {parseR2Config} from './r2-storage.js';
const extensions=Object.freeze({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'});
export async function withTemporaryR2Image(bytes,type,processImage,{env=process.env,makeClient=options=>new S3Client(options),purpose='removebg'}={}){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>3000000||!Object.hasOwn(extensions,type)||typeof processImage!=='function')throw Error('Invalid temporary image');
 if(purpose!=='removebg'&&purpose!=='upscale')throw Error('Invalid temporary image purpose');
 const config=parseR2Config(env);
 const client=makeClient({region:'auto',endpoint:'https://'+config.account+'.r2.cloudflarestorage.com',forcePathStyle:true,credentials:{accessKeyId:config.accessKeyId,secretAccessKey:config.secretAccessKey},maxAttempts:1,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
 // Separate namespace, never included in permanent image lists or their quotas.
 const Key=purpose+'-temp/'+randomUUID()+'.'+extensions[type],Bucket=config.bucket;
 let attempted=false,conflict=false;
 try{
  attempted=true;
  try{await client.send(new PutObjectCommand({Bucket,Key,Body:bytes,ContentType:type,CacheControl:'no-store, max-age=0',IfNoneMatch:'*'}),{abortSignal:AbortSignal.timeout(10000)})}
  catch(e){conflict=e?.$metadata?.httpStatusCode===412||e?.$metadata?.httpStatusCode===409;throw e}
  return await processImage(config.publicOrigin+'/'+Key);
 }finally{
  // Also clean up after an ambiguous network failure during PUT. Never delete on a collision.
  if(attempted&&!conflict){
   let removed=false;
   for(let attempt=0;attempt<2&&!removed;attempt++){
    try{await client.send(new DeleteObjectCommand({Bucket,Key}),{abortSignal:AbortSignal.timeout(5000)});removed=true}catch{}
   }
   if(!removed)console.warn('R2 temporary cleanup failed',purpose);
  }
  client.destroy?.();
 }
}
