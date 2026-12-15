import {mountVisualStudio,switchStudio,syncVisualStudio,updateStudioDecor,replayStudioEffect} from './profile-editor-visual.js?v=1';
import {portraitStyle,PORTRAIT_DEFAULT,PORTRAIT_RECIPES,applyPortrait,fitAvatarDimensions} from './profile-portrait.js?v=1';
import {isAvatarName,avatarType,preserveGif,AVATAR_BYTES} from './profile-avatar.js?v=1';
import {teamAppearance,normalizeTags,GRIMOIRE_COLLECTION,GAME_COLLECTIONS,teamVisibility,teamVisibilityFlags} from './team-card-model.js?v=5';
import {renderTeamCard,replayTeamEffect} from './team-card.js?v=4';
import {mountDecorGallery,readDecorGallery,setDecorGallery} from './team-decor-gallery.js?v=3';
import {cloverFive,ornamentArt,profileFrame,effectArt} from './team-decor-art.js?v=3';
const $=id=>document.getElementById(id);
const isProfile=document.body.dataset.page==='profile';
let navigating=false,initialLoadSignal=null,profileRenderSeq=0,profileAvatarVersion=null,profileCoverName=null;
const presentation=()=>window.VimoAccountPresentation;
function go(path){navigating=true;location.replace(path)}
function on(id,event,fn){$(id)?.addEventListener(event,fn)}
function showProfileStatus(text,offerLogin=false,stage='session'){
 if(!isProfile)return;
 const loader=$('profile-loading');
 $('library').hidden=true;loader.hidden=false;loader.dataset.stage=offerLogin?'error':stage;loader.setAttribute('aria-busy',String(!offerLogin));
 message('profile-loading-title',offerLogin?'Não foi possível abrir seu perfil':'Carregando perfil');message('profile-loading-message',text);$('profile-login-link').hidden=!offerLogin;$('profile-retry').hidden=!offerLogin;
}
function announceAccount(reason){presentation()?.clear();try{localStorage.setItem('vimo.account.changed',reason+':'+Date.now())}catch{}}
function updateHeader(){
 if(!isProfile||!user||!profileUsername)return;
 const p=readProfile(),admin=session?.isAdmin===true;
 $('profile-admin-status').hidden=!admin;$('profile-admin-panel').hidden=!admin;$('team-edit-shortcut').hidden=!session?.teamMember;
 window.dispatchEvent(new CustomEvent('vimo:account-identity',{detail:{authenticated:true,complete:true,username:profileUsername,name:p.name||profileUsername,isAdmin:admin,shape:p.shape,avatarVersion:p.avatar?user.id+'/'+p.avatar:null,avatarUrl:profileAvatarUrl}}))
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
const TYPES=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/ogg','audio/webm','audio/flac','video/mp4','video/webm','video/quicktime']);
const KINDS=['image','audio','video'],LABELS={image:'Imagem',audio:'Música',video:'Vídeo'};
const LIMIT=50*1024*1024,SESSION_KEY='vimo.library.session.v1';
let cfg=null,session=null,user=null,mode='login',items=[],filter='all',epoch=0,busy=false,refreshing=null,previewUrl=null,profileAvatarUrl=null,profileDraftUrl=null,profileUsername='',avatarDraft=null,coverDraft=null,coverUrl=null,coverDraftUrl=null,viewMode='grid',sortMode='recent';
function message(id,text){const el=$(id);if(el)el.textContent=text}
function setSession(next){session=typeof next?.access_token==='string'?{access_token:next.access_token,profileUser:next.profileUser,isAdmin:next.isAdmin===true,teamMember:next.teamMember||null}:null}
async function sessionRequest(action,refresh_token){
 const call=async()=>{
  const r=await fetch('/api/library-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...(refresh_token?{refresh_token}:{})}),credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
  let d;try{d=await r.json()}catch{throw err('Sessão temporariamente indisponível.',503)}
  if(!r.ok)throw err(d.error||'Sessão indisponível.',r.status);
  return d
 };
 return navigator.locks?.request?navigator.locks.request('vimo-session',call):call()
}
async function adoptSession(next){
 if(!next?.refresh_token)throw err('Sessão inválida.',503);
 setSession(await sessionRequest('adopt',next.refresh_token));announceAccount('login');
 try{sessionStorage.removeItem(SESSION_KEY)}catch{}
}
async function endSession(){
 signedOut();setBusy(true);
 if(isProfile)showProfileStatus('Encerrando sessão…');
 try{await sessionRequest('logout');announceAccount('logout');if(isProfile)go('/login');else setMode('login')}
 catch(e){
  if(isProfile)showProfileStatus('Não foi possível confirmar a saída. Recarregue e tente novamente.',true);
  else message('auth-status','Sessão local encerrada. Não foi possível confirmar a revogação.');
 }finally{if(!navigating)setBusy(false)}
}
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview').replaceChildren()}
function setMode(next){
 if(isProfile)return;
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
function setBusy(next){
 busy=next;
 if($('submit'))$('submit').disabled=next||!cfg;
 for(const id of ['upload','logout','files','edit-profile','save-profile','save-team-public','close-profile','profile-photo','remove-avatar','profile-name','profile-bio','profile-tagline','profile-accent','profile-preset','profile-shape','profile-motion','profile-view','profile-sort','profile-cover','remove-cover','profile-team-visibility','profile-team-layout','team-replay-effect','team-grimoire-preset','team-ultrakill-preset','team-oneshot-preset','profile-team-description','profile-team-status','profile-team-admin','edit-team-card','rename-username','rename-submit']){
  const el=$(id);if(el)el.disabled=next
 }
 for(const tag of document.querySelectorAll('[data-team-tag],[data-team-decor],[data-avatar-control],[data-avatar-recipe],#avatar-reset,[data-studio-choice],[data-studio-open]'))tag.disabled=next;
 if($('profile-team-admin'))$('profile-team-admin').disabled=next||session?.isAdmin!==true;syncVisualStudio();
}
function err(text,status=0){const e=new Error(text);e.status=status;return e}
async function request(path,{method='GET',body,token,headers={},raw=false}={}){
 const h=new Headers(headers);h.set('apikey',cfg.key);if(token)h.set('Authorization','Bearer '+token);
 if(body!==undefined&&!(body instanceof Blob)&&!(body instanceof FormData)){h.set('Content-Type','application/json');body=JSON.stringify(body)}
 const r=await fetch(cfg.url+path,{method,body,headers:h,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:initialLoadSignal||AbortSignal.timeout(120000)});
 if(!r.ok){let d={};try{d=await r.json()}catch{};throw err(String(d.msg||d.message||d.error_description||d.error||'Operação não concluída').slice(0,180),r.status)}
 if(raw)return r.blob();if(r.status===204)return null;const text=await r.text();return text?JSON.parse(text):null
}
async function refresh(){
 if(!session)throw err('Entre novamente na sua conta.',401);
 if(refreshing)return refreshing;
 const generation=epoch;
 refreshing=(async()=>{const next=await sessionRequest('restore');if(generation!==epoch||!session)throw err('Sessão encerrada.',401);setSession(next);updateHeader();return session.access_token})().finally(()=>{refreshing=null});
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
function signedOut(){
 epoch++;profileRenderSeq++;setSession(null);user=null;items=[];profileUsername='';presentation()?.clear();window.dispatchEvent(new CustomEvent('vimo:account-identity',{detail:{authenticated:false}}));
 try{sessionStorage.removeItem(SESSION_KEY)}catch{}
 if(isProfile){
  $('profile-admin-status').hidden=true;$('profile-admin-panel').hidden=true;
  clearProfile();clearPreview();if($('viewer').open)$('viewer').close();
  $('items').replaceChildren();$('files').value='';$('identity').textContent='';$('library').hidden=true
 }else{$('auth').hidden=false;setMode('login')}
}
async function loadUser(){
 const hint=session?.profileUser;if(session)delete session.profileUser;
 const u=/^[0-9a-f-]{36}$/i.test(hint?.id||'')?hint:await authed('/auth/v1/user');if(!/^[0-9a-f-]{36}$/i.test(u?.id||''))throw err('Conta inválida.',401);user=u;return u
}
async function enterLibrary(){
 if(isProfile)showProfileStatus('Carregando identidade e preferências…',false,'identity');
 await loadUser();
 const profile=await authed('/rest/v1/vimo_usernames?select=username&user_id=eq.'+encodeURIComponent(user.id));
 const username=Array.isArray(profile)?profile[0]?.username:null;
 if(!username){if(isProfile)go('/login');else setMode('claim');return}
 if(!isProfile){go('/perfil');return}
 profileUsername=username;$('rename-username').value=username;applyAppearance(readProfile());
 const generation=epoch;
 // Show authenticated identity first; avatar, cover and collection populate independently.
 const media=renderProfile();
 $('empty').hidden=true;
 const listing=listItems();
 // Finish only the remaining entrance, never wait for the continuous swim.
 // Fast loads can otherwise remove the loader before the last ribbon appears.
 const loader=$('profile-loading');
 if(!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const entries=[...loader.querySelectorAll('.profile-wave-arrival')].flatMap(node=>node.getAnimations?.()||[]).filter(a=>a.playState==='running'||a.pending);
  if(entries.length){
   let timer;try{await Promise.race([Promise.allSettled(entries.map(a=>a.finished)),new Promise(resolve=>{timer=setTimeout(resolve,1300)})]);}finally{clearTimeout(timer)}
  }
 }
 if(generation!==epoch||navigating||!user)return;
 loader.setAttribute('aria-busy','false');loader.hidden=true;$('library').hidden=false;
 await Promise.all([media,listing]);
 if(generation!==epoch||navigating||!user)return;
 updateHeader();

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
const ICON_PATHS={image:['M3 3h18v18H3z','M3 17l6-6 4 4 3-3 5 5','M8 7h.01'],audio:['M9 18V5l11-2v13M9 7l11-2','M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0','M20 16a3 2 0 1 1-6 0 3 2 0 0 1 6 0'],video:['M3 4h18v16H3z','M10 8l6 4-6 4z']};
function mediaIcon(kind){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
 for(const d of ICON_PATHS[kind]||[]){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);svg.append(p)}
 return svg
}
function bytes(item){return Math.max(0,Number(item.metadata?.size)||0)}
function totalSize(n){return n>=1073741824?(n/1073741824).toFixed(2)+' GB':n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?Math.ceil(n/1024)+' KB':n+' B'}
function sortedItems(list,sort){
 const date=x=>String(x.created_at||'');
 return [...list].sort((a,b)=>sort==='oldest'?date(a).localeCompare(date(b)):sort==='name'?displayName(a.name).localeCompare(displayName(b.name),'pt-BR',{numeric:true,sensitivity:'base'}):sort==='size'?bytes(b)-bytes(a):date(b).localeCompare(date(a)))
}
function render(){
 if(!isProfile)return;
 const q=$('search').value.trim().toLocaleLowerCase('pt-BR');
 const visible=sortedItems(items.filter(x=>(filter==='all'||x.kind===filter)&&displayName(x.name).toLocaleLowerCase('pt-BR').includes(q)),sortMode);
 for(const kind of KINDS)message('count-'+kind,String(items.filter(x=>x.kind===kind).length));
 message('count-size',totalSize(items.reduce((n,x)=>n+bytes(x),0)));
 message('visible-count',visible.length+' / '+items.length+' arquivos');
 $('empty').hidden=visible.length>0;message('empty',items.length?'Nenhum arquivo corresponde à busca.':'Seu acervo está vazio. Adicione suas primeiras mídias.');
 $('items').dataset.view=viewMode;
 $('view-grid').setAttribute('aria-pressed',String(viewMode==='grid'));$('view-list').setAttribute('aria-pressed',String(viewMode==='list'));
 $('items').replaceChildren(...visible.map(item=>{
 const card=document.createElement('article');card.className='item';card.dataset.kind=item.kind;
 const visual=document.createElement('div');visual.className='item-visual';visual.append(mediaIcon(item.kind));
 const kind=document.createElement('span');kind.className='kind';kind.textContent=LABELS[item.kind];const title=document.createElement('strong');title.textContent=displayName(item.name);const meta=document.createElement('small');meta.textContent=totalSize(bytes(item));const actions=document.createElement('div');actions.className='actions';
 actions.append(button('Abrir',()=>mediaAction(item,false)),button('Baixar',()=>mediaAction(item,true)),button('Excluir',()=>removeItem(item)));card.append(visual,kind,title,meta,actions);return card
 }))
}
async function listItems(){
 const generation=epoch;message('library-status','Carregando biblioteca…');
 try{
  const categories=await Promise.all(KINDS.map(async kind=>{
   const entries=[];let offset=0;
   for(;;){
    const page=await authed('/storage/v1/object/list/'+encodeURIComponent(cfg.bucket),{method:'POST',body:{prefix:user.id+'/'+kind,limit:100,offset,sortBy:{column:'created_at',order:'desc'}}});
    if(generation!==epoch)return [];
    if(!Array.isArray(page))throw err('Resposta inválida do armazenamento.');
    entries.push(...page.filter(x=>x.id&&typeof x.name==='string'&&!x.name.includes('/')&&!isAvatarName(x.name)&&!isCoverName(x.name)).map(x=>({...x,kind})));
    if(page.length<100)break;offset+=100;
   }
   return entries
  }));
  if(generation!==epoch)return;
  items=categories.flat().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));render();message('library-status',items.length+' arquivo(s) na biblioteca.')
 }catch(e){
  if(generation!==epoch)return;
  if(e.status===401){signedOut();go('/login');return}
  message('library-status','Não foi possível carregar o acervo. Recarregue a página para tentar novamente.');
  for(const id of ['count-image','count-audio','count-video','count-size'])message(id,'—');
  $('empty').hidden=true
 }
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
on('auth-form','submit',async e=>{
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
   try{await adoptSession(await usernameLogin(username,password))}
   catch{setMode('login');message('auth-status','Conta criada! Entre com seu usuário e senha.');return}
  }else if(action==='legacy')await adoptSession(await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}));
  else await adoptSession(await usernameLogin(username,password));
  try{await enterLibrary()}catch(e){if(action==='signup'&&session){setSession(null);setMode('login');message('auth-status','Conta criada. Não foi possível abrir a biblioteca: confira a configuração SQL e entre novamente.');return}throw e}
 }catch(e){
  if(!['reset','claim'].includes(action)&&session)setSession(null);
  const note=e.status===429?'Muitas tentativas. Tente novamente mais tarde.':action==='login'?(e.status===503?'Login por usuário aguardando configuração ou temporariamente indisponível.':'Usuário ou senha incorretos.'):action==='claim'?'Não foi possível reservar o usuário. Ele pode já estar em uso ou a configuração pode estar pendente.':action==='legacy'?'Não foi possível acessar a conta antiga. Verifique o e-mail e a senha.':action==='reset'?'Não foi possível atualizar a senha. Solicite um novo link.':action==='signup'?(e.message||'Não foi possível criar a conta.'):'Não foi possível concluir. Tente novamente.';
  message('auth-status',note)
 }finally{$('password').value='';if(!navigating)setBusy(false)}
});
on('switch-mode','click',()=>{if(busy)return;if(mode==='reset'||mode==='claim')void endSession();else setMode(mode==='login'?'signup':'login')});
on('recover','click',()=>{if(!busy)setMode('recover')});
on('legacy','click',()=>{if(!busy)setMode('legacy')});
on('logout','click',()=>{if(!busy)void endSession()});
on('upload','click',async()=>{
 if(!user||busy)return;const files=[...$('files').files];if(!files.length){message('library-status','Selecione pelo menos um arquivo.');return}
 const generation=epoch;let ok=0,failed=0;setBusy(true);
 try{for(const file of files){if(generation!==epoch)return;const kind=fileKind(file.type);if(!kind||file.size===0||file.size>LIMIT){failed++;continue}
 message('library-status','Guardando '+(ok+failed+1)+' de '+files.length+'…');
 const name=crypto.randomUUID()+'--'+safeName(file.name);const data=new FormData();data.append('cacheControl','0');data.append('',file);
 try{await authed('/storage/v1/object/'+storagePath(kind,name),{method:'POST',body:data,headers:{'x-upsert':'false'}});ok++}catch{failed++}}
 if(generation!==epoch)return;$('files').value='';await listItems();message('library-status',ok+' arquivo(s) guardado(s). '+(failed?failed+' não enviado(s): formato, tamanho, conexão ou cota.':''))
 }finally{if(generation===epoch)setBusy(false)}
});
for(const b of document.querySelectorAll('.studio-tools nav [data-kind]'))b.addEventListener('click',()=>{filter=b.dataset.kind;for(const x of document.querySelectorAll('.studio-tools nav [data-kind]'))x.setAttribute('aria-pressed',String(x===b));render()});
on('search','input',render);
on('sort-items','change',()=>{sortMode=choice($('sort-items').value,OPTIONS.sort,'recent');render()});
on('view-grid','click',()=>{viewMode='grid';render()});on('view-list','click',()=>{viewMode='list';render()});
if(isProfile){
 const zone=document.querySelector('.studio-upload');
 zone?.addEventListener('dragover',e=>{if(!busy&&user&&e.dataTransfer?.types.includes('Files')){e.preventDefault();zone.dataset.dragging='true'}});
 zone?.addEventListener('dragleave',e=>{if(!zone.contains(e.relatedTarget))zone.dataset.dragging='false'});
 zone?.addEventListener('drop',e=>{e.preventDefault();zone.dataset.dragging='false';if(!busy&&user&&e.dataTransfer?.files.length){try{$('files').files=e.dataTransfer.files;message('library-status',e.dataTransfer.files.length+' arquivo(s) selecionado(s). Clique em Guardar arquivos.')}catch{message('library-status','Selecione os arquivos pelo botão de upload.')}}});
}
on('close-viewer','click',()=>$('viewer').close());on('viewer','close',clearPreview);
// Private profile: user-editable metadata is presentation only, never authorization.
function isCoverName(n){return typeof n==='string'&&/^vimo-cover-[a-f0-9-]{36}\.(webp|jpg)$/.test(n)}
const OPTIONS={accent:['violet','cyan','amber','rose','mono'],preset:['aurora','orbit','ribbon','grid','minimal','ultrakill','oneshot'],shape:['round','soft','square'],motion:['full','subtle','off'],view:['grid','list'],sort:['recent','oldest','name','size']};
const choice=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
const clean=(v,max)=>typeof v==='string'?v.slice(0,max):'';
function readProfile(){
 const d=user?.user_metadata||{};
 return {portrait:portraitStyle(d.vimo_avatar_style),team:teamAppearance(d),teamVisibility:teamVisibility(d),name:clean(d.vimo_display_name,48),bio:clean(d.vimo_bio,160),tagline:clean(d.vimo_tagline,60),avatar:isAvatarName(d.vimo_avatar)?d.vimo_avatar:null,cover:isCoverName(d.vimo_cover)?d.vimo_cover:null,
 accent:choice(d.vimo_accent,OPTIONS.accent,'violet'),preset:choice(d.vimo_preset,OPTIONS.preset,'aurora'),shape:choice(d.vimo_shape,OPTIONS.shape,'round'),motion:choice(d.vimo_motion,OPTIONS.motion,'full'),view:choice(d.vimo_view,OPTIONS.view,'grid'),sort:choice(d.vimo_sort,OPTIONS.sort,'recent')}
}
function applyAppearance(p){
 if(!isProfile)return;
 document.body.dataset.accent=p.accent;document.body.dataset.shape=p.shape;document.body.dataset.motion=p.motion;document.body.dataset.portraitLayout=p.portrait.layout;applyPortrait($('profile-avatar'),p.portrait,p.motion);
 $('studio-cover').dataset.preset=p.preset;viewMode=p.view;sortMode=p.sort;$('sort-items').value=sortMode;$('items').dataset.view=viewMode
}
function showAvatar(id,url,letters){
 const el=$(id);if(!el)return;
 let fallback=el.querySelector('.portrait-initials');if(!fallback){el.replaceChildren();fallback=document.createElement('span');fallback.className='portrait-initials';el.append(fallback)}fallback.textContent=letters;
 const existing=el.querySelector('img');if(existing&&existing.getAttribute('src')===url)return;
 existing?.remove();el.dataset.imageReady='false';
 if(url){const img=document.createElement('img');img.alt='';img.decoding='async';img.addEventListener('load',()=>{if(img.parentNode===el)el.dataset.imageReady='true'},{once:true});img.addEventListener('error',()=>{if(img.parentNode===el){img.remove();el.dataset.imageReady='false'}},{once:true});el.append(img);img.src=url;if(img.complete&&img.naturalWidth)el.dataset.imageReady='true'}
}
function showCover(id,url){const el=$(id);if(url){el.src=url;el.hidden=false}else{el.removeAttribute('src');el.hidden=true}}
function initials(name){return (name.trim().split(/\s+/).slice(0,2).map(p=>[...p][0]||'').join('').toUpperCase()||'V')}
function clearAvatarDraft(){if(profileDraftUrl)URL.revokeObjectURL(profileDraftUrl);profileDraftUrl=null;avatarDraft=null;$('profile-photo').value=''}
function clearCoverDraft(){if(coverDraftUrl)URL.revokeObjectURL(coverDraftUrl);coverDraftUrl=null;coverDraft=null;$('profile-cover').value=''}
function clearDraft(){clearAvatarDraft();clearCoverDraft()}
function clearProfile(){
 clearDraft();if(profileAvatarUrl)URL.revokeObjectURL(profileAvatarUrl);if(coverUrl)URL.revokeObjectURL(coverUrl);profileAvatarUrl=null;coverUrl=null;profileAvatarVersion=null;profileCoverName=null;
 for(const id of ['profile-name','profile-bio','profile-tagline'])$(id).value='';
 for(const id of ['profile-display-name','profile-description','profile-status-line','preview-name','preview-status','preview-handle'])message(id,'');
 showAvatar('profile-avatar',null,'V');showAvatar('edit-avatar',null,'V');showCover('cover-image',null);showCover('edit-cover-image',null);
 if($('profile-dialog').open)$('profile-dialog').close()
}
async function getProfileImage(name,generation){
 if(!name)return null;
 try{
  const blob=await authed('/storage/v1/object/authenticated/'+storagePath('image',name),{raw:true});
  if(generation!==epoch||!user||!(isAvatarName(name)?blob.type===avatarType(name):isCoverName(name)&&['image/webp','image/jpeg'].includes(blob.type))||!blob.size||blob.size>AVATAR_BYTES)return null;
  return {url:URL.createObjectURL(blob),blob};
 }catch{return null}
}
async function renderProfile(){
 const generation=epoch,renderId=++profileRenderSeq,p=readProfile(),name=p.name||profileUsername;
 const current=()=>generation===epoch&&renderId===profileRenderSeq&&!!user;
 const version=p.avatar?user.id+'/'+p.avatar:null;
 const cached=presentation()?.read();
 displayProfileName(name,p.team.prefix);applyProfileDecor(p.team,p.motion);message('identity','@'+profileUsername);
 message('profile-description',p.bio);$('profile-description').hidden=!p.bio;
 message('profile-status-line',p.tagline);$('profile-status-line').hidden=!p.tagline;
 if(profileAvatarVersion!==version){
  if(profileAvatarUrl?.startsWith('blob:'))URL.revokeObjectURL(profileAvatarUrl);
  profileAvatarUrl=version&&cached?.username===profileUsername&&cached.avatarVersion===version?cached.avatarData:null;profileAvatarVersion=version;
 }
 if(profileCoverName!==p.cover){if(coverUrl)URL.revokeObjectURL(coverUrl);coverUrl=null;profileCoverName=p.cover}
 showAvatar('profile-avatar',profileAvatarUrl,initials(name));showCover('cover-image',coverUrl);updateHeader();
 const avatarTask=profileAvatarUrl||!p.avatar?Promise.resolve():getProfileImage(p.avatar,generation).then(asset=>{
  if(!asset)return;
  if(!current()){URL.revokeObjectURL(asset.url);return}
  profileAvatarUrl=asset.url;showAvatar('profile-avatar',profileAvatarUrl,initials(name));updateHeader();presentation()?.saveBlob(version,asset.blob);
 });
 const coverTask=coverUrl||!p.cover?Promise.resolve():getProfileImage(p.cover,generation).then(asset=>{
  if(!asset)return;
  if(!current()){URL.revokeObjectURL(asset.url);return}
  coverUrl=asset.url;showCover('cover-image',coverUrl);
 });
 await Promise.all([avatarTask,coverTask]);
}
function displayProfileName(name,prefix){const title=$('profile-display-name');if(!title)return;title.classList.toggle('profile-name-with-prefix',prefix==='clover5');title.replaceChildren();if(prefix==='clover5')title.append(cloverFive());title.append(document.createTextNode(name))}
function applyProfileDecor(look,motion){
 const banner=$('studio-cover'),portrait=$('profile-decor-portrait');if(!banner||!portrait)return;
 for(const el of [banner,portrait]){for(const key of ['frame','ornament','finish','intensity','effect'])el.dataset[key]=look[key];el.dataset.motion=motion;el.classList.add('profile-decor-surface')}
 banner.querySelector('.team-profile-frame')?.remove();portrait.querySelector('.team-ornament-art')?.remove();banner.querySelector('.team-effect-art')?.remove();
 const frame=profileFrame(look.frame);if(frame)banner.append(frame);
 if(look.ornament!=='none')portrait.append(ornamentArt(look.ornament));
 if(motion!=='off'){const fx=effectArt(look.effect);if(fx){banner.append(fx);banner.dataset.play='yes'}}
}
function editorValues(){
 const visibility=teamVisibilityFlags($('profile-team-visibility').value);
 return {portrait:readPortraitControls(),team:{...readDecorGallery($('team-decor-gallery')),showCover:visibility.showCover,showAdmin:session?.isAdmin===true&&$('profile-team-admin').checked,layout:$('profile-team-layout').value,description:$('profile-team-description').value.trim().slice(0,160),status:$('profile-team-status').value.trim().slice(0,60),tags:normalizeTags([...document.querySelectorAll('[data-team-tag]:checked')].map(el=>el.dataset.teamTag))},teamPublic:visibility.teamPublic,teamAvatar:visibility.teamAvatar,name:$('profile-name').value.trim().slice(0,48),bio:$('profile-bio').value.trim().slice(0,160),tagline:$('profile-tagline').value.trim().slice(0,60),accent:choice($('profile-accent').value,OPTIONS.accent,'violet'),preset:choice($('profile-preset').value,OPTIONS.preset,'aurora'),shape:choice($('profile-shape').value,OPTIONS.shape,'round'),motion:choice($('profile-motion').value,OPTIONS.motion,'full'),view:choice($('profile-view').value,OPTIONS.view,'grid'),sort:choice($('profile-sort').value,OPTIONS.sort,'recent')}
}
function readPortraitControls(){return portraitStyle(Object.fromEntries([...document.querySelectorAll('[data-avatar-control]')].map(el=>[el.dataset.avatarControl,el.value])))}
function setPortraitControls(value){const p=portraitStyle(value);for(const el of document.querySelectorAll('[data-avatar-control]')){el.value=p[el.dataset.avatarControl];const output=$('avatar-'+el.dataset.avatarControl+'-value');if(output)output.value=el.value+'%'}}
function previewProfile(){
 if(!isProfile)return;
 const p=editorValues(),name=p.name||profileUsername,preview=$('editor-preview');
 preview.dataset.accent=p.accent;preview.dataset.preset=p.preset;preview.dataset.shape=p.shape;preview.dataset.portraitLayout=p.portrait.layout;applyPortrait($('edit-avatar'),p.portrait,p.motion);for(const key of ['zoom','x','y'])$('avatar-'+key+'-value').value=p.portrait[key]+'%';
 message('preview-name',name);message('preview-handle','@'+profileUsername);message('preview-status',p.tagline);
 showAvatar('edit-avatar',avatarDraft==='remove'?null:profileDraftUrl||profileAvatarUrl,initials(name));
 showCover('edit-cover-image',coverDraft==='remove'?null:coverDraftUrl||coverUrl);
 const member=session?.teamMember,look=p.team;syncVisualStudio();updateStudioDecor(look,p.motion);
 if(!p.teamPublic||!p.name){$('team-card-preview').replaceChildren(renderTeamCard({name:member?.role||'Integrante da equipe',role:member?.role||'Integrante da equipe',description:member?.description||''},{preview:true}));return}
 $('team-card-preview').replaceChildren(renderTeamCard({name:p.name,role:member?.role||'Integrante da equipe',description:look.description||member?.description||'',status:look.status,tags:look.tags,admin:look.showAdmin,accent:p.accent,preset:p.preset,shape:p.shape,motion:p.motion,layout:look.layout,frame:look.frame,ornament:look.ornament,effect:look.effect,plate:look.plate,prefix:look.prefix,finish:look.finish,nameFont:look.nameFont,intensity:look.intensity,avatar:p.teamAvatar&&avatarDraft!=='remove'?profileDraftUrl||profileAvatarUrl:null,cover:look.showCover&&coverDraft!=='remove'?coverDraftUrl||coverUrl:null},{preview:true}));
}
function openProfile(tab='portrait'){
 if(!user||busy)return;const p=readProfile();clearDraft();setPortraitControls(p.portrait);
 for(const key of ['name','bio','tagline','accent','preset','shape','motion','view','sort'])$('profile-'+key).value=p[key];
 $('profile-team-visibility').value=p.teamVisibility;
 const look=p.team;$('profile-team-admin').checked=look.showAdmin&&session?.isAdmin===true;$('team-admin-option').hidden=session?.isAdmin!==true;$('profile-team-admin').disabled=session?.isAdmin!==true;
 setDecorGallery($('team-decor-gallery'),look);
 for(const field of ['layout','description','status'])$('profile-team-'+field).value=look[field];
 for(const tag of document.querySelectorAll('[data-team-tag]'))tag.checked=look.tags.includes(tag.dataset.teamTag);
 replayStudioEffect();previewProfile();message('profile-status','');switchStudio(typeof tab==='string'?tab:'portrait');$('profile-dialog').showModal()
}
async function normalizeProfileImage(file,width,height,preserveAspect=false){
 if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)||file.size>10*1024*1024||!file.size)throw err('Escolha uma imagem JPG, PNG, WebP ou AVIF de até 10 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40e6)throw err('A imagem é grande demais.');
  if(preserveAspect){const size=fitAvatarDimensions(bitmap.width,bitmap.height);width=size.width;height=size.height}
  const ratio=width/height,sw=preserveAspect?bitmap.width:Math.min(bitmap.width,bitmap.height*ratio),sh=preserveAspect?bitmap.height:sw/ratio,canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');if(!ctx)throw err('Não foi possível preparar a imagem.');
  ctx.drawImage(bitmap,(bitmap.width-sw)/2,(bitmap.height-sh)/2,sw,sh,0,0,width,height);
  const encode=type=>new Promise(resolve=>canvas.toBlob(resolve,type,.85));
  let blob=await encode('image/webp');if(blob?.type!=='image/webp')blob=await encode('image/jpeg');
  if(!blob||!['image/webp','image/jpeg'].includes(blob.type)||blob.size>2*1024*1024)throw err('Não foi possível converter a imagem.');
  return blob
 }finally{bitmap.close()}
}
mountVisualStudio(previewProfile);
on('edit-profile','click',openProfile);
for(const button of document.querySelectorAll('[data-studio-open]'))button.addEventListener('click',()=>openProfile(button.dataset.studioOpen));
for(const el of document.querySelectorAll('[data-avatar-control]'))el.addEventListener('input',previewProfile);
for(const el of document.querySelectorAll('[data-avatar-recipe]'))el.addEventListener('click',()=>{if(busy)return;setPortraitControls({...readPortraitControls(),...PORTRAIT_RECIPES[el.dataset.avatarRecipe]});previewProfile()});
on('avatar-reset','click',()=>{if(!busy){setPortraitControls(PORTRAIT_DEFAULT);previewProfile()}});
on('edit-team-card','click',()=>openProfile('team'));
mountDecorGallery($('team-decor-gallery'),previewProfile);
on('team-grimoire-preset','click',()=>{setDecorGallery($('team-decor-gallery'),GRIMOIRE_COLLECTION);previewProfile()});
 for(const [key,look] of Object.entries(GAME_COLLECTIONS))on('team-'+key+'-preset','click',()=>{setDecorGallery($('team-decor-gallery'),look);for(const k of ['preset','accent','shape'])$('profile-'+k).value=look[k];previewProfile()});
on('team-replay-effect','click',()=>{replayStudioEffect();const p=editorValues();updateStudioDecor(p.team,p.motion);replayTeamEffect($('team-card-preview')?.firstElementChild)});
for(const id of ['visibility','admin','layout','description','status'])on('profile-team-'+id,'input',previewProfile);
for(const tag of document.querySelectorAll('[data-team-tag]'))tag.addEventListener('change',()=>{if(document.querySelectorAll('[data-team-tag]:checked').length>5)tag.checked=false;previewProfile()});
on('close-profile','click',()=>{if(!busy)$('profile-dialog').close()});
on('profile-dialog','cancel',e=>{if(busy)e.preventDefault()});
on('profile-dialog','close',clearDraft);
for(const key of ['name','bio','tagline','accent','preset','shape','motion','view','sort'])on('profile-'+key,'input',previewProfile);
on('remove-avatar','click',()=>{if(busy)return;clearAvatarDraft();avatarDraft='remove';previewProfile()});
on('remove-cover','click',()=>{if(busy)return;clearCoverDraft();coverDraft='remove';previewProfile()});
async function prepareImage(kind){
 const file=$(kind==='avatar'?'profile-photo':'profile-cover').files[0];if(!file||busy)return;const generation=epoch;setBusy(true);
 try{
   let blob;
  if(kind==='avatar'&&file.type==='image/gif'){
   // Keep the original bytes: Canvas would discard animation frames.
   blob=await preserveGif(file);
   const url=URL.createObjectURL(blob),img=new Image();let timer;
   try{img.src=url;await Promise.race([img.decode(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(err('Não foi possível abrir o GIF.')),5000)})]);}
   finally{clearTimeout(timer);URL.revokeObjectURL(url)}
  }else blob=await normalizeProfileImage(file,kind==='avatar'?512:1600,kind==='avatar'?512:480,kind==='avatar');
  if(epoch!==generation||!user)return;
  if(kind==='avatar'){clearAvatarDraft();avatarDraft=blob;profileDraftUrl=URL.createObjectURL(blob)}
  else{clearCoverDraft();coverDraft=blob;coverDraftUrl=URL.createObjectURL(blob)}
  previewProfile();message('profile-status',blob.type==='image/gif'?'GIF animado pronto para salvar.':'Imagem pronta para salvar.')
 }catch(e){message('profile-status',e.message||'Não foi possível abrir a imagem.')}finally{if(epoch===generation)setBusy(false)}
}
on('profile-photo','change',()=>prepareImage('avatar'));on('profile-cover','change',()=>prepareImage('cover'));
async function deleteProfileImage(name){if(!(isAvatarName(name)||isCoverName(name))||!user)return;await authed('/storage/v1/object/'+encodeURIComponent(cfg.bucket),{method:'DELETE',body:{prefixes:[user.id+'/image/'+name]}})}
async function uploadProfileImage(kind,blob){
 const fileName='vimo-'+kind+'-'+crypto.randomUUID()+(kind==='avatar'&&blob.type==='image/gif'?'.gif':blob.type==='image/webp'?'.webp':'.jpg');
 const form=new FormData();form.append('cacheControl','0');form.append('',blob,fileName);
 await authed('/storage/v1/object/'+storagePath('image',fileName),{method:'POST',body:form,headers:{'x-upsert':'false'}});
 return fileName
}
on('rename-form','submit',async e=>{
 e.preventDefault();if(!user||busy)return;
 const name=normalizeUsername($('rename-username').value),generation=epoch;
 if(!name){message('rename-status','Use de 3 a 24 letras sem acentos, números ou _.');return}
 if(name===profileUsername){message('rename-status','Este já é seu usuário.');return}
 setBusy(true);message('rename-status','Alterando usuário…');
 try{
  const result=await authed('/rest/v1/rpc/vimo_rename_username',{method:'POST',body:{p_username:name}});
  if(generation!==epoch)return;
  if(result==='taken'){message('rename-status','Este nome de usuário já está em uso.');return}
  if(result!=='updated'&&result!=='unchanged'){message('rename-status','Não foi possível alterar o usuário.');return}
  profileUsername=name;$('rename-username').value=name;announceAccount('profile');
  const p=readProfile();message('identity','@'+name);displayProfileName(p.name||name,p.team.prefix);updateHeader();
  message('rename-status','Usuário alterado. No próximo login, use @'+name+'.');
 }catch(e){if(generation===epoch)message('rename-status',e.status===404?'Alteração de usuário ainda não habilitada no banco.':'Não foi possível alterar o usuário. Tente novamente.')}
 finally{if(generation===epoch)setBusy(false)}
});
// One deliberate public-card save; ordinary profile saves keep existing visibility.
on('save-team-public','click',()=>{
 if(!user||busy)return;
 const form=$('profile-form');
 if(!form.reportValidity())return;
 $('profile-team-visibility').value='full';
 previewProfile();
 form.requestSubmit($('save-profile'));
});
on('profile-form','submit',async e=>{
 e.preventDefault();if(!user||busy)return;
 const generation=epoch,previous=readProfile(),p=editorValues(),uploaded=[];
 let avatar=previous.avatar,cover=previous.cover,committed=false;
 setBusy(true);message('profile-status','Salvando perfil…');
 try{
  if(avatarDraft==='remove')avatar=null;
  else if(avatarDraft instanceof Blob){avatar=await uploadProfileImage('avatar',avatarDraft);uploaded.push(avatar)}
  if(coverDraft==='remove')cover=null;
  else if(coverDraft instanceof Blob){cover=await uploadProfileImage('cover',coverDraft);uploaded.push(cover)}
  if(epoch!==generation)return;
  const data={vimo_team_cover:p.teamPublic&&p.team.showCover?'yes':'no',vimo_team_admin:p.teamPublic&&p.name&&p.team.showAdmin?'yes':'no',vimo_team_layout:p.team.layout,vimo_team_frame:p.team.frame,vimo_team_ornament:p.team.ornament,vimo_team_effect:p.team.effect,vimo_team_plate:p.team.plate,vimo_team_prefix:p.team.prefix,vimo_team_finish:p.team.finish,vimo_team_name_font:p.team.nameFont,vimo_team_intensity:p.team.intensity,vimo_team_description:p.team.description,vimo_team_status:p.team.status,vimo_team_tags:p.team.tags.join(','),vimo_team_public:p.teamPublic?'yes':'no',vimo_team_avatar:p.teamPublic&&p.teamAvatar?'yes':'no',vimo_display_name:p.name,vimo_bio:p.bio,vimo_tagline:p.tagline,vimo_avatar:avatar,vimo_avatar_style:JSON.stringify(p.portrait),vimo_cover:cover,vimo_accent:p.accent,vimo_preset:p.preset,vimo_shape:p.shape,vimo_motion:p.motion,vimo_view:p.view,vimo_sort:p.sort};
  const updated=await authed('/auth/v1/user',{method:'PUT',body:{data}});
  if(epoch!==generation)return;
  committed=true;user=updated;announceAccount('profile');applyAppearance(readProfile());await renderProfile();render();updateHeader();
  for(const old of [previous.avatar!==avatar?previous.avatar:null,previous.cover!==cover?previous.cover:null]){if(old){try{await deleteProfileImage(old)}catch{}}}
  $('profile-dialog').close();message('library-status','Perfil atualizado.')
 }catch(e){if(epoch===generation){if(!committed){for(const name of uploaded){try{await deleteProfileImage(name)}catch{}}}message('profile-status','Não foi possível salvar o perfil. Tente novamente.')}}
 finally{if(epoch===generation)setBusy(false)}
});
async function loadConfig(){
 const response=await fetch('/api/library-config',{cache:'no-store',signal:AbortSignal.timeout(10000)});const config=await response.json();if(!response.ok||!config.configured)throw err('Biblioteca aguardando configuração do servidor.');cfg=config;
}
async function restoreSavedSession(){
 try{
  let legacy=null;try{legacy=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null')}catch{}
  if(legacy?.refresh_token)await adoptSession(legacy);else setSession(await sessionRequest('restore'))
 }catch(e){if(e.status!==401)throw e;setSession(null);presentation()?.clear();try{sessionStorage.removeItem(SESSION_KEY)}catch{}}
}
async function init(){
 if(!isProfile)setMode('login');setBusy(true);
 if(isProfile)showProfileStatus('Verificando sua sessão…',false,'session');
 const hash=new URLSearchParams(location.hash.slice(1));if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 try{
  if(!isProfile&&hash.get('access_token')&&hash.get('refresh_token')){
   await loadConfig();
   await adoptSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token')});
   await loadUser();if(hash.get('type')==='recovery'){setMode('reset');return}
  }else await Promise.all([loadConfig(),restoreSavedSession()]);
  if(session){if(isProfile)initialLoadSignal=AbortSignal.timeout(25000);await enterLibrary()}else if(isProfile)go('/login');else message('auth-status','');
 }catch(e){
  if(e.status===401){signedOut();if(isProfile){go('/login');return}}
  const text=cfg?(e.status===401?'Sessão expirada. Entre novamente.':'Não foi possível restaurar a sessão agora. Recarregue a página ou entre novamente.'):'Biblioteca aguardando configuração do servidor.';
  if(isProfile)showProfileStatus(text,true);else message('auth-status',text);
 }finally{initialLoadSignal=null;if(!navigating)setBusy(false)}
}
on('profile-retry','click',()=>location.reload());
init();
