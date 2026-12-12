import {S3Client,ListObjectsV2Command,PutObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
const prefixPattern=/^vimo-public-images\/[a-f0-9]{32}\/$/;
const pathPattern=/^vimo-public-images\/[a-f0-9]{32}\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif)$/;
const validHost=h=>/^pub-[a-z0-9]+\.r2\.dev$/.test(h)||h==='cdn.vimobr.space';
export function isPublicImageUrl(value,pathname){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&(validHost(u.hostname)||u.hostname.endsWith('.public.blob.vercel-storage.com'))&&decodeURIComponent(u.pathname)==='/'+pathname}catch{return false}
}
function configError(){return Object.assign(new Error('R2 configuration invalid'),{name:'R2ConfigurationError'})}
export function createR2Store({env=process.env,makeClient=options=>new S3Client(options)}={}){
 let client,bucket,publicOrigin;
 function init(){
  if(client)return;
  const account=String(env.R2_ACCOUNT_ID||'').trim(),accessKeyId=String(env.R2_ACCESS_KEY_ID||'').trim(),secretAccessKey=String(env.R2_SECRET_ACCESS_KEY||'').trim();
  bucket=String(env.R2_BUCKET_NAME||'').trim();
  let url;try{url=new URL(String(env.R2_PUBLIC_URL||'').trim())}catch{throw configError()}
  if(!/^[a-f0-9]{32}$/i.test(account)||!accessKeyId||!secretAccessKey||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)||url.protocol!=='https:'||!validHost(url.hostname)||url.port||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw configError();
  publicOrigin=url.origin;
  client=makeClient({region:'auto',endpoint:'https://'+account+'.r2.cloudflarestorage.com',forcePathStyle:true,credentials:{accessKeyId,secretAccessKey},maxAttempts:2,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
 }
 const send=command=>client.send(command,{abortSignal:AbortSignal.timeout(12000)});
 const publicUrl=path=>publicOrigin+'/'+path;
 return {
  async list({prefix,limit}){
   if(!prefixPattern.test(prefix)&&!pathPattern.test(prefix))throw configError();
   init();
   const result=await send(new ListObjectsV2Command({Bucket:bucket,Prefix:prefix,MaxKeys:Math.min(100,Math.max(1,limit))}));
   const blobs=(result.Contents||[]).filter(b=>typeof b.Key==='string'&&b.Key.startsWith(prefix)&&pathPattern.test(b.Key)).map(b=>({pathname:b.Key,url:publicUrl(b.Key),size:b.Size||0,uploadedAt:b.LastModified||null}));
   return {blobs,hasMore:result.IsTruncated===true};
  },
  async put(path,bytes,{contentType}){
   if(!pathPattern.test(path))throw configError();
   init();
   await send(new PutObjectCommand({Bucket:bucket,Key:path,Body:bytes,ContentType:contentType,CacheControl:'public, max-age=60',IfNoneMatch:'*'}));
   return {pathname:path,url:publicUrl(path)};
  },
  async del(path){
   if(!pathPattern.test(path))throw configError();
   init();
   await send(new DeleteObjectCommand({Bucket:bucket,Key:path}));
  }
 };
}
