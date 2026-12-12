(()=>{
 'use strict';
 const $=id=>document.getElementById(id),podium=$('community-podium'),list=$('community-list'),state=$('community-state'),refresh=$('community-refresh');
 let busy=false;
 const valid=x=>x&&typeof x.alias==='string'&&x.alias.length<=32&&x.alias.length>0;
 const initials=x=>[...x.trim().split(/\s+/).slice(0,2).map(w=>[...w][0]||'').join('').toUpperCase()].slice(0,2).join('')||'V';
 const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
 async function load(){
  if(busy)return;busy=true;refresh.disabled=true;state.textContent='Consultando classificação…';
  try{
   const r=await fetch('/api/account?route=community',{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('unavailable');
   const data=await r.json(),owner=data.owner;
   if(valid(owner)){$('founder-name').textContent=owner.alias;$('founder-avatar').textContent=initials(owner.alias);$('founder-bio').textContent='Responsável pelo projeto VimoBr.';$('founder-status').textContent='Perfil público do fundador';}
   else{$('founder-name').textContent='VimoBr';$('founder-avatar').textContent='V';$('founder-status').textContent='Identidade pública ainda não configurada.'}
   const rows=(Array.isArray(data.ranking)?data.ranking:[]).filter(x=>valid(x)&&Number.isInteger(x.points)&&x.points>=1&&x.points<=30).slice(0,20);
   podium.replaceChildren();list.replaceChildren();
   rows.forEach((person,i)=>{const rank=i+1;if(rank<=3){const card=node('div','podium-person');card.dataset.rank=String(rank);card.append(node('div','podium-avatar',initials(person.alias)),node('strong','',person.alias),node('small','',person.points+' ponto'+(person.points===1?'':'s')),node('div','podium-step',String(rank)));podium.append(card)}else{const li=node('li');li.append(node('span','',String(rank).padStart(2,'0')),node('strong','',person.alias),node('span','',person.points+' pts'));list.append(li)}});
   podium.hidden=!rows.length;list.hidden=rows.length<=3;state.textContent=rows.length?'':'Ainda não há participantes com uso registrado.';
  }catch{state.textContent='Classificação temporariamente indisponível.'}finally{busy=false;refresh.disabled=false}
 }
 refresh.addEventListener('click',load);load();
})();
