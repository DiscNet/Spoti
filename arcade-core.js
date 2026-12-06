export const EJS_CDN='https://cdn.emulatorjs.org/4.2.3/data/';
export const MAX_ROM=16*1024*1024;
export function validRom(file){return !!file&&typeof file.name==='string'&&/\.(md|gen|bin|smd)$/i.test(file.name)&&Number.isFinite(file.size)&&file.size>0&&file.size<=MAX_ROM}
export function gameID(bytes){let hash=2166136261;for(const x of bytes){hash^=x;hash=Math.imul(hash,16777619)}return (hash>>>0)||1}
