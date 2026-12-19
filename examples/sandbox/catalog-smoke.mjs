// Run against a served sandbox build: node catalog-smoke.mjs http://127.0.0.1:8951/
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const target = new URL(process.argv[2]);
assert(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)
  && target.protocol === 'http:' && !target.username && !target.password && !target.search,
  'Use an anonymous local HTTP server.');
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const context = page.context();
  let ready = false, blocked = 0;
  await context.routeWebSocket('**/*', socket => { blocked++; return socket.close(); });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (['blob:', 'data:'].includes(url.protocol)) return route.continue();
    if (!ready && url.origin === target.origin && request.method() === 'GET') return route.continue();
    blocked++;
    return route.abort();
  });

  // Attach only in this test. Reuse the shipped worker, PHP and SQLite database.
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message.call?.method === 'start') {
        window.catalogWorker = this;
        Worker.prototype.postMessage = post;
      }
      return post.call(this, message, ...args);
    };
  });
  await page.goto(new URL('#dinner', target).href);
  await page.locator('#ask').waitFor({ timeout: 90000 });
  ready = true;
  await context.setOffline(true);

  // Keep the worker's session IDs, asset payloads and private state in the browser.
  const report = await page.evaluate(async () => {
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    const worker = window.catalogWorker;
    let sequence = 0;
    function request(method, args = {}) {
      return new Promise((resolve, reject) => {
        const id = 'catalog-' + ++sequence;
        const timer = setTimeout(() => finish({ error: true }), 30000);
        function finish(data) {
          clearTimeout(timer);
          worker.removeEventListener('message', receive);
          if (data.error) reject(new Error('Worker failed during ' + method));
          else resolve(data.result);
        }
        function receive({ data }) { if (data.id === id) finish(data); }
        worker.addEventListener('message', receive);
        worker.postMessage({ id, call: { method, ...args } });
      });
    }
    const module = performance.getEntriesByType('resource').find(item => new URL(item.name).pathname.endsWith('/renderer.js'));
    const { createDrupalRenderer } = await import(module.name);

    const modes = ['card', 'openui_guest', 'openui_kitchen', 'openui_shopping', 'openui_print'];
    const bindings = {
      field_summary: 'summary', field_preparation_time: 'preparation_minutes',
      field_cooking_time: 'cooking_minutes', field_number_of_servings: 'servings',
      field_difficulty: 'difficulty', field_ingredients: 'ingredients',
    };
    const fields = Object.keys(bindings);
    const normalize = value => String(value).trim().replace(/\s+/g, ' ').toLowerCase();
    const direct = ['openui_content:columns', 'openui_content:entity', 'openui_content:field'];
    const nested = new Set(), titles = new Map();
    let entityRenders = 0, fieldRenders = 0, photos = 0, translatedTitles = 0;
    function column({ entity_id }) {
      const component = (view_mode, field_name) => {
        const props = { entity_type: 'node', entity_id, view_mode, field_name };
        const id = field_name ? 'openui_content:field' : 'openui_content:entity';
        return `DrupalComponent("${id}", ${JSON.stringify(props)}, {})`;
      };
      return [...modes.map(mode => component(mode)), ...fields.map(field => component('full', field))].join(', ');
    }

    for (const audience of ['en', 'es']) {
      const session = await request('start', { audience });
      const { recipes, catalog } = session;
      check(Object.keys(catalog).length === direct.length && direct.every(id => catalog[id]?.supported),
        'The approved component catalog changed. Add coverage for every enabled component.');
      check(['first', 'second'].every(slot => catalog['openui_content:columns'].slots[slot]),
        'The two-column layout lost a named slot.');
      for (const type of ['entity', 'field']) {
        const { properties } = catalog['openui_content:' + type].props;
        const names = ['entity_type', 'entity_id', 'view_mode'];
        if (type === 'field') names.push('field_name');
        check(names.every(key => properties[key]?.type === 'string'), 'Unexpected ' + type + ' schema.');
      }
      check(recipes.length === 11 && new Set(recipes.map(r => r.entity_id)).size === 11,
        'Expected 11 distinct published recipes.');
      let pending;
      const renderer = createDrupalRenderer({
        transport: {
          start: async () => session,
          preview: args => request('preview', { ...args, audience }),
          asset: args => request('asset', { ...args, audience }),
        },
        onState({ error }) { if (error) pending.reject(new Error('Render failed for ' + pending.label)); },
        onPreview(html) { pending.resolve(new DOMParser().parseFromString(html, 'text/html')); },
      });
      try {
        for (let i = 0; i < recipes.length; i += 2) {
          const pair = recipes.slice(i, i + 2);
          const slots = pair.map((r, n) => `"${n ? 'second' : 'first'}": [${column(r)}]`).join(', ');
          const program = `root = Page([DrupalComponent("openui_content:columns", {}, {${slots}})])`;
          // update() queues Drupal rendering. Wait for onPreview, including asset materialization.
          pending = Promise.withResolvers();
          pending.label = audience + ' recipes ' + pair.map(r => r.entity_id).join(', ');
          await renderer.update(program);
          const doc = await pending.promise;
          for (const el of doc.querySelectorAll('[data-component-id]')) nested.add(el.dataset.componentId);
          for (const [n, recipe] of pair.entries()) {
            const region = doc.querySelector('.layout--twocol > .layout__region--' + (n ? 'second' : 'first'));
            check(region, 'Missing column for ' + pending.label);
            if (audience === 'en') titles.set(recipe.entity_id, recipe.title);
            else {
              check(titles.has(recipe.entity_id), 'Recipe IDs changed across languages.');
              if (titles.get(recipe.entity_id) !== recipe.title) translatedTitles++;
            }
            for (const mode of modes) {
              const node = region.querySelector(':scope > .node--type-recipe.node--view-mode-' + mode.replaceAll('_', '-'));
              check(node?.querySelector('.field--name-title')?.textContent.trim() === recipe.title,
                'Wrong title or mode for ' + pending.label + ' / ' + mode);
              if (['card', 'openui_guest'].includes(mode)) {
                const src = node.querySelector('img')?.src;
                check(src && /^(blob:|data:image\/)/.test(src), 'Missing local image for ' + pending.label);
                const image = new Image();
                image.src = src;
                await image.decode();
                photos++;
              }
              entityRenders++;
            }
            for (const field of fields) {
              // Check the standalone formatted field, not a similar field inside an entity.
              const el = region.querySelector(':scope > .field--name-' + field.replaceAll('_', '-'));
              const values = [recipe[bindings[field]]].flat();
              check(el && values.length && values.every(value => normalize(el.textContent).includes(normalize(value))),
                'Wrong ' + field + ' for ' + pending.label);
              fieldRenders++;
            }
          }
        }
      } finally {
        renderer.dispose();
      }
    }

    // The sample editor must never serve as a route to private content,
    // a broader component catalog or another preview session.
    const demo = await request('start');
    const elements = await request('elements_start');
    const live = await request('live_start');
    const available = boot => Object.values(boot.catalog).filter(component => component.supported).length;
    check(available(live) === 57 && available(elements) === 8, 'Unexpected OpenUI libraries.');
    const text = { component: 'openui_elements:text-content', props: { text: 'Example' }, slots: {} };
    const recipe = { component: 'openui_content:entity',
      props: { entity_type: 'node', entity_id: '3', view_mode: 'card' }, slots: {} };
    async function denied(method, args) {
      try { await request(method, args); }
      catch (error) {
        check(error.message === 'Worker failed during ' + method, 'Unanticipated worker error.');
        return;
      }
      throw new Error('A cross-library or restricted request unexpectedly succeeded.');
    }
    await denied('elements_start', { audience: 'limited' });
    await denied('live_start', { audience: 'limited' });
    await denied('live_preview', { session_id: live.session_id, composition: [recipe] });
    await denied('live_preview', { session_id: elements.session_id, composition: [text] });
    await denied('elements_preview', { session_id: live.session_id, composition: [text] });
    await denied('elements_preview', { session_id: elements.session_id, composition: [
      { component: 'openui_elements:input', props: { name: 'title' }, slots: {} },
    ] });
    await denied('elements_preview', { session_id: elements.session_id, composition: [recipe] });
    await denied('elements_preview', { session_id: demo.session_id, composition: [text] });
    await denied('preview', { session_id: demo.session_id, composition: [text] });
    await denied('preview', { session_id: elements.session_id, composition: [recipe] });
    const { name, filters, viewMode, layout, limit } = await request('filters');
    check(viewMode === 'card' && layout === 'columns' && limit === 6, 'Unexpected recipe View display.');
    const defaults = Object.fromEntries(filters.map(({ id, value }) => [id, value]));
    const starter = filters.find(f => f.id === 'category').options.find(o => o.label === 'Starters');
    const query = async args => (await request('query', { name, args: { ...defaults, ...args } })).ids.join(',');
    check(name === 'quick_recipes' && await query({ minutes: 120 }) === '20,3,4,7,6,1'
      && await query({ minutes: 5 }) === '20,3'
      && await query({ difficulty: 'easy' }) === '20,3,4'
      && await query({ category: starter.value }) === '4', 'Unexpected Drupal View results.');
    return { direct, nested: [...nested].sort(), recipes: titles.size, translatedTitles,
      modes, fields, entityRenders, fieldRenders, photos, view: name, filters: Object.keys(defaults) };
  });
  assert.equal(blocked, 0, 'Unexpected network request.');
  assert.deepEqual(report.nested, ['umami:badge', 'umami:card', 'umami:read-more', 'umami:title']);
  assert.deepEqual(report.filters, ['minutes', 'difficulty', 'category']);
  assert(report.translatedTitles > 0, 'No Spanish titles observed.');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
