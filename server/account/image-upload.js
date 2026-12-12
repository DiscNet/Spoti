import {createHash,randomUUID} from 'node:crypto';
import {createR2Store,isPublicImageUrl} from './r2-storage.js';
import {uploadedUrl} from './uploaded-image.js';

export const MAX_BYTES=3*1024*1024,MAX_IMAGES=30;
const TYPES=Object.freeze({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'});
const prefixFor=id=>'vimo-public-images/'+createHash('sha256').update('vimo-image-v1:'+id.toLowerCase()).digest('hex').slice(0,32)+'/';
const validPath=(path,prefix)=>typeof path==='string'&&path.startsWith(prefix)&&/^[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif)$/.test(path.slice(prefix.length));
const signature=(b,ext)=>{
 if(ext==='jpg'||ext==='jpeg')return b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217;
 if(ext==='png')return b.length>=33&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.toString('ascii',12,16)==='IHDR'&&b.toString('ascii',b.length-8,b.length-4)==='IEND';
 if(ext==='gif')return b.length>=14&&['GIF87a','GIF89a'].includes(b.toString('ascii',0,6))&&b.at(-1)===59;
 if(ext==='webp')return b.length>=20&&b.toString('ascii',0,4)==='RIFF'&&b.readUInt32LE(4)+8===b.length&&b.toString('ascii',8,12)==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(b.toString('ascii',12,16));
 return false;
};
export function decodeImage(body={}){
 const ext=typeof body.extension==='string'?body.extension.toLowerCase():'';
 if(!Object.hasOwn(TYPES,ext)||body.type!==TYPES[ext])return null;
 const s=body.base64;
 if(typeof s!=='string'||!s.length||s.length>Math.ceil(MAX_BYTES/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))return null;
 const bytes=Buffer.from(s,'base64');
 if(!bytes.length||bytes.length>MAX_BYTES||bytes.toString('base64')!==s||!signature(bytes,ext))return null;
 return {bytes,ext,type:TYPES[ext]};
}
function publicItem(b,prefix){
 if(!validPath(b?.pathname,prefix))return null;
 if(!isPublicImageUrl(b.url,b.pathname))return null;
 return {id:b.pathname.slice(prefix.length),url:uploadedUrl(b.pathname),size:Number(b.size)||0,uploadedAt:b.uploadedAt||null};
}
export async function imageUploadAction(req,res,identity,store=createR2Store(),token=process.env.R2_SECRET_ACCESS_KEY){
 const respond=(status,data)=>res.status(status).json(data);
 if(!token)return respond(503,{error:'Armazenamento de imagens ainda não configurado.'});
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identity?.id||''))return respond(401,{error:'Sessão inválida.'});
 const prefix=prefixFor(identity.id),action=req.body?.action;
 try{
  if(action==='image-upload-delete'){
   const id=req.body?.id;
   if(typeof id!=='string'||!validPath(prefix+id,prefix))return respond(400,{error:'Arquivo inválido.'});
   // The supplied ID can only resolve inside the authenticated account's prefix.
   const result=await store.list({prefix:prefix+id,limit:1,token});
   const item=result.blobs.find(b=>b.pathname===prefix+id);
   if(!item)return respond(404,{error:'Imagem não encontrada.'});
   await store.del(item.pathname,{token});return respond(200,{deleted:true});
  }
  if(action!=='image-upload-list'&&action!=='image-upload-create')return respond(400,{error:'Operação inválida.'});
  const decoded=action==='image-upload-create'?decodeImage(req.body):null;
  if(action==='image-upload-create'&&(!decoded||req.body.public!==true))return respond(400,{error:'Imagem inválida ou publicação não confirmada. Use JPG, PNG, WebP ou GIF de até 3 MiB.'});
  const result=await store.list({prefix,limit:MAX_IMAGES+1,token});
  if(action==='image-upload-list'){
   const items=result.blobs.map(b=>publicItem(b,prefix)).filter(Boolean).sort((a,b)=>new Date(b.uploadedAt)-new Date(a.uploadedAt));
   return respond(200,{items,limit:MAX_IMAGES,maxBytes:MAX_BYTES});
  }
  if(result.hasMore||result.blobs.length>=MAX_IMAGES)return respond(409,{error:'Limite de 30 imagens atingido. Exclua uma imagem antes de enviar outra.'});
  const pathname=prefix+randomUUID()+'.'+decoded.ext;
  const blob=await store.put(pathname,decoded.bytes,{token,access:'public',contentType:decoded.type,addRandomSuffix:false,allowOverwrite:false,cacheControlMaxAge:60});
  const item=publicItem({...blob,size:decoded.bytes.length,uploadedAt:new Date().toISOString()},prefix);
  if(!item)return respond(503,{error:'O armazenamento não retornou um link público válido.'});
  return respond(201,{item});
 }catch(error){const code=String(error?.name||'UnknownError');const status=error?.$metadata?.httpStatusCode||error?.storageStatus||0;const field=['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET_NAME','R2_PUBLIC_URL'].includes(error?.configField)?error.configField:'';console.warn('vimo_r2_storage_unavailable',code.replace(/[^a-zA-Z0-9_]/g,'').slice(0,50),status,field);return respond(503,{error:field?'Configuração inválida na Vercel: '+field+'. Confira o valor no painel.':status===401||status===403?'Não foi possível acessar o Cloudflare R2. Confira as credenciais e permissões.':status===404?'Bucket R2 não encontrado. Confira o nome configurado.':'Armazenamento R2 temporariamente indisponível. Tente novamente.'})}
}
