import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { mountUmami } from '../modules/openui_umami/ui/app.js';
import { present, paintSource } from '../modules/openui_umami/ui/presentation.js';
import { recipeProgram } from '../examples/mcp-umami-host/program.js';

// A public source-only sample from UmamiExamples, kept independent of any
// local installation. Recipe facts still come from the renderer, not this UI.
const example = JSON.parse(await readFile(new URL('./fixtures/umami-example.json', import.meta.url), 'utf8'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const until = async (check, label) => {
  for (let i = 0; i < 800; i++) { if (check()) return; await tick(); }
  assert.fail('Timed out: ' + label);
};
const nodes = (tree) => tree.flatMap((node) => [node, ...Object.values(node.slots || {}).flatMap(nodes)]);
const recipeIds = (tree) => [...new Set(nodes(tree).filter((node) => node.component === 'openui_content:entity').map((node) => node.props.entity_id))];
const fields = (tree) => nodes(tree).filter((node) => node.component === 'openui_content:field').map((node) => [node.props.entity_id, node.props.field_name]);
const liveSource = (mode = 'discovery') => {
  const cards = ['11', '12'].map((id) => `DrupalComponent("openui_content:entity", {"entity_type":"node","entity_id":"${id}","view_mode":"card"}, {})`);
  return mode === 'comparison'
    ? `root = Page([DrupalComponent("openui_content:columns", {}, {"first":[${cards[0]}],"second":[${cards[1]}]})])`
    : `root = Page([${cards.join(',')}])`;
};
const boot = (generation = { configured: false }) => ({ generation, example, tree: [] });

function harness(t, { initialBoot = boot(), generate, reviewUrl, markup = '<div id="app"></div>' } = {}) {
  const dom = new JSDOM(markup, { url: 'https://drupal.invalid/recipes' });
  const previous = globalThis.window;
  globalThis.window = dom.window;
  const d = dom.window.document, root = d.getElementById('app'), requests = [], generations = [];
  let starts = 0;
  const app = mountUmami({ root, config: { boot: initialBoot },
    generate: async function* (args) {
      generations.push({ prompt: args.prompt, context: args.context });
      if (!generate) throw new Error('The example must not invoke generation.');
      yield* generate(args);
    },
    transport: {
      start: async () => ({ session_id: `session-${++starts}`, theme: 'umami', catalog: {}, collection_url: reviewUrl }),
      preview: async ({ composition }) => {
        requests.push(composition);
        const cards = recipeIds(composition).map((id) => `<article class="umami-card" data-component-id="umami:card">${id}</article>`).join('');
        const details = fields(composition).map(([id, field]) => `<p data-field="${field}">${id}</p>`).join('');
        return { html: `<html><body>${cards}${details}</body></html>`, assets: {}, tree: composition, navigation: {} };
      },
    },
  });
  t.after(() => { app.dispose(); dom.window.close(); globalThis.window = previous; });
  const q = (selector) => root.querySelector(selector);
  const busy = () => q('.openui-ask-preview').getAttribute('aria-busy') === 'true';
  return { app, d, root, q, requests, generations, get starts() { return starts; },
    html: () => q('iframe').srcdoc,
    busy,
    settled: async () => until(() => q('iframe').srcdoc && !busy(), 'completed native preview'),
  };
}

test('a stream exposes timing actions only after completion, with no second model request', async t => {
  const h = harness(t, { initialBoot: null });
  const recipe = entity_id => ({ entity_id, servings: 4, preparation_minutes: 5, cooking_minutes: 20 });
  const program = recipeProgram(recipe('3'), recipe('7'), true, true);
  const button = h.q('.oui-action');
  await h.app.input(program.split('\n').slice(0, 6).join('\n'), { streaming: true, inspect: true });
  await until(() => h.html().includes('umami-card'), 'first native card');
  assert.equal(button.hidden, true);
  await h.app.input(program);
  await h.settled();
  assert.equal(button.hidden, false);
  assert.equal(button.textContent, 'Show cards only');
  assert.match(h.q('.oui-progress').textContent, /First card at \d+ of \d+ bytes.*\$compact = false/);
  assert.equal(fields(h.requests.at(-1)).length, 6);
  button.click();
  await until(() => button.textContent === 'Compare timings' && !h.busy(), 'compact layout');
  assert.equal(fields(h.requests.at(-1)).length, 0);
  assert.match(h.q('.oui-progress').textContent, /\$compact = true/);
  button.click();
  await until(() => button.textContent === 'Show cards only' && !h.busy(), 'timings restored');
  assert.equal(fields(h.requests.at(-1)).length, 6);
  assert.equal(h.starts, 1);
  assert.equal(h.generations.length, 0);
  assert.equal(h.q('pre').textContent, program);
});

test('prewritten boot renders existing recipes without a provider call and labels their source honestly', async (t) => {
  const h = harness(t);
  await h.settled();
  assert.equal(h.generations.length, 0);
  assert.equal(h.starts, 1);
  assert.deepEqual(recipeIds(h.requests.at(-1)), ['3', '7']);
  assert.match(h.q('.openui-ask-provider').textContent, /Example stream · no AI call/);
  assert.equal(h.q('.oui-form').hidden, true);
  assert.equal(h.q('.oui-switch').hidden, true, 'An unconfigured provider must not offer live generation.');
  assert.equal(h.q('.oui-replay').hidden, false);
  assert.equal(h.q('[data-openui-umami-compare]').disabled, false);
  assert.equal(h.q('.oui-inspector').hidden, true);
  assert.equal(h.q('iframe').getAttribute('sandbox'), 'allow-scripts');
  h.q('.oui-code').click();
  assert.equal(h.q('.oui-code').getAttribute('aria-expanded'), 'true');
  assert.equal(h.q('pre').textContent, example.discovery.source);
  assert.match(h.q('.oui-proof').textContent, /1 native render.*\numami:card/);
});

test('a later MCP boot can supply the example without automatic generation or an empty preview', async (t) => {
  const h = harness(t, { initialBoot: null });
  await tick();
  assert.equal(h.starts, 0);
  assert.equal(h.requests.length, 0);
  assert.equal(h.q('iframe').hidden, true);
  h.app.boot(boot());
  await h.settled();
  assert.deepEqual(recipeIds(h.requests.at(-1)), ['3', '7']);
  assert.equal(h.generations.length, 0);
  assert.match(h.q('.openui-ask-provider').textContent, /Example stream · no AI call/);
});

test('comparison and the timings patch reuse recipe IDs and can restore the full details and cards', async (t) => {
  const h = harness(t);
  await h.settled();
  h.q('[data-openui-umami-compare]').click();
  await h.settled();
  const comparison = h.requests.at(-1);
  assert.deepEqual(recipeIds(comparison), ['3', '7']);
  assert.equal(fields(comparison).length, 10);
  assert.equal(h.q('[data-openui-umami-compare]').textContent, 'Back to recipes');
  assert.equal(h.q('.oui-times').hidden, false);
  h.q('.oui-times').click();
  await h.settled();
  assert.deepEqual(fields(h.requests.at(-1)), [
    ['3', 'field_preparation_time'], ['3', 'field_cooking_time'],
    ['7', 'field_preparation_time'], ['7', 'field_cooking_time'],
  ]);
  assert.deepEqual(recipeIds(h.requests.at(-1)), ['3', '7']);
  assert.equal(h.requests.at(-1)[0].slots.first[0].props.field_name, 'field_preparation_time');
  assert.equal(h.q('.oui-times').textContent, 'Show all details');
  assert.match(h.q('.oui-patch').textContent, /Only the layout statement changed/);
  assert.equal(h.q('pre mark').textContent, example.comparison.patch);
  h.q('.oui-times').click();
  await h.settled();
  assert.deepEqual(h.requests.at(-1), comparison);
  h.q('[data-openui-umami-compare]').click();
  await h.settled();
  assert.deepEqual(fields(h.requests.at(-1)), []);
  assert.equal(h.starts, 1, 'Layout changes reuse the authorized example session.');
  assert.deepEqual(recipeIds(h.requests.at(-1)), ['3', '7']);
  assert.equal(h.q('.oui-times').hidden, true);
  assert.equal(h.generations.length, 0);
});

test('replay shows partial native recipes, and Stop retains that preview without finishing the recorded source', async (t) => {
  const h = harness(t);
  await h.settled();
  h.q('.oui-replay').click();
  assert.equal(h.q('.oui-inspector').hidden, false);
  assert.match(h.q('.oui-state').textContent, /Replaying OpenUI/);
  assert.equal(h.q('[data-openui-umami-compare]').disabled, true);
  await until(() => h.requests.length > 1 && recipeIds(h.requests.at(-1)).length === 1, 'partial recipe during replay');
  await tick();
  const last = h.html(), source = h.q('pre').textContent, requests = h.requests.length;
  assert.equal(h.busy(), true);
  assert.notEqual(source, example.discovery.source);
  h.q('[data-openui-umami-stop]').click();
  await tick(); await tick();
  assert.equal(h.busy(), false);
  assert.equal(h.html(), last);
  assert.equal(h.q('pre').textContent, source);
  assert.equal(h.requests.length, requests);
  assert.match(h.q('.openui-ask-notice').textContent, /Stopped.*last successful/);
  assert.equal(h.generations.length, 0);
});

test('switching to a configured provider is explicit and still waits for the user to submit', async (t) => {
  const h = harness(t, {
    initialBoot: boot({ configured: true, label: 'Configured provider', model: 'chosen-model', test_fixture: false }),
    generate: async function* ({ context }) { yield { type: 'done', source: liveSource(context.mode) }; },
  });
  await h.settled();
  assert.equal(h.generations.length, 0);
  assert.equal(h.q('.oui-switch').textContent, 'Ask your own');
  h.q('.oui-switch').click();
  assert.equal(h.q('.oui-form').hidden, false);
  assert.equal(h.q('.oui-replay').hidden, true);
  assert.equal(h.generations.length, 0);
  assert.match(h.q('.openui-ask-provider').textContent, /Configured provider · chosen-model/);
  h.q('textarea').value = 'Find two different quick dinners.';
  h.q('[data-openui-umami-submit]').click();
  await h.settled();
  assert.deepEqual(h.generations, [{ prompt: 'Find two different quick dinners.', context: { mode: 'discovery' } }]);
  assert.deepEqual(recipeIds(h.requests.at(-1)), ['11', '12']);
  h.q('[data-openui-umami-compare]').click();
  await h.settled();
  assert.deepEqual(h.generations.at(-1).context, { mode: 'comparison', entity_ids: ['11', '12'] });
  assert.equal(h.q('.oui-times').hidden, true, 'Recorded layout patches must not be offered for generated source.');
  h.q('.oui-switch').click();
  await h.settled();
  assert.deepEqual(recipeIds(h.requests.at(-1)), ['3', '7']);
  assert.equal(h.generations.length, 2, 'Returning to the example does not call the provider.');
  assert.match(h.q('.openui-ask-provider').textContent, /Example stream · no AI call/);
});

test('Back to recipes restores streamed discovery without another provider call when done deduplicates the native tree', async (t) => {
  let h;
  const source = liveSource();
  h = harness(t, {
    initialBoot: { generation: { configured: true, label: 'Configured provider', test_fixture: false }, tree: [] },
    generate: async function* ({ context }) {
      if (context.mode === 'comparison') { yield { type: 'done', source: liveSource('comparison') }; return; }
      yield { type: 'source', source: source.slice(0, source.indexOf(',DrupalComponent') + 1) };
      await until(() => h.html().includes('>11</article>') && !h.html().includes('>12</article>'), 'first streamed recipe');
      yield { type: 'source', source };
      await until(() => h.html().includes('>12</article>'), 'complete native tree before done');
      yield { type: 'done', source };
    },
  });
  h.q('[data-openui-umami-submit]').click();
  await h.settled();
  const discovery = h.requests.at(-1), renderCount = h.requests.length;
  assert.equal(renderCount, 2, 'Done must reuse the identical completed tree already rendered while streaming.');
  h.q('[data-openui-umami-compare]').click();
  await h.settled();
  assert.equal(h.generations.length, 2);
  assert.equal(h.requests.at(-1)[0].component, 'openui_content:columns');
  h.q('[data-openui-umami-compare]').click();
  await h.settled();
  assert.equal(h.generations.length, 2, 'Back is a local restoration of validated source, not a third provider request.');
  assert.deepEqual(h.requests.at(-1), discovery);
  assert.equal(h.q('[data-openui-umami-compare]').textContent, 'Compare recipes');
});

test('the source inspector treats markup-like text as text and preserves Drupal form controls', () => {
  const dom = new JSDOM(`<div id="app"><form data-openui-umami-form>
    <textarea name="question" data-openui-umami-prompt></textarea>
    <input type="submit" name="op" value="Find recipes" data-openui-umami-submit>
    <button type="button" data-openui-umami-compare>Compare</button>
    <button type="button" data-openui-umami-stop hidden>Stop</button>
    </form><div data-openui-umami-output></div></div>`);
  try {
    const root = dom.window.document.getElementById('app'), textarea = root.querySelector('textarea'), submit = root.querySelector('input');
    const view = present(root);
    assert.equal(view.promptInput, textarea);
    assert.equal(view.submit, submit);
    assert.equal(textarea.name, 'question');
    assert.equal(submit.name, 'op');
    view.toggleSource(true);
    const source = 'root = Page([]) // Café <img src="x" onerror="alert(1)">';
    paintSource(view, source, false);
    assert.equal(view.source.textContent, source);
    assert.equal(view.source.querySelector('img'), null);
    assert.equal(view.q('.oui-bytes').textContent, `${new TextEncoder().encode(source).length} bytes`);
    assert.equal(view.inspect.getAttribute('aria-expanded'), 'true');
    view.restore();
    assert.equal(submit.form, root.querySelector('form'));
    const second = present(root);
    assert.equal(second.promptInput, textarea);
    assert.equal(root.querySelectorAll('.oui-story').length, 1);
  } finally { dom.window.close(); }
});

test('the site offers review only for a completed preview with a local session URL', async (t) => {
  const h = harness(t, { reviewUrl: '/openui/collection/example' });
  assert(h.q('.oui-draft').hidden);
  await h.settled();
  assert.equal(h.q('.oui-draft').hidden, false);
  assert.equal(h.q('.oui-draft').href, 'https://drupal.invalid/openui/collection/example');
  h.app.cancel();
  assert(h.q('.oui-draft').hidden);
});

test('the site cannot send draft review to another origin', async (t) => {
  const h = harness(t, { reviewUrl: 'https://other.invalid/review' });
  await h.settled();
  assert(h.q('.oui-draft').hidden);
  assert.equal(h.q('.oui-draft').getAttribute('href'), null);
});
