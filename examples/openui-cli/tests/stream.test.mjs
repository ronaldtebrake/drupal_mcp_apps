import assert from 'node:assert/strict';
import test from 'node:test';
import { createDrupalRenderer } from '@drupal/openui/renderer';
import { buildMessage } from '@openuidev/lang-core';
import { consumeSource, responseChunks } from '../src/lib/consume-stream.mjs';
import { recordedChunks, RECORDED_SOURCE } from '../src/lib/recorded-source.mjs';

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
async function until(check) { for (let i = 0; i < 2000; i++) { if (check()) return; await tick(); } throw new Error('Renderer did not settle.'); }

function fixture() {
  const state = { latest: null, previews: [], rendered: [], starts: 0 };
  const renderer = createDrupalRenderer({
    transport: {
      start: async () => { state.starts++; return { session_id: 'fixture', catalog: { 'openui_examples:text': { id: 'openui_examples:text', supported: true } }, theme: 'stark' }; },
      preview: async ({ composition }) => {
        state.rendered.push(composition);
        return { html: '<main>' + JSON.stringify(composition) + '</main>', assets: {}, tree: composition };
      },
    },
    materialize: async (_transport, _id, ui) => ({ html: ui.html, dispose() {} }),
    onState: (next) => { state.latest = next; },
    onPreview: (html) => { state.previews.push(html); },
  });
  return { renderer, state };
}

test('recorded source exercises the public renderer before the source finishes', async () => {
  const { renderer, state } = fixture();
  let firstPreviewSourceLength = null, currentLength = 0;
  const chunks = recordedChunks({ delayMs: 1, chunkSize: 24 });
  await consumeSource(chunks, renderer, { onSource: (source) => {
    if (state.previews.length && firstPreviewSourceLength === null) firstPreviewSourceLength = currentLength;
    currentLength = source.length;
  } });
  await until(() => state.latest?.streaming === false && !state.latest.busy && state.rendered.at(-1)?.length === 2);
  assert.ok(firstPreviewSourceLength > 0 && firstPreviewSourceLength < RECORDED_SOURCE.length);
  assert.equal(state.latest.program, RECORDED_SOURCE);
  assert.match(state.previews.at(-1), /Team snapshot/);
  renderer.dispose();
});

test('raw model Query/Mutation input reaches the static gate and never native rendering', async () => {
  for (const name of ['Query', 'Mutation']) for (const framed of [false, true]) {
    const { renderer, state } = fixture();
    const source = `root = Page([DrupalComponent("openui_examples:text", {"text":${name}("tool", {})}, {})])`;
    await consumeSource([framed ? buildMessage({ content: source, context: { ignored: true }, end: true }) : source], renderer);
    await until(() => Boolean(state.latest?.error));
    assert.equal(state.previews.length, 0);
    assert.equal(state.rendered.length, 0);
    assert.equal(state.starts, 0);
    renderer.dispose();
  }
});

test('token-split content, context and end markers render only the content before completion', async () => {
  const { renderer, state } = fixture();
  const source = 'root = Page([DrupalComponent("openui_examples:text", {"text":"Café ☕"}, {})])';
  const wire = buildMessage({ content: source, context: { instructions: 'Never render this metadata' }, attributes: { library: 'drupal-components' }, end: true });
  let rawOffset = 0, firstPreviewAt = null;
  async function* chunks() {
    for (const char of wire) {
      rawOffset++;
      if (state.previews.length && firstPreviewAt === null) firstPreviewAt = rawOffset;
      yield char;
      if (rawOffset % 12 === 0) await tick();
    }
  }
  const result = await consumeSource(chunks(), renderer);
  await until(() => state.latest?.streaming === false && !state.latest.busy);
  assert.equal(result, source);
  assert.equal(state.latest.program, source);
  assert.ok(firstPreviewAt > 0 && firstPreviewAt < wire.length);
  assert.equal(state.rendered.at(-1)[0].props.text, 'Café ☕');
  assert.ok(state.previews.every((html) => !html.includes('Never render this metadata')));
  renderer.dispose();
});

test('a later framed retry replaces earlier content rather than appending programs', async () => {
  const old = 'root = Page([DrupalComponent("openui_examples:text", {"text":"Old"}, {})])';
  const replacement = 'root = Page([DrupalComponent("openui_examples:text", {"text":"Replacement"}, {})])';
  const updates = [];
  const result = await consumeSource([buildMessage({ content: old }), ']]>openui:con', 'tent\n' + replacement, '\n]]>openui:end'], { update: (...args) => updates.push(args) });
  assert.equal(result, replacement);
  assert.deepEqual(updates.at(-1), [replacement, { streaming: false }]);
  assert.ok(updates.every(([source]) => !source.includes(']]>')));
});

test('the official parser accepts fenced content while the raw wire remains bounded', async () => {
  const { renderer, state } = fixture();
  const source = 'root = Page([DrupalComponent("openui_examples:text", {"text":"Fenced"}, {})])';
  await consumeSource(['```openui\n', source, '\n```'], renderer);
  await until(() => state.latest?.streaming === false && !state.latest.busy && state.previews.length);
  assert.equal(state.latest.error, '');
  assert.equal(state.rendered.at(-1)[0].props.text, 'Fenced');
  renderer.dispose();
  await assert.rejects(consumeSource([buildMessage({ content: 'root = Page([])', context: 'x'.repeat(65536) })], { update() {} }), /65536/);
});

test('response decoding preserves split UTF-8 bytes and forwards a strict final update', async () => {
  const bytes = new TextEncoder().encode('Café ☕');
  const response = new Response(new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close(); } }));
  const updates = [];
  const program = await consumeSource(responseChunks(response), { update: (...args) => updates.push(args) });
  assert.equal(program, 'Café ☕');
  assert.deepEqual(updates.at(-1), ['Café ☕', { streaming: false }]);
  assert.ok(updates.slice(0, -1).every(([, options]) => options.streaming));
});

test('cancelled source does not send its late final update', async () => {
  const abort = new AbortController(), updates = [];
  async function* chunks() { yield 'root = '; abort.abort(); yield 'Page([])'; }
  await assert.rejects(consumeSource(chunks(), { update: (...args) => updates.push(args) }, { signal: abort.signal }));
  assert.equal(updates.length, 1);
  assert.equal(updates[0][1].streaming, true);
});
