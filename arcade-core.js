export const EJS_CDN='https://cdn.emulatorjs.org/4.2.3/data/';
export const MAX_ROM=16*1024*1024;
export const SYSTEMS=Object.freeze({megadrive:Object.freeze({core:'segaMD',label:'Mega Drive',extensions:/\.(md|gen|bin|smd)$/i,formats:'.md, .gen, .bin ou .smd',max:MAX_ROM}),nes:Object.freeze({core:'nes',label:'Nintendo NES',extensions:/\.nes$/i,formats:'.nes',max:MAX_ROM}),n64:Object.freeze({core:'n64',label:'Nintendo 64',extensions:/\.(z64|n64|v64)$/i,formats:'.z64, .n64 ou .v64',max:64*1024*1024})});
export function validRom(file,system='megadrive'){return Object.hasOwn(SYSTEMS,system)&&!!file&&typeof file.name==='string'&&SYSTEMS[system].extensions.test(file.name)&&Number.isFinite(file.size)&&file.size>0&&file.size<=SYSTEMS[system].max}
export function gameID(bytes){let hash=2166136261;for(const x of bytes){hash^=x;hash=Math.imul(hash,16777619)}return (hash>>>0)||1}
