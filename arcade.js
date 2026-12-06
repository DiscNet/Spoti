import {validRom,SYSTEMS} from './arcade-core.js?v=n64-1';
for(const system of Object.keys(SYSTEMS)){
const config=SYSTEMS[system],prefix=system==='megadrive'?'':system+'-';
const el=id=>document.getElementById(prefix+id),file=el('arcade-file'),host=el('arcade-frame-host'),empty=el('arcade-empty'),stop=el('arcade-stop'),full=el('arcade-fullscreen'),status=el('arcade-status'),label=el('arcade-game-label');
let frame=null,timeout=0,rom=null;
const report=s=>status.textContent=s;
const markup='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\' https://cdn.emulatorjs.org \'unsafe-eval\' \'wasm-unsafe-eval\' blob:; style-src \'self\' https://cdn.emulatorjs.org \'unsafe-inline\'; connect-src https://cdn.emulatorjs.org blob:; img-src data: blob: https://cdn.emulatorjs.org; font-src data: https://cdn.emulatorjs.org; worker-src blob: https://cdn.emulatorjs.org; media-src blob: data:; base-uri \'none\'; form-action \'none\'"><style>html,body,#game{margin:0;width:100%;height:100%;overflow:hidden;background:#09070e}*{box-sizing:border-box}</style></head><body><div id="game"></div><script type="module" src="/arcade-frame.js?v=n64-1"><'+'/script></body></html>';
function close(message='Emulador encerrado. Selecione outra ROM.'){
 clearTimeout(timeout);if(frame){frame.remove();frame=null}rom=null;host.hidden=true;empty.hidden=false;stop.hidden=true;full.hidden=true;label.textContent='SEM CARTUCHO';file.value='';report(message);
}
function open(selected){
 if(!validRom(selected,system)){file.value='';report('Selecione uma ROM '+config.formats+' de até '+config.max/(1024*1024)+' MiB.');return}
 close();rom=selected;frame=document.createElement('iframe');frame.title='EmulatorJS — '+config.label;frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');frame.allow='fullscreen; gamepad; autoplay';frame.allowFullscreen=true;frame.referrerPolicy='no-referrer';frame.srcdoc=markup;host.append(frame);host.hidden=false;empty.hidden=true;stop.hidden=false;full.hidden=false;label.textContent=selected.name;report('Carregando EmulatorJS…');timeout=setTimeout(()=>report('O emulador demorou para carregar. Confira a conexão e tente novamente.'),system==='n64'?120000:90000);
}
window.addEventListener('message',e=>{if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin||!e.data||e.data.arcade!==true)return;
 if(e.data.type==='frame-ready'&&rom){frame.contentWindow.postMessage({arcade:true,type:'rom',file:rom,system},location.origin)}
 if(e.data.type==='ready'){clearTimeout(timeout);report('Emulador pronto. Pressione Start para jogar.')}
 if(e.data.type==='started'){clearTimeout(timeout);report('Jogo em execução · use os controles do emulador.')}
 if(e.data.type==='error'){clearTimeout(timeout);report('Não foi possível iniciar o emulador. Confira a ROM e a conexão.')}
 if(e.data.type==='exit')close();
});
file.addEventListener('change',()=>{const selected=file.files?.[0];if(selected)open(selected)});
stop.addEventListener('click',()=>close());
full.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await host.requestFullscreen()}catch{report('Tela cheia não disponível neste navegador.')}});
document.addEventListener('spoti:tool',()=>{if(frame&&window.SpotiNavigation?.current()!==system)close('Jogo encerrado ao sair do Arcade. Salve seu progresso antes de trocar de aba.')});
window.addEventListener('pagehide',()=>{if(frame)close()});

}
