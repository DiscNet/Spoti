import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('tools.js').split('const form=el(')[0] + '})();';
const html = read('index.html');
const tools = [...html.matchAll(/data-tool="([^"]+)" data-category="([^"]+)"/g)]
  .map(([, tool, category]) => ({ tool, category }));

function boot(path = '/ferramentas', options = {}) {
  const stack = [path], handlers = {}, panels = new Map();
  const location = {}, state = { marker: 'preserve' };
  let current = 0, transitions = 0;
  function load() {
    const [, pathname, search = '', hash = ''] = stack[current].match(/^([^?#]*)(\?[^#]*)?(#.*)?$/);
    Object.assign(location, { pathname, search, hash });
  }
  load();
  const history = {
    state,
    pushState(value, _, path) {
      if (options.blocked) throw new Error('History unavailable');
      this.state = value;
      stack.splice(++current, stack.length, String(path));
      load();
    },
    replaceState(value, _, path) {
      this.state = value;
      stack[current] = String(path);
      load();
    }
  };
  const window = {
    history,
    addEventListener(type, fn) { handlers[type] = fn; },
    VimoToolMotion: { capture() {}, stop() {}, enterPanel() { transitions++; } }
  };
  const picker = { open: false, close() { this.open = false; } };
  const compact = {
    getClientRects: () => options.mobile ? [1] : [],
    focus() { document.activeElement = this; }
  };
  function button(dataset, attrs = {}) {
    return {
      dataset, attrs,
      setAttribute(key, value) { attrs[key] = value; },
      getAttribute(key) { return attrs[key]; },
      addEventListener(type, fn) { this[type] = fn; },
      focus() { document.activeElement = this; }
    };
  }
  const tabs = tools.map(({ tool, category }) => {
    const id = 'panel-' + tool;
    const panel = { hidden: tool !== 'spotify', querySelectorAll: () => [], contains(node) { return node === this; } };
    panels.set(id, panel);
    const tab = button({ tool, category }, { 'aria-controls': id, 'aria-selected': String(!panel.hidden) });
    tab.hidden = category !== 'downloads';
    return tab;
  });
  const categories = [...new Set(tools.map(t => t.category))].map(category => button({ category }));
  const document = {
    documentElement: { dataset: { motion: 'playing' } }, activeElement: null,
    getElementById: id => id === 'work-tool' ? compact : id === 'work-picker' ? picker : panels.get(id),
    querySelectorAll: selector => selector.includes('data-tool') ? tabs : categories,
    addEventListener() {}, dispatchEvent() {}
  };
  runInNewContext(source, { window, document, location, URLSearchParams, Event: class { constructor(type) { this.type = type; } },
    matchMedia: () => ({ matches: !!options.reduced }) });
  return {
    nav: window.SpotiNavigation, stack, panels, document, picker, compact, history, state,
    tab: id => tabs.find(t => t.dataset.tool === id),
    category: id => categories.find(c => c.dataset.category === id),
    url: () => stack[current], transitions: () => transitions,
    go(delta) { current += delta; load(); handlers.popstate({ state }); }
  };
}

test('each tool URL opens exactly one real panel with no extra visits or entry animation', () => {
  assert.ok(tools.length);
  for (const { tool, category } of tools) {
    assert.ok(html.includes('id="panel-' + tool + '"'));
    const site = boot('/ferramentas?tool=' + tool);
    assert.equal(site.nav.current(), tool);
    assert.equal(site.tab(tool).hidden, false);
    assert.equal(site.tab(tool).getAttribute('aria-selected'), 'true');
    assert.equal([...site.panels.values()].filter(p => !p.hidden).length, 1);
    assert.equal(site.panels.get('panel-' + tool).hidden, false);
    assert.equal(site.transitions(), 0);
    assert.equal(site.stack.length, 1);
    if (tool !== 'spotify') assert.equal(site.category(category).getAttribute('aria-pressed'), 'true');
  }
});

test('search, category memory and clicks round-trip through reload, Back and Forward', () => {
  const site = boot('/ferramentas?from=home&tool=image-lab#work-main');
  site.tab('image-upscale').click();
  site.category('video').click();
  site.nav.open('video-lab');
  site.nav.open('video-lab');
  site.category('image').click();
  assert.equal(site.nav.current(), 'image-upscale');
  assert.equal(site.url(), '/ferramentas?from=home&tool=image-upscale#work-main');
  assert.equal(site.history.state, site.state);
  assert.equal(site.stack.length, 5);
  assert.equal(boot(site.url()).nav.current(), 'image-upscale');
  site.document.activeElement = site.panels.get('panel-image-upscale');
  site.go(-1);
  assert.equal(site.document.activeElement, site.tab('video-lab'));
  assert.equal(site.nav.current(), 'video-lab');
  site.go(-1);
  assert.equal(site.nav.current(), 'video-cut');
  site.go(1);
  assert.equal(site.nav.current(), 'video-lab');
  assert.equal(site.stack.length, 5);
  assert.equal(site.transitions(), 4);
});

test('keyboard navigation respects browser shortcuts and coalesces held arrows', () => {
  const site = boot();
  const key = extra => site.tab(site.nav.current()).keydown({ key: 'ArrowRight', preventDefault() {}, ...extra });
  key();
  key({ repeat: true });
  assert.equal(site.nav.current(), 'youtube');
  assert.equal(site.document.activeElement, site.tab('youtube'));
  assert.deepEqual(site.stack, ['/ferramentas', '/ferramentas?tool=youtube']);
  key({ altKey: true, key: 'ArrowLeft', preventDefault: () => assert.fail('intercepted Alt+Left') });
  site.go(-1);
  assert.equal(site.nav.current(), 'spotify');
  site.go(1);
  assert.equal(site.nav.current(), 'youtube');
});

test('mobile history closes stale choices, returns focus and keeps motion disabled', () => {
  const site = boot('/ferramentas.html?tool=local-audio', { mobile: true, reduced: true });
  site.nav.open('video-cut');
  site.picker.open = true;
  site.go(-1);
  assert.equal(site.picker.open, false);
  assert.equal(site.document.activeElement, site.compact);
  assert.equal(site.nav.current(), 'local-audio');
  assert.equal(site.transitions(), 0);
});

test('invalid IDs, unrelated routes and denied history never break the editor', () => {
  const bad = boot('/ferramentas/?tool=invalid');
  assert.equal(bad.nav.current(), 'spotify');
  assert.equal(bad.nav.open('constructor'), false);
  bad.nav.open('image-lab');
  assert.equal(bad.url(), '/ferramentas/?tool=image-lab');
  bad.go(-1);
  assert.equal(bad.nav.current(), 'spotify');
  const diagnostic = boot('/diagnostico?tool=video-cut');
  assert.equal(diagnostic.nav.current(), 'spotify');
  diagnostic.nav.open('image-lab');
  assert.deepEqual(diagnostic.stack, ['/diagnostico?tool=video-cut']);
  const blocked = boot('/ferramentas', { blocked: true });
  blocked.nav.open('video-cut');
  assert.equal(blocked.nav.current(), 'video-cut');
  assert.equal(blocked.stack.length, 1);
});

// Mount the real finder on the routing fixture so Enter, tool changes and
// history restoration exercise the same tab controls as the workspace.
function finder(site) {
  const { document, nav } = site;
  const element = () => ({
    children: [], showModal() { this.open = true; }, close() { this.open = false; },
    focus() { document.activeElement = this; },
    append(...items) { this.children.push(...items); },
    replaceChildren(list) { this.children = list.children; },
    get firstElementChild() { return this.children[0]; },
    setAttribute() {}, addEventListener(key, fn) { this[key] = fn; }
  });
  const ids = ['work-query', 'work-matches', 'work-count', 'work-finder', 'work-find', 'work-find-mobile', 'work-close'];
  const nodes = new Map(ids.map(id => [id, element()]));
  const tabs = [], categories = [];
  for (const [, attrs, label] of html.matchAll(/<button ([^>]*class="(?:category|tool)-tab"[^>]*)>([\s\S]*?)<\/button>/g)) {
    const id = attrs.match(/data-tool="([^"]+)"/)?.[1];
    const source = id ? site.tab(id) : site.category(attrs.match(/data-category="([^"]+)"/)[1]);
    source.textContent = label.replace(/<[^>]*>/g, '').trim();
    source.querySelector = () => null;
    (id ? tabs : categories).push(source);
  }
  const lookup = document.getElementById, events = new Map();
  Object.assign(document, {
    getElementById: id => nodes.get(id) || lookup(id),
    querySelector: () => null,
    querySelectorAll: selector => selector.includes('category-tab') ? categories : selector.includes('data-tool') ? tabs : [],
    createElement: element, createDocumentFragment: element,
    addEventListener(name, fn) { events.set(name, [...(events.get(name) || []), fn]); },
    dispatchEvent(event) { for (const fn of events.get(event.type) || []) fn(event); }
  });
  const window = { SpotiNavigation: nav, addEventListener() {}, scrollTo() {} };
  runInNewContext(read('studio.js'), { document, window, requestAnimationFrame: () => 1, navigator: { platform: 'Linux' } });
  document.dispatchEvent({ type: 'DOMContentLoaded' });
  const field = nodes.get('work-query'), dialog = nodes.get('work-finder');
  return {
    dialog,
    search(value) {
      nodes.get('work-find-mobile').click();
      field.value = value;
      field.input();
      return nodes.get('work-matches').children.length;
    },
    enter() { dialog.keydown({ key: 'Enter', target: field, preventDefault() {} }); }
  };
}

test('the finder accepts homepage actions, abbreviations and digits', () => {
  const site = boot(), ui = finder(site);
  for (const [name, id] of [
    ['Editar imagem', 'image-lab'], ['Cortar vídeo', 'video-cut'], ['Extrair áudio', 'local-audio'],
    ['Criar com IA', 'image-generator'], ['IA', 'image-generator'], ['Foto sem fundo', 'image-other'],
    ['Aplicar efeitos em video', 'video-lab'], ['Aplicar efeitos em imagem', 'image-lab'],
    ['PS2', 'ps2'], ['N64', 'n64']
  ]) {
    assert.equal(ui.search(name), 1, name);
    ui.enter();
    assert.equal(site.nav.current(), id);
    assert.equal(ui.dialog.open, false);
    assert.equal(site.url(), '/ferramentas?tool=' + id);
  }
});

test('Enter prioritizes conversion, keeps named platforms and ignores empty results', () => {
  const site = boot(), ui = finder(site);
  assert.ok(ui.search('vídeo para MP3') > 1);
  ui.enter();
  assert.equal(site.nav.current(), 'local-audio');
  ui.search('YouTube MP3');
  ui.enter();
  assert.equal(site.nav.current(), 'youtube');
  assert.equal(ui.search('sem-resultado-12345'), 0);
  ui.enter();
  assert.equal(site.nav.current(), 'youtube');
  assert.equal(ui.dialog.open, true);
  site.go(-1);
  assert.equal(ui.dialog.open, false);
  assert.equal(site.nav.current(), 'local-audio');
});
