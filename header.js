(() => {
 'use strict';
 document.addEventListener('DOMContentLoaded',()=>{
   const button=document.getElementById('header-primary'),label=document.getElementById('header-action-label'),icon=document.getElementById('header-action-icon'),feedback=document.getElementById('header-action-feedback');
   const network=document.getElementById('header-network'),networkLabel=document.getElementById('header-network-label'),motion=document.getElementById('motion');
   if(!button||!label||!icon||!feedback||!network||!networkLabel||!motion)return;
   const actions=Object.freeze({spotify:{id:'url',kind:'link'},instagram:{id:'insta-url',kind:'link'},'local-audio':{id:'local-audio-file',kind:'file'},'image-lab':{id:'lab-file',kind:'file'}});
   const current=()=>window.SpotiNavigation?.current();
   let serial=0,timer=0;
   function message(value){
     clearTimeout(timer);feedback.textContent=value;feedback.hidden=!value;
     if(value)timer=setTimeout(()=>{feedback.hidden=true;feedback.textContent=''},6500);
   }
   function syncTool(){
     serial++;const action=actions[current()];button.hidden=!action;
     if(action){label.textContent=action.kind==='file'?'Selecionar arquivo':'Colar link';
       button.setAttribute('aria-label',label.textContent);button.title=label.textContent;
       button.querySelector('.header-action-short').textContent=action.kind==='file'?'Arquivo':'Colar';
       icon.setAttribute('d',action.kind==='file'?'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4':'M8 5H5v16h14V5h-3M8 3h8v4H8z');
       button.disabled=false;
     }
     message('');
   }
   function syncNetwork(){const online=navigator.onLine;network.dataset.online=String(online);networkLabel.textContent=online?'Online':'Offline';}
   function syncMotion(){const paused=document.documentElement.dataset.motion==='paused';motion.setAttribute('aria-pressed',String(paused));motion.setAttribute('aria-label',paused?'Ativar animações':'Pausar animações');motion.title=paused?'Ativar animações':'Pausar animações';}
   button.addEventListener('click',async()=>{
     const tool=current(),action=actions[tool],input=action&&document.getElementById(action.id);
     if(!input)return;
     message('');
     if(input.disabled||input.readOnly){message('Aguarde o processamento atual.');return;}
     if(action.kind==='file'){input.click();return;}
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
   document.addEventListener('spoti:tool',syncTool);document.addEventListener('spoti:motion',syncMotion);
   window.addEventListener('online',syncNetwork);window.addEventListener('offline',syncNetwork);
   syncTool();syncNetwork();syncMotion();
 },{once:true});
})();
