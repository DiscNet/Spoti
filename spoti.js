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
      return {audio:data.audio,title:data.title||'Faixa preparada'};
    }});
    if (prepared.blob) objectUrl = URL.createObjectURL(prepared.blob);
    const audio=prepared.blob?objectUrl:prepared.audio,title=prepared.title;
    el('title').textContent = title;
    el('player').src = audio;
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
