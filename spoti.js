const el = id => document.getElementById(id);
let objectUrl;
let failedUrl = null;
let currentMusic = null;
let currentPrepared = null;
let failedAutoplay = false,failedMetadata=null,failedFromAlbum=false,failedLimit=20,preparingSerial=0;
function announceMusic(){document.dispatchEvent(new CustomEvent('vimo:music-track',{detail:currentMusic}));}

function setTrackState(state) {
  document.documentElement.dataset.track = state;
  document.dispatchEvent(new Event('spoti:track'));
}

let displayedPlaylist=null;
function playlistLink(url){return /^https:\/\/open\.spotify\.com\/playlist\/[A-Za-z0-9]{22}$/.test(url)}
function albumLink(url){return /^https:\/\/open\.spotify\.com\/album\/[A-Za-z0-9]{22}$/.test(url)}
const artwork=()=>window.VimoSpotifyArtwork;
function showPreparing(url,metadata,serial){
 const card=el('spotify-preparing-card'),img=el('spotify-preparing-cover');
 el('spotify-preparing-title').textContent=metadata?.title||'Preparando faixa…';
 el('spotify-preparing-artist').textContent=metadata?.artist||'Carregando áudio';
 const apply=cover=>{if(serial!==preparingSerial||!cover)return;img.src=cover;img.hidden=false};
 img.hidden=true;img.removeAttribute('src');card.hidden=false;
 const known=artwork()?.remember(url,metadata?.cover)||artwork()?.get(url);
 if(known)apply(known);else artwork()?.request(url,cover=>{
  apply(cover);
  if(serial===preparingSerial&&currentMusic?.url===url&&!currentMusic.cover&&cover){
   el('track-cover').src=cover;currentMusic.cover=cover;announceMusic();
  }
 });
}
el('spotify-preparing-cover').addEventListener('error',()=>{el('spotify-preparing-cover').hidden=true});
function showAlbum(data){
 const panel=el('spotify-album-result'),list=el('spotify-album-tracks'),cover=el('spotify-album-cover'),archive=el('spotify-album-archive');
 const playlist=data.kind==='playlist';displayedPlaylist=playlist?data:null;
 const more=el('spotify-playlist-more');more.hidden=!playlist||data.complete||data.limit>=1000||(Number.isInteger(data.totalTracks)&&data.tracks.length>=data.totalTracks);more.disabled=false;
 el('spotify-collection-kind').textContent=playlist?'Playlist do Spotify':'Álbum do Spotify';
 list.setAttribute('aria-label',playlist?'Faixas da playlist':'Faixas do álbum');
 list.replaceChildren();cover.hidden=true;cover.removeAttribute('src');
 el('spotify-album-title').textContent=data.title||(playlist?'Playlist do Spotify':'Álbum do Spotify');
 el('spotify-album-meta').textContent=[data.artist,(data.totalTracks??data.tracks.length)+' faixa(s)'].filter(Boolean).join(', ');
 el('spotify-album-source').href=data.spotifyUrl;
 if(data.cover){cover.src=data.cover;cover.hidden=false}
 archive.hidden=playlist||!data.archive;archive.removeAttribute('href');if(!playlist&&data.archive)archive.href=data.archiveDownload||data.archive;archive.removeAttribute('target');
 const count=data.tracks.length;
 el('spotify-album-note').textContent=data.archive?'Arquivo do álbum fornecido pela API.':count?'Selecione uma faixa para preparar ou baixar quando disponível.':'A API retornou apenas o arquivo do álbum.';
 if(playlist){el('spotify-album-note').textContent=count+' faixa(s) listada(s)'+(Number.isInteger(data.totalTracks)?' de '+data.totalTracks:'')+'. '+(data.complete?'Listagem completa confirmada.':'Listagem possivelmente parcial; a API não confirmou a completude.')}
 else if(data.totalTracks>count&&count)el('spotify-album-note').textContent+=' '+count+' de '+data.totalTracks+' faixas retornadas.';
 for(const [i,t] of data.tracks.entries()){
  const row=document.createElement('div');row.className='spotify-album-row';
  const n=document.createElement('span');n.className='spotify-album-number';n.textContent=String(t.trackNumber||i+1).padStart(2,'0');
  const tile=document.createElement('span');tile.className='spotify-art-tile';const fallback=document.createElement('span');fallback.textContent='♫';fallback.setAttribute('aria-hidden','true');tile.append(fallback);
  function putCover(value){const url=artwork()?.safe(value);if(!url)return;t.cover=url;if(t.url)artwork()?.remember(t.url,url);let img=tile.querySelector('img');if(!img){img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove(),{once:true});tile.append(img)}img.src=url}
  const known=artwork()?.safe(t.cover)||artwork()?.get(t.url);
  if(known)putCover(known);else if(t.url)artwork()?.observe(tile,t.url,value=>{if(tile.isConnected)putCover(value)});
  const copy=document.createElement('div');copy.className='spotify-album-copy';
  const name=document.createElement('strong');name.textContent=t.title;
  const meta=document.createElement('small');meta.textContent=[t.artist,t.durationLabel].filter(Boolean).join(', ');copy.append(name,meta);row.append(n,tile,copy);
  if(t.url){const play=document.createElement('button');play.type='button';play.textContent='Reproduzir';play.className='spotify-album-action';play.addEventListener('click',()=>{if(el('submit').disabled)return;el('url').value=t.url;prepareTrack(t.url,true,true,20,t)});row.append(play)}
  if(t.audio){const link=document.createElement('a');link.className='spotify-album-action';link.href=t.download||t.audio;link.rel='noopener noreferrer';link.download='';link.textContent='Baixar';link.addEventListener('click',downloadSpotifyExternal);row.append(link)}
  list.append(row);
 }
 panel.hidden=false;
}
el('spotify-album-cover').addEventListener('error',()=>{el('spotify-album-cover').hidden=true});
el('spotify-playlist-more').addEventListener('click',()=>{
 const p=displayedPlaylist;if(!p||el('submit').disabled)return;
 const limit=Math.min(1000,Math.max(p.limit+20,p.limit*2));
 el('spotify-playlist-more').disabled=true;prepareTrack(p.spotifyUrl,false,true,limit);
});
// The server deletes a single-use R2 object after the first read. Playback
// and the download button share the same local copy.
async function readStoredTrack(download){
  if(typeof download!=='string'||!/^\/api\/spotify\?stored=[A-Za-z0-9_-]+$/.test(download))throw Error('Link temporário inválido.');
  const response=await fetch(download,{redirect:'error',signal:AbortSignal.timeout(90000)});
  if(!response.ok||!/^audio\//i.test(response.headers.get('content-type')||'')){
    await response.body?.cancel();
    throw Error('Não foi possível receber o áudio da faixa.');
  }
  const blob=await response.blob();
  if(!blob.size)throw Error('Áudio recebido vazio.');
  return blob;
}
async function prepareTrack(url, autoplay = false, fromAlbum = false, playlistLimit = 20, metadataHint = null) {
  if (el('submit').disabled) return;
  const isAlbum=albumLink(url),isPlaylist=playlistLink(url),collection=isAlbum||isPlaylist;
  if(!fromAlbum){el('spotify-album-result').hidden=true;displayedPlaylist=null;}
  failedUrl = null;
  failedAutoplay = autoplay;failedMetadata=metadataHint;failedFromAlbum=fromAlbum;failedLimit=playlistLimit;
  const serial=++preparingSerial;
  if(!collection)showPreparing(url,metadataHint,serial);else el('spotify-preparing-card').hidden=true;
  el('retry').hidden = true;
  el('submit').disabled = true;
  el('submit-label').textContent = 'Preparando…';
  el('form').setAttribute('aria-busy', 'true');
  setTrackState('preparing');
  el('url').removeAttribute('aria-invalid');
  el('url').readOnly = true;
  el('status').textContent = isPlaylist?'Carregando playlist…':isAlbum?'Preparando álbum…':'Preparando áudio…';
  try {
    const prepared = await postSpotiRequest('/api/spotify', isPlaylist?{url,limit:playlistLimit}:{url}, () => {
      el('status').textContent = isPlaylist?'Carregando playlist…':isAlbum?'Preparando álbum…':'Preparando áudio…';
    }, {timeoutMs:120000,consume: async response => {
      if (!collection&&(response.headers.get('Content-Type') || '').startsWith('audio/')) {
        const blob = await response.blob();
        if (!blob.size) throw Object.assign(new Error('Áudio recebido vazio.'), {retryable:true});
        return {blob,title:'Faixa preparada'};
      }
      const data = await response.json();
      if(collection){if(data?.kind===(isPlaylist?'playlist':'album')&&Array.isArray(data.tracks))return data;throw Object.assign(new Error(isPlaylist?'Playlist indisponível.':'Álbum indisponível.'),{retryable:false})}
      if(data?.download&&!data.audio)return {...data,blob:await readStoredTrack(data.download)};
      if (!data?.audio) throw Object.assign(new Error('Áudio indisponível.'), {retryable:true});
      return {audio:data.audio,download:data.download,title:data.title||'Faixa preparada',artist:data.artist,durationLabel:data.durationLabel,album:data.album,cover:data.cover,releaseDate:data.releaseDate,trackNumber:data.trackNumber,explicit:data.explicit,spotifyUrl:data.spotifyUrl};
    }});
  if(collection){setTrackState(currentMusic?.kind==='spotify'?'ready':'idle');showAlbum(prepared);el('status').textContent=isPlaylist?'Playlist carregada.':'Álbum preparado.';return true}
  const knownCover=artwork()?.remember(url,prepared.cover)||artwork()?.remember(url,metadataHint?.cover)||artwork()?.get(url)||(currentMusic?.url===url?currentMusic.cover:'');
  prepared.cover=knownCover||undefined;
  if(metadataHint?.title&&(!prepared.title||prepared.title==='Faixa preparada'))prepared.title=metadataHint.title;
  prepared.artist||=metadataHint?.artist;prepared.durationLabel||=metadataHint?.durationLabel;prepared.album||=metadataHint?.album;
  el('result').hidden = true;
  el('track-details').open = false;
  trackDurationHint = '';
  if(!knownCover||el('track-cover').getAttribute('src')!==knownCover){el('track-cover').hidden=true;el('track-cover').removeAttribute('src')}
  el('track-play').disabled = true;
  currentMusic=null;currentPrepared=null;announceMusic();
  el('player').pause();
  el('player').removeAttribute('src');
  el('player').load();
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
    if (prepared.blob) objectUrl = URL.createObjectURL(prepared.blob);
    const audio=prepared.blob?objectUrl:prepared.audio,title=prepared.title;
    el('title').textContent = title;
    el('title').title = title;
    const artist = typeof prepared.artist === 'string' ? prepared.artist.trim() : '';
    el('track-artist').textContent = artist;
    el('track-artist').hidden = !artist;
    const album = typeof prepared.album === 'string' ? prepared.album.trim() : '';
    el('track-album').textContent = album ? 'Álbum: ' + album : '';
    el('track-album').hidden = !album;
    renderTrackFacts(prepared);
    el('track-details').hidden = !album && el('track-facts').hidden;
    if (typeof prepared.cover === 'string') {
      try { const image = new URL(prepared.cover); if (image.protocol === 'https:') {const cover=el('track-cover');if(cover.getAttribute('src')!==image.href)cover.src=image.href;else if(cover.complete&&cover.naturalWidth>0)cover.hidden=false;} } catch {}
    }
    trackDurationHint = typeof prepared.durationLabel === 'string' ? prepared.durationLabel : '';
    el('track-play').disabled = false;
    el('player').src = audio;
    syncTrackPlayer();
    el('download').href = prepared.blob?audio:prepared.download||audio;
    el('download').removeAttribute('target');
    el('result').hidden = false;
    el('status').textContent = 'Áudio pronto.';
    currentMusic={kind:'spotify',id:url,url,title,artist,cover:el('track-cover').getAttribute('src')||'',durationLabel:trackDurationHint};currentPrepared={id:url,blob:prepared.blob||null,audio:prepared.blob?null:prepared.audio};announceMusic();
    setTrackState('ready');
    if(autoplay)try{await el('player').play()}catch{el('status').textContent='Faixa pronta. Toque em reproduzir.'}
    return true;
  } catch (error) {
    setTrackState(currentMusic?.kind==='spotify'?'ready':'idle');
    if (error.invalid) el('url').setAttribute('aria-invalid', 'true');
    el('status').textContent = error.message || 'Falha ao preparar o áudio.';
    if (error.allowManualRetry !== false) {
      failedUrl = url;
      el('retry').hidden = false;
    }
    return false;
  } finally {
    el('spotify-preparing-card').hidden=true;
    el('url').readOnly = false;
    el('submit').disabled = false;
    el('submit-label').textContent = playlistLink(el('url').value)?'Abrir playlist':albumLink(el('url').value)?'Preparar álbum':'Preparar MP3';
    el('spotify-playlist-more').disabled=false;
    el('form').removeAttribute('aria-busy');
  }
}
el('form').addEventListener('submit', event => {
  event.preventDefault();
  el('status').textContent='Se a pesquisa não carregou, atualize a página.';
});
el('form').addEventListener('vimo:prepare',event=>{
 const url=event.detail?.url;
 if(typeof url!=='string'||!/^https:\/\/open\.spotify\.com\/(?:track|album|playlist)\/[A-Za-z0-9]{22}$/.test(url))return;
 prepareTrack(url,event.detail?.autoplay===true,false,20,event.detail?.metadata);
});
el('retry').addEventListener('click', () => {
  if (failedUrl) prepareTrack(failedUrl,failedAutoplay,failedFromAlbum,failedLimit,failedMetadata);
});
el('url').addEventListener('input', () => {
  el('url').removeAttribute('aria-invalid');
  failedUrl = null;
  el('retry').hidden = true;
  el('status').textContent = '';
});
el('player').addEventListener('error',()=>{if(!el('result').hidden)el('status').textContent='O servidor do áudio recusou a reprodução ou o formato não é compatível.';});

// Shared playback uses the existing media element, with one active source.
window.VimoMusic=Object.freeze({
 current:()=>currentMusic?{...currentMusic}:null,
 prepared:()=>currentPrepared&&currentMusic?.id===currentPrepared.id?{...currentPrepared}:null,
 prepareSaved:async url=>{
  if(!/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/.test(url)||el('submit').disabled)return false;
  el('url').value=url;return !!(await prepareTrack(url,true));
 },
 playLocal:async item=>{
  if(el('submit').disabled||!(item?.blob instanceof Blob)||!item.blob.size)return false;
  const a=el('player');currentPrepared=null;a.pause();a.removeAttribute('src');a.load();
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  objectUrl=URL.createObjectURL(item.blob);a.src=objectUrl;
  currentMusic={kind:'local',id:item.id,title:item.title,artist:item.artist||'',cover:item.cover||''};
  el('result').hidden=true;el('download').removeAttribute('href');setTrackState('idle');announceMusic();
  try{await a.play();return true}catch{return false}
 }
});
const trackAudio = el('player');
const trackPlay = el('track-play');
const trackSeek = el('track-seek');
const trackMute = el('track-mute');
let trackDurationHint = '';
function renderTrackFacts(meta) {
  const date = typeof meta.releaseDate === 'string' && /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(meta.releaseDate) ? meta.releaseDate.split('-').reverse().join('/') : '';
  const number = Number.isInteger(meta.trackNumber) && meta.trackNumber > 0 ? 'Faixa ' + String(meta.trackNumber).padStart(2,'0') : '';
  const explicit = meta.explicit === true ? 'Explícito' : meta.explicit === false ? 'Não explícito' : '';
  for (const [id,value] of [['track-release',date],['track-number',number],['track-explicit',explicit]]) {
    el(id).textContent = value;
    el(id).hidden = !value;
  }
  el('track-facts').hidden = !date && !number && !explicit;
  const source = el('track-source');
  source.hidden = true;
  source.removeAttribute('href');
  if (typeof meta.spotifyUrl === 'string' && /^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/.test(meta.spotifyUrl)) {
    source.href = meta.spotifyUrl;
    source.hidden = false;
  }
}
function formatTrackTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const mins = Math.floor(whole / 60) % 60;
  const secs = String(whole % 60).padStart(2, '0');
  return hours ? hours + ':' + String(mins).padStart(2, '0') + ':' + secs : mins + ':' + secs;
}
function syncTrackPlayer() {
  const playing = !trackAudio.paused && !trackAudio.ended;
  const playback = trackAudio.ended ? 'ended' : playing ? 'playing' : trackAudio.currentTime > 0 ? 'paused' : 'ready';
  el('result').dataset.playback = playback;
  el('track-state-label').textContent = {ended:'Concluído',playing:'Reproduzindo',paused:'Pausado',ready:'Pronto'}[playback];
  trackPlay.setAttribute('aria-label', playing ? 'Pausar' : 'Reproduzir');
  trackPlay.querySelector('.mini-play-icon').hidden = playing;
  trackPlay.querySelector('.mini-pause-icon').hidden = !playing;
  const duration = trackAudio.duration;
  const seekable = Number.isFinite(duration) && duration > 0;
  const ratio = seekable ? Math.min(1, Math.max(0, trackAudio.currentTime / duration)) : 0;
  trackSeek.disabled = !seekable;
  el('track-back').disabled = !seekable;
  el('track-forward').disabled = !seekable;
  trackSeek.value = String(Math.round(ratio * 1000));
  trackSeek.style.setProperty('--track-progress', (ratio * 100) + '%');
  el('track-current').textContent = formatTrackTime(trackAudio.currentTime);
  el('track-duration').textContent = seekable ? formatTrackTime(duration) : trackDurationHint || '–:––';
  trackSeek.setAttribute('aria-valuetext', formatTrackTime(trackAudio.currentTime) + (seekable ? ' de ' + formatTrackTime(duration) : ''));
  trackMute.setAttribute('aria-pressed', String(trackAudio.muted));
  trackMute.setAttribute('aria-label', trackAudio.muted ? 'Ativar som' : 'Silenciar');
}
trackPlay.addEventListener('click', async () => {
  if (!trackAudio.paused && !trackAudio.ended) { trackAudio.pause(); return; }
  try { await trackAudio.play(); }
  catch { if (!el('result').hidden) el('status').textContent = 'Não foi possível iniciar a reprodução. Tente preparar a faixa novamente.'; }
});
trackSeek.addEventListener('input', () => {
  if (Number.isFinite(trackAudio.duration) && trackAudio.duration > 0) trackAudio.currentTime = Number(trackSeek.value) / 1000 * trackAudio.duration;
  syncTrackPlayer();
});
el('track-cover').addEventListener('load', () => {
  const cover = el('track-cover');
  if (!cover.hasAttribute('src')) return;
  cover.hidden = false;
});
el('track-cover').addEventListener('error', () => { el('track-cover').hidden = true; });
function skipTrack(seconds) {
  if (Number.isFinite(trackAudio.duration) && trackAudio.duration > 0) trackAudio.currentTime = Math.max(0, Math.min(trackAudio.duration, trackAudio.currentTime + seconds));
}
el('track-back').addEventListener('click', () => skipTrack(-10));
el('track-forward').addEventListener('click', () => skipTrack(10));
trackMute.addEventListener('click', () => { trackAudio.muted = !trackAudio.muted; });
for (const event of ['play','pause','ended','loadedmetadata','durationchange','timeupdate','seeking','seeked','volumechange','emptied']) {
  trackAudio.addEventListener(event, syncTrackPlayer);
}
syncTrackPlayer();

const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let motionChoice;
try { motionChoice = localStorage.getItem('spoti.motion'); } catch {}
function syncMotion() {
  const paused = motionChoice ? motionChoice === 'paused' : prefersReducedMotion.matches;
  document.documentElement.dataset.motion = paused ? 'paused' : 'playing';
  document.documentElement.classList.toggle('tab-hidden', document.hidden);
  el('motion-label').textContent = paused ? 'Ativar animação' : 'Pausar animação';
  document.dispatchEvent(new Event('spoti:motion'));
}
el('motion').addEventListener('click', () => {
  motionChoice = document.documentElement.dataset.motion === 'paused' ? 'playing' : 'paused';
  try { localStorage.setItem('spoti.motion', motionChoice); } catch {}
  syncMotion();
});
prefersReducedMotion.addEventListener('change', () => {
  motionChoice = null;
  try { localStorage.removeItem('spoti.motion'); } catch {}
  syncMotion();
});
document.addEventListener('visibilitychange', syncMotion);
syncMotion();

/* Keep the press visible for quick taps without delaying or intercepting downloads. */
{
  const downloadButton = el('download');
  const minPress = 450;
  let pointer = null, pressedAt = 0, releaseTimer;
  function beginPress() {
    clearTimeout(releaseTimer);
    if (!downloadButton.classList.contains('download-pressed')) pressedAt = performance.now();
    downloadButton.classList.add('download-pressed');
  }
  function releasePress(immediate = false) {
    clearTimeout(releaseTimer);
    const remaining = immediate ? 0 : Math.max(0, minPress - (performance.now() - pressedAt));
    releaseTimer = setTimeout(() => {
      if (pointer === null) downloadButton.classList.remove('download-pressed');
    }, remaining);
  }
  downloadButton.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = event.pointerId;
    beginPress();
  });
  window.addEventListener('pointerup', event => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    releasePress();
  });
  window.addEventListener('pointercancel', event => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    releasePress(true);
  });
  downloadButton.addEventListener('click', () => {
    beginPress();
    if (pointer === null) releasePress();
  });
  window.addEventListener('blur', () => {
    pointer = null;
    releasePress();
  });
  document.addEventListener('spoti:track', () => {
    if (document.documentElement.dataset.track !== 'ready') {
      pointer = null;
      clearTimeout(releaseTimer);
      downloadButton.classList.remove('download-pressed');
    }
  });
}

/* Same-origin tickets are native attachment downloads. For other provider URLs,
   fetch only what the provider permits; a cross-origin download attribute alone is not reliable. */
async function downloadSpotifyExternal(event){
 const link=event.currentTarget,raw=link.getAttribute('href');
 if(!raw||!/^https:\/\//i.test(raw))return;
 event.preventDefault();if(link.getAttribute('aria-busy')==='true')return;
 link.setAttribute('aria-busy','true');
 const status=el('status');status.textContent='Recebendo arquivo…';
 try{
  const r=await fetch(raw,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(90000)});
  const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
  if(!r.ok||!(/^(?:audio\/|application\/(?:zip|x-zip-compressed)$)/).test(type)||!r.body){await r.body?.cancel();throw Error('Arquivo indisponível.');}
  const limit=100*1048576;if(Number(r.headers.get('content-length')||0)>limit){await r.body.cancel();throw Error('Arquivo acima de 100 MiB.');}
  const reader=r.body.getReader(),parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Arquivo acima de 100 MiB.')}parts.push(value)}}finally{reader.releaseLock()}
  if(!size)throw Error('Arquivo vazio.');
  const ext=({'audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/wav':'wav','audio/ogg':'ogg','audio/flac':'flac','audio/webm':'webm','application/zip':'zip','application/x-zip-compressed':'zip'})[type];
  if(!ext)throw Error('Formato não reconhecido.');
  const href=URL.createObjectURL(new Blob(parts,{type})),a=document.createElement('a');a.href=href;a.download='vimobr-spotify.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000);status.textContent='Download solicitado.';
 }catch(e){status.textContent='Não foi possível receber o arquivo. Prepare novamente.'}
 finally{link.removeAttribute('aria-busy')}
}
el('download').addEventListener('click',downloadSpotifyExternal);
el('spotify-album-archive').addEventListener('click',downloadSpotifyExternal);
