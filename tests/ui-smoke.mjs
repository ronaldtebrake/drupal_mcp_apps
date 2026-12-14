import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { makeLibrary, parseComposition, toProgram, updateProp, flatten } from '@drupal/openui/library';
import { createDrupalRenderer } from '@drupal/openui/renderer';
import { createMcpTransport } from '@drupal/openui/mcp';
import { serializeCalls } from '../ui/host.js';

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const order = [];
let activeQueued = 0, maximumQueued = 0;
const queued = serializeCalls(async (value) => {
  order.push(value);
  maximumQueued = Math.max(maximumQueued, ++activeQueued);
  try {
    await delay(5);
    if (value === 'denied') throw new Error('Denied');
    return value;
  } finally { activeQueued--; }
});
const calls = await Promise.allSettled([queued('first'), queued('denied'), queued('last')]);
assert.deepEqual(order, ['first', 'denied', 'last']);
assert.equal(maximumQueued, 1, 'Concurrent host calls must run sequentially.');
assert.equal(calls[1].status, 'rejected');
assert.equal(calls[2].value, 'last', 'A rejected call must not block later calls.');

const fixture = JSON.parse(await readFile(process.env.MCP_APPS_UI_FIXTURE || '/tmp/mcp-composer-fixture.json', 'utf8'));
const library = makeLibrary(() => null);
const source = toProgram(fixture.boot.ui.tree, library);
const tree = parseComposition(source, library);
assert.equal(toProgram(tree, library), source, 'The legacy library export must round-trip native compositions.');
assert.equal(flatten(tree).length, flatten(fixture.boot.ui.tree).length);
assert.throws(() => parseComposition('root = UnknownComponent()', library));

const requests = [], contexts = [], previews = [];
let rejectPreview = false, state;
let activeCalls = 0, maximumActiveCalls = 0;
const envelope = (ui) => ({ content: [], _meta: { ui } });
const host = {
  call: serializeCalls(async (name, args) => {
    requests.push({ name, args });
    maximumActiveCalls = Math.max(maximumActiveCalls, ++activeCalls);
    try {
      await delay(5);
      if (name === 'tool_api__component_composer_start') return envelope(fixture.boot.ui);
      assert.equal(args.session_id, fixture.boot.ui.session_id);
      if (name === 'tool_api__component_composer_preview') {
        assert.equal(typeof args.composition, 'string', 'The MCP adapter retains the tool JSON-string contract.');
        assert.ok(Array.isArray(JSON.parse(args.composition)));
        return rejectPreview
          ? { isError: true, content: [{ type: 'text', text: 'Rejected composition for testing.' }] }
          : envelope(fixture.preview.ui);
      }
      if (name === 'tool_api__component_composer_asset') {
        assert.ok(Object.hasOwn(fixture.bytes, args.asset_id), 'Only native fixture assets may be retrieved.');
        const bytes = Buffer.from(fixture.bytes[args.asset_id], 'base64').subarray(args.offset, args.offset + 196608);
        return envelope({ base64: bytes.toString('base64') });
      }
      throw new Error('Unexpected tool: ' + name);
    } finally { activeCalls--; }
  }),
  context: async (data) => { contexts.push(data); },
};
const waitFor = async (predicate, label) => {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (predicate()) return;
    await delay(25);
  }
  throw new Error('Timed out: ' + label + (state?.error ? ' (' + state.error + ')' : ''));
};
const renderer = createDrupalRenderer({
  transport: createMcpTransport(host), library,
  onState: (value) => { state = value; },
  onPreview: (html) => { previews.push(html); },
});
try {
  await renderer.update(source, { theme: fixture.boot.ui.theme });
  await waitFor(() => previews.length === 1 && !state.busy, 'native preview and assets');
  const previous = previews[0];
  assert.match(previous, /data:text\/css;base64,/);
  assert.match(previous, /data:image\/svg\+xml;base64,/);
  assert.doesNotMatch(previous, /mcp-asset:[a-f0-9]{64}/);
  for (const part of fixture.preview.ui.html.split(/mcp-asset:[a-f0-9]{64}/g)) {
    assert.ok(previous.includes(part), 'The native Drupal markup must survive asset materialization.');
  }
  const image = Object.entries(fixture.preview.ui.assets).find(([, asset]) => asset.mime === 'image/svg+xml');
  assert.ok(previous.includes('data:image/svg+xml;base64,' + fixture.bytes[image[0]]), 'Use the actual native image bytes.');
  assert.ok(requests.some(({ name }) => name.endsWith('_start')));
  assert.ok(requests.some(({ name }) => name.endsWith('_asset')));
  assert.equal(contexts.length, 1);
  assert.equal(flatten(state.tree).length, flatten(tree).length);

  rejectPreview = true;
  const changed = updateProp(tree, [0], 'query', 'Coffee');
  renderer.edit(changed);
  await waitFor(() => state.error.includes('Rejected composition') && !state.busy, 'rejected native preview');
  assert.equal(previews.length, 1, 'Keep the last valid preview on errors.');
  assert.equal(previews.at(-1), previous);
  assert.equal(contexts.length, 1, 'A rejected preview must not update model context.');

  rejectPreview = false;
  renderer.edit(changed);
  await waitFor(() => previews.length === 2 && !state.busy, 'recovery after rejected preview');
  assert.equal(state.error, '');
  assert.equal(state.tree[0].props.query, 'Coffee');
  assert.equal(contexts.length, 2);
  assert.equal(maximumActiveCalls, 1, 'Native render and asset calls must share the MCP session sequentially.');
  console.log('PASS: shared renderer, legacy library round-trip, MCP transport, serialized host calls, native HTML/assets and last-valid-preview error recovery.');
} finally { renderer.dispose(); }
