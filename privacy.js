(()=>{
'use strict';
const key='spoti.privacy.v1',defaults={analytics:false,weather:false};
function read(){try{const raw=JSON.parse(localStorage.getItem(key));return raw&&typeof raw.analytics==='boolean'&&typeof raw.weather==='boolean'?raw:null}catch{return null}}
let choice=read(),script=null,started=false,returnFocus=null;
window.SpotiPrivacy=Object.freeze({allows:kind=>(choice||defaults)[kind]===true});
function analytics(){
 if(started||!choice?.analytics||document.body.dataset.noAnalytics==='true'||location.search||location.hash)return;
 started=true;
 window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};
 script=document.createElement('script');script.defer=true;script.src='/_vercel/insights/script.js';
 script.addEventListener('error',()=>{script.remove();script=null},{once:true});document.head.append(script);
}
const box=document.createElement('section');box.className='privacy-banner';box.hidden=true;box.setAttribute('aria-labelledby','privacy-title');
box.innerHTML='<h2 id="privacy-title">Sua privacidade</h2><p>O armazenamento essencial mantém suas preferências e funções. Analytics e clima por localização aproximada são opcionais. <a href="/privacidade.html">Saiba mais</a>.</p><div class="privacy-options"><label><input type="checkbox" id="privacy-analytics"> Medição de visitas (Analytics)</label><label><input type="checkbox" id="privacy-weather"> Clima por localização aproximada</label></div><div class="privacy-actions"><button type="button" data-choice="none">Recusar opcionais</button><button type="button" data-choice="all">Aceitar opcionais</button><button type="button" data-choice="custom">Salvar seleção</button></div><p role="status" id="privacy-status" hidden></p>';
document.body.append(box);
const a=box.querySelector('#privacy-analytics'),w=box.querySelector('#privacy-weather'),status=box.querySelector('#privacy-status');
function show(focus=false){a.checked=!!choice?.analytics;w.checked=!!choice?.weather;status.hidden=true;box.hidden=false;if(focus){returnFocus=document.activeElement;a.focus()}}
function save(next){
 const previous=choice;choice=next;let persisted=true;try{localStorage.setItem(key,JSON.stringify(next))}catch{persisted=false}
 box.hidden=true;returnFocus?.focus();returnFocus=null;
 // Removing the script alone does not remove its event handlers. Reload after revocation.
 if(previous?.analytics&&!next.analytics&&started){location.reload();return}
 analytics();document.dispatchEvent(new Event('spoti:privacy'));
 if(!persisted){status.textContent='A escolha vale apenas nesta página; o navegador não permitiu salvá-la.';status.hidden=false;box.hidden=false}
}
box.addEventListener('click',e=>{const button=e.target.closest('[data-choice]');if(!button)return;const value=button.dataset.choice;save(value==='custom'?{analytics:a.checked,weather:w.checked}:{analytics:value==='all',weather:value==='all'})});
for(const trigger of document.querySelectorAll('[data-privacy-open]'))trigger.addEventListener('click',()=>show(true));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden&&choice){box.hidden=true;returnFocus?.focus();returnFocus=null}});
window.addEventListener('storage',e=>{if(e.key===key||e.key===null){const next=read();if(started&&!next?.analytics){location.reload();return}choice=next;analytics();document.dispatchEvent(new Event('spoti:privacy'));if(!choice)show()}});
if(!choice)show();else analytics();
})();