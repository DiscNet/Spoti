export const MAX_DISC=12*1024**3;
export const FORMATS=Object.freeze(['iso','bin','cso','chd','isz']);
export function discInfo(file){if(!file||typeof file.name!=='string'||!Number.isSafeInteger(file.size)||file.size<=0||file.size>MAX_DISC)return null;const ext=file.name.split('.').pop().toLowerCase();if(!FORMATS.includes(ext)||!file.name.includes('.'))return null;return {name:file.name,ext,bootName:'disc.'+ext,size:file.size}}
export const DIGITS=Object.freeze(Object.fromEntries(['0','1','2','3','8','9'].flatMap(n=>[['Digit'+n,'Key'+n],['Numpad'+n,'Key'+n]])));
export const PAD_BUTTONS=Object.freeze(['KeyZ','KeyX','KeyA','KeyS','Key1','Key8','Key2','Key9','Backspace','Enter','Key3','Key0','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
export const STICKS=Object.freeze([Object.freeze(['KeyF','KeyH','KeyT','KeyG']),Object.freeze(['KeyJ','KeyL','KeyI','KeyK'])]);
const codes=new Set([...PAD_BUTTONS,...STICKS.flat()]);
export function keyCode(code){const v=DIGITS[code]|| (code==='NumpadEnter'?'Enter':code);return codes.has(v)?v:null}
export function axisKeys(x,y,keys,threshold=.4){return new Set([...(x < -threshold?[keys[0]]:x>threshold?[keys[1]]:[]),...(y < -threshold?[keys[2]]:y>threshold?[keys[3]]:[])])}
export class LocalDisc {
 constructor(module,onError=()=>{}){this.module=module;this.onError=onError;this.file=null;this.doneFlag=false}
 setFile(file){this.file=file;this.doneFlag=false}
 getFileSize(){return this.file?.size||0}
 isDone(){return this.doneFlag}
 read(dst,offset,size){this.doneFlag=false;const end=dst+size;const valid=()=>Number.isSafeInteger(dst)&&Number.isSafeInteger(size)&&dst>=0&&size>=0&&end<=this.module.HEAPU8.length;const finish=()=>{this.doneFlag=true};
 if(!this.file||!Number.isSafeInteger(offset)||offset<0||!valid()){this.onError('Leitura de disco inválida.');finish();return}
 this.file.slice(offset,offset+size).arrayBuffer().then(data=>{if(!valid())throw Error('heap');const bytes=new Uint8Array(data);this.module.HEAPU8.set(bytes.subarray(0,size),dst);if(bytes.length<size)this.module.HEAPU8.fill(0,dst+bytes.length,end)}).catch(()=>{if(valid())this.module.HEAPU8.fill(0,dst,end);this.onError('Não foi possível ler um trecho do disco.')}).finally(finish)}
}
// Only the core's explicit boot messages confirm execution; loading and unrelated logs do not.
export function bootEvent(line){const s=String(line);const error=s.match(/(?:^|\n)\s*Failed to start:\s*([^\n]+)/i);if(error)return {type:'failed',message:error[1].trim().slice(0,240)};if(/(?:^|\n)\s*Starting\.\.\.\s*(?:$|\n)/.test(s))return {type:'started'};return null}
