const CDN='https://cdn.emulatorjs.org/4.2.3/data/';
export async function launchPSP(file,{ready,started,error,exit}){
 if(!crossOriginIsolated||typeof SharedArrayBuffer!=='function')throw Error('PPSSPP exige isolamento de origem e SharedArrayBuffer.');
 const sample=new Uint8Array(await file.slice(0,65536).arrayBuffer());let id=2166136261;for(const b of sample){id=Math.imul(id^b,16777619)}for(const c of file.name+'|'+file.size){id=Math.imul(id^c.charCodeAt(0),16777619)}
 // File is passed directly to the emulator. Preserve the extension; no upload, no full-file hash.
 Object.assign(window,{EJS_player:'#psp-game',EJS_core:'psp',EJS_pathtodata:CDN,EJS_gameUrl:file,EJS_gameName:file.name.replace(/\.[^.]+$/,''),EJS_gameID:(id>>>0)||1,EJS_threads:true,EJS_startOnLoaded:false,EJS_color:'#a56ce0',EJS_backgroundColor:'#09070e',EJS_CacheLimit:0,EJS_defaultOptions:{ejs_threads:'enabled'},EJS_onGameStart:()=>{clearTimeout(timer);started()},EJS_ready:()=>{clearTimeout(timer);ready()},EJS_onExit:()=>{clearTimeout(timer);exit()}});
 let timer=setTimeout(()=>error('O carregamento demorou. Confira a conexão e reinicie.'),120000);
 // EmulatorJS signals errors in its own text element; keep this observer scoped to its host.
 const host=document.querySelector('#psp-game'),observer=new MutationObserver(()=>{const e=host.querySelector('.ejs_error_text');if(e){clearTimeout(timer);error(e.textContent.trim().slice(0,200)||'O núcleo não iniciou o jogo.')}});observer.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
 addEventListener('pagehide',()=>{observer.disconnect();clearTimeout(timer)},{once:true});
 await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=CDN+'loader.js';s.crossOrigin='anonymous';s.onload=resolve;s.onerror=()=>{clearTimeout(timer);reject(Error('Não foi possível carregar o EmulatorJS.'))};document.head.append(s)});
}
