// Shared avatar format rules for the profile editor and authenticated account summary.
export const AVATAR_BYTES=2*1024*1024;
export const GIF_MAX_SIDE=1024;
export function isAvatarName(name){return typeof name==='string'&&/^vimo-avatar-[a-f0-9-]{36}\.(webp|jpg|gif)$/.test(name)}
export function avatarType(name){if(!isAvatarName(name))return null;return name.endsWith('.gif')?'image/gif':name.endsWith('.webp')?'image/webp':'image/jpeg'}
export function validGifHeader(bytes){
 if(!bytes||bytes.length<13)return false;
 const magic=String.fromCharCode(...bytes.slice(0,6));
 if(magic!=='GIF87a'&&magic!=='GIF89a')return false;
 const w=bytes[6]+256*bytes[7],h=bytes[8]+256*bytes[9];
 return w>0&&h>0&&w<=GIF_MAX_SIDE&&h<=GIF_MAX_SIDE;
}
export async function preserveGif(file){
 if(!(file instanceof Blob)||file.type!=='image/gif'||file.size<14||file.size>AVATAR_BYTES)throw Error('Escolha um GIF de até 2 MiB.');
 if(!validGifHeader(new Uint8Array(await file.slice(0,13).arrayBuffer())))throw Error('GIF inválido ou maior que 1024 × 1024 pixels.');
 return file;
}
