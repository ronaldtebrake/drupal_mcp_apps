import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { parseComposition } from '@drupal/openui/composition';
import { library } from '@drupal/openui/spec';
import { parseStreamingComposition } from '@drupal/openui/stream-parser';
import { createAnswers } from '../examples/mcp-umami-host/answers.mjs';
import { createEditor } from '../examples/mcp-umami-host/editor.js';
import { forwardUmamiTools } from '../examples/mcp-umami-host/forward.js';
import { inputPrefixes, quickMains, recipeProgram, sendAnswer } from '../examples/mcp-umami-host/program.js';

const left = { entity_id: '13', title: 'This is data, never source', cooking_minutes: 0 };
const right = { entity_id: '27', preparation_minutes: 8, cooking_minutes: 15 };
const pasta = { entity_id: '3', title: 'Pasta', categories: ['Main courses'], servings: 4, preparation_minutes: 5, cooking_minutes: 20, total_minutes: 25 };
const curry = { ...pasta, entity_id: '7', title: 'Curry', categories: ['Platos principales'], preparation_minutes: 10, cooking_minutes: 15 };

test('the MCP client forwards progress with the original app token', { timeout: 5000 }, async (t) => {
  const [transport, server] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'Umami test host', version: '1' });
  t.after(() => client.close());
  server.onmessage = async ({ id, method, params }) => {
    if (method === 'initialize') {
      await server.send({ jsonrpc: '2.0', id, result: {
        protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'test', version: '1' },
      } });
    }
    if (method === 'tools/call') {
      await server.send({ jsonrpc: '2.0', method: 'notifications/progress', params: {
        progressToken: params._meta?.progressToken, progress: 1, message: 'First card',
      } });
      await server.send({ jsonrpc: '2.0', id, result: { content: [] } });
    }
  };
  await server.start();
  await client.connect(transport);
  const bridge = {}, events = [];
  forwardUmamiTools(bridge, client);
  await bridge.oncalltool({ name: 'openui_umami_generate', arguments: {} }, { mcpReq: {
    _meta: { progressToken: 'app-request' }, notify: event => events.push(event),
  } });
  assert.deepEqual(events, [{
    method: 'notifications/progress', params: { progressToken: 'app-request', progress: 1, message: 'First card' },
  }]);
});

test('only two quickest main courses with visible times for four qualify, with stable tie order', () => {
  const recipes = [
    { ...pasta, total_minutes: 31 }, { ...pasta, servings: 2 },
    { ...pasta, categories: ['Desserts'] }, { ...pasta, preparation_minutes: undefined },
    { ...pasta, total_minutes: 30 }, pasta, curry,
  ];
  assert.deepEqual(quickMains(recipes), [pasta, curry]);
  assert.deepEqual(quickMains(recipes.slice(0, 4)), []);
  assert.equal(quickMains([recipes[4]]).length, 1);
});

test('the first card streams before its facts and the final slot puts all available facts above it', () => {
  const program = recipeProgram(pasta, curry, true);
  const [partial] = parseStreamingComposition([...inputPrefixes(program)][2], library);
  assert.equal(partial.slots.first[0].component, 'openui_content:entity');
  assert.equal(partial.slots.first[0].props.entity_id, pasta.entity_id);
  assert.equal(partial.slots.second.length, 0);
  const [{ slots }] = parseComposition(program, library);
  for (const slot of [slots.first, slots.second]) {
    assert.deepEqual(slot.map(({ props }) => props.field_name || props.view_mode),
      ['field_number_of_servings', 'field_preparation_time', 'field_cooking_time', 'card']);
  }
});

function setupEditor(t, recipes, progress = true) {
  const html = readFileSync(new URL('../examples/mcp-umami-host/index.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html, { url: 'http://127.0.0.1:8921/' });
  t.after(() => window.close());
  for (const key of ['document', 'location', 'Option']) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    globalThis[key] = window[key];
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const calls = [];
  const editor = createEditor((...args) => { calls.push(args); return true; }, { progress });
  editor.ready({ recipes });
  editor.busy(false);
  return { editor, calls, field: id => window.document.getElementById(id) };
}

test('editor selects matching mains and can replay exact agent source independently of unsaved edits', t => {
  const { editor, calls, field } = setupEditor(t, [left, right, pasta, curry]);
  assert.equal(field('first').value, pasta.entity_id);
  assert.equal(field('second').value, curry.entity_id);
  assert.match(field('question').value, /four in 30 minutes/);
  assert.equal(field('program').value, recipeProgram(pasta, curry, true, true));
  const answer = { program: recipeProgram(curry, pasta), question: 'What’s for dinner?' };
  editor.showAnswer(answer, 'agent');
  assert.equal(field('program').value, answer.program);
  assert.equal(field('picker').hidden, true);
  assert.match(field('source-name').textContent, /agent/);
  field('program').value = 'unfinished';
  field('replay').click();
  assert.deepEqual(calls, [[answer, 'editor']]);
  editor.showAnswer(answer, 'editor');
  assert.match(field('source-name').textContent, /playback.*No model call/);
  field('reset').click();
  editor.showAnswer({});
  assert.equal(field('picker').hidden, false);
  assert.equal(field('program').value, recipeProgram(pasta, curry, true, true));
});

test('fallback recipes make no dinner claim and final-only delivery does not offer replay', t => {
  const { editor, field } = setupEditor(t, [left, right], false);
  assert.doesNotMatch(field('question').value, /four|30 minutes/);
  assert.equal(field('replay').hidden, true);
  assert.match(field('stream').textContent, /final answer/);
  editor.showAnswer({ program: field('program').value }, 'editor');
  assert.match(field('source-name').textContent, /Final input only/);
});

test('editor source parses with the shared OpenUI library and references only available fields', () => {
  const source = recipeProgram(left, right, true);
  assert.ok(!source.includes(left.title));
  const [{ slots }] = parseComposition(source, library);
  assert.deepEqual(slots.first.map(({ props }) => props.entity_id), ['13', '13']);
  assert.deepEqual(slots.second.map(({ props }) => props.entity_id), ['27', '27', '27']);
  assert.equal(slots.first[0].props.field_name, 'field_cooking_time');
  assert.equal(slots.second[0].props.field_name, 'field_preparation_time');
  const [cards] = parseComposition(recipeProgram(left, right), library);
  assert.equal(cards.slots.first.length, 1);
  assert.equal(cards.slots.second.length, 1);
  assert.throws(() => recipeProgram({ entity_id: '0, invalid' }, right));
});

test('local playback bounds the number of cumulative source snapshots without modifying text', () => {
  for (const program of ['one', 'one\r\n\n🍅\nthree\n', 'répète\n'.repeat(1000)]) {
    let last = '';
    const partials = [...inputPrefixes(program)];
    assert.ok(partials.length < 16);
    for (const prefix of partials) {
      assert.ok(prefix.startsWith(last) && prefix.length > last.length);
      assert.ok(program.startsWith(prefix) && prefix.length < program.length);
      last = prefix;
    }
  }
});

test('only explicit editor playback emits partial inputs before the exact final input and result', async () => {
  const events = [];
  const bridge = {
    sendToolInputPartial: ({ arguments: args }) => events.push(['partial', args]),
    sendToolInput: ({ arguments: args }) => events.push(['full', args]),
    sendToolResult: (value) => events.push(['result', value]),
  };
  const args = { program: 'a\nb\nc', question: 'For four?' }, result = { content: [] };
  const complete = [['full', args], ['result', result]];
  await sendAnswer(bridge, args, result);
  assert.deepEqual(events.splice(0), complete);
  await sendAnswer(bridge, args, result, { playback: true, pause() {} });
  assert.deepEqual(events.splice(0), [
    ['partial', { ...args, program: 'a\n' }],
    ['partial', { ...args, program: 'a\nb\n' }],
    ...complete,
  ]);
  const stop = new AbortController();
  await sendAnswer(bridge, args, result, { playback: true, signal: stop.signal, pause: () => stop.abort() });
  assert.deepEqual(events, [['partial', { ...args, program: 'a\n' }]]);
});

test('local answer handoff is one-use, size-limited, expiring and retains only source and question', () => {
  let now = 100;
  const answers = createAnswers(() => now);
  const args = { program: recipeProgram(left, right), question: 'Dinner?' };
  const ticket = answers.add({ ...args, secret: 'do not retain' });
  assert.match(ticket, /^[a-f0-9]{48}$/);
  assert.deepEqual(answers.take(ticket), args);
  assert.equal(answers.take(ticket), undefined);
  assert.equal(answers.add({ program: ' ' }), undefined);
  assert.equal(answers.add({ program: '🍅'.repeat(16385) }), undefined);
  assert.equal(answers.add({ ...args, question: '🍅'.repeat(1001) }), undefined);
  const ids = Array.from({ length: 17 }, () => answers.add(args));
  assert.equal(answers.take(ids[0]), undefined);
  assert.deepEqual(answers.take(ids[1]), args);
  now += 600000;
  assert.equal(answers.take(ids[16]), undefined);
});
