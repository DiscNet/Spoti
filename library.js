const $=id=>document.getElementById(id);
const TYPES=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/ogg','audio/webm','audio/flac','video/mp4','video/webm','video/quicktime']);
const KINDS=['image','audio','video'],LABELS={image:'Imagem',audio:'Música',video:'Vídeo'};
const LIMIT=50*1024*1024,SESSION_KEY='vimo.library.session.v1';
let cfg=null,session=null,user=null,mode='login',items=[],filter='all',epoch=0,busy=false,refreshing=null,previewUrl=null;
function message(id,text){$(id).textContent=text}
function setSession(next){session=next?.access_token&&next?.refresh_token?{access_token:next.access_token,refresh_token:next.refresh_token}:null;try{if(session)sessionStorage.setItem(SESSION_KEY,JSON.stringify(session));else sessionStorage.removeItem(SESSION_KEY)}catch{}}
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').replaceChildren()}
function setMode(next){
 mode=next;
 const recovery=next==='recover',reset=next==='reset',signup=next==='signup',claim=next==='claim',legacy=next==='legacy',login=next==='login';
 $('auth-title').textContent=({login:'Entrar',signup:'Criar conta',recover:'Recuperar senha',reset:'Nova senha',claim:'Escolha seu usuário',legacy:'Acessar conta antiga'})[next];
 $('auth-caption').textContent=({login:'Entre com seu usuário e senha.',signup:'Escolha seu usuário e senha. Guarde a senha: contas novas não têm recuperação por e-mail.',recover:'A recuperação por e-mail está disponível somente para contas antigas cadastradas com e-mail.',reset:'Escolha uma nova senha para sua conta.',claim:'Escolha um nome de usuário único. Seus arquivos continuarão na mesma conta.',legacy:'Entre uma vez com seu e-mail e escolha um usuário.'})[next];
 const needName=login||signup||claim,needEmail=recovery||legacy,needPassword=!recovery&&!claim;
 $('username-label').hidden=!needName;$('username').required=needName;$('username-hint').hidden=!signup&&!claim;
 $('email-label').hidden=!needEmail;$('email').required=needEmail;$('email-label').firstChild.textContent='E-mail da conta antiga';$('email').disabled=!needEmail;
 $('password-label').hidden=!needPassword;$('password').required=needPassword;$('password').minLength=signup||reset?8:1;$('password').autocomplete=signup||reset?'new-password':'current-password';
 $('submit').textContent=({login:'Entrar',signup:'Criar conta',recover:'Enviar link',reset:'Atualizar senha',claim:'Salvar usuário',legacy:'Continuar'})[next];
 $('switch-mode').textContent=login?'Criar conta':claim?'Sair da conta':'Voltar ao login';$('recover').hidden=!legacy;$('legacy').hidden=!login;
 $('password').value='';message('auth-status','')
}
function setBusy(next){busy=next;$('submit').disabled=next||!cfg;$('upload').disabled=next;$('logout').disabled=next;$('files').disabled=next}
function err(text,status=0){const e=new Error(text);e.status=status;return e}
async function request(path,{method='GET',body,token,headers={},raw=false}={}){
 const h=new Headers(headers);h.set('apikey',cfg.key);if(token)h.set('Authorization','Bearer '+token);
 if(body!==undefined&&!(body instanceof Blob)&&!(body instanceof FormData)){h.set('Content-Type','application/json');body=JSON.stringify(body)}
 const r=await fetch(cfg.url+path,{method,body,headers:h,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(120000)});
 if(!r.ok){let d={};try{d=await r.json()}catch{};throw err(String(d.msg||d.message||d.error_description||d.error||'Operação não concluída').slice(0,180),r.status)}
 if(raw)return r.blob();if(r.status===204)return null;const text=await r.text();return text?JSON.parse(text):null
}
async function refresh(){
 if(!session)throw err('Entre novamente na sua conta.',401);
 if(refreshing)return refreshing;
 const generation=epoch,old=session.refresh_token;
 refreshing=(async()=>{const next=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:old}});if(generation!==epoch||!session)throw err('Sessão encerrada.',401);setSession(next);return session.access_token})().finally(()=>{refreshing=null});
 return refreshing
}
async function authed(path,options={}){
 if(!session)throw err('Entre novamente na sua conta.',401);
 const generation=epoch;
 try{return await request(path,{...options,token:session.access_token})}
 catch(e){if(e.status!==401||generation!==epoch)throw e;const token=await refresh();return request(path,{...options,token})}
}
const redirect=()=>encodeURIComponent(location.origin+'/login');
const authPath=(name)=>'/auth/v1/'+name+'?redirect_to='+redirect();
function signedOut(){epoch++;setSession(null);user=null;items=[];clearPreview();if($('viewer').open)$('viewer').close();$('items').replaceChildren();$('files').value='';$('identity').textContent='';$('library').hidden=true;$('auth').hidden=false;setMode('login')}
async function loadUser(){
 const u=await authed('/auth/v1/user');if(!/^[0-9a-f-]{36}$/i.test(u?.id||''))throw err('Conta inválida.',401);user=u;return u
}
async function enterLibrary(){
 await loadUser();
 const profile=await authed('/rest/v1/vimo_usernames?select=username&user_id=eq.'+encodeURIComponent(user.id));
 const username=Array.isArray(profile)?profile[0]?.username:null;
 if(!username){$('auth').hidden=false;$('library').hidden=true;setMode('claim');return}
 $('auth').hidden=true;$('library').hidden=false;$('identity').textContent='@'+username;await listItems()
}
async function usernameLogin(username,password){
 const r=await fetch('/api/username-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password}),cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(25000)});
 let d;try{d=await r.json()}catch{throw err('Login temporariamente indisponível.',503)}
 if(!r.ok)throw err(d.error||'Não foi possível entrar.',r.status);
 if(!d.access_token||!d.refresh_token)throw err('Sessão inválida.',503);
 return d
}
async function usernameSignup(username,password){
 const r=await fetch('/api/username-signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password}),cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(30000)});
 let d;try{d=await r.json()}catch{throw err('Cadastro temporariamente indisponível.',503)}
 if(!r.ok||!d.created)throw err(d.error||'Não foi possível criar a conta.',r.status);
}
function normalizeUsername(value){const n=String(value||'').trim().toLowerCase();return /^[a-z0-9_]{3,24}$/.test(n)?n:null}
function fileKind(type){return TYPES.has(type)?type.split('/')[0]:null}
function safeName(name){return String(name||'arquivo').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/^\.+/,'').trim().slice(0,150)||'arquivo'}
function storagePath(kind,name){if(!user||!KINDS.includes(kind))throw err('Caminho inválido');return [cfg.bucket,user.id,kind,name].map(encodeURIComponent).join('/')}
function displayName(name){return String(name).replace(/^[0-9a-f-]{36}--/i,'')}
function sizeText(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB'}
function button(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',action);return b}
function render(){
 const q=$('search').value.trim().toLocaleLowerCase('pt-BR');const visible=items.filter(x=>(filter==='all'||x.kind===filter)&&displayName(x.name).toLocaleLowerCase('pt-BR').includes(q));
 $('empty').hidden=visible.length>0;
 $('items').replaceChildren(...visible.map(item=>{
 const card=document.createElement('article');card.className='item';const kind=document.createElement('span');kind.className='kind';kind.textContent=LABELS[item.kind];const title=document.createElement('strong');title.textContent=displayName(item.name);const meta=document.createElement('small');meta.textContent=sizeText(Number(item.metadata?.size)||0);const actions=document.createElement('div');actions.className='actions';
 actions.append(button('Abrir',()=>mediaAction(item,false)),button('Baixar',()=>mediaAction(item,true)),button('Excluir',()=>removeItem(item)));card.append(kind,title,meta,actions);return card
 }))
}
async function listItems(){
 const generation=epoch;message('library-status','Carregando biblioteca…');const all=[];
 try{for(const kind of KINDS){let offset=0;for(;;){const page=await authed('/storage/v1/object/list/'+encodeURIComponent(cfg.bucket),{method:'POST',body:{prefix:user.id+'/'+kind,limit:100,offset,sortBy:{column:'created_at',order:'desc'}}});if(generation!==epoch)return;if(!Array.isArray(page))throw err('Resposta inválida do armazenamento.');all.push(...page.filter(x=>x.id&&typeof x.name==='string'&&!x.name.includes('/')).map(x=>({...x,kind})));if(page.length<100)break;offset+=100}}
 items=all.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));render();message('library-status',items.length+' arquivo(s) na biblioteca.')
 }catch(e){if(generation!==epoch)return;message('library-status','Não foi possível carregar a biblioteca. Verifique a configuração do armazenamento.');if(e.status===401)signedOut()}
}
async function mediaAction(item,download){
 if(busy||!user)return;const generation=epoch;setBusy(true);message('library-status','Preparando arquivo…');
 try{const blob=await authed('/storage/v1/object/authenticated/'+storagePath(item.kind,item.name),{raw:true});if(generation!==epoch)return;
 if(download){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=displayName(item.name);a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 else{clearPreview();if(!fileKind(blob.type)||fileKind(blob.type)!==item.kind)throw err('Formato de visualização não suportado. Use Baixar.');previewUrl=URL.createObjectURL(blob);const media=document.createElement(item.kind==='image'?'img':item.kind==='audio'?'audio':'video');media.src=previewUrl;if(item.kind==='image')media.alt=displayName(item.name);else{media.controls=true;media.preload='metadata';media.playsInline=true}$('viewer-name').textContent=displayName(item.name);$('preview').append(media);if(!$('viewer').open)$('viewer').showModal()}
 message('library-status','');
 }catch(e){if(generation===epoch)message('library-status',e.status===401?'Sessão expirada. Entre novamente.':e.message)}finally{if(generation===epoch)setBusy(false)}
}
async function removeItem(item){
 if(busy||!user||!confirm('Excluir permanentemente '+displayName(item.name)+' da biblioteca?'))return;
 const generation=epoch;setBusy(true);
 try{await authed('/storage/v1/object/'+encodeURIComponent(cfg.bucket),{method:'DELETE',body:{prefixes:[user.id+'/'+item.kind+'/'+item.name]}});if(generation===epoch)await listItems()}catch(e){if(generation===epoch)message('library-status','Não foi possível excluir o arquivo.')}finally{if(generation===epoch)setBusy(false)}
}
$('auth-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!cfg||busy)return;
 const email=$('email').value.trim(),password=$('password').value,username=normalizeUsername($('username').value),action=mode;
 if(['login','signup','claim'].includes(action)&&!username){message('auth-status','Escolha um usuário de 3 a 24 letras, números ou _.');return}
 setBusy(true);message('auth-status','Processando…');
 try{
  if(action==='recover'){await request(authPath('recover'),{method:'POST',body:{email}});message('auth-status','Se a conta existir, um link de recuperação será enviado.');return}
  if(action==='reset'){await authed('/auth/v1/user',{method:'PUT',body:{password}});await enterLibrary();return}
  if(action==='claim'){await authed('/rest/v1/rpc/vimo_claim_username',{method:'POST',body:{p_username:username}});await enterLibrary();return}
  if(action==='signup'){
   await usernameSignup(username,password);
   try{setSession(await usernameLogin(username,password))}
   catch{setMode('login');message('auth-status','Conta criada! Entre com seu usuário e senha.');return}
  }else if(action==='legacy')setSession(await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}));
  else setSession(await usernameLogin(username,password));
  try{await enterLibrary()}catch(e){if(action==='signup'&&session){setSession(null);setMode('login');message('auth-status','Conta criada. Não foi possível abrir a biblioteca: confira a configuração SQL e entre novamente.');return}throw e}
 }catch(e){
  if(!['reset','claim'].includes(action)&&session)setSession(null);
  const note=e.status===429?'Muitas tentativas. Tente novamente mais tarde.':action==='login'?(e.status===503?'Login por usuário aguardando configuração ou temporariamente indisponível.':'Usuário ou senha incorretos.'):action==='claim'?'Não foi possível reservar o usuário. Ele pode já estar em uso ou a configuração pode estar pendente.':action==='legacy'?'Não foi possível acessar a conta antiga. Verifique o e-mail e a senha.':action==='reset'?'Não foi possível atualizar a senha. Solicite um novo link.':action==='signup'?(e.message||'Não foi possível criar a conta.'):'Não foi possível concluir. Tente novamente.';
  message('auth-status',note)
 }finally{$('password').value='';setBusy(false)}
});
$('switch-mode').addEventListener('click',()=>{if(busy)return;if(mode==='reset'||mode==='claim')signedOut();else setMode(mode==='login'?'signup':'login')});
$('recover').addEventListener('click',()=>{if(!busy)setMode('recover')});
$('legacy').addEventListener('click',()=>{if(!busy)setMode('legacy')});
$('logout').addEventListener('click',async()=>{if(busy)return;const token=session?.access_token;signedOut();setBusy(false);if(token){try{await request('/auth/v1/logout?scope=local',{method:'POST',token})}catch{message('auth-status','Sessão local encerrada. Não foi possível confirmar a revogação no servidor.')}}});
$('upload').addEventListener('click',async()=>{
 if(!user||busy)return;const files=[...$('files').files];if(!files.length){message('library-status','Selecione pelo menos um arquivo.');return}
 const generation=epoch;let ok=0,failed=0;setBusy(true);
 try{for(const file of files){if(generation!==epoch)return;const kind=fileKind(file.type);if(!kind||file.size===0||file.size>LIMIT){failed++;continue}
 message('library-status','Guardando '+(ok+failed+1)+' de '+files.length+'…');
 const name=crypto.randomUUID()+'--'+safeName(file.name);const data=new FormData();data.append('cacheControl','0');data.append('',file);
 try{await authed('/storage/v1/object/'+storagePath(kind,name),{method:'POST',body:data,headers:{'x-upsert':'false'}});ok++}catch{failed++}}
 if(generation!==epoch)return;$('files').value='';await listItems();message('library-status',ok+' arquivo(s) guardado(s). '+(failed?failed+' não enviado(s): formato, tamanho, conexão ou cota.':''))
 }finally{if(generation===epoch)setBusy(false)}
});
for(const b of document.querySelectorAll('[data-kind]'))b.addEventListener('click',()=>{filter=b.dataset.kind;for(const x of document.querySelectorAll('[data-kind]'))x.setAttribute('aria-pressed',String(x===b));render()});
$('search').addEventListener('input',render);$('close-viewer').addEventListener('click',()=>$('viewer').close());$('viewer').addEventListener('close',clearPreview);
async function init(){
 setMode('login');
 const hash=new URLSearchParams(location.hash.slice(1));if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 try{const response=await fetch('/api/library-config',{cache:'no-store'});const config=await response.json();if(!response.ok||!config.configured)throw err('Biblioteca aguardando configuração do servidor.');cfg=config;
 if(hash.get('access_token')&&hash.get('refresh_token')){setSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token')});await loadUser();if(hash.get('type')==='recovery'){setMode('reset');setBusy(false);return}}
 else{try{setSession(JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null'))}catch{setSession(null)}}
 if(session){try{await enterLibrary()}catch{signedOut();message('auth-status','Sessão expirada. Entre novamente.')}}else message('auth-status','');
 setBusy(false)
 }catch(e){cfg=null;setBusy(false);message('auth-status','Biblioteca aguardando configuração do servidor. O restante do Vimo continua disponível.')}
}
init();
