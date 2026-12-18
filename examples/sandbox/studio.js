import { createCompactLibrary, createDrupalRenderer, createPreviewFrame, createViewQuery } from './renderer.js';

const el = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const bytes = source => new TextEncoder().encode(source).length;
const edit = 'main = RecipeCard("20")';
const query = 'root = Cards(recipes.ids)\n$minutes = 10\nrecipes = Query("quick_recipes", {minutes: $minutes}, {ids: []})';

// A preview is an opaque document. Only resolve digests that Drupal supplied
// with this exact preview, and only open entries in this session's catalog.
export function matchRecipe(navigation, recipes, id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !Object.hasOwn(navigation, id)) return;
  const target = navigation[id];
  if (typeof target !== 'string' || !URL.canParse(target)) return;
  const url = new URL(target);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return;
  return recipes.find(item => new URL(item.url, url.origin).href === url.href);
}

export function setupStudio({ request, recipes }, { showRecipe, first, followUp, replay }) {
  const frame = el('work-frame');
  const status = el('work-status');
  const lines = [...first.program.split('\n').slice(0, 2), 'pair = Columns(main, soup)', 'main = RecipeCard("3")', 'soup = RecipeCard("4")'];
  const source = () => lines.join('\n');
  const buttons = all('#work button');
  const receipt = el('receipt');
  let section, audience, session, preview, renderer, view, navigation, compact, state;
  let generation = 0, changed = false, token, ready = false;
  function busy(value) {
    ready = !value;
    el('workspace').setAttribute('aria-busy', String(value));
    for (const button of buttons) button.disabled = value;
  }
  function report(message, code = '') {
    status.dataset.code = code;
    delete status.dataset.blocked;
    status.textContent = message;
  }
  function failure(error) {
    console.error('Studio', error);
    report('Unable to verify this result. Select a demo to start again.', 'error');
    busy(false);
    for (const button of buttons) if (!button.dataset.audience) button.disabled = true;
  }
  function run(action) {
    const current = generation;
    Promise.resolve().then(action).catch(error => {
      if (current === generation) failure(error);
    });
  }
  function clear() {
    el('recipe').close();
    renderer?.dispose();
    view?.dispose();
    preview?.dispose();
    frame.hidden = true;
    frame.removeAttribute('srcdoc');
    navigation = {};
    state = session = renderer = preview = view = null;
    receipt.hidden = true;
    for (const dialog of [el('collection'), el('editor')]) dialog.close();
  }
  window.addEventListener('message', event => {
    if (!frame.contentWindow || event.source !== frame.contentWindow || frame.hidden) return;
    const { type, height, id } = event.data || {};
    if (type === 'openui:resize' && Number.isFinite(height) && height > 0) {
      frame.style.height = Math.min(8000, Math.ceil(height)) + 'px';
    }
    if (!ready || type !== 'openui:navigate' || document.querySelector('dialog[open]')) return;
    const item = matchRecipe(navigation, session.recipes, id);
    if (item) void showRecipe(item, id => request('detail', { id, audience }));
  });

  function showSource() {
    const text = source();
    const expanded = compact.expand(text);
    const program = el('work-source');
    program.replaceChildren();
    for (const [index, line] of lines.entries()) {
      if (index) program.append('\n');
      if (line === edit || index === 4) {
        const mark = document.createElement('mark');
        mark.textContent = line;
        program.append(mark);
      } else program.append(line);
    }
    el('canonical').textContent = expanded;
    el('work-label').textContent = 'Compact OpenUI · ' + bytes(text) + ' B vs ' + bytes(expanded) + ' B';
    el('quick').hidden = section !== 'studio' || audience !== 'en' || lines[3] === edit;
  }

  // Every new account or content revision must be authorized from scratch.
  // Never reuse a previous user's session, rendered document or asset cache.
  function openRenderer(message) {
    const context = audience;
    let rendered = false;
    renderer = createDrupalRenderer({
      transport: {
        start: async () => session,
        preview: args => request('preview', { ...args, audience: context }),
        asset: args => request('asset', { ...args, audience: context }),
      },
      compact: section === 'views' ? undefined : compact,
      interactive: true,
      onToAssistant(label) {
        if (label !== followUp.input) throw new Error('Unrecognized recorded action.');
      },
      onPreview(html, metadata) {
        rendered = true;
        navigation = metadata.navigation;
        frame.hidden = false;
        preview.render(html);
      },
      onState(snapshot) {
        state = snapshot;
        if (snapshot.error) return failure(new Error(snapshot.error));
        if (rendered && !snapshot.busy) {
          rendered = false;
          report(message);
          busy(false);
        }
      },
    });
  }

  function runView() {
    view = createViewQuery({
      query: (name, args) => request('query', { name, args }),
      onState({ minutes, ids, loading, error, program }) {
        for (const button of all('[data-minutes]')) button.setAttribute('aria-pressed', Number(button.dataset.minutes) === minutes);
        el('work-label').textContent = 'Drupal Views · $minutes = ' + minutes;
        el('work-source').textContent = query;
        frame.hidden = true;
        renderer?.dispose();
        busy(loading);
        if (loading) return report('Running the recipe View…');
        if (error) return report(error, 'error');
        if (!ids.length) return report('No recipes within ' + minutes + ' minutes. Try a little longer.', 'empty');
        busy(true);
        openRenderer(ids.length + ' recipes · Up to ' + minutes + ' minutes of preparation');
        void renderer.update(program);
      },
    });
    view.update(query);
  }

  async function load(current, message) {
    const next = await request('start', { audience });
    if (current !== generation) return;
    session = next;
    preview = createPreviewFrame(frame);
    if (section === 'views') return runView();
    compact = createCompactLibrary(session.catalog, {
      Columns: 'openui_content:columns',
      RecipeCard: { component: 'openui_content:entity', props: ['entity_id'], fixed: { entity_type: 'node', view_mode: 'card' } },
    });
    showSource();
    openRenderer(message);
    await renderer.update(source());
  }

  function select(name, language = 'en', message) {
    const current = ++generation;
    const composition = state?.tree;
    clear();
    section = name;
    audience = language;
    const dinner = section === 'dinner';
    for (const link of all('#sections a')) {
      if (link.hash === '#' + section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    el('dinner-page').hidden = !dinner;
    el('work').hidden = dinner;
    if (dinner) {
      if (changed) replay();
      changed = false;
      return;
    }
    busy(true);
    report('Asking Drupal…');
    el('edit-guide').hidden = el('toolbar').hidden = section !== 'studio';
    el('view-guide').hidden = section !== 'views';
    el('test-guide').hidden = section !== 'challenge';
    el('expanded').hidden = section === 'views';
    el('revise').hidden = el('draft').hidden = language !== 'en';
    for (const button of all('[data-audience]')) button.setAttribute('aria-pressed', button.dataset.audience === language);
    if (language === 'limited') {
      el('quick').hidden = true;
      run(async () => {
        const { session_id } = await request('start', { audience: language });
        const result = await request('preview', { session_id, composition, audience: language });
        if (current !== generation) return;
        if (result.denied !== true || result.html) throw new Error('Expected an access denial.');
        report('Access denied. ' + result.error, 'denied');
        busy(false);
      });
      return;
    }
    if (compact && section !== 'views') showSource();
    else el('work-source').textContent = el('work-label').textContent = el('canonical').textContent = '';
    run(() => load(current, message || (section === 'challenge' ? 'Two approved cards. Choose a test.'
      : language === 'es' ? 'Spanish translation · Same OpenUI program'
        : 'Two recipe IDs · Drupal supplies every title, image and link')));
  }

  for (const button of all('[data-audience]')) {
    button.onclick = () => {
      if (ready && button.dataset.audience !== audience) select('studio', button.dataset.audience);
    };
  }
  for (const button of all('[data-minutes]')) {
    button.onclick = () => { if (ready) view.setMinutes(Number(button.dataset.minutes)); };
  }

  el('quick').onclick = () => {
    if (!ready || !state.actions.length) return;
    const current = generation, instance = renderer;
    busy(true);
    run(async () => {
      await instance.triggerAction(0, state.actions);
      await instance.patch([edit]);
      if (current !== generation) return;
      lines[3] = edit;
      showSource();
      report('One line changed · ' + bytes(edit) + ' B edit instead of ' + bytes(compact.expand(edit)) + ' B');
      busy(false);
    });
  };

  const editor = el('editor');
  const title = el('recipe-title');
  const difficulty = el('difficulty');
  const soup = recipes.find(recipe => recipe.entity_id === '4');
  el('revise').onclick = () => {
    title.value = soup.title;
    difficulty.value = soup.difficulty;
    editor.showModal();
    title.select();
  };
  el('edit-form').onsubmit = event => {
    event.preventDefault();
    if (!ready) return;
    if (!title.value.trim()) return title.focus();
    const current = generation;
    const fields = { title: title.value.trim(), difficulty: difficulty.value };
    busy(true);
    editor.close();
    report('Saving a Drupal revision…');
    run(async () => {
      const saved = await request('revise', fields);
      Object.assign(soup, fields);
      changed = true;
      if (current === generation) select('studio', 'en', 'Revision ' + saved.revision + ' saved · OpenUI unchanged');
      else if (section === 'dinner') replay();
    });
  };

  const collection = el('collection');
  const name = el('draft-title');
  for (const button of all('[data-close]')) button.onclick = () => button.closest('dialog').close();
  function resetReview() {
    token = null;
    el('items').replaceChildren();
    el('create').hidden = true;
    el('review').hidden = false;
    for (const control of collection.querySelectorAll('button, input')) control.disabled = false;
  }
  el('draft').onclick = () => {
    resetReview();
    receipt.hidden = true;
    collection.showModal();
    name.select();
  };
  name.oninput = resetReview;
  for (const input of [name, title]) input.pattern = '[^<>]*[^\\s<>][^<>]*';
  collection.addEventListener('cancel', event => { if (!ready) event.preventDefault(); });
  el('draft-form').onsubmit = event => {
    event.preventDefault();
    if (!ready || !name.value.trim()) return;
    busy(true);
    const current = generation, session_id = session.session_id;
    for (const control of collection.querySelectorAll('button, input')) control.disabled = true;
    run(async () => {
      try {
        if (!token) {
          const review = await request('review', { session_id, title: name.value.trim() });
          if (current !== generation) return;
          resetReview();
          token = review.token;
          name.value = review.title;
          for (const item of review.items) {
            const row = document.createElement('li');
            row.textContent = item.title;
            el('items').append(row);
          }
          el('review').hidden = true;
          el('create').hidden = false;
          el('create').focus();
        } else {
          const saved = await request('create', { session_id, token });
          if (current !== generation) return;
          const heading = document.createElement('strong');
          heading.textContent = saved.title + ' · Unpublished';
          receipt.replaceChildren(heading, 'Drupal node ' + saved.id + ' · Revision ' + saved.revision + ' · Recipe references ' + saved.ids.join(', '));
          receipt.hidden = false;
          collection.close();
        }
      } catch (error) {
        collection.close();
        throw error;
      } finally {
        if (current === generation) busy(false);
      }
    });
  };

  // Cancel a real in-flight preview before Drupal responds. A late commit
  // would replace the visible cards, so fail the test if one is observed.
  async function interrupt() {
    const boot = await request('start');
    let pending, committed = false;
    const instance = createDrupalRenderer({
      compact, interactive: true,
      transport: {
        start: async () => boot,
        preview(args) { return pending = request('preview', args); },
        asset: args => request('asset', args),
      },
      onPreview() { committed = true; },
    });
    try {
      await instance.update(lines.slice(0, 4).join('\n'), { streaming: true });
      if (!pending) throw new Error('No partial preview to interrupt.');
      instance.cancel();
      const response = await pending;
      if (committed || !response.html) throw new Error('Cancellation could not be verified.');
      return { blocked: 'interrupt', reason: 'Stream cancelled. The late Drupal response was discarded.' };
    } finally {
      instance.dispose();
    }
  }

  for (const button of all('[data-test]')) button.onclick = () => {
    if (!ready) return;
    const test = button.dataset.test, current = generation;
    busy(true);
    report('Checking the request…');
    run(async () => {
      const result = test === 'interrupt' ? await interrupt() : await request('challenge', { test, session_id: session.session_id });
      if (current !== generation) return;
      if (result.blocked !== test) throw new Error('Unexpected challenge result.');
      report((test === 'interrupt' ? '' : 'Blocked. ') + result.reason);
      status.dataset.blocked = test;
      button.dataset.passed = '';
      busy(false);
    });
  };

  function route() {
    const name = location.hash.slice(1);
    select(['studio', 'views', 'challenge'].includes(name) ? name : 'dinner');
  }
  window.addEventListener('hashchange', () => {
    window.scrollTo(0, 0);
    route();
  });
  route();
}
