import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { mountUmami } from '../modules/openui_umami/ui/app.js';
import { readGeneration, createHttpGenerator } from '../modules/openui_umami/ui/http.js';

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
async function until(check, label) { for (let i = 0; i < 400; i++) { if (check()) return; await tick(); } throw new Error('Timed out: ' + label); }
const entity = (id) => `DrupalComponent("openui_content:entity", {"entity_type":"node","entity_id":"${id}","view_mode":"card"}, {})`;
const source = (mode = 'discovery', id = '1') => mode === 'comparison'
  ? `root = Page([DrupalComponent("openui_content:columns", {}, {"first":[${entity(id)}],"second":[${entity('2')}]})])`
  : `root = Page([${entity(id)}, ${entity('2')}])`;
const nodes = (tree) => tree.flatMap((node) => [node, ...Object.values(node.slots || {}).flatMap(nodes)]);
function harness(t, generate, config = { generation: { configured: true, label: 'Fixture', test_fixture: true } }, overrides = {}, navigate) {
  const dom = new JSDOM('<div id="app"></div>', { url: 'https://drupal.invalid/openui/umami' });
  const previousWindow = globalThis.window;
  globalThis.window = dom.window;
  const requests = [];
  const app = mountUmami({ root: dom.window.document.getElementById('app'), generate, config, navigate,
    transport: {
      start: async () => ({ session_id: 'test', theme: 'stark', catalog: {} }),
      preview: async ({ composition }) => {
        requests.push(composition);
        const entities = nodes(composition).filter((node) => node.component === 'openui_content:entity');
        if (entities[0].props.entity_id === 'unknown') throw new Error('Unknown Drupal entity.');
        return { html: `<html><body data-layout="${composition[0].component}">${entities.map((node) => node.props.entity_id).join(' / ')}</body></html>`, assets: {}, navigation: { one: 'https://drupal.invalid/node/1' } };
      },
      ...overrides,
    },
  });
  t.after(() => { app.dispose(); dom.window.close(); globalThis.window = previousWindow; });
  const d = dom.window.document;
  return { app, d, requests, html: () => d.querySelector('iframe').srcdoc, working: () => d.querySelector('[data-openui-umami-stop]').hidden === false };
}

test('Drupal requests produce different native compositions through the same renderer', async (t) => {
  const generations = [];
  const h = harness(t, async function* ({ prompt, context }) {
    generations.push({ prompt, context });
    yield { type: 'source', source: source(context.mode) };
    await tick();
    yield { type: 'done', source: source(context.mode) };
  });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.html().includes('openui_content:entity') && !h.working(), 'discovery');
  assert.equal(h.d.querySelector('iframe').getAttribute('sandbox'), 'allow-scripts');
  h.d.querySelector('[data-openui-umami-compare]').click();
  await until(() => h.html().includes('openui_content:columns') && !h.working(), 'comparison');
  assert.equal(generations.length, 2);
  assert.equal(generations[1].context.mode, 'comparison');
  assert.deepEqual(generations[1].context.entity_ids, ['1', '2']);
  assert.match(generations[1].prompt, /Compare these recipes/);
  assert.match(h.d.querySelector('pre').textContent, /openui_content:columns/);
  assert.equal(h.d.querySelector('.openui-ask-error').hidden, true);
});

test('button activation generates without native form submission in a restricted app sandbox', async (t) => {
  let submissions = 0, requests = 0;
  const h = harness(t, async function* () { requests++; yield { type: 'done', source: source() }; });
  h.d.querySelector('form').addEventListener('submit', () => { submissions++; });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.html() && !h.working(), 'sandbox-compatible button activation');
  assert.equal(submissions, 0, 'Generation must not depend on the browser permitting form submission.');
  assert.equal(requests, 1);
});

test('a final update stays active until renderer bootstrap settles', async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness(t, async function* () { yield { type: 'done', source: source() }; }, undefined, {
    start: async () => { await gate; return { session_id: 'test', theme: 'stark', catalog: {} }; },
  });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await tick(); await tick();
  assert.equal(h.working(), true);
  assert.equal(h.d.querySelector('[data-openui-umami-submit]').disabled, true);
  release();
  await until(() => h.html().includes('1') && !h.working(), 'final bootstrap and rendering');
});

test('starting again after cancellation ignores the previous generation’s late result', async (t) => {
  let release, count = 0;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness(t, async function* () {
    if (++count === 1) {
      yield { type: 'source', source: source() };
      await gate;
      yield { type: 'done', source: source('discovery', 'late-old-result') };
    } else yield { type: 'done', source: source('comparison') };
  });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.html().includes('openui_content:entity'), 'initial partial preview');
  h.d.querySelector('[data-openui-umami-stop]').click();
  h.d.querySelector('[data-openui-umami-compare]').click();
  await until(() => h.html().includes('openui_content:columns') && !h.working(), 'new completed answer');
  const previous = h.html(); release(); await tick(); await tick();
  assert.equal(h.html(), previous);
  assert.doesNotMatch(h.d.querySelector('pre').textContent, /late-old-result/);
});

test('failed candidates never become comparison context, and editing a follow-up removes its ID binding', async (t) => {
  const generations = [];
  let fail = false;
  const h = harness(t, async function* ({ prompt, context }) {
    generations.push({ prompt, context });
    yield { type: 'done', source: source(context.mode, fail ? 'unknown' : '1') };
  });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.html().includes('1') && !h.working(), 'valid plan');
  fail = true;
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => !h.d.querySelector('.openui-ask-error').hidden && !h.working(), 'invalid final candidate');
  fail = false;
  h.d.querySelector('[data-openui-umami-compare]').click();
  await until(() => h.html().includes('openui_content:columns') && !h.working(), 'comparison of last valid plan');
  assert.deepEqual(generations.at(-1).context.entity_ids, ['1', '2']);
  const textarea = h.d.querySelector('textarea');
  textarea.value = 'Compare a different pair from the whole site.';
  textarea.dispatchEvent(new window.Event('input', { bubbles: true }));
  h.d.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await until(() => generations.length === 4 && !h.working(), 'edited request');
  assert.equal(generations.at(-1).context.entity_ids, undefined);
});

test('provider errors remain visible after an outstanding preview finishes', async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness(t, async function* () {
    yield { type: 'source', source: source() };
    await tick();
    yield { type: 'error', message: 'The model stream failed.' };
  }, undefined, { preview: async () => { await gate; return { html: '<p>Late preview</p>', assets: {} }; } });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.d.querySelector('.openui-ask-error').textContent.includes('model stream failed'), 'provider error');
  release(); await tick(); await tick();
  assert.equal(h.d.querySelector('.openui-ask-error').hidden, false);
  assert.match(h.d.querySelector('.openui-ask-error').textContent, /model stream failed/);
  assert.equal(h.html(), '');
});

test('generation is unavailable without a provider and fixture runs are explicitly labelled', (t) => {
  const h = harness(t, async function* () {}, { generation: { configured: false } });
  assert.equal(h.d.querySelector('[data-openui-umami-submit]').disabled, true);
  assert.match(h.d.querySelector('.openui-ask-provider').textContent, /Configure a default Chat provider/);
  h.app.boot({ generation: { configured: true, test_fixture: true, label: 'Test fixture' }, tree: [] });
  assert.equal(h.d.querySelector('[data-openui-umami-submit]').disabled, false);
  assert.match(h.d.querySelector('.openui-ask-provider').textContent, /Test provider · no model call/);
  assert.equal(h.d.querySelector('iframe').hidden, true, 'An empty bootstrap must preserve the introductory view.');
});

test('cancelled generation cannot replace the last native preview', async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness(t, async function* () {
    yield { type: 'source', source: source() };
    await gate;
    yield { type: 'done', source: source('comparison') };
  });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.html().includes('openui_content:entity'), 'partial native preview');
  assert.equal(h.d.querySelector('textarea').disabled, true);
  const previous = h.html();
  h.d.querySelector('[data-openui-umami-stop]').click();
  release(); await tick(); await tick();
  assert.equal(h.html(), previous);
  assert.equal(h.d.querySelector('textarea').disabled, false);
  assert.match(h.d.querySelector('.openui-ask-notice').textContent, /Stopped/);
});

test('partial validation errors stay quiet and terminal failures retain the previous preview', async (t) => {
  let release, fail = false;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness(t, async function* () {
    if (fail) { yield { type: 'error', message: 'The provider could not complete this answer.' }; return; }
    yield { type: 'source', source: source('discovery', 'unknown') };
    await gate;
    yield { type: 'done', source: source() };
  });
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.requests.length === 1, 'partial validation'); await tick();
  assert.equal(h.d.querySelector('.openui-ask-error').hidden, true);
  release();
  await until(() => h.html().includes('1') && !h.working(), 'valid final composition');
  const previous = h.html(); fail = true;
  h.d.querySelector('[data-openui-umami-compare]').click();
  await until(() => !h.d.querySelector('.openui-ask-error').hidden, 'terminal error');
  assert.match(h.d.querySelector('.openui-ask-error').textContent, /provider could not complete/);
  assert.equal(h.html(), previous);
});

test('HTTP generator preserves split UTF-8 and sends the authenticated request contract', async () => {
  const source = 'root = Page([]) // Café ☕';
  const bytes = new TextEncoder().encode(JSON.stringify({ type: 'source', source }) + '\n' + JSON.stringify({ type: 'done', source }) + '\n');
  const response = () => new Response(new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close(); } }));
  const abort = new AbortController();
  const generate = createHttpGenerator({ endpoint: '/openui/umami/generate', token: 'csrf', fetch: async (url, options) => {
    assert.equal(url, '/openui/umami/generate');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers['X-CSRF-Token'], 'csrf');
    assert.equal(options.signal, abort.signal);
    assert.deepEqual(JSON.parse(options.body), { prompt: 'Dinner ideas', context: { mode: 'discovery' } });
    return response();
  } });
  const events = [];
  for await (const event of generate({ prompt: 'Dinner ideas', context: { mode: 'discovery' }, signal: abort.signal })) events.push(event);
  assert.deepEqual(events.map((event) => event.source), [source, source]);
  await assert.rejects(async () => { for await (const event of readGeneration(Response.json({ error: 'Access denied.' }, { status: 403 }))) void event; }, /Access denied/);
  await assert.rejects(async () => { for await (const event of readGeneration(new Response(JSON.stringify({ type: 'source', source: 'x'.repeat(65537) }) + '\n'))) void event; }, /source limit/);
});


test('native links require the displayed preview map and correct iframe, including after failed replacement', async (t) => {
  const opened = [];
  let fail = false;
  const h = harness(t, async function* () { yield { type: 'done', source: source('discovery', fail ? 'unknown' : '1') }; }, undefined, {}, (url) => opened.push(url));
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => h.html() && !h.working(), 'first native result');
  const frame = h.d.querySelector('iframe');
  const dispatch = (id, sender = frame.contentWindow) => window.dispatchEvent(new window.MessageEvent('message', { source: sender, data: { type: 'openui:navigate', id } }));
  dispatch('one', window);
  dispatch('not-approved');
  window.dispatchEvent(new window.MessageEvent('message', { source: frame.contentWindow, data: { type: 'openui:navigate', url: 'https://other.invalid' } }));
  await tick();
  assert.deepEqual(opened, []);
  dispatch('one'); await tick();
  assert.deepEqual(opened, ['https://drupal.invalid/node/1']);
  fail = true;
  h.d.querySelector('[data-openui-umami-submit]').click();
  await until(() => !h.d.querySelector('.openui-ask-error').hidden && !h.working(), 'rejected replacement');
  dispatch('one'); await tick();
  assert.deepEqual(opened, ['https://drupal.invalid/node/1', 'https://drupal.invalid/node/1']);
  window.dispatchEvent(new window.MessageEvent('message', { source: window, data: { type: 'openui:resize', height: 900 } }));
  assert.equal(frame.style.height, '');
  window.dispatchEvent(new window.MessageEvent('message', { source: frame.contentWindow, data: { type: 'openui:resize', height: 900 } }));
  assert.equal(frame.style.height, '900px');
});
