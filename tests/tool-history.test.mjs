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
  runInNewContext(source, { window, document, location, URLSearchParams, Event: class {},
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
