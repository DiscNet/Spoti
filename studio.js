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
      'image-lab': 'editar buscar pesquisar foto textura efeitos halftone dither ascii pixel mosaico',
      'image-generator': 'gerar criar imagem inteligência artificial prompt',
      'image-upscale': 'ampliar imagem resolução 2x 4x',
      'image-other': 'remover tirar fundo foto imagem recorte transparente',
      'video-cut': 'cortar recortar aparar duração proporção tamanho',
      'video-lab': 'editar efeitos blur desfoque velocidade ascii',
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
      const results = entries.filter(entry => words.every(word => entry.search.includes(word)));
      if (term) results.sort((a, b) => Number(b.title.startsWith(term)) - Number(a.title.startsWith(term)));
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

    // The compact selectors are views of the existing navigation. The same
    // category handlers restore the last tool and keep deep links working.
    const picker = document.getElementById('work-picker');
    const categoryButton = document.getElementById('work-category');
    const toolButton = document.getElementById('work-tool');
    if (picker?.showModal && categoryButton && toolButton) {
      const mobile = matchMedia('(max-width: 760px), (max-width: 940px) and (max-height: 540px)');
      const header = document.getElementById('studio-header');
      const mast = header.querySelector('.mast-actions');
      const nav = trigger.parentElement;
      const account = mast.querySelector('[data-vimo-account]');
      const look = mast.querySelectorAll('[data-theme-toggle],[data-accent-toggle]');
      const settings = document.createElement('div');
      settings.className = 'work-appearance';
      const title = document.createElement('strong');
      title.textContent = 'Aparência';
      settings.append(title);
      document.getElementById('vimo-side-footer').append(settings);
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
      function showOptions(group) {
        const selected = group ? activeGroup() : activeTab();
        const items = group ? categories : tabs.filter(t => t.dataset.category === selected.dataset.category);
        heading.textContent = group ? 'Categorias' : activeGroup().textContent.trim();
        options.replaceChildren();
        for (const source of items) {
          const item = document.createElement('button');
          item.type = 'button';
          copyLabel(item, source);
          if (source === selected) item.setAttribute('aria-current', 'true');
          item.addEventListener('click', () => {
            picker.close();
            source.click();
            (group ? categoryButton : toolButton).focus({ preventScroll: true });
          });
          options.append(item);
        }
        picker.showModal();
        options.querySelector('[aria-current]')?.focus();
      }
      function syncLayout() {
        if (picker.open) picker.close();
        if (mobile.matches) {
          settings.hidden = false;
          settings.append(...look);
          mast.insertBefore(trigger, account);
        } else {
          for (const element of look) mast.insertBefore(element, account);
          settings.hidden = true;
          nav.append(trigger);
        }
        header.classList.toggle('is-compact', mobile.matches);
        syncSwitch();
        scheduleReveal();
      }
      categoryButton.addEventListener('click', () => showOptions(true));
      toolButton.addEventListener('click', () => showOptions(false));
      document.getElementById('work-picker-close').addEventListener('click', () => picker.close());
      picker.addEventListener('click', event => {
        if (event.target !== picker) return;
        const bounds = picker.getBoundingClientRect();
        if (event.clientY < bounds.top || event.clientX < bounds.left || event.clientX > bounds.right) picker.close();
      });
      document.addEventListener('spoti:tool', syncSwitch);
      mobile.addEventListener('change', syncLayout);
      syncLayout();
    }

    document.getElementById('work-close').addEventListener('click', () => dialog.close());
    field.addEventListener('input', render);
    document.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' ||
          event.altKey || event.isComposing || event.repeat || !trigger.getClientRects().length ||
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
