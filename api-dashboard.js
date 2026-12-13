const $=id=>document.getElementById(id);
const ui={content:$('keys-content'),login:$('keys-login'),status:$('keys-status'),refresh:$('keys-refresh'),count:$('keys-count'),total:$('keys-total'),last:$('keys-last'),limit:$('keys-limit'),empty:$('keys-empty'),list:$('keys-list'),create:$('keys-create'),name:$('keys-name'),add:$('keys-add'),secretPanel:$('keys-secret-panel'),secret:$('keys-secret'),show:$('keys-show'),copy:$('keys-copy'),dismiss:$('keys-dismiss')};
let keys=[],busy=false,authenticated=false;
const fmt=n=>Number(n).toLocaleString('pt-BR');
const date=v=>{if(!v)return '—';const d=new Date(v);return Number.isNaN(+d)?'—':d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})};
function notice(s,error=false){ui.status.textContent=s;ui.status.dataset.error=String(error)}
function clearSecret(){ui.secret.value='';ui.secret.type='password';ui.show.textContent='Mostrar';ui.secretPanel.hidden=true}
function reveal(secret){clearSecret();ui.secret.value=secret;ui.secretPanel.hidden=false;ui.secretPanel.scrollIntoView({block:'nearest'})}
function sync(){ui.refresh.disabled=busy;ui.name.disabled=busy;ui.add.disabled=busy||!authenticated||keys.length>=5;for(const b of ui.list.querySelectorAll('button'))b.disabled=busy}
function element(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el}
function render(){
 ui.count.textContent=fmt(keys.length)+' / 5';ui.total.textContent=fmt(keys.reduce((sum,k)=>sum+k.requests,0));const last=keys.map(k=>k.lastUsedAt).filter(Boolean).sort((a,b)=>new Date(b)-new Date(a))[0];ui.last.textContent=date(last);ui.limit.textContent=keys.length+' / 5';ui.empty.hidden=keys.length!==0;ui.list.replaceChildren();
 for(const key of keys){
  const row=element('article',undefined,'keys-row'),name=element('div'),info=element('dl'),actions=element('div',undefined,'keys-actions');
  name.append(element('h3',key.name),element('code',key.prefix+'…'));
  for(const [label,value] of [['Criada',date(key.createdAt)],['Trocada',date(key.rotatedAt)],['Último uso',date(key.lastUsedAt)],['Requisições',fmt(key.requests)]])info.append(element('dt',label),element('dd',value));
  for(const [label,fn] of [['Renomear',()=>rename(key)],['Trocar chave',()=>rotate(key)],['Revogar',()=>revoke(key)]]){const b=element('button',label);b.type='button';b.addEventListener('click',fn);actions.append(b)}
  row.append(name,info,actions);ui.list.append(row);
 }sync()
}
async function request(action,payload={}){
 const run=async()=>{
  const r=await fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...payload}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
  const data=await r.json().catch(()=>({}));
  if(r.status===401){authenticated=false;keys=[];clearSecret();render();ui.content.hidden=true;ui.login.hidden=false;throw Error('Entre na sua conta.')}
  if(!r.ok)throw Error(data.error||'Não foi possível concluir.');
  authenticated=true;ui.login.hidden=true;ui.content.hidden=false;return data;
 };
 return navigator.locks?.request?navigator.locks.request('vimo-session',run):run()
}
async function operation(fn){if(busy)return;busy=true;sync();try{await fn()}catch(e){notice(e.message,true)}finally{busy=false;sync()}}
async function refresh(){return operation(async()=>{notice('Atualizando…');const data=await request('api-key-list');keys=data.keys;render();notice('Dados atualizados.')})}
async function change(action,payload,message){return operation(async()=>{if(!ui.secretPanel.hidden&&!confirm('Você ainda está visualizando uma chave nova. Continuar e ocultá-la?'))return;clearSecret();notice('Processando…');const data=await request(action,payload);if(data.secret)reveal(data.secret);if(data.key){keys=[data.key,...keys.filter(k=>k.id!==data.key.id)].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt))}else if(data.revoked){keys=keys.filter(k=>k.id!==payload.id)}render();notice(message);if(action==='api-key-create')ui.name.value='';})}
function rename(k){const name=prompt('Novo nome da chave:',k.name)?.trim();if(name&&name!==k.name)change('api-key-rename',{id:k.id,name},'Nome atualizado.')}
function rotate(k){if(confirm('Trocar a chave '+k.name+'? A chave antiga será invalidada.'))change('api-key-rotate',{id:k.id},'Chave trocada. Copie a nova credencial.')}
function revoke(k){if(confirm('Revogar '+k.name+'? A chave e suas métricas serão removidas.'))change('api-key-revoke',{id:k.id},'Chave revogada.')}
ui.create.addEventListener('submit',e=>{e.preventDefault();const name=ui.name.value.trim();if(name)change('api-key-create',{name},'Chave criada. Copie a credencial.')});ui.refresh.addEventListener('click',refresh);
ui.show.addEventListener('click',()=>{const visible=ui.secret.type==='password';ui.secret.type=visible?'text':'password';ui.show.textContent=visible?'Ocultar':'Mostrar'});
ui.copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(ui.secret.value);notice('Chave copiada.')}catch{ui.secret.type='text';ui.show.textContent='Ocultar';ui.secret.select();notice('Copie a chave manualmente.')}});
ui.dismiss.addEventListener('click',clearSecret);window.addEventListener('pagehide',clearSecret);refresh();
