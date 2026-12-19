import { setupPlanner } from './live.js';
import { canvasAliases, canvasProgram } from './canvas.js';
import { displayMenu, membership, menuProgram, printSheets } from './menu.js';
import { createCompactLibrary, createDrupalRenderer, createPreviewFrame, createViewQuery } from './renderer.js';

const el = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const bytes = source => new TextEncoder().encode(source).length;
const edit = 'main = RecipeCard("20")';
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

export function setupStudio({ request, recipes }, { showRecipe, first, followUp, replay, pickedMain }) {
  const frame = el('work-frame');
  const status = el('work-status');
  const lines = [...first.program.split('\n').slice(0, 2), 'pair = Columns(main, soup)', 'main = RecipeCard("3")', 'soup = RecipeCard("4")'];
  let programLines = lines, mainId = '3', draft, page, focusBlock, display = 'guest';
  const source = () => programLines.join('\n');
  const receipt = el('receipt');
  let section, audience, session, preview, renderer, view, navigation, compact, state;
  let plannedPair;
  let menuLimit = 10, menuDishes, menuSchema;
  let generation = 0, changed = false, token, ready = false;
  let matchesOnly = false;
  const planner = setupPlanner(request, (record, minutes) => {
    draft = record;
    menuLimit = minutes;
    page = null;
    display = 'guest';
    location.hash = 'menu';
  });
  const plan = el('plan-dishes');
  plan.onclick = event => {
    if (!ready || section !== 'studio' || audience !== 'en' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    plannedPair = [mainId, '4'];
  };
  function busy(value) {
    ready = !value;
    plan.hidden = value || section !== 'studio' || audience !== 'en';
    el('view-filters').disabled = value && !view;
    el('workspace').setAttribute('aria-busy', String(value));
    for (const button of all('#work button, #blocks select')) button.disabled = value;
  }
  function report(message, code = '') {
    status.dataset.code = code;
    status.textContent = message;
  }
  function failure() {
    report('Unable to verify this result. Choose a section to try again.', 'error');
    busy(false);
    plan.hidden = true;
    for (const button of all('#work button, #blocks select')) if (!button.dataset.audience) button.disabled = true;
  }
  function run(action) {
    const current = generation;
    Promise.resolve().then(action).catch(() => {
      if (current === generation) failure();
    });
  }
  function clear() {
    el('recipe').close();
    el('native-editor').close();
    renderer?.dispose();
    view?.dispose();
    preview?.dispose();
    frame.hidden = true;
    frame.removeAttribute('srcdoc');
    navigation = {};
    state = session = renderer = preview = view = null;
    receipt.hidden = true;
    el('paper').replaceChildren();
    el('blocks').replaceChildren();
    el('membership').replaceChildren();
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
    for (const [index, line] of programLines.entries()) {
      if (index) program.append('\n');
      if (line === edit || index === 4) {
        const mark = document.createElement('mark');
        mark.textContent = line;
        program.append(mark);
      } else program.append(line);
    }
    el('canonical').textContent = expanded;
    el('work-label').textContent = 'Compact OpenUI · ' + bytes(text) + ' B vs ' + bytes(expanded) + ' B';
    el('quick').hidden = section !== 'studio' || audience !== 'en' || mainId !== '3';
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
        if (section === 'menu' && display === 'print') printSheets(html);
        preview.render(html);
      },
      onState(snapshot) {
        state = snapshot;
        if (snapshot.error) return failure();
        if (rendered && !snapshot.busy) {
          rendered = false;
          report(message);
          busy(false);
          if (focusBlock && section === 'canvas') {
            all('#blocks li').find(row => row.dataset.block === focusBlock.uuid)?.querySelector(focusBlock.control).focus({ preventScroll: true });
            focusBlock = null;
          }
        }
      },
    });
  }

  const query = (name, args) => request('query', { name, args });
  async function readMatches(schema, minutes) {
    const defaults = Object.fromEntries(schema.filters.map(filter => [filter.id, filter.value]));
    return (await query(schema.name, { ...defaults, minutes })).ids;
  }

  // Only the guest preview can be filtered. The collection, other view
  // modes and Canvas always use the complete, ordered pair.
  for (const id of ['all-dishes', 'view-matches']) {
    el(id).onclick = () => {
      const filtered = id === 'view-matches';
      if (!ready || section !== 'menu' || display !== 'guest' || matchesOnly === filtered) return;
      matchesOnly = filtered;
      select('menu');
    };
  }

  // With the full menu selected, update membership without remounting its cards.
  for (const button of all('[data-limit]')) {
    button.onclick = () => {
      const minutes = Number(button.dataset.limit);
      if (!ready || section !== 'menu' || minutes === menuLimit) return;
      if (matchesOnly) {
        menuLimit = minutes;
        return select('menu');
      }
      const current = generation;
      busy(true);
      run(async () => {
        const matches = await readMatches(menuSchema, minutes);
        if (current !== generation) return;
        menuLimit = minutes;
        membership(menuDishes, matches, minutes);
        busy(false);
      });
    };
  }

  function runView(schema) {
    view = createViewQuery({
      ...schema, controls: el('view-filters'), query,
      onState({ args, ids, loading, error, program }) {
        const { minutes } = args;
        for (const button of all('[data-minutes]')) button.setAttribute('aria-pressed', Number(button.dataset.minutes) === minutes);
        el('work-label').textContent = 'Drupal Views · ' + Object.entries(args).map(([key, value]) => '$' + key + ' = ' + value).join(' · ');
        el('work-source').textContent = view.source;
        frame.hidden = true;
        renderer?.dispose();
        busy(loading);
        if (loading) return report('Running the recipe View…');
        if (error) return report(error, 'error');
        if (!ids.length) return report('No recipes match. Try more time or a different filter.', 'empty');
        busy(true);
        openRenderer(ids.length + (ids.length === 1 ? ' recipe' : ' recipes') + ' · Up to ' + minutes + ' minutes of preparation');
        void renderer.update(program);
      },
    });
    view.update(view.source);
  }

  async function load(current, message) {
    const context = section;
    const mode = context === 'menu' ? 'openui_' + display : 'card';
    const [next, schema, record] = await Promise.all([
      request('start', { audience }),
      ['views', 'menu'].includes(context) ? request('filters') : null,
      context === 'canvas' ? request('canvas_open', { id: page.id })
        : context === 'menu' && draft ? request('menu', { id: draft.id, mode }) : null,
    ]);
    if (current !== generation) return;
    session = next;
    preview = createPreviewFrame(frame);
    if (section === 'views') return runView(schema);
    if (context === 'canvas' || context === 'menu') {
      const arranging = context === 'canvas';
      if (arranging) page = record;
      else if (record) draft = record;
      const ids = arranging ? page.items.map(item => item.id) : draft?.ids || [mainId, '4'];
      const dishes = ids.map(id => next.recipes.find(recipe => recipe.entity_id === id));
      if (dishes.some(dish => !dish)) throw new Error('A recipe is no longer available.');
      const matches = arranging ? [] : await readMatches(schema, menuLimit);
      if (current !== generation) return;
      menuDishes = dishes;
      menuSchema = schema;
      const summary = displayMenu({ draft, page: arranging ? page : null, dishes, matches, minutes: menuLimit, mode: display, move, setMode });
      message = message || summary;
      const visible = matchesOnly ? ids.filter(id => matches.includes(id)) : ids;
      if (matchesOnly) {
        if (!visible.length) {
          el('live-source').hidden = el('expanded').hidden = true;
          report('No menu dishes match. Raise the time limit or choose All dishes.', 'empty');
          return busy(false);
        }
        frame.toggleAttribute('data-single', visible.length === 1);
        message = 'Drupal Views · ' + visible.length + ' of ' + ids.length + ' menu dishes in ' + menuLimit + ' minutes or less';
      }
      programLines = arranging ? canvasProgram(page.items) : menuProgram(visible, display === 'guest');
    }
    compact = createCompactLibrary(session.catalog, section === 'canvas' ? canvasAliases : {
      Columns: 'openui_content:columns',
      RecipeCard: { component: 'openui_content:entity', props: ['entity_id'], fixed: { entity_type: 'node', view_mode: mode } },
    });
    showSource();
    openRenderer(message || languageMessage());
    await renderer.update(source());
  }

  function languageMessage() {
    return audience === 'es' ? 'Spanish translation · Same OpenUI program'
      : 'Umami editor · Drupal allows this user to render both recipes through OpenUI';
  }

  function select(name, language = 'en', message) {
    const current = ++generation;
    const composition = state?.tree;
    clear();
    section = name;
    audience = language;
    programLines = lines;
    const dinner = section === 'dinner';
    const live = section === 'live';
    const menu = section === 'menu';
    const studio = section === 'studio';
    const canFilter = menu && display === 'guest' && !!draft;
    if (!canFilter) matchesOnly = false;
    el('menu-scope').hidden = !canFilter;
    el('all-dishes').setAttribute('aria-pressed', String(!matchesOnly));
    el('view-matches').setAttribute('aria-pressed', String(matchesOnly));
    frame.removeAttribute('data-single');
    const views = section === 'views';
    for (const link of all('#sections a')) {
      if (link.hash === '#menu') link.hidden = !draft && !menu;
      if (link.hash === '#canvas') link.hidden = !page;
      if (link.hash === '#' + section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    el('dinner-page').hidden = !dinner;
    el('work').hidden = dinner || live;
    el('planner').hidden = !live;
    const preferred = plannedPair;
    plannedPair = undefined;
    if (live) return void planner.start(preferred);
    planner.stop();
    if (dinner) {
      if (changed) replay();
      changed = false;
      return;
    }
    busy(true);
    report('Asking Drupal…');
    el('edit-guide').hidden = el('toolbar').hidden = !studio;
    el('view-guide').hidden = !views;
    el('menu-guide').hidden = el('displays').hidden = !menu;
    el('canvas-guide').hidden = section !== 'canvas';
    el('live-source').hidden = language === 'limited';
    el('expanded').hidden = views || language === 'limited';
    el('print').hidden = !menu || display !== 'print';
    el('menu-save').hidden = !!draft;
    el('to-canvas').hidden = !draft;
    el('to-canvas').textContent = page ? 'Open Canvas page' : 'Create Canvas page';
    el('saved-link').hidden = !draft;
    el('open-menu').textContent = draft ? 'Open ' + draft.title : 'Preview menu';
    el('revise').hidden = el('draft').hidden = el('menu-access').hidden = language !== 'en';
    for (const button of all('[data-audience]')) button.setAttribute('aria-pressed', button.dataset.audience === language);
    for (const button of all('[data-mode]')) button.setAttribute('aria-pressed', button.dataset.mode === display);
    el('quick').hidden = !studio || language !== 'en' || mainId !== '3';
    el('work-source').textContent = el('work-label').textContent = el('canonical').textContent = '';
    if (language === 'limited') {
      run(async () => {
        const { session_id } = await request('start', { audience: language });
        const result = await request('preview', { session_id, composition, audience: language });
        if (current !== generation) return;
        if (result.denied !== true || result.html) throw new Error('Expected an access denial.');
        report('Access denied. The restricted reader lacks the Drupal permission “Render configured content through OpenUI”.', 'denied');
        busy(false);
      });
      return;
    }
    run(() => load(current, message));
  }

  function useSelection() {
    const id = pickedMain();
    if (recipes.some(recipe => recipe.entity_id === id) && id !== '4') {
      mainId = id;
      lines[3] = 'main = RecipeCard("' + id + '")';
    }
  }
  for (const button of all('[data-mode]')) {
    button.onclick = () => {
      if (!ready || display === button.dataset.mode) return;
      display = button.dataset.mode;
      select('menu');
    };
  }
  el('print').onclick = () => window.print();

  el('show-editor').onclick = () => el('native-editor').showModal();
  el('to-canvas').onclick = () => {
    if (!ready || !draft) return;
    if (page) return void (location.hash = 'canvas');
    const current = generation;
    busy(true);
    report('Creating an unpublished Canvas page…');
    run(async () => {
      const created = await request('canvas_create', { collection: draft.id });
      if (current !== generation) return;
      page = created;
      location.hash = 'canvas';
    });
  };
  function move(order, uuid) {
    saveBlock('canvas_reorder', { order }, uuid, 'button');
  }
  function setMode(uuid, mode) {
    saveBlock('canvas_mode', { uuid, mode }, uuid, 'select');
  }
  function saveBlock(method, args, uuid, control) {
    if (!ready || section !== 'canvas') return;
    const current = generation;
    busy(true);
    report('Saving the Canvas page…');
    run(async () => {
      const saved = await request(method, { id: page.id, ...args, revision: page.revision });
      if (current !== generation) return;
      page = saved;
      focusBlock = { uuid, control };
      select('canvas', 'en', 'Canvas revision ' + page.revision + ' saved · Same two recipe references');
    });
  }

  for (const button of all('[data-audience]')) {
    button.onclick = () => {
      if (ready && button.dataset.audience !== audience) select('studio', button.dataset.audience);
    };
  }
  for (const button of all('[data-minutes]')) {
    button.onclick = () => { if (ready) view.setFilter('minutes', Number(button.dataset.minutes)); };
  }

  el('quick').onclick = () => {
    if (!ready || !state.actions.length) return;
    const current = generation, instance = renderer;
    busy(true);
    run(async () => {
      await instance.triggerAction(0, state.actions);
      await instance.patch([edit]);
      if (current !== generation) return;
      mainId = '20';
      lines[3] = edit;
      showSource();
      report('One line changed · ' + bytes(edit) + ' B edit instead of ' + bytes(compact.expand(edit)) + ' B');
      busy(false);
    });
  };

  const editor = el('editor');
  const title = el('recipe-title');
  const difficulty = el('difficulty');
  const dish = el('dish');
  const prep = el('prep');
  dish.onchange = () => {
    const recipe = session.recipes.find(item => item.entity_id === dish.value);
    title.value = recipe.title;
    difficulty.value = recipe.difficulty;
    prep.value = recipe.preparation_minutes;
  };
  el('menu-edit').onclick = el('revise').onclick = () => {
    if (!ready) return;
    const menu = section === 'menu';
    const ids = menu && draft ? draft.ids : [mainId, '4'];
    dish.replaceChildren(...ids.map(id => new Option(session.recipes.find(item => item.entity_id === id).title, id)));
    dish.value = menu ? ids[0] : '4';
    dish.onchange();
    editor.showModal();
    (menu ? prep : title).select();
  };
  el('edit-form').onsubmit = event => {
    event.preventDefault();
    if (!ready) return;
    if (!title.value.trim()) return title.focus();
    const current = generation;
    const fields = { id: dish.value, title: title.value.trim(), minutes: prep.valueAsNumber, difficulty: difficulty.value };
    busy(true);
    editor.close();
    report('Saving a Drupal revision…');
    run(async () => {
      const saved = await request('revise', fields);
      Object.assign(recipes.find(item => item.entity_id === fields.id), saved.recipe);
      changed = true;
      if (current === generation) select(section, 'en', 'Revision ' + saved.revision + ' saved · OpenUI unchanged');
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
  el('menu-save').onclick = el('draft').onclick = () => {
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
          draft = saved;
          page = null;
          collection.close();
          if (section === 'menu') select('menu');
          else location.hash = 'menu';
        }
      } catch (error) {
        collection.close();
        throw error;
      } finally {
        if (current === generation) busy(false);
      }
    });
  };

  function route() {
    const name = location.hash.slice(1);
    if (section === 'dinner' && (name === 'studio' || name === 'menu')) useSelection();
    if (name === 'canvas' && !page) return select('studio');
    select(['studio', 'views', 'menu', 'canvas', 'live'].includes(name) ? name : 'dinner');
  }
  window.addEventListener('hashchange', () => {
    window.scrollTo(0, 0);
    route();
  });
  route();
}
