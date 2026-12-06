// ISO9660 primary volume descriptor and bounded root-directory records.
const SECTOR=2048,MAX_ROOT=2*1024*1024;
const text=b=>String.fromCharCode(...b);
export async function detectDisc(file){
 if(!file||typeof file.slice!=='function'||!Number.isSafeInteger(file.size)||file.size<17*SECTOR)return 'unknown';
 try{let volume=null;for(let lba=16;lba<48&&((lba+1)*SECTOR)<=file.size;lba++){const d=new Uint8Array(await file.slice(lba*SECTOR,(lba+1)*SECTOR).arrayBuffer());if(d.length!==SECTOR||text(d.subarray(1,6))!=='CD001')return 'unknown';if(d[0]===1){volume=d;break}if(d[0]===255)break}if(!volume||volume[156]<34)return 'unknown';
 const dv=new DataView(volume.buffer,volume.byteOffset,volume.byteLength);const block=dv.getUint16(128,true);if(block!==SECTOR)return 'unknown';const offset=dv.getUint32(158,true)*block,size=dv.getUint32(166,true);if(!size||size>MAX_ROOT||offset+size>file.size)return 'unknown';
 const dir=new Uint8Array(await file.slice(offset,offset+size).arrayBuffer());let psp=false,umd=false,ps2=false;
 for(let at=0;at<dir.length;){const len=dir[at];if(!len){at=(Math.floor(at/block)+1)*block;continue}if(len<34||at+len>dir.length||at%block+len>block)break;const n=dir[at+32];if(n&&33+n<=len){const name=text(dir.subarray(at+33,at+33+n)).replace(/;\d+$/,'').toUpperCase();const isDir=!!(dir[at+25]&2);if(name==='PSP_GAME'&&isDir)psp=true;if(name==='UMD_DATA.BIN'&&!isDir)umd=true;if(name==='SYSTEM.CNF'&&!isDir)ps2=true}at+=len}
 return psp&&umd&&!ps2?'psp':ps2&&!psp?'ps2':'unknown';
 }catch{return 'unknown'}
}
export function selectConsole(detected,extension,preferred){if(detected==='psp'||detected==='ps2')return detected;if(extension==='pbp')return 'psp';if(['bin','chd','isz'].includes(extension))return 'ps2';return preferred==='psp'?'psp':'ps2'}
export const PSP_MAX=2*1024**3;
export function pspFile(file){return !!file&&/\.(iso|cso|pbp)$/i.test(file.name||'')&&Number.isSafeInteger(file.size)&&file.size>0&&file.size<=PSP_MAX}
