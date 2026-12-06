export const EJS_CDN='https://cdn.emulatorjs.org/4.2.3/data/';
export const MAX_ROM=16*1024*1024;
export const SYSTEMS=Object.freeze({megadrive:Object.freeze({core:'segaMD',label:'Mega Drive',extensions:/\.(md|gen|bin|smd)$/i,formats:'.md, .gen, .bin ou .smd'}),nes:Object.freeze({core:'nes',label:'Nintendo NES',extensions:/\.nes$/i,formats:'.nes'})});
export function validRom(file,system='megadrive'){return Object.hasOwn(SYSTEMS,system)&&!!file&&typeof file.name==='string'&&SYSTEMS[system].extensions.test(file.name)&&Number.isFinite(file.size)&&file.size>0&&file.size<=MAX_ROM}
export function gameID(bytes){let hash=2166136261;for(const x of bytes){hash^=x;hash=Math.imul(hash,16777619)}return (hash>>>0)||1}
