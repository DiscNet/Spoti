import {MAX_TRACKS,savedMp3,nextLocal,audioAllowed,safeCover} from './music-core.js?v=2';
const $=id=>document.getElementById(id),audio=$('player'),bridge=window.VimoMusic;
if(audio&&bridge){
 const list=$('music-list'),feedback=$('music-feedback'),panel=$('music-library'),toggle=$('music-toggle');
 let items=[],db=null,busy=false,saving=false,current=bridge.current();
 const say=t=>{feedback.textContent=t};
 const saveMessage=t=>{say(t);$('music-save-feedback').textContent=t;};
 function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('vimo-music-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('tracks',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
 function transact(mode,fn){return new Promise((resolve,reject)=>{const t=db.transaction('tracks',mode),request=fn(t.objectStore('tracks'));t.oncomplete=()=>resolve(request.result);t.onabort=t.onerror=()=>reject(t.error||Error('Armazenamento indisponível'))})}
 async function refresh(){items=(await transact('readonly',s=>s.getAll())).sort((a,b)=>(a.added||0)-(b.added||0));render()}
 function button(label,fn,aria){const b=document.createElement('button');b.type='button';b.textContent=label;if(aria)b.setAttribute('aria-label',aria);b.addEventListener('click',fn);return b}
 function render(){
  list.replaceChildren();if(!items.length){const p=document.createElement('p');p.className='music-empty';p.textContent='Nenhuma música salva.';list.append(p)}
  for(const item of items){const row=document.createElement('div');row.className='music-row';const copy=document.createElement('div'),title=document.createElement('strong'),note=document.createElement('small');title.textContent=item.title;note.textContent=item.kind==='local'?((item.artist?item.artist+' · ':'')+(item.blob?.type==='audio/mpeg'?'MP3 salvo':'Arquivo local')):(item.artist||'Spotify')+' · referência antiga';copy.append(title,note);
   const play=button('▶',()=>playItem(item),'Reproduzir '+item.title),del=button('×',async()=>{try{await transact('readwrite',s=>s.delete(item.id));await refresh();say('Música removida.')}catch{say('Não foi possível remover.')}},'Remover '+item.title);row.append(copy,play,del);list.append(row)
  }sync()
 }
 function sync(){current=bridge.current();const playing=!audio.paused&&!audio.ended&&!!current;document.documentElement.dataset.musicDock=current?'active':'idle';
  $('music-title').textContent=current?.title||'Minha música';$('music-artist').textContent=current?.artist||(current?.kind==='local'?'Arquivo local':current?'Spotify':'Biblioteca local');
  const art=$('music-art'),cover=safeCover(current?.cover);if(cover){if(art.getAttribute('src')!==cover)art.src=cover;art.hidden=false}else{art.hidden=true;art.removeAttribute('src')}
  $('music-play').textContent=playing?'Ⅱ':'▶';$('music-play').setAttribute('aria-label',playing?'Pausar':'Reproduzir');$('music-play').disabled=!current&&!items.some(v=>v.kind==='local');
  const local=items.some(v=>v.kind==='local');$('music-prev').disabled=!local||busy;$('music-next').disabled=!local||busy;
  const d=audio.duration,seek=Number.isFinite(d)&&d>0&&!!current;$('music-seek').disabled=!seek;$('music-seek').value=seek?Math.round(audio.currentTime/d*1000):0;
  const save=$('music-save-track'),saved=items.some(v=>v.id===current?.id&&v.kind==='local');save.hidden=current?.kind!=='spotify';save.disabled=!db||saved||saving;save.textContent=saving?'Salvando MP3…':saved?'MP3 salvo na biblioteca':'Salvar MP3 na biblioteca';
  if('mediaSession' in navigator&&current){try{navigator.mediaSession.metadata=new MediaMetadata({title:current.title,artist:current.artist||'',...(cover?{artwork:[{src:cover}]}:{})});navigator.mediaSession.playbackState=playing?'playing':'paused'}catch{}}
 }
 async function playItem(item){
  if(!item||busy)return;busy=true;sync();try{
   if(item.kind==='local'){if(!await bridge.playLocal(item))say('Toque em reproduzir para iniciar a faixa.');else say('')}
   else{if(!$('spotify-authorized')?.checked){window.SpotiNavigation?.open('spotify');say('Confirme que possui autorização na seção Spotify e selecione a faixa novamente.');return}
    if(!await bridge.prepareSaved(item.url))say('Não foi possível preparar a faixa salva.');else say('')}
  }catch{say('Não foi possível reproduzir a música.')}finally{busy=false;sync()}
 }
 async function advance(step){if(busy)return;const item=nextLocal(items,current?.id??null,step);if(item)await playItem(item)}
 function setOpen(open){panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(open)$('music-close').focus();else toggle.focus()}
 toggle.addEventListener('click',()=>setOpen(panel.hidden));$('music-close').addEventListener('click',()=>setOpen(false));panel.addEventListener('keydown',e=>{if(e.key==='Escape')setOpen(false)});
 $('music-art').addEventListener('error',()=>{$('music-art').hidden=true});
 $('music-play').addEventListener('click',async()=>{if(!current){await advance(1);return}if(!audio.paused&&!audio.ended)audio.pause();else try{await audio.play()}catch{say('Não foi possível reproduzir.')}});
 $('music-prev').addEventListener('click',()=>advance(-1));$('music-next').addEventListener('click',()=>advance(1));
 $('music-seek').addEventListener('input',()=>{if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=Number($('music-seek').value)/1000*audio.duration});
 audio.addEventListener('ended',()=>{if(current?.kind==='local'||items.some(v=>v.kind==='local'&&v.id===current?.id))advance(1)});
 for(const e of ['play','pause','ended','durationchange','loadedmetadata','timeupdate','emptied'])audio.addEventListener(e,sync);
 document.addEventListener('vimo:music-track',sync);
 $('music-save-track').addEventListener('click',async()=>{
  const track=bridge.current(),source=bridge.prepared();if(!db||saving||!track)return;
  if(!source){saveMessage('Confirme a autorização para salvar o arquivo preparado.');return}
  if(items.length>=MAX_TRACKS&&!items.some(v=>v.id===track.id)){saveMessage('Biblioteca cheia. Remova uma música.');return}
  saving=true;sync();saveMessage('Salvando arquivo MP3…');
  try{const item=await savedMp3(track,source);await transact('readwrite',s=>s.put({...item,added:Date.now()}));await refresh();saveMessage('MP3 salvo na biblioteca. Disponível sem preparar novamente.')}
  catch(e){saveMessage(e?.message||'Não foi possível salvar o MP3.')}
  finally{saving=false;sync()}
 });
 $('music-files').addEventListener('change',async e=>{const files=[...e.target.files];e.target.value='';if(!db||busy)return;busy=true;let count=0;try{for(const file of files){if(items.length+count>=MAX_TRACKS||!audioAllowed(file))continue;const id=crypto.randomUUID();await transact('readwrite',s=>s.put({id,kind:'local',title:file.name.replace(/\.[^.]+$/,''),artist:'',blob:file,added:Date.now()}));count++}say(count+' arquivo(s) importado(s).')}catch{say('Espaço de armazenamento insuficiente ou arquivo indisponível.')}finally{busy=false;await refresh().catch(()=>{});sync()}});
 try{if('mediaSession' in navigator){navigator.mediaSession.setActionHandler('play',()=>audio.play().catch(()=>{}));navigator.mediaSession.setActionHandler('pause',()=>audio.pause());navigator.mediaSession.setActionHandler('nexttrack',()=>advance(1));navigator.mediaSession.setActionHandler('previoustrack',()=>advance(-1))}}catch{}
 sync();try{db=await openDB();await refresh()}catch{say('Biblioteca local indisponível neste navegador.');$('music-files').disabled=true;sync()}
}
