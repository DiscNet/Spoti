const el = id => document.getElementById(id);
let objectUrl;
let failedUrl = null;
let currentMusic = null;
let currentPrepared = null;
let failedAutoplay = false;
function announceMusic(){document.dispatchEvent(new CustomEvent('vimo:music-track',{detail:currentMusic}));}

function setTrackState(state) {
  document.documentElement.dataset.track = state;
  document.dispatchEvent(new Event('spoti:track'));
}

async function prepareTrack(url, autoplay = false) {
  if (el('submit').disabled) return;
  failedUrl = null;
  failedAutoplay = autoplay;
  el('retry').hidden = true;
  el('submit').disabled = true;
  el('submit-label').textContent = 'Preparando…';
  el('form').setAttribute('aria-busy', 'true');
  setTrackState('preparing');
  el('url').removeAttribute('aria-invalid');
  el('url').readOnly = true;
  el('status').textContent = 'Preparando áudio…';
  try {
    const prepared = await postSpotiRequest('/api/spotify', {url}, () => {
      el('status').textContent = 'Preparando áudio…';
    }, {consume: async response => {
      if ((response.headers.get('Content-Type') || '').startsWith('audio/')) {
        const blob = await response.blob();
        if (!blob.size) throw Object.assign(new Error('Áudio recebido vazio.'), {retryable:true});
        return {blob,title:'Faixa preparada'};
      }
      const data = await response.json();
      if (!data?.audio) throw Object.assign(new Error('Áudio indisponível.'), {retryable:true});
      return {audio:data.audio,title:data.title||'Faixa preparada',artist:data.artist,durationLabel:data.durationLabel,album:data.album,cover:data.cover,releaseDate:data.releaseDate,trackNumber:data.trackNumber,explicit:data.explicit,spotifyUrl:data.spotifyUrl};
    }});
  el('result').hidden = true;
  el('track-details').open = false;
  trackDurationHint = '';
  el('track-cover').hidden = true;
  el('track-cover').removeAttribute('src');
  el('deck-track-cover').hidden = true;
  el('deck-track-cover').removeAttribute('src');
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
      try { const image = new URL(prepared.cover); if (image.protocol === 'https:') { el('track-cover').src = image.href; } } catch {}
    }
    trackDurationHint = typeof prepared.durationLabel === 'string' ? prepared.durationLabel : '';
    el('track-play').disabled = false;
    el('player').src = audio;
    syncTrackPlayer();
    el('download').href = audio;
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
    el('url').readOnly = false;
    el('submit').disabled = false;
    el('submit-label').textContent = 'Preparar MP3';
    el('form').removeAttribute('aria-busy');
  }
}
el('form').addEventListener('submit', event => {
  event.preventDefault();
  el('status').textContent='Se a pesquisa não carregou, atualize a página.';
});
el('form').addEventListener('vimo:prepare',event=>{
 const url=event.detail?.url;
 if(!el('spotify-authorized')?.checked||typeof url!=='string'||!/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/.test(url))return;
 prepareTrack(url,event.detail?.autoplay===true);
});
el('retry').addEventListener('click', () => {
  if (failedUrl && el('spotify-authorized')?.checked) prepareTrack(failedUrl,failedAutoplay);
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
 prepared:()=>currentPrepared&&currentMusic?.id===currentPrepared.id&&el('spotify-authorized')?.checked?{...currentPrepared}:null,
 prepareSaved:async url=>{
  if(!el('spotify-authorized')?.checked||!/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/.test(url)||el('submit').disabled)return false;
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
  el('deck-track-cover').src = cover.currentSrc || cover.src;
});
el('deck-track-cover').addEventListener('load', () => {
  if (el('deck-track-cover').hasAttribute('src')) el('deck-track-cover').hidden = false;
});
el('deck-track-cover').addEventListener('error', () => { el('deck-track-cover').hidden = true; });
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
