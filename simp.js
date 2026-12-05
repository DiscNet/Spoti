(()=> {
'use strict';
const $=id=>document.getElementById(id), panel=$('panel-simp');
if(!panel)return;
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);
const store='spoti.simp.favorites.v1', pkceKey='spoti.simp.spotify.pkce';
let favorites=[],results=[],queue=[],current=null,view='results',pending=null,sequence=0,config={},googleClient=null,googleToken=null,spotifyToken=null,configPromise=null,googleLoad=null;
function sanitize(t){return t&&validId(t.id)?{id:t.id,title:String(t.title||'Vídeo do YouTube').slice(0,240),artist:String(t.artist||'YouTube').slice(0,160)}:null;}
try{const saved=JSON.parse(localStorage.getItem(store)||'[]');if(Array.isArray(saved))favorites=saved.map(sanitize).filter(Boolean).slice(0,100);}catch{}
function text(id,value){$(id).textContent=value;}
function status(message,error=false){text('simp-status',message);$('simp-status').dataset.error=String(error);}
function element(tag,cls,content){const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;}
function animate(nodes){if(!nodes.length||!window.gsap||panel.hidden||document.hidden||document.documentElement.dataset.motion!=='playing'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;window.gsap.fromTo(nodes.slice(0,8),{opacity:.7,y:7},{opacity:1,y:0,duration:.25,stagger:.035,ease:'power2.out',overwrite:'auto',clearProps:'opacity,transform'});}
function save(){try{localStorage.setItem(store,JSON.stringify(favorites));}catch{status('Não foi possível salvar os favoritos neste navegador.',true);}}
function toggleFavorite(t){const i=favorites.findIndex(x=>x.id===t.id);if(i>=0)favorites.splice(i,1);else if(favorites.length<100)favorites.push(t);else{status('Limite de 100 favoritos locais.',true);return;}save();render();}
function addQueue(t){if(queue.some(x=>x.id===t.id))return;if(queue.length>=100){status('Limite de 100 faixas na fila.',true);return;}queue.push(t);render();status('Adicionada à fila.');}
function visibleTracks(){return view==='favorites'?favorites:view==='queue'?queue:results;}
function icon(label,char,click,pressed){const b=element('button','simp-icon',char);b.type='button';b.setAttribute('aria-label',label);b.title=label;if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));b.addEventListener('click',click);return b;}
function render(entrance=false){
  const list=$('simp-list');if(window.gsap)window.gsap.killTweensOf([...list.children]);list.replaceChildren();
  const tracks=visibleTracks();
  $('simp-empty').hidden=tracks.length>0;
  text('simp-empty',view==='favorites'?'Salve suas faixas favoritas para encontrar depois.':view==='queue'?'Adicione músicas à fila usando o botão +.':'Pesquise um artista, faixa ou cole um link do YouTube.');
  for(const t of tracks){
    const row=element('li','simp-row');row.dataset.active=String(current?.id===t.id);
    const play=element('button','simp-track');play.type='button';play.setAttribute('aria-label','Reproduzir '+t.title);
    const img=element('img');img.src='https://i.ytimg.com/vi/'+t.id+'/mqdefault.jpg';img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.width=56;img.height=56;
    const copy=element('span');copy.append(element('strong','',t.title),element('small','',t.artist));play.append(img,copy);
    play.addEventListener('click',()=>{if(view!=='queue'&&!queue.some(x=>x.id===t.id))queue=[t,...queue].slice(0,100);select(t);});
    const f=favorites.some(x=>x.id===t.id);
    row.append(play,icon(f?'Remover dos favoritos':'Favoritar',f?'♥':'♡',()=>toggleFavorite(t),f),view==='queue'?icon('Remover da fila','×',()=>{queue=queue.filter(x=>x.id!==t.id);render();}):icon('Adicionar à fila','+',()=>addQueue(t)));
    list.append(row);
  }
  for(const b of panel.querySelectorAll('[data-simp-view]'))b.setAttribute('aria-pressed',String(b.dataset.simpView===view));
  const i=queue.findIndex(t=>t.id===current?.id);
  $('simp-prev').disabled=i<=0;$('simp-next').disabled=i<0||i>=queue.length-1;
  text('simp-index',i>=0?String(i+1).padStart(2,'0')+' / '+String(queue.length).padStart(2,'0'):'— / —');
  if(entrance)animate([...list.children]);
}
function unload(){const stage=$('simp-stage');stage.querySelector('iframe')?.remove();$('simp-disc').hidden=false;$('simp-resume').hidden=!current;}
function select(t){
  current=t;unload();const stage=$('simp-stage'),iframe=element('iframe');
  iframe.title='Player do YouTube: '+t.title;iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';iframe.allowFullscreen=true;
  iframe.src='https://www.youtube.com/embed/'+t.id+'?autoplay=1&playsinline=1&rel=0';
  $('simp-disc').hidden=true;stage.append(iframe);$('simp-resume').hidden=true;
  text('simp-current',t.title);text('simp-artist',t.artist);$('simp-open').href='https://www.youtube.com/watch?v='+t.id;$('simp-open').hidden=false;render();
}
function readVideo(q){try{const u=new URL(q);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;let id=null;if(u.hostname==='youtu.be')id=u.pathname.slice(1);else if(['youtube.com','www.youtube.com','music.youtube.com','m.youtube.com'].includes(u.hostname)){if(u.pathname==='/watch')id=u.searchParams.get('v');else if(u.pathname.startsWith('/shorts/'))id=u.pathname.split('/')[2];}return validId(id)?id:null;}catch{return null;}}
async function search(q){
  q=q.trim();if(q.length<2||q.length>120){status('Digite de 2 a 120 caracteres ou um link válido.',true);return;}
  pending?.abort();const version=++sequence;const id=readVideo(q);view='results';
  if(id){results=[{id,title:'Vídeo do YouTube',artist:'YouTube'}];status('Link reconhecido. Selecione para reproduzir.');render(true);return;}
  const controller=new AbortController();pending=controller;$('simp-search').setAttribute('aria-busy','true');$('simp-submit').disabled=true;status('Buscando no YouTube…');
  const timeout=setTimeout(()=>controller.abort(),15000);
  try{const response=await fetch('/api/simp?q='+encodeURIComponent(q),{signal:controller.signal});const data=await response.json();if(!response.ok)throw Error(data.error||'Busca indisponível.');if(version!==sequence)return;results=(Array.isArray(data.tracks)?data.tracks:[]).map(sanitize).filter(Boolean).slice(0,20);status(results.length?results.length+' resultados do YouTube':'Nenhum resultado encontrado.');render(true);}
  catch(e){if(version===sequence){results=[];render();status(e.name==='AbortError'?'A busca demorou demais. Tente novamente.':e.message,true);}}
  finally{clearTimeout(timeout);if(version===sequence){$('simp-submit').disabled=false;$('simp-search').removeAttribute('aria-busy');pending=null;}}
}
$('simp-search').addEventListener('submit',e=>{e.preventDefault();search($('simp-query').value);});
for(const b of panel.querySelectorAll('[data-simp-view]'))b.addEventListener('click',()=>{view=b.dataset.simpView;render(true);});
$('simp-prev').addEventListener('click',()=>{const i=queue.findIndex(t=>t.id===current?.id);if(i>0)select(queue[i-1]);});
$('simp-next').addEventListener('click',()=>{const i=queue.findIndex(t=>t.id===current?.id);if(i>=0&&i<queue.length-1)select(queue[i+1]);});
$('simp-resume').addEventListener('click',()=>{if(current)select(current);});
function providerStatus(provider,message){text('simp-'+provider+'-status',message);}
function renderPlaylists(provider,items){
  const list=$('simp-'+provider+'-library');list.replaceChildren();
  for(const item of items.slice(0,20)){const li=element('li');const a=element('a','',item.title);a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';li.append(a);list.append(li);}
  list.hidden=!list.children.length;
}
async function getConfig(){
  if(configPromise)return configPromise;
  configPromise=fetch('/api/simp?config=1',{signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{config=data;for(const p of ['google','spotify']){const enabled=!!config[p+'ClientId'];$( 'simp-'+p+'-connect').disabled=!enabled;providerStatus(p,enabled?'Conta não conectada':'Integração aguardando configuração');}return data;}).catch(()=>{providerStatus('google','Configuração indisponível');providerStatus('spotify','Configuração indisponível');configPromise=null;return {};});
  return configPromise;
}
function loadGoogle(){
  if(window.google?.accounts?.oauth2)return Promise.resolve();
  if(googleLoad)return googleLoad;
  googleLoad=new Promise((resolve,reject)=>{const s=element('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=resolve;s.onerror=()=>{s.remove();googleLoad=null;reject(Error('Não foi possível carregar o login Google.'));};document.head.append(s);});
  return googleLoad;
}
function setConnected(p,connected){const b=$('simp-'+p+'-connect');b.textContent=connected?'Desconectar':'Conectar';b.disabled=!config[p+'ClientId'];}
async function googleLibrary(token){
  const u=new URL('https://www.googleapis.com/youtube/v3/playlists');u.search=new URLSearchParams({part:'snippet',mine:'true',maxResults:'20'});
  const r=await fetch(u,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Conectado, mas não foi possível ler as playlists.');
  const data=await r.json();if(googleToken!==token)return;
  renderPlaylists('google',(data.items||[]).filter(x=>/^[\w-]+$/.test(x.id)).map(x=>({title:x.snippet?.title||'Playlist',url:'https://www.youtube.com/playlist?list='+encodeURIComponent(x.id)})));
  providerStatus('google','Conectado · '+(data.items?.length||0)+' playlists');
}
$('simp-google-connect').addEventListener('click',async()=>{
  if(googleToken){const token=googleToken;googleToken=null;window.google?.accounts?.oauth2?.revoke(token,()=>{});renderPlaylists('google',[]);setConnected('google',false);providerStatus('google','Conta desconectada');return;}
  if(!config.googleClientId)return;
  try{
    if(!window.google?.accounts?.oauth2){providerStatus('google','Carregando login seguro…');await loadGoogle();providerStatus('google','Pronto. Toque em Conectar novamente.');return;}
    googleClient=window.google.accounts.oauth2.initTokenClient({client_id:config.googleClientId,scope:'https://www.googleapis.com/auth/youtube.readonly',callback:async r=>{
      if(r.error||!r.access_token){providerStatus('google','Autorização não concluída.');return;}
      googleToken=r.access_token;setConnected('google',true);providerStatus('google','Conectado · lendo playlists…');try{await googleLibrary(googleToken);}catch(e){providerStatus('google',e.message);}
    },error_callback:()=>providerStatus('google','Janela de autorização não concluída.')});
    googleClient.requestAccessToken({prompt:'select_account'});
  }catch(e){providerStatus('google',e.message);}
});
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const callbackUrl=()=>location.origin+'/?simp=spotify';
$('simp-spotify-connect').addEventListener('click',async()=>{
  if(spotifyToken){spotifyToken=null;renderPlaylists('spotify',[]);setConnected('spotify',false);providerStatus('spotify','Sessão local desconectada.');return;}
  if(!config.spotifyClientId)return;
  try{
    const verifier=b64(crypto.getRandomValues(new Uint8Array(48))),state=b64(crypto.getRandomValues(new Uint8Array(24)));
    const challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
    sessionStorage.setItem(pkceKey,JSON.stringify({verifier,state,created:Date.now()}));
    const u=new URL('https://accounts.spotify.com/authorize');u.search=new URLSearchParams({client_id:config.spotifyClientId,response_type:'code',redirect_uri:callbackUrl(),state,code_challenge_method:'S256',code_challenge:challenge,scope:'playlist-read-private playlist-read-collaborative'});
    location.assign(u.href);
  }catch{providerStatus('spotify','Não foi possível iniciar a autorização neste navegador.');}
});
async function spotifyCallback(){
  const params=new URLSearchParams(location.search);if(params.get('simp')!=='spotify')return;
  const code=params.get('code'),state=params.get('state'),error=params.get('error');
  history.replaceState(null,'',location.pathname);window.SpotiNavigation?.open('simp');
  let saved;try{saved=JSON.parse(sessionStorage.getItem(pkceKey)||'null');sessionStorage.removeItem(pkceKey);}catch{}
  await getConfig();
  if(error||!code||!saved||state!==saved.state||Date.now()-saved.created>600000||!config.spotifyClientId){providerStatus('spotify','Autorização cancelada, expirada ou inválida.');return;}
  providerStatus('spotify','Conectando…');
  try{
    const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:callbackUrl(),client_id:config.spotifyClientId,code_verifier:saved.verifier}),signal:AbortSignal.timeout(10000)});
    const data=await r.json();if(!r.ok||!data.access_token)throw Error('O Spotify recusou a autorização.');
    spotifyToken=data.access_token;setConnected('spotify',true);providerStatus('spotify','Conectado · lendo playlists…');const token=spotifyToken;
    const p=await fetch('https://api.spotify.com/v1/me/playlists?limit=20',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
    if(!p.ok)throw Error('Conectado, mas as playlists não estão disponíveis para esta aplicação.');
    const playlists=await p.json();if(token!==spotifyToken)return;
    renderPlaylists('spotify',(playlists.items||[]).filter(x=>/^[A-Za-z0-9]{22}$/.test(x.id)).map(x=>({title:x.name||'Playlist',url:'https://open.spotify.com/playlist/'+x.id})));
    providerStatus('spotify','Conectado · '+(playlists.items?.length||0)+' playlists');
  }catch(e){providerStatus('spotify',e.message||'Falha na autorização.');}
}
document.addEventListener('spoti:tool',()=>{if(panel.hidden){unload();if(window.gsap)window.gsap.killTweensOf([...$('simp-list').children]);}else getConfig();});
document.addEventListener('spoti:motion',()=>{if(document.documentElement.dataset.motion!=='playing'&&window.gsap){const nodes=[...$('simp-list').children];window.gsap.killTweensOf(nodes);window.gsap.set(nodes,{clearProps:'opacity,transform'});}});
render();spotifyCallback();
})();
