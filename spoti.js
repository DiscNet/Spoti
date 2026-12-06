const el = id => document.getElementById(id);
let objectUrl;
let failedUrl = null;

function setTrackState(state) {
  document.documentElement.dataset.track = state;
  document.dispatchEvent(new Event('spoti:track'));
}

async function prepareTrack(url) {
  if (el('submit').disabled) return;
  failedUrl = null;
  el('retry').hidden = true;
  el('submit').disabled = true;
  el('submit-label').textContent = 'Preparando…';
  el('form').setAttribute('aria-busy', 'true');
  setTrackState('preparing');
  el('url').removeAttribute('aria-invalid');
  el('url').readOnly = true;
  el('status').textContent = 'Preparando áudio…';
  el('result').hidden = true;
  trackDurationHint = '';
  el('track-cover').hidden = true;
  el('track-cover').removeAttribute('src');
  el('track-play').disabled = true;
  el('player').pause();
  el('player').removeAttribute('src');
  el('player').load();
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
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
      return {audio:data.audio,title:data.title||'Faixa preparada',artist:data.artist,durationLabel:data.durationLabel,album:data.album,cover:data.cover};
    }});
    if (prepared.blob) objectUrl = URL.createObjectURL(prepared.blob);
    const audio=prepared.blob?objectUrl:prepared.audio,title=prepared.title;
    el('title').textContent = title;
    const artist = typeof prepared.artist === 'string' ? prepared.artist.trim() : '';
    el('track-artist').textContent = artist;
    el('track-artist').hidden = !artist;
    const album = typeof prepared.album === 'string' && prepared.album !== title ? prepared.album : '';
    el('track-album').textContent = album;
    el('track-album').hidden = !album;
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
    setTrackState('ready');
  } catch (error) {
    setTrackState('idle');
    if (error.invalid) el('url').setAttribute('aria-invalid', 'true');
    el('status').textContent = error.message || 'Falha ao preparar o áudio.';
    if (error.allowManualRetry !== false) {
      failedUrl = url;
      el('retry').hidden = false;
    }
  } finally {
    el('url').readOnly = false;
    el('submit').disabled = false;
    el('submit-label').textContent = 'Preparar MP3';
    el('form').removeAttribute('aria-busy');
  }
}
el('form').addEventListener('submit', event => {
  event.preventDefault();
  prepareTrack(el('url').value.trim());
});
el('retry').addEventListener('click', () => {
  if (failedUrl) prepareTrack(failedUrl);
});
el('url').addEventListener('input', () => {
  el('url').removeAttribute('aria-invalid');
  failedUrl = null;
  el('retry').hidden = true;
  el('status').textContent = '';
});
el('player').addEventListener('error',()=>{if(!el('result').hidden)el('status').textContent='O servidor do áudio recusou a reprodução ou o formato não é compatível.';});

const trackAudio = el('player');
const trackPlay = el('track-play');
const trackSeek = el('track-seek');
const trackMute = el('track-mute');
let trackDurationHint = '';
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
el('track-cover').addEventListener('load', () => { if (el('track-cover').hasAttribute('src')) el('track-cover').hidden = false; });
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
