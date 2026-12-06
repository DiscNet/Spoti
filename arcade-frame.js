import {validRom,gameID,EJS_CDN} from './arcade-core.js';
const notify=type=>parent.postMessage({arcade:true,type},location.origin==='null'?parent.location.origin:location.origin);
let loaded=false,objectUrl=null;
addEventListener('message',async e=>{
 if(loaded||e.source!==parent||e.origin!==parent.location.origin||e.data?.arcade!==true||e.data?.type!=='rom'||!validRom(e.data.file))return;
 loaded=true;try{const rom=e.data.file,bytes=new Uint8Array(await rom.arrayBuffer());objectUrl=URL.createObjectURL(rom);
 Object.assign(window,{EJS_player:'#game',EJS_core:'segaMD',EJS_pathtodata:EJS_CDN,EJS_gameUrl:objectUrl,EJS_gameName:rom.name.replace(/\.[^.]+$/,''),EJS_gameID:gameID(bytes),EJS_color:'#a56ce0',EJS_backgroundColor:'#09070e',EJS_startOnLoaded:false,EJS_threads:false,EJS_ready:()=>notify('ready'),EJS_onGameStart:()=>notify('started'),EJS_onExit:()=>notify('exit')});
 const script=document.createElement('script');script.src=EJS_CDN+'loader.js';script.onerror=()=>notify('error');document.head.append(script);
 }catch{notify('error')}
});
addEventListener('pagehide',()=>{if(objectUrl)URL.revokeObjectURL(objectUrl)});
notify('frame-ready');
