// Session token remains in this module's memory. Never place it in links, storage, or examples.
let docsSession=null,docsSessionPending=null;
const docsSessionListeners=new Set();
const teamStatus=document.getElementById('docs-team-status');
function setDocsSession(session,message){
 docsSession=session;
 if(teamStatus){teamStatus.textContent=message;teamStatus.dataset.active=String(Boolean(session));}
 for(const listener of docsSessionListeners)listener();
}
async function checkDocsSession({force=false}={}){
 if(docsSessionPending)return docsSessionPending;
 if(!force&&docsSession&&docsSession.expiresAt>Date.now()+30000)return docsSession;
 docsSessionPending=(async()=>{
  try{
   const r=await fetch('/api/library-session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'docs-access'}),cache:'no-store',redirect:'error',referrerPolicy:'same-origin',signal:AbortSignal.timeout(15000)});
   if(!r.ok){setDocsSession(null,r.status===503?'Não foi possível verificar a equipe. Use uma API Key.':'Use uma API Key para testar as rotas.');return null}
   const data=await r.json();
   if(!['administrator','developer','collaborator'].includes(data.role)||typeof data.access_token!=='string'||!data.access_token){setDocsSession(null,'Use uma API Key para testar as rotas.');return null}
   const label={administrator:'Administrador',developer:'Desenvolvedor',collaborator:'Colaborador'}[data.role];
   const session={token:data.access_token,role:data.role,expiresAt:Date.now()+Math.max(1,Math.min(3600,Number(data.expiresIn)||300))*1000};
   setDocsSession(session,label+' · Acesso da equipe ativo, sem API Key no console.');
   return session;
  }catch{setDocsSession(null,'Não foi possível verificar a sessão. Use uma API Key.');return null}
 })();
 try{return await docsSessionPending}finally{docsSessionPending=null}
}
function mountBratConsole(prefix,path,format){
const $=id=>document.getElementById(id.replace(/^brat-/,prefix+'-'));
const isWelcome=prefix==='welcome'||prefix==='welcome-compact',filename=(isWelcome?prefix:'brat')+'.'+format,media='image/'+format;
if(!$('brat-form'))return;
const form=$('brat-form'),text=$('brat-text'),count=$('brat-count'),urlField=$('brat-url'),curl=$('brat-curl'),submit=$('brat-submit'),preview=$('brat-preview'),placeholder=$('brat-placeholder'),status=$('brat-status'),http=$('brat-http'),meta=$('brat-meta'),download=$('brat-download');
const apiKey=$('brat-api-key'),image=isWelcome?$('brat-image'):null,color=isWelcome?$('brat-color'):null,subtext=isWelcome?$('brat-subtext'):null,subcount=isWelcome?$('brat-subtext-count'):null;
const scale=isWelcome?$('brat-scale'):null,expand=isWelcome?$('brat-expand'):null;
const compactFields=prefix==='welcome-compact'?['server','role','channel','members'].map(name=>({name,el:$('brat-'+name)})):[];
let objectUrl=null,running=false;
const validKey=()=>/^vimo_[a-f0-9]{64}$/.test(apiKey.value.trim());
const keyGroup=form.querySelector('.docs-key-group'),copyButton=$('brat-copy');
const teamAccess=()=>Boolean(docsSession);
const canRun=()=>teamAccess()||validKey();
const validInput=()=>isWelcome?Boolean(image.value.trim())&&image.validity.valid&&Array.from(text.value).length<=60&&Array.from(subtext.value).length<=90&&compactFields.every(({el})=>el.validity.valid):Boolean(text.value.trim());
function endpoint(includeSecret=false){
 const u=new URL(path,location.origin);
 u.searchParams.set('text',text.value.trim());if(isWelcome){u.searchParams.set('image',image.value.trim());u.searchParams.set('color',color.value);u.searchParams.set('subtext',subtext.value.trim());u.searchParams.set('scale',scale.value);for(const {name,el} of compactFields){if(el.value.trim())u.searchParams.set(name,el.value.trim())}}else u.searchParams.set('background',form.querySelector('[name=background]:checked').value);u.searchParams.set('apikey',includeSecret?apiKey.value.trim():'SUA_API_KEY');return u;
}
function sync(){const u=endpoint();urlField.value=u.href;u.searchParams.delete('apikey');curl.textContent="curl --get '"+u.href.replace(/'/g,'%27')+"' --data-urlencode \"apikey=$VIMO_API_KEY\" -o "+filename;count.textContent=Array.from(text.value).length+' / '+(isWelcome?60:240);if(subcount)subcount.textContent=Array.from(subtext.value).length+' / 90';const staff=teamAccess();keyGroup.hidden=staff;apiKey.disabled=staff;apiKey.required=!staff;if(staff)apiKey.value='';submit.disabled=running||!validInput()||!canRun();copyButton.disabled=!validInput()||(!staff&&!validKey());copyButton.textContent=staff?'Copiar URL (modelo)':'Copiar URL'}
function report(value,error=false){status.textContent=value;status.dataset.error=String(error)}
async function copy(value,field){try{await navigator.clipboard.writeText(value);report('Copiado.')}catch{if(field){field.focus();field.select();report('Selecione e copie o endereço manualmente.')}else report('Selecione o exemplo e copie manualmente.')}}
form.addEventListener('input',sync);form.addEventListener('change',sync);
$('brat-copy').addEventListener('click',()=>{if(canRun()&&validInput())copy(endpoint(!teamAccess()).href,null)});$('brat-copy-curl').addEventListener('click',()=>copy(curl.textContent));
form.addEventListener('submit',async e=>{
 e.preventDefault();if(running||!validInput()||!canRun())return;
 running=true;sync();http.textContent='...';report('Gerando imagem…');const started=performance.now(),staff=teamAccess();
 if(isWelcome)status.closest('.docs-response').scrollIntoView({block:'nearest'});
 try{
  const timeout=format==="gif"||isWelcome?40000:25000;
  let response;
  if(staff){
   const session=await checkDocsSession();
   if(!session)throw Error('Sessão da equipe indisponível. Entre novamente ou use uma API Key.');
   const params=endpoint(false).searchParams;params.delete('apikey');
   const payload=JSON.stringify(Object.fromEntries(params));
   const run=token=>fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:payload,cache:'no-store',redirect:'error',referrerPolicy:'same-origin',signal:AbortSignal.timeout(timeout)});
   response=await run(session.token);
   // Retry only a rejected authentication, before any rendering can have occurred.
   if(response.status===401){const fresh=await checkDocsSession({force:true});if(fresh)response=await run(fresh.token)}
   if(response.status===401||response.status===403)setDocsSession(null,'Acesso da equipe não confirmado. Use uma API Key ou entre novamente.');
  }else response=await fetch(endpoint(true),{cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});
  http.textContent='HTTP '+response.status;
  if(!response.ok){const data=await response.json().catch(()=>({}));throw Error(data.error||'Não foi possível gerar a imagem.')}
  if(response.headers.get('content-type')?.split(';')[0]!==media)throw Error('A API não retornou '+format.toUpperCase()+'.');
  const blob=await response.blob();if(!blob.size||blob.size>4*1024*1024)throw Error('Resposta inválida.');
  const next=URL.createObjectURL(blob);let dimensions;try{const img=new Image();img.src=next;await img.decode();dimensions=img.naturalWidth+' × '+img.naturalHeight}catch{URL.revokeObjectURL(next);throw Error('Não foi possível abrir o '+format.toUpperCase()+'.')}
  if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=next;preview.src=next;preview.hidden=false;placeholder.hidden=true;download.href=next;download.hidden=false;
  if(expand)expand.href=next;
  meta.textContent=dimensions+' · '+(blob.size/1024).toFixed(1)+' KiB · '+Math.round(performance.now()-started)+' ms';report(expand?'Imagem gerada. Toque para ampliar.':'Imagem gerada com sucesso.');
 }catch(error){report(String(error.message||'Falha na requisição.').replace(/vimo_[a-f0-9]{64}/g,'[chave ocultada]'),true);if(http.textContent==='...')http.textContent='ERRO'}
 finally{running=false;sync()}
});
window.addEventListener('pagehide',e=>{apiKey.value='';sync();if(!e.persisted&&objectUrl)URL.revokeObjectURL(objectUrl)});
docsSessionListeners.add(sync);sync();


}
mountBratConsole('brat','/api/brat','png');
mountBratConsole('brat-gif','/api/brat-gif','gif');
mountBratConsole('welcome','/api/welcome','png');
mountBratConsole('welcome-compact','/api/welcome-compact','png');
checkDocsSession();
window.addEventListener('pagehide',()=>{docsSession=null});
window.addEventListener('pageshow',e=>{if(e.persisted)checkDocsSession({force:true})});

// Catalogue is independent of each route's console. Native details preserve form/results.
const catalog=document.getElementById('docs-catalog');
if(catalog){
 const search=document.getElementById('docs-search'),routes=[...catalog.querySelectorAll('details.docs-route')],categories=[...catalog.querySelectorAll('.docs-category')],counter=document.getElementById('docs-route-count'),empty=document.getElementById('docs-no-routes');
 const normalize=value=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR');
 function filterRoutes(){
  const terms=normalize(search.value.trim()).split(/\s+/).filter(Boolean);let visible=0;
  for(const route of routes){const haystack=normalize((route.dataset.route||'')+' '+route.querySelector('summary').textContent);route.hidden=!terms.every(term=>haystack.includes(term));if(!route.hidden)visible++}
  for(const category of categories){const items=[...category.querySelectorAll('.docs-route')];category.hidden=items.every(route=>route.hidden);const number=category.querySelector('.docs-category-heading span');if(number)number.textContent=String(items.filter(route=>!route.hidden).length)}
  counter.textContent=visible+' '+(visible===1?'rota disponível':'rotas disponíveis');empty.hidden=visible!==0;
 }
 function openLinkedRoute(){
  const target=routes.find(route=>'#'+route.id===location.hash);
  if(target){if(target.hidden){search.value='';filterRoutes()}target.open=true}
 }
 search.addEventListener('input',filterRoutes);
 // One expanded route at a time, without destroying any console or its result.
 for(const route of routes)route.addEventListener('toggle',()=>{if(route.open)for(const other of routes)if(other!==route)other.open=false});
 window.addEventListener('hashchange',openLinkedRoute);
 filterRoutes();openLinkedRoute();
}

function mountSpotifyConsole(action){
 const p='spotify-'+action,$=s=>document.getElementById(p+'-'+s),form=$('form');if(!form)return;
 const input=$('input'),key=$('key'),url=$('url'),status=$('status'),result=$('result'),http=$('http'),submit=form.querySelector('[type=submit]'),copy=$('copy');
 const path='/api/spotify/'+action,param=action==='dl'?'url':'q';let running=false;
 const audioBox=document.createElement('div');audioBox.className='docs-spotify-audio';audioBox.hidden=true;
 const audioLabel=document.createElement('p');audioLabel.className='docs-status';audioLabel.textContent='Áudio MP3';
 const player=document.createElement('audio');player.controls=true;player.preload='none';player.style.width='100%';
 const download=document.createElement('a');download.className='docs-download';download.textContent='Baixar MP3 ↓';download.download='spotify.mp3';
 audioBox.append(audioLabel,player,download);result.closest('pre').after(audioBox);
 function showAudio(value){
  const url=new URL(value);
  if(url.origin!=='https://www.vimobr.space'||url.pathname!=='/api/spotify'||!url.searchParams.get('stored'))throw Error('Link temporário inválido.');
  player.src=url.href;
  download.href=url.href;
  audioBox.hidden=false;
 }
 const valid=()=>input.validity.valid&&input.value.trim().length>=2;
 const validKey=()=>/^vimo_[a-f0-9]{64}$/.test(key.value.trim());
 function endpoint(secret=false){const u=new URL(path,location.origin);u.searchParams.set(param,input.value.trim());u.searchParams.set('apikey',secret?key.value.trim():'SUA_API_KEY');return u;}
 function sync(){const staff=Boolean(docsSession);key.disabled=staff;key.required=!staff;key.closest('.docs-key-group').hidden=staff;if(staff)key.value='';url.value=endpoint().href;submit.disabled=running||!valid()||(!staff&&!validKey());copy.disabled=!valid()||(!staff&&!validKey());copy.textContent=staff?'Copiar URL (modelo)':'Copiar URL';}
 form.addEventListener('input',sync);docsSessionListeners.add(sync);
 copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(endpoint(!docsSession).href);status.textContent='Copiado.';}catch{status.textContent='Não foi possível copiar.';}});
 form.addEventListener('submit',async e=>{e.preventDefault();if(running||!valid()||(!docsSession&&!validKey()))return;running=true;player.pause();player.removeAttribute('src');player.load();audioBox.hidden=true;sync();status.textContent='Consultando…';result.textContent='';http.textContent='…';
 try{const opts={cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(action==='search'?55000:120000)};let r;if(docsSession){const session=await checkDocsSession();if(!session)throw Error('Sessão indisponível.');const run=token=>fetch(path,{...opts,method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({[param]:input.value.trim()})});r=await run(session.token);if(r.status===401){const fresh=await checkDocsSession({force:true});if(fresh)r=await run(fresh.token);}}else r=await fetch(endpoint(true),opts);http.textContent='HTTP '+r.status;const data=await r.json().catch(()=>({error:'Resposta não JSON (HTTP '+r.status+').'}));result.textContent=JSON.stringify(data,null,2);status.textContent=r.ok?'Requisição concluída.':(data.error||'Falha na requisição.');status.dataset.error=String(!r.ok);audioBox.hidden=true;if(r.ok&&['dl','play'].includes(action)){try{showAudio(data.audio);status.textContent='Arquivo disponível por 5 minutos.';}catch(error){status.textContent='JSON recebido. '+error.message;status.dataset.error='true';}}if(docsSession&&[401,403].includes(r.status))setDocsSession(null,'Acesso da equipe não confirmado. Use uma API Key.');}catch{status.textContent='Não foi possível concluir a requisição.';}finally{running=false;sync();}});
 window.addEventListener('pagehide',()=>{key.value='';sync();});sync();
}
['search','dl','play'].forEach(mountSpotifyConsole);

function mountDownloadConsole(route){
 const p=route.id,$=s=>document.getElementById(p+'-'+s),form=$('form'),path=route.dataset.downloadPath,param=route.dataset.downloadParam;
 if(!form)return;
 const input=$('input'),key=$('key'),url=$('url'),status=$('status'),result=$('result'),http=$('http'),links=$('links'),copy=$('copy'),submit=form.querySelector('[type=submit]');
 let running=false,blobUrl=null;
 const valid=()=>input.validity.valid&&input.value.trim().length>=2;
 const validKey=()=>/^vimo_[a-f0-9]{64}$/.test(key.value.trim());
 function endpoint(secret=false){const u=new URL(path,location.origin);u.searchParams.set(param,input.value.trim());u.searchParams.set('apikey',secret?key.value.trim():'SUA_API_KEY');return u;}
 function sync(){const staff=Boolean(docsSession);key.disabled=staff;key.required=!staff;key.closest('.docs-key-group').hidden=staff;if(staff)key.value='';url.value=endpoint().href;submit.disabled=running||!valid()||(!staff&&!validKey());copy.disabled=!valid()||(!staff&&!validKey());copy.textContent=staff?'Copiar URL (modelo)':'Copiar URL';}
 function clear(){links.replaceChildren();if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}}
 function addLink(href,label,filename){const a=document.createElement('a');a.className='docs-download';a.href=href;a.textContent=label;if(filename)a.download=filename;links.append(a);}
 form.addEventListener('input',sync);docsSessionListeners.add(sync);
 copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(endpoint(!docsSession).href);status.textContent='Copiado.'}catch{status.textContent='Não foi possível copiar.'}});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(running||!valid()||(!docsSession&&!validKey()))return;
  running=true;sync();clear();status.textContent='Consultando…';status.dataset.error='false';http.textContent='…';result.textContent='';
  try{
   const opts={cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(115000)};
   let r;
   if(docsSession){
    const session=await checkDocsSession();if(!session)throw Error('Sessão indisponível.');
    const run=token=>fetch(path,{...opts,method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({[param]:input.value.trim()})});
    r=await run(session.token);if(r.status===401){const fresh=await checkDocsSession({force:true});if(fresh)r=await run(fresh.token);}
   }else r=await fetch(endpoint(true),opts);
   http.textContent='HTTP '+r.status;
   const type=(r.headers.get('content-type')||'').split(';')[0];
   if(r.ok&&/^(video|audio|image)\//.test(type)){
    const blob=await r.blob();blobUrl=URL.createObjectURL(blob);const filename=r.headers.get('content-disposition')?.match(/filename="([\w.-]+)"/)?.[1]||'vimobr-media';
    addLink(blobUrl,'Baixar arquivo',filename);result.textContent=JSON.stringify({type,bytes:blob.size},null,2);status.textContent='Arquivo disponível.';
   }else{
    const data=await r.json().catch(()=>({error:'Resposta inválida.'}));result.textContent=JSON.stringify(data,null,2);
    status.textContent=r.ok?'Requisição concluída.':data.error||'Falha na requisição.';status.dataset.error=String(!r.ok);
    if(r.ok)for(const [i,item] of (Array.isArray(data.items)?data.items:[]).entries()){
     try{const u=new URL(item.download);if(u.origin==='https://www.vimobr.space'&&u.pathname==='/api/download'&&u.searchParams.has('ticket'))addLink(u.href,'Baixar '+(item.type||'arquivo')+' '+(i+1));}catch{}
    }
   }
   if(docsSession&&[401,403].includes(r.status))setDocsSession(null,'Acesso da equipe não confirmado. Use uma API Key.');
  }catch{status.textContent='Não foi possível concluir a requisição.';status.dataset.error='true';}
  finally{running=false;sync();}
 });
 window.addEventListener('pagehide',()=>{key.value='';clear();sync()});sync();
}
document.querySelectorAll('[data-download-path]').forEach(mountDownloadConsole);
