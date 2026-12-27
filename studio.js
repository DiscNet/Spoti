(() => {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const art = document.querySelector('#panel-spotify .art');
    if (art && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        art.dataset.studioVisible = String(entry.isIntersecting);
      }, { threshold: .08 });
      observer.observe(art);
    }

    const categories = [...document.querySelectorAll('.category-tabs .category-tab')];
    const tabs = [...document.querySelectorAll('.tool-tabs .tool-tab[data-tool]')];
    const activeTab = () => tabs.find(tab => tab.getAttribute('aria-selected') === 'true');

    // Reveal just the clipped part of a tab. Scrolling the document here would
    // disturb the editor or player when a tool is restored from a deep link.
    function reveal(button) {
      if (!button) return;
      const bar = button.parentElement;
      const left = button.offsetLeft - bar.scrollLeft;
      const right = left + button.offsetWidth - bar.clientWidth;
      if (left < 0) bar.scrollLeft += left - 4;
      else if (right > 0) bar.scrollLeft += right + 4;
    }
    function revealSelection() {
      reveal(categories.find(item => item.getAttribute('aria-pressed') === 'true'));
      reveal(activeTab());
    }
    let frame;
    function scheduleReveal() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        revealSelection();
      });
    }
    function openTool(tab) {
      if (!tab || !window.SpotiNavigation?.open(tab.dataset.tool)) return;
      window.scrollTo({ top: 0, behavior: 'instant' });
      const compact = document.getElementById('work-tool');
      (compact?.getClientRects().length ? compact : tab).focus({ preventScroll: true });
      scheduleReveal();
    }
    document.addEventListener('spoti:tool', scheduleReveal);
    window.addEventListener('resize', scheduleReveal, { passive: true });
    document.querySelector('.tool-tabs')?.addEventListener('transitionend', event => {
      if (event.propertyName === 'width') scheduleReveal();
    });
    document.fonts?.ready.then(scheduleReveal);
    scheduleReveal();

    const shortcuts = new Set(['instagram', 'local-audio', 'image-lab']);
    for (const button of document.querySelectorAll('[data-studio-open]')) {
      button.addEventListener('click', () => {
        if (shortcuts.has(button.dataset.studioOpen)) {
          openTool(tabs.find(tab => tab.dataset.tool === button.dataset.studioOpen));
        }
      });
    }

    const dialog = document.getElementById('work-finder');
    const trigger = document.getElementById('work-find');
    const mobileTrigger = document.getElementById('work-find-mobile');
    if (!dialog?.showModal || !trigger) return;
    const field = document.getElementById('work-query');
    const matches = document.getElementById('work-matches');
    const status = document.getElementById('work-count');
    const normalize = text => text.toLocaleLowerCase('pt-BR').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').trim();
    const names = new Map(categories.map(button => [button.dataset.category, button.textContent.trim()]));
    const aliases = {
      spotify: 'baixar buscar música faixa álbum playlist mp3',
      instagram: 'baixar reels publicação foto vídeo',
      youtube: 'baixar buscar vídeo música mp3 mp4',
      'download-other': 'baixar tiktok vídeo áudio fotos',
      'local-audio': 'converter mp3 extrair som vídeo',
      shazam: 'reconhecer identificar música',
      'image-lab': 'editar aplicar buscar pesquisar foto textura efeitos halftone dither ascii pixel mosaico',
      'image-generator': 'gerar criar imagem inteligência artificial prompt',
      'image-upscale': 'ampliar imagem resolução 2x 4x',
      'image-other': 'remover tirar sem fundo foto imagem recorte transparente',
      'video-cut': 'cortar recortar aparar duração proporção tamanho',
      'video-lab': 'editar aplicar efeitos blur desfoque velocidade ascii',
      nick: 'gerar criar nome apelido letras fontes tipografia símbolos',
      'liquid-glass-lab': 'vidro refração óptica',
      megadrive: 'sega', nes: 'famicom', n64: 'n64', ps2: 'ps2', psp: 'playstation portable',
      android: 'apk', jelly: 'jelly arena'
    };
    const entries = tabs.map(tab => {
      const tool = tab.dataset.tool;
      const group = names.get(tab.dataset.category);
      const label = tab.textContent.trim();
      const title = normalize(label);
      return { tab, group, label, title, search: normalize([label, group, aliases[tool]].join(' ')) };
    });
    function render() {
      const term = normalize(field.value);
      const parts = term.split(/\s+/);
      const keywords = parts.filter(word => !/^(a|o|um|uma|de|do|da|em|no|na|para|com)$/.test(word));
      const words = keywords.length ? keywords : parts;
      // "IA" is a word, not the end of "tipografia" or part of "ampliar".
      const results = entries.filter(entry => words.every(word =>
        word === 'ia' ? /\bia\b/.test(entry.search) : entry.search.includes(word)
      ));
      if (term) {
        // Enter should open the converter for "vídeo para MP3". Keep matching
        // platforms available below it, even when the source is ambiguous.
        const convert = words.includes('video') && (words.includes('mp3') || words.includes('audio'));
        const rank = entry => convert && entry.tab.dataset.tool === 'local-audio'
          ? 2 : Number(entry.title.startsWith(term));
        results.sort((a, b) => rank(b) - rank(a));
      }
      status.textContent = results.length === 0 ? 'Nenhuma ferramenta encontrada. Tente outro nome.'
        : results.length === 1 ? '1 ferramenta' : results.length + ' ferramentas';
      const list = document.createDocumentFragment();
      for (const { tab, label, group } of results) {
        const item = document.createElement('button');
        item.type = 'button';
        const icon = tab.querySelector('svg')?.cloneNode(true);
        if (icon) {
          icon.setAttribute('aria-hidden', 'true');
          item.append(icon);
        }
        const name = document.createElement('span');
        name.textContent = label;
        const category = document.createElement('small');
        category.textContent = group;
        item.append(name, category);
        if (tab === activeTab()) item.setAttribute('aria-current', 'true');
        item.addEventListener('click', () => {
          dialog.close();
          openTool(tab);
        });
        list.append(item);
      }
      matches.replaceChildren(list);
      matches.scrollTop = 0;
    }
    function show() {
      field.value = '';
      render();
      dialog.showModal();
      field.focus();
    }
    if (/Mac|iPhone|iPad/.test(navigator.platform)) trigger.querySelector('kbd').textContent = '⌘ K';
    trigger.hidden = false;
    trigger.addEventListener('click', show);
    mobileTrigger?.addEventListener('click', show);

    // The compact selectors are views of the existing navigation. The same
    // category handlers restore the last tool and keep deep links working.
    const picker = document.getElementById('work-picker');
    const categoryButton = document.getElementById('work-category');
    const toolButton = document.getElementById('work-tool');
    if (picker?.show && categoryButton && toolButton) {
      const mobile = matchMedia('(max-width: 760px), (max-width: 940px) and (max-height: 540px)');
      const header = document.getElementById('studio-header');
      const settings = document.getElementById('vimo-side-footer').querySelector('.work-appearance');
      const options = document.getElementById('work-options');
      const heading = document.getElementById('work-picker-title');
      const dock = document.getElementById('music-dock');
      const shortcuts = document.querySelector('#panel-spotify .studio-explore');
      const originalPlace = document.createComment('player');
      dock.before(originalPlace);

      function syncDock() {
        const inline = mobile.matches && activeTab()?.dataset.tool === 'spotify' &&
          document.documentElement.dataset.musicDock === 'idle' &&
          !document.body.classList.contains('diagnostics-route');
        if (inline && dock.parentNode !== shortcuts.parentNode) shortcuts.before(dock);
        if (!inline && originalPlace.nextSibling !== dock) originalPlace.after(dock);
      }
      // Only the control bar moves. The <audio> element stays mounted throughout.
      const dockObserver = new MutationObserver(syncDock);
      dockObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-music-dock'] });
      dockObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

      const activeGroup = () => categories.find(item => item.dataset.category === activeTab()?.dataset.category);
      function copyLabel(button, source) {
        const icon = source.querySelector('svg').cloneNode(true);
        icon.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.textContent = source.textContent.trim();
        button.replaceChildren(icon, name);
      }
      function syncSwitch() {
        syncDock();
        if (!mobile.matches) return;
        copyLabel(categoryButton, activeGroup());
        copyLabel(toolButton, activeTab());
        categoryButton.setAttribute('aria-label', 'Categoria: ' + categoryButton.textContent);
        toolButton.setAttribute('aria-label', 'Ferramenta: ' + toolButton.textContent);
      }
      let anchor = null;
      function placePicker() {
        if (!anchor) return;
        const r = anchor.getBoundingClientRect();
        const viewport = window.visualViewport;
        const vw = viewport?.width ?? document.documentElement.clientWidth;
        const vh = viewport?.height ?? window.innerHeight;
        const ox = viewport?.offsetLeft ?? 0, oy = viewport?.offsetTop ?? 0;
        const inset = 10;
        if (r.bottom <= oy || r.top >= oy + vh || !anchor.getClientRects().length) {
          dismissPicker(false);
          return;
        }
        const width = Math.min(Math.max(r.width, 208), vw - inset * 2);
        const x = Math.max(ox + inset, Math.min(anchor === toolButton ? r.right - width : r.left, ox + vw - width - inset));
        const y = r.bottom + 5;
        picker.style.setProperty('--picker-left', x + 'px');
        picker.style.setProperty('--picker-top', y + 'px');
        picker.style.setProperty('--picker-width', width + 'px');
        picker.style.setProperty('--picker-max', Math.max(0, oy + vh - y - inset) + 'px');
        picker.dataset.anchor = anchor === toolButton ? 'tool' : 'category';
      }
      function dismissPicker(restoreFocus = false) {
        const previous = anchor;
        anchor = null;
        categoryButton.setAttribute('aria-expanded', 'false');
        toolButton.setAttribute('aria-expanded', 'false');
        if (picker.open) picker.close();
        if (restoreFocus) previous?.focus({ preventScroll: true });
      }
      function showOptions(group) {
        const button = group ? categoryButton : toolButton;
        if (picker.open && anchor === button) { dismissPicker(true); return; }
        const selected = group ? activeGroup() : activeTab();
        if (!selected) return;
        if (picker.open) dismissPicker(false);
        anchor = button;
        const items = group ? categories : tabs.filter(t => t.dataset.category === selected.dataset.category);
        heading.textContent = group ? 'Categorias' : activeGroup().textContent.trim();
        options.replaceChildren();
        for (const source of items) {
          const item = document.createElement('button');
          item.type = 'button';
          copyLabel(item, source);
          if (source === selected) item.setAttribute('aria-current', 'true');
          item.addEventListener('click', () => {
            dismissPicker(false);
            source.click();
            button.focus({ preventScroll: true });
          });
          options.append(item);
        }
        button.setAttribute('aria-expanded', 'true');
        placePicker();
        if (!anchor) return;
        picker.show();
        options.scrollTop = 0;
        options.querySelector('[aria-current]')?.focus({ preventScroll: true });
      }
      function syncLayout() {
        dismissPicker(false);
        // Media queries determine layout before JavaScript runs; no node relocation.
        if (settings) settings.hidden = !mobile.matches;
        header.classList.toggle('is-compact', mobile.matches);
        syncSwitch();
        scheduleReveal();
      }
      categoryButton.addEventListener('click', () => showOptions(true));
      toolButton.addEventListener('click', () => showOptions(false));
      document.getElementById('work-picker-close').addEventListener('click', () => dismissPicker(true));
      document.addEventListener('pointerdown', event => {
        if (!picker.open || picker.contains(event.target) || categoryButton.contains(event.target) || toolButton.contains(event.target)) return;
        dismissPicker(false);
      }, true);
      document.addEventListener('keydown', event => {
        if (!picker.open || event.isComposing) return;
        if (event.key === 'Escape') { event.preventDefault(); dismissPicker(true); return; }
        if (!picker.contains(event.target) || !['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
        const list = [...options.children];
        const index = list.indexOf(document.activeElement);
        if (!list.length) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        list[next].focus({ preventScroll: true });
        list[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      document.addEventListener('focusin', event => {
        if (picker.open && !picker.contains(event.target) && !categoryButton.contains(event.target) && !toolButton.contains(event.target)) dismissPicker(false);
      });
      // Keep the panel aligned with its trigger while the viewport or header moves.
      let pickerFrame = 0;
      function schedulePicker() {
        if (!picker.open || pickerFrame) return;
        pickerFrame = requestAnimationFrame(() => { pickerFrame = 0; if (picker.open) placePicker(); });
      }
      window.addEventListener('resize', schedulePicker, { passive: true });
      window.addEventListener('scroll', schedulePicker, { passive: true });
      window.visualViewport?.addEventListener('resize', schedulePicker, { passive: true });
      window.visualViewport?.addEventListener('scroll', schedulePicker, { passive: true });
      picker.addEventListener('cancel', event => { event.preventDefault(); dismissPicker(true); });
      picker.addEventListener('close', () => { if (!picker.open) dismissPicker(false); });
      document.addEventListener('spoti:tool', syncSwitch);
      mobile.addEventListener('change', syncLayout);
      syncLayout();
    }

    document.getElementById('work-close').addEventListener('click', () => dialog.close());
    field.addEventListener('input', render);
    document.addEventListener('spoti:tool', () => {
      if (dialog.open) dialog.close();
    });
    document.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' ||
          event.altKey || event.isComposing || event.repeat || !(trigger.getClientRects().length || mobileTrigger?.getClientRects().length) ||
          document.querySelector('dialog[open]') || event.target.closest('input,textarea,select,[contenteditable]')) return;
      event.preventDefault();
      show();
    });
    dialog.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (event.target === field && event.key === 'Enter') {
        event.preventDefault();
        matches.firstElementChild?.click();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const items = [field, ...matches.children];
      const i = items.indexOf(event.target);
      if (i === -1) return;
      event.preventDefault();
      items[(i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }, { once: true });
})();
