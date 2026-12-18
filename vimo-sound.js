/* VimoBR sonic identity: short, low, tactile synthesis; no media or autoplay. */
(() => {
  'use strict';
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const doc = document, key = 'vimo.sound.v1';
  let enabled = false;
  try { enabled = localStorage.getItem(key) === 'on'; } catch {}
  let audio, master, last = -Infinity, lastHover = -Infinity;
  const voices = new Set(), controls = [];
  // [waveform, start Hz, end Hz, amplitude, duration, attack]
  // A quiet upper harmonic makes the bass cues audible even on small phone speakers.
  const cues = {
    click: [['sine',145,92,.14,.135,.008],['triangle',290,165,.034,.085,.005]],
    navigate: [['sine',118,70,.16,.20,.012],['triangle',236,156,.036,.13,.009]],
    switch: [['sine',108,164,.12,.15,.009],['triangle',216,328,.032,.105,.008]],
    hover: [['sine',180,142,.032,.065,.008],['triangle',360,280,.009,.05,.006]]
  };
  function ensure() {
    if (!audio) {
      audio = new Audio();
      master = audio.createGain(); master.gain.value = .34;
      master.connect(audio.destination);
    }
    if (audio.state === 'running') return Promise.resolve(true);
    return audio.resume().then(() => audio.state === 'running', () => false);
  }
  function silence() {
    for (const voice of voices) {
      try { voice.gain.gain.cancelScheduledValues(audio.currentTime); voice.gain.gain.setTargetAtTime(.0001,audio.currentTime,.008); voice.osc.stop(audio.currentTime+.035); } catch {}
    }
  }
  function play(kind) {
    if (!enabled || doc.hidden || audio?.state !== 'running' || voices.size >= 6) return;
    const stamp = performance.now();
    if (kind === 'hover') {
      if (stamp - lastHover < 160 || stamp - last < 100) return;
      lastHover = stamp;
    } else {
      if (stamp - last < 60) return;
      last = stamp;
    }
    const t = audio.currentTime;
    for (const [type, from, to, amplitude, duration, attack] of cues[kind]) {
      const osc = audio.createOscillator(), gain = audio.createGain();
      try {
        osc.type = type; osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + duration * .8);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(amplitude,t+attack);
        gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
        osc.connect(gain); gain.connect(master);
        const voice = {osc,gain}; voices.add(voice);
        osc.onended = () => { voices.delete(voice); osc.disconnect(); gain.disconnect(); };
        osc.start(t); osc.stop(t+duration+.01);
      } catch { osc.disconnect(); gain.disconnect(); }
    }
  }
  function cue(kind) {
    if (!enabled || doc.hidden) return;
    // Synchronous invocation of resume inside the trusted activation is essential on iOS.
    try {
      if (audio?.state === 'running') play(kind);
      else ensure().then(ok => { if (ok) play(kind); }).catch(() => {});
    } catch {}
  }
  function update() {
    for (const button of controls) {
      button.setAttribute('aria-pressed', String(enabled));
      button.title = enabled ? 'Desativar sons da interface' : 'Ativar sons da interface';
      const label = button.querySelector('.vs-label');
      if (label) label.textContent = enabled ? 'Som ligado' : 'Som desligado';
    }
  }
  const svg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3Z"/><path class="vs-on" d="M16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/><path class="vs-off" d="m16 9 5 6m0-6-5 6"/></svg>';
  function mount(host, extra = '', text = false) {
    if (!host) return;
    const button = doc.createElement('button');
    button.type = 'button'; button.className = 'vimo-sound-toggle ' + extra + (text ? ' vs-text' : '');
    button.setAttribute('aria-label','Som da interface');
    button.innerHTML = svg + (text ? '<span class="vs-label"></span>' : '');
    button.addEventListener('click', e => {
      if (!e.isTrusted) return;
      enabled = !enabled;
      try { localStorage.setItem(key,enabled ? 'on' : 'off'); } catch {}
      update();
      if (enabled) cue('switch'); else silence();
    });
    controls.push(button); host.append(button);
  }
  if (doc.body.classList.contains('vimo-home') && doc.querySelector('#home-nav')) {
    mount(doc.querySelector('.home-actions'),'vs-home-header');
    mount(doc.querySelector('#home-nav'),'vs-home-menu',true);
    mount(doc.querySelector('.home-footer'),'',true);
  } else if (doc.body.classList.contains('vimo-workspace')) {
    mount(doc.querySelector('.mast-actions'),'vs-work-header');
    mount(doc.getElementById('motion')?.parentElement || doc.querySelector('.workspace-footer'),'',true);
    mount(doc.querySelector('#vimo-side-footer'),'vs-work-menu',true);
  } else {
    mount(doc.querySelector('.home-actions,.vimo-account-header-actions,.social-header .header-actions,.docs-header,.upload-header,.legal-header,header .bar') || doc.querySelector('header'));
  }
  update();
  const interactive = 'button,a[href],summary,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],[role="radio"],input[type="button"],input[type="submit"],input[type="reset"]';
  const excluded = '.vimo-sound-toggle,[disabled],[aria-disabled="true"],[inert],[data-no-interface-sound],audio,video,[contenteditable="true"]';
  const getTarget = node => {
    const target = node?.closest?.(interactive);
    return target && !target.closest(excluded) && !target.matches(':disabled') ? target : null;
  };
  doc.addEventListener('click', e => {
    if (!enabled || !e.isTrusted || e.button !== 0) return;
    const target = getTarget(e.target);
    if (!target || e.target.closest?.('input[type="checkbox"],input[type="radio"],select')) return;
    const kind = target.matches('a[href]') ? 'navigate' :
      target.matches('[role="tab"],[aria-pressed],[aria-expanded],[role="switch"],[role="checkbox"],[role="radio"],summary') ? 'switch' : 'click';
    cue(kind);
  }, {capture:true,passive:true});
  doc.addEventListener('change', e => {
    if (enabled && e.isTrusted && e.target.matches?.('input[type="checkbox"],input[type="radio"],select') && !e.target.closest(excluded)) cue('switch');
  }, {capture:true,passive:true});
  doc.addEventListener('pointerover', e => {
    if (!enabled || !e.isTrusted || e.pointerType !== 'mouse' || audio?.state !== 'running') return;
    const target = getTarget(e.target);
    if (!target || target.contains(e.relatedTarget) || !target.closest('nav,.category-tabs,.tool-tabs')) return;
    play('hover');
  }, {passive:true});
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) silence(); });
  window.addEventListener('pagehide', silence);
  window.addEventListener('storage', e => {
    if (e.key !== key) return;
    enabled = e.newValue === 'on'; update(); if (!enabled) silence();
  });
})();
