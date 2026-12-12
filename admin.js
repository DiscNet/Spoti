(()=>{
 const $=id=>document.getElementById(id),gate=$('admin-gate'),content=$('admin-content');let pending=false,seq=0,last=0;
 function hide(){content.hidden=true;gate.hidden=false}
 function fail(kind){hide();$('admin-gate-title').textContent=kind==='login'?'Entre na sua conta.':kind==='denied'?'Acesso restrito.':'Verificação indisponível.';$('admin-gate-message').textContent=kind==='login'?'Uma sessão válida é necessária.':kind==='denied'?'Seu usuário não está autorizado como administrador.':'Não foi possível confirmar a permissão.';$('admin-login').hidden=kind!=='login';$('admin-retry').hidden=kind==='login';$('admin-home').hidden=false}
 function show(data){
  $('admin-welcome').textContent=data.name?'Olá, '+data.name+'. Acompanhe o estado do projeto.':'Acompanhe a configuração e a publicação do site.';
  $('admin-deployment').textContent=/^[a-f0-9]{12}$/i.test(data.deployment||'')?data.deployment:'Não informado';
  $('admin-environment').textContent=({production:'Produção',preview:'Prévia',development:'Desenvolvimento'})[data.environment]||'Ambiente não informado';
  const stamp=new Date(data.checkedAt);$('admin-last-check').textContent='Permissão verificada '+(Number.isFinite(stamp.getTime())?'às '+stamp.toLocaleTimeString('pt-BR'):'agora');
  for(const [id,key] of [['admin-team','team'],['admin-media','media'],['admin-account-service','accountService']]){const configured=data.configuration?.[key]===true;$(id).textContent=configured?'Configurado':'Não configurado';$(id).dataset.configured=String(configured)}
  gate.hidden=true;content.hidden=false;
 }
 async function verify(force=false){
  if(pending||document.hidden||!force&&Date.now()-last<60000)return;
  const id=++seq;pending=true;last=Date.now();$('admin-refresh').disabled=true;hide();
  $('admin-gate-title').textContent='Verificando acesso.';$('admin-gate-message').textContent='Confirmando sua permissão com o servidor.';for(const key of ['admin-login','admin-retry','admin-home'])$(key).hidden=true;
  try{
   const call=()=>fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'admin'}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(22000)});
   const r=await (navigator.locks?.request?navigator.locks.request('vimo-session',call):call());
   if(id!==seq)return;if(r.status===401){fail('login');return}if(r.status===403){fail('denied');return}if(!r.ok)throw Error('unavailable');
   const data=await r.json();if(id!==seq)return;if(data.role!=='administrator'||data.configuration?.authentication!==true)throw Error('invalid');show(data);
  }catch{if(id===seq)fail('unavailable')}finally{pending=false;$('admin-refresh').disabled=false;if(id!==seq)verify(true)}
 }
 $('admin-refresh').addEventListener('click',()=>verify(true));$('admin-retry').addEventListener('click',()=>verify(true));
 window.addEventListener('storage',e=>{if(e.key==='vimo.account.changed'||e.key===null){++seq;hide();verify(true)}});
 window.addEventListener('pageshow',e=>{if(e.persisted){++seq;hide();verify(true)}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify(true)});
 setInterval(()=>verify(),60000);verify(true);
})();
