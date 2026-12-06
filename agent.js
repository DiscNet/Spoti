(()=>{
'use strict';
const el=id=>document.getElementById(id);
const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function platform(raw){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;if(u.hostname==='open.spotify.com'&&/^\/(?:intl-[a-z-]+\/)?track\/[A-Za-z0-9]{22}\/?$/.test(u.pathname))return 'spotify';if(['www.instagram.com','instagram.com','m.instagram.com'].includes(u.hostname)&&/^\/(?:[A-Za-z0-9._]+\/)?(?:reel|reels|p|tv)\/[A-Za-z0-9_-]{3,80}\/?$/.test(u.pathname))return 'instagram';}catch{}return null;}
function ready(id){const node=el(id);return !!node&&!node.hidden;}
function context(){return {tool:window.SpotiNavigation?.current()||'spotify',videoReady:ready('insta-result'),audioReady:ready('insta-audio-result'),trackReady:ready('result'),localAudioReady:ready('local-audio-result')};}
function plan(message,state=context()){
 const t=normal(message);
 if(/^(como|por que|porque|o que|qual|quais|explique|ensine|da para|tem como)\b/.test(t))return null;
 const links=String(message).match(/https:\/\/[^\s<>"']+/g)||[];
 const recognized=links.map(x=>x.replace(/[),.;!?]+$/,'')).map(url=>({url,tool:platform(url)})).filter(x=>x.tool);
 if(recognized.length===1&&/^(?:(?:por favor|pode|voce pode|quero|eu quero)\s+)*(?:baixar|baixe|preparar|prepare|download)\b/.test(t)){
 const x=recognized[0];return {id:'prepare',tool:x.tool,url:x.url,label:x.tool==='spotify'?'Preparar faixa':'Preparar vídeo',reply:'Posso preparar esse link com a ferramenta do VimoBr. Use apenas conteúdo que você tem autorização para baixar.'};}
 if(/^(?:(?:por favor|pode|voce pode|quero|eu quero)\s+)*(?:extrair|extraia|separar|separe|tirar|tire|converter|converta)\b.*\b(audio|som|wav|mp3)\b/.test(t)&&!links.length){
 const local=/\b(arquivo local|meu arquivo|meu computador|meu celular)\b/.test(t)||!state.videoReady;
 const prefix=/\bmp3\b/.test(t)?'A extração atual gera WAV, não MP3. ':'';
 return local?{id:'navigate',tool:'local-audio',label:'Abrir extrator WAV',reply:prefix+'Selecione um arquivo seu no extrator. O processamento é local.'}:{id:'extract',label:'Extrair áudio WAV',reply:prefix+'Posso usar o vídeo preparado no Instagram, sem solicitar o arquivo novamente à Tokito.'};}
 if(/^(?:(?:por favor|pode|voce pode|quero|eu quero)\s+)*(?:baixar|baixe|salvar|salve)\b.*\b(audio|wav|mp3|video|faixa)\b/.test(t)&&!links.length){
 if(/\bvideo\b/.test(t)&&state.videoReady)return {id:'download',target:'insta-download',label:'Baixar vídeo',reply:'O vídeo preparado está disponível.'};
 if(/\b(audio|wav)\b/.test(t)&&state.audioReady)return {id:'download',target:'insta-audio-download',label:'Baixar WAV',reply:'O áudio extraído está disponível.'};
 if(/\b(audio|wav)\b/.test(t)&&state.localAudioReady)return {id:'download',target:'local-audio-download',label:'Baixar WAV',reply:'O áudio local está disponível.'};
 if(/\b(faixa|mp3)\b/.test(t)&&state.trackReady)return {id:'download',target:'download',label:'Baixar MP3',reply:'A faixa preparada está disponível.'};}
 const match=t.match(/^(?:(?:por favor|pode|voce pode)\s+)*(?:abrir|abra|ir para|mostre|acesse)\s+(?:a aba |o |a )?(spotify|instagram|extrator|audio)[.!? ]*$/);
 if(match)return {id:'navigate',tool:['spotify','instagram'].includes(match[1])?match[1]:'local-audio',label:'Abrir ferramenta',reply:'Posso abrir essa ferramenta para você.'};
 return null;
}
const panels={'insta-download':'insta-result','insta-audio-download':'insta-audio-result','local-audio-download':'local-audio-result','download':'result'};
function capture(a){if(a.id==='extract')return el('insta-download')?.getAttribute('href');if(a.id==='download'&&Object.hasOwn(panels,a.target))return el(a.target)?.getAttribute('href');return null;}
function run(a,snapshot){
 if(a.id==='navigate'){if(!window.SpotiNavigation.open(a.tool))throw Error('Ferramenta indisponível.');return 'Ferramenta aberta.';}
 if(a.id==='prepare'){if(platform(a.url)!==a.tool)throw Error('Link não reconhecido.');const i=el(a.tool==='spotify'?'url':'insta-url'),f=el(a.tool==='spotify'?'form':'insta-form'),b=el(a.tool==='spotify'?'submit':'insta-submit');if(b.disabled)throw Error('Já existe uma preparação em andamento.');window.SpotiNavigation.open(a.tool);i.value=a.url;f.requestSubmit();return 'Preparação iniciada.';}
 if(a.id==='extract'){if(!ready('insta-result')||!snapshot||capture(a)!==snapshot||el('insta-extract').disabled)throw Error('O vídeo mudou ou está sendo processado. Solicite novamente.');window.SpotiNavigation.open('instagram');el('insta-extract').click();return 'Extração solicitada.';}
 if(a.id==='download'){if(!Object.hasOwn(panels,a.target)||!ready(panels[a.target])||!snapshot||capture(a)!==snapshot)throw Error('O arquivo mudou ou não está disponível.');el(a.target).click();return 'Download solicitado.';}
 throw Error('Ação não permitida.');
}
window.SpotiAgent=Object.freeze({plan,context,capture,run});
})();
