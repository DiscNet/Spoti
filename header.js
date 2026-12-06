(() => {
 'use strict';
 document.addEventListener('DOMContentLoaded',()=>{
   const button=document.getElementById('header-primary'),label=document.getElementById('header-action-label'),icon=document.getElementById('header-action-icon'),feedback=document.getElementById('header-action-feedback');
   const motion=document.getElementById('motion');
   if(!button||!label||!icon||!feedback||!motion)return;
   const actions=Object.freeze({spotify:{id:'url',kind:'link'},instagram:{id:'insta-url',kind:'link'},youtube:{id:'youtube-url',kind:'link'},'download-other':{id:'tiktok-url',kind:'link'},'video-upscale':{id:'video-upscale-url',kind:'link'},'local-audio':{id:'local-audio-file',kind:'file'},'image-lab':{id:'lab-file',kind:'file'},'image-generator':{id:'lab-ai-prompt',kind:'prompt'},'image-upscale':{id:'upscale-file',kind:'file'}});
   const current=()=>window.SpotiNavigation?.current();
   const getAction=()=>current()==='video-upscale'&&document.getElementById('video-source-file')?.getAttribute('aria-pressed')==='true'?{id:'video-upscale-file',kind:'file'}:actions[current()];
   let serial=0,timer=0;
   function message(value){
     clearTimeout(timer);feedback.textContent=value;feedback.hidden=!value;
     if(value)timer=setTimeout(()=>{feedback.hidden=true;feedback.textContent=''},6500);
   }
   function syncTool(){
     serial++;const action=getAction();button.hidden=!action;
     if(action){const searching=current()==='image-lab'&&!document.getElementById('lab-search-source')?.hidden;const generating=action.kind==='prompt'||(current()==='image-lab'&&document.getElementById('lab-source-ai')?.getAttribute('aria-pressed')==='true');label.textContent=generating?'Escrever prompt':searching?'Buscar imagem':action.kind==='file'?'Selecionar arquivo':'Colar link';
       button.setAttribute('aria-label',label.textContent);button.title=label.textContent;
       button.querySelector('.header-action-short').textContent=generating?'Prompt':searching?'Buscar':action.kind==='file'?'Arquivo':'Colar';
       icon.setAttribute('d',searching?'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M16 16l4.5 4.5':action.kind==='file'?'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4':'M8 5H5v16h14V5h-3M8 3h8v4H8z');
       button.disabled=false;
     }
     message('');
   }
   function syncMotion(){const paused=document.documentElement.dataset.motion==='paused';motion.setAttribute('aria-pressed',String(paused));motion.setAttribute('aria-label',paused?'Ativar animações':'Pausar animações');motion.title=paused?'Ativar animações':'Pausar animações';}
   button.addEventListener('click',async()=>{
     const tool=current(),action=getAction(),input=action&&document.getElementById(action.id);
     if(!input)return;
     message('');
     if(input.disabled||input.readOnly){message('Aguarde o processamento atual.');return;}
     if(action.kind==='prompt'||(tool==='image-lab'&&document.getElementById('lab-source-ai')?.getAttribute('aria-pressed')==='true')){document.getElementById('lab-ai-prompt')?.focus();return;}
     if(action.kind==='file'){if(tool==='image-upscale'){document.getElementById('upscale-source-file')?.click();input.click();return;}if(tool==='image-lab'&&!document.getElementById('lab-search-source')?.hidden){document.getElementById('lab-search-query')?.focus();return;}input.click();return;}
     const id=++serial;
     button.disabled=true;
     try{
       if(!navigator.clipboard?.readText)throw Error('clipboard unavailable');
       const value=(await navigator.clipboard.readText()).trim();
       if(id!==serial||current()!==tool)return;
       if(input.disabled||input.readOnly){message('Aguarde o processamento atual.');return;}
       if(!value){input.focus();message('Área de transferência vazia.');return;}
       if(value.length>2048){input.focus();message('O conteúdo copiado é muito longo para um link.');return;}
       input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
       message('Link colado. Confira antes de preparar.');
     }catch{if(id===serial&&current()===tool){input.focus();message('Cole o link diretamente no campo.');}}
     finally{if(id===serial)button.disabled=false;}
   });
   document.addEventListener('spoti:tool',syncTool);document.addEventListener('spoti:image-source',syncTool);document.addEventListener('spoti:video-source',syncTool);document.addEventListener('spoti:motion',syncMotion);
   syncTool();syncMotion();
 },{once:true});
})();
