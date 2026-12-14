(()=>{
 const $=id=>document.getElementById(id),gate=$('admin-gate'),content=$('admin-content');let pending=false,seq=0,last=0,authorized=false,teamBusy=false,teamLoaded=false;
 function hide(){authorized=false;content.hidden=true;gate.hidden=false}
 function fail(kind){hide();teamLoaded=false;$('team-search-results').replaceChildren();$('team-current-members').replaceChildren();$('team-query').value='';$('admin-gate-title').textContent=kind==='login'?'Entre na sua conta.':kind==='denied'?'Acesso restrito.':'Verificação indisponível.';$('admin-gate-message').textContent=kind==='login'?'Uma sessão válida é necessária.':kind==='denied'?'Seu usuário não está autorizado como administrador.':'Não foi possível confirmar a permissão.';$('admin-login').hidden=kind!=='login';$('admin-retry').hidden=kind==='login';$('admin-home').hidden=false}
 function show(data){
  $('admin-welcome').textContent=data.name?'Olá, '+data.name+'. Acompanhe o estado do projeto.':'Acompanhe a configuração e a publicação do site.';
  $('admin-deployment').textContent=/^[a-f0-9]{12}$/i.test(data.deployment||'')?data.deployment:'Não informado';
  $('admin-environment').textContent=({production:'Produção',preview:'Prévia',development:'Desenvolvimento'})[data.environment]||'Ambiente não informado';
  const stamp=new Date(data.checkedAt);$('admin-last-check').textContent='Permissão verificada '+(Number.isFinite(stamp.getTime())?'às '+stamp.toLocaleTimeString('pt-BR'):'agora');
  for(const [id,key] of [['admin-team','team'],['admin-media','media'],['admin-account-service','accountService']]){const configured=data.configuration?.[key]===true;$(id).textContent=configured?'Configurado':'Não configurado';$(id).dataset.configured=String(configured)}
  authorized=true;gate.hidden=true;content.hidden=false;document.dispatchEvent(new Event('vimo:admin-ready'));
  if(!teamLoaded&&!teamBusy)void refreshTeam();
 }
 async function verify(force=false){
  if(pending||teamBusy||document.hidden||!force&&Date.now()-last<60000)return;
  const id=++seq;pending=true;last=Date.now();$('admin-refresh').disabled=true;if(!authorized)hide();
  $('admin-gate-title').textContent='Verificando acesso.';$('admin-gate-message').textContent='Confirmando sua permissão com o servidor.';for(const key of ['admin-login','admin-retry','admin-home'])$(key).hidden=true;
  try{
   const call=()=>fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'admin'}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(22000)});
   const r=await (navigator.locks?.request?navigator.locks.request('vimo-session',call):call());
   if(id!==seq)return;if(r.status===401){fail('login');return}if(r.status===403){fail('denied');return}if(!r.ok)throw Error('unavailable');
   const data=await r.json();if(id!==seq)return;if(data.role!=='administrator'||data.configuration?.authentication!==true)throw Error('invalid');show(data);
  }catch{if(id===seq)fail('unavailable')}finally{pending=false;$('admin-refresh').disabled=false;if(id!==seq)verify(true)}
 }
 function requestTeam(action,args={}){
  const call=()=>fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...args}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(26000)});
  return navigator.locks?.request?navigator.locks.request('vimo-session',call):call();
 }
 const node=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
 function status(message){$('team-directory-status').textContent=message}
 function drawRows(host,rows,search=false){
  host.replaceChildren();
  if(!rows.length){host.append(node('p','admin-directory-empty',search?'Nenhuma conta encontrada.':'Nenhum colaborador cadastrado.'));return}
  for(const p of rows){
   const row=node('div','admin-directory-row'),info=node('div','admin-directory-person'),initial=node('div','admin-directory-initial',String(p.name||'C').slice(0,1).toUpperCase()),details=node('div');
   details.append(node('strong','',p.name||'Colaborador'),node('small','',p.username?'@'+p.username:p.role||'Integrante'));info.append(initial,details);row.append(info);
   const btn=node('button',search?'admin-directory-add':'admin-directory-remove',search?(p.member?'Na equipe':'Adicionar'):(p.locked?'Vercel':'Remover'));btn.type='button';btn.disabled=search?!!p.member:!!p.locked;
   if(!btn.disabled)btn.addEventListener('click',()=>{if(!search&&!confirm('Remover este colaborador da equipe?'))return;void manageTeam(search?'team-add':'team-remove',{userId:p.userId})});
   row.append(btn);host.append(row);
  }
 }
 function setTeamBusy(value){teamBusy=value;for(const el of document.querySelectorAll('.admin-directory button')){if(value){if(!el.disabled){el.dataset.teamBusy='1';el.disabled=true}}else if(el.dataset.teamBusy){el.disabled=false;delete el.dataset.teamBusy}}}
 async function teamCall(action,args={}){
  const r=await requestTeam(action,args);if(r.status===401||r.status===403){fail(r.status===401?'login':'denied');throw Error('Sessão não autorizada.')}
  const d=await r.json();if(!r.ok){if(action==='team-list'&&Array.isArray(d.members)&&authorized)drawRows($('team-current-members'),d.members);throw Error(d.error||'Não foi possível concluir a operação.')}return d;
 }
 async function refreshTeam(){
  if(!authorized||teamBusy)return;const stamp=seq;setTeamBusy(true);status('Carregando equipe…');
  try{const data=await teamCall('team-list');if(stamp!==seq||!authorized)return;drawRows($('team-current-members'),data.members||[]);teamLoaded=true;status('')}
  catch(e){if(stamp===seq&&authorized)status(e.message||'Equipe indisponível.')}
  finally{setTeamBusy(false);if(stamp!==seq)void verify(true)}
 }
 async function manageTeam(action,args){
  if(!authorized||teamBusy)return;const stamp=seq;setTeamBusy(true);status(action==='team-search'?'Buscando contas…':'Atualizando equipe…');
  try{
   const data=await teamCall(action,args);if(stamp!==seq||!authorized)return;
   if(action==='team-search'){drawRows($('team-search-results'),data.users||[],true);status((data.users||[]).length+' resultado(s).')}
   else{const list=await teamCall('team-list');if(stamp!==seq||!authorized)return;drawRows($('team-current-members'),list.members||[]);teamLoaded=true;$('team-search-results').replaceChildren();status(action==='team-add'?'Colaborador adicionado.':'Colaborador removido.')}
  }catch(e){if(stamp===seq&&authorized)status(e.message||'Operação indisponível.')}
  finally{setTeamBusy(false);if(stamp!==seq)void verify(true)}
 }
 $('team-search-form').addEventListener('submit',e=>{e.preventDefault();void manageTeam('team-search',{query:$('team-query').value})});
 $('team-refresh').addEventListener('click',()=>void refreshTeam());
 $('admin-refresh').addEventListener('click',()=>verify(true));$('admin-retry').addEventListener('click',()=>verify(true));
 window.addEventListener('storage',e=>{if(e.key==='vimo.account.changed'||e.key===null){++seq;hide();verify(true)}});
 window.addEventListener('pageshow',e=>{if(e.persisted){++seq;hide();verify(true)}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify(true)});
 setInterval(()=>verify(),60000);verify(true);
})();
