// Run with Node.js 22+ and a checkout of drupal/openui at the demo revision.
// This replays parsing and merging offline. The Drupal and DOM evidence was
// collected separately during the browser recording.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setImmediate } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { dinnerPicker } from '../../../examples/umami-codex/browser/picker.mjs';

const checkout = process.argv[2] || fileURLToPath(new URL('../../../../drupal_openui/', import.meta.url));
const sha256 = input => createHash('sha256').update(input).digest('hex');
const bundle = await readFile(resolve(checkout, 'dist/renderer.js')).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  throw new Error('Clone drupal/openui alongside this checkout as drupal_openui. See the verification steps in README.md.');
});
assert.equal(sha256(bundle), '7ed8bad87195e2fea48ebae3000dd759a74062db1b0558ac4de3be864d9798c1',
  'Renderer differs from the recorded Drupal build. Use revision 00cedb603278e4078483b56a0f4c5031adf5a3d1 in a separate checkout.');
console.log('Verified the Drupal renderer bundle from 1.0.x at 00cedb6.');
const { createDrupalRenderer } = await import(pathToFileURL(resolve(checkout, 'dist/renderer.js')));
const read = file => readFile(new URL(file, import.meta.url), 'utf8');
const trace = JSON.parse(await read('recording.json'));
const { sites } = JSON.parse(await read('card-display.json'));
assert.deepEqual(sites.chatbot, sites.mcp);
for (const [file, hash] of Object.entries(sites.chatbot.files_sha256)) {
  if (file.startsWith('openui_umami/')) {
    const bytes = await readFile(new URL('../../../modules/' + file, import.meta.url));
    assert.equal(sha256(bytes), hash, 'Demo asset changed since the recording: ' + file);
  }
}
assert.equal(sites.chatbot.display, 'node.recipe.card');
assert.ok(sites.chatbot.enabled && sites.chatbot.demo_module_enabled);
assert.ok(sites.chatbot.recipe_cards_allowed && sites.chatbot.theme === 'umami');
for (const snapshot of [trace.layout.before, trace.layout.after]) {
  assert.equal(snapshot.length, 2);
  assert.equal(snapshot[0].height, snapshot[1].height);
  assert.equal(snapshot[0].position, snapshot[1].position);
  for (const card of snapshot) {
    assert.ok(card.classes.split(' ').includes('node--view-mode-card'));
    assert.equal(card.hearts, 1);
    assert.ok(card.titleAfterImage);
  }
}
assert.equal(trace.dom.retainedSoupHeart, true);
console.log('The saved Umami display and asset hashes match. The soup kept its favourite button.');
const grammar = await read('model.gbnf');
const hash = sha256(grammar);
const logs = (await read('grammar-log.jsonl')).trim().split('\n').map(line => JSON.parse(line));
assert.equal(logs.length, 2);
assert.deepEqual(logs.map(row => row.sha256), [hash, hash]);
assert.deepEqual(logs[0].ids, logs[1].ids);
assert.ok(grammar.includes('(comparison | update)'));
console.log('Both recorded turns used the same grammar and recipe IDs.');
const [program, patch] = await Promise.all(['first.openui', 'edit.openui'].map(async name => (await read(name)).trim()));
for (const [i, source] of [program, patch].entries()) {
  assert.equal(trace.turns[i].output.split('\n').slice(3, -1).join('\n'), source);
}
assert.equal(program.split('\n').length, 5);
assert.match(patch, /^main = DrupalComponent\(.+\)$/);
const expected = trace.operations.filter(op => op.operation === 'preview').map(op => op.composition);
assert.equal(trace.calls.length, 2);
assert.equal(expected.length, 4);
assert.ok(Object.values(trace.dom).every(Boolean));
assert.ok(Object.values(trace.clickProof).every(Boolean));
assert.ok(trace.buttonProof.events.some(e => e.trusted && e.type === 'click'));
assert.deepEqual(trace.turns[1].historyRoles, ['system', 'user', 'assistant']);
assert.equal(trace.buttonProof.label, 'Ask AI — ' + trace.turns[1].input);
let state;
const messages = [];
const requests = [];
const createRenderer = () => createDrupalRenderer({
  interactive: true,
  onToAssistant(label) { messages.push(label); },
  onState(value) { state = value; },
  transport: {
    async start() { return { session_id: 'offline', catalog: {} }; },
    async preview({ composition }) {
      requests.push(composition);
      return { html: '', assets: {} };
    },
  },
  async materialize() { return { html: '', dispose() {} }; },
});
const renderer = createRenderer();
try {
  const lines = program.split('\n');
  for (const n of [3, 4, 5]) {
    await renderer.update(lines.slice(0, n).join('\n'), { streaming: n < 5 });
    await setImmediate();
    assert.equal(state.error, '');
    assert.equal(state.busy, false);
  }
  assert.deepEqual(messages, []);
  const snapshot = state.actions;
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0].label, trace.turns[1].input);
  await renderer.triggerAction(0, snapshot);
  await setImmediate();
  // Reusing an expired control must not send a duplicate chat message.
  await renderer.triggerAction(0, snapshot);
  await setImmediate();
  assert.deepEqual(messages, [trace.turns[1].input]);
  console.log('The button delivered the exact follow-up once. ' + JSON.stringify(messages[0]));
  await renderer.patch([patch]);
  assert.equal(state.actions.length, 0);
  assert.equal(state.error, '');
  assert.deepEqual(JSON.parse(JSON.stringify(requests)), expected);
  const original = requests.at(-2)[0].slots;
  const edited = requests.at(-1)[0].slots;
  assert.notDeepEqual(edited.first, original.first);
  assert.deepEqual(edited.second, original.second);
  console.log('All four compositions match the recorded Drupal requests.');
  console.log('The main changes from node 3 to node 20. The soup remains node 4.');
  console.log('PASS @ToAssistant and incremental editing. All unchanged slots match the recording.');
} finally {
  renderer.dispose();
}

// Independent fixture. The original MCP recording did not expose its tool input.
const recipes = ['Pasta bake', 'Watercress soup', 'Pizza', 'Quiche', 'Green curry']
  .map((title, i) => ({ title, entity_id: String(3 + i), ingredients: ['sample'] }));
requests.length = 0;
messages.length = 0;
const picker = createRenderer();
try {
  const { program: source } = dinnerPicker(recipes);
  await picker.update(source);
  const click = async index => {
    await picker.triggerAction(index, state.actions);
    await setImmediate();
    assert.equal(state.error, '');
    assert.equal(state.busy, false);
  };
  await setImmediate();
  assert.deepEqual(state.actions.map(action => action.label), ['Next recipe', 'Show ingredients']);
  await click(1);
  for (const [index, main] of ['3', '6', '5', '7', '3'].entries()) {
    if (index) await click(0);
    const [cards, lists] = requests.at(-1);
    for (const [slot, id] of [['first', main], ['second', '4']]) {
      assert.equal(cards.slots[slot][0].props.entity_id, id);
      assert.equal(lists.slots[slot][0].props.entity_id, id);
      assert.equal(lists.slots[slot][0].props.field_name, 'field_ingredients');
    }
    assert.equal(state.actions[1].label, 'Hide ingredients');
  }
  await click(1);
  assert.deepEqual(requests.at(-1)[1].slots, {});
  assert.equal(state.actions[1].label, 'Show ingredients');
  assert.deepEqual(messages, []);
  console.log('PASS @Set fixture. Four mains cycle back to the first, the soup stays, and ingredients follow the selection without a chat turn.');
} finally {
  picker.dispose();
}
