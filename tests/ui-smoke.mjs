import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { parseComposition, toProgram, updateProp, flatten } from '@drupal/openui/composition';
import { createDrupalRenderer, library } from '@drupal/openui/renderer';
import { createMcpTransport } from '@drupal/openui/mcp';
import { serializeCalls } from '@drupal/openui/host';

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

const { discovery } = JSON.parse(await readFile(new URL('./fixtures/umami-example.json', import.meta.url), 'utf8'));
const tree = parseComposition(discovery.source, library);
const source = toProgram(tree, library);
assert.deepEqual(parseComposition(source, library), tree, 'Drupal compositions must round-trip.');
assert.throws(() => parseComposition('root = UnknownComponent()', library));

// Small transport fixtures keep this check independent of a running Drupal site.
const boot = { session_id: 'fixture', theme: 'umami', catalog: {}, tree };
const stylesheet = 'a'.repeat(64), image = 'b'.repeat(64);
const bytes = {
  [stylesheet]: Buffer.from('.umami-card { display: block; }'),
  [image]: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
};
const preview = {
  html: `<link rel="stylesheet" href="mcp-asset:${stylesheet}"><article class="umami-card"><img src="mcp-asset:${image}" alt=""></article>`,
  assets: {
    [stylesheet]: { size: bytes[stylesheet].length, mime: 'text/css', urls: {} },
    [image]: { size: bytes[image].length, mime: 'image/svg+xml' },
  },
};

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
      if (name === 'tool_api__component_composer_start') return envelope(boot);
      assert.equal(args.session_id, boot.session_id);
      if (name === 'tool_api__component_composer_preview') {
        assert.equal(typeof args.composition, 'string', 'The MCP adapter retains the tool JSON-string contract.');
        assert.ok(Array.isArray(JSON.parse(args.composition)));
        return rejectPreview
          ? { isError: true, content: [{ type: 'text', text: 'Rejected composition for testing.' }] }
          : envelope(preview);
      }
      if (name === 'tool_api__component_composer_asset') {
        assert.ok(Object.hasOwn(bytes, args.asset_id), 'Only native fixture assets may be retrieved.');
        const chunk = bytes[args.asset_id].subarray(args.offset, args.offset + 196608);
        return envelope({ base64: chunk.toString('base64') });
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
  await renderer.update(source, { theme: boot.theme });
  await waitFor(() => previews.length === 1 && !state.busy, 'native preview and assets');
  const previous = previews[0];
  assert.match(previous, /data:text\/css;base64,/);
  assert.match(previous, /data:image\/svg\+xml;base64,/);
  assert.doesNotMatch(previous, /mcp-asset:[a-f0-9]{64}/);
  for (const part of preview.html.split(/mcp-asset:[a-f0-9]{64}/g)) {
    assert.ok(previous.includes(part), 'The native Drupal markup must survive asset materialization.');
  }
  assert.ok(previous.includes('data:image/svg+xml;base64,' + bytes[image].toString('base64')));
  assert.ok(requests.some(({ name }) => name.endsWith('_start')));
  assert.ok(requests.some(({ name }) => name.endsWith('_asset')));
  assert.equal(contexts.length, 1);
  assert.equal(flatten(state.tree).length, flatten(tree).length);

  rejectPreview = true;
  const changed = updateProp(tree, [0, 'slots', 'first', 0], 'entity_id', '20');
  renderer.edit(changed);
  await waitFor(() => state.error.includes('Rejected composition') && !state.busy, 'rejected native preview');
  assert.equal(previews.length, 1, 'Keep the last valid preview on errors.');
  assert.equal(previews.at(-1), previous);
  assert.equal(contexts.length, 1, 'A rejected preview must not update model context.');

  rejectPreview = false;
  renderer.edit(changed);
  await waitFor(() => previews.length === 2 && !state.busy, 'recovery after rejected preview');
  assert.equal(state.error, '');
  assert.equal(state.tree[0].slots.first[0].props.entity_id, '20');
  assert.equal(contexts.length, 2);
  assert.equal(maximumActiveCalls, 1, 'Native render and asset calls must share the MCP session sequentially.');
  console.log('PASS: shared renderer, Umami composition round-trip, MCP transport, serialized host calls, HTML/assets and last-valid-preview error recovery.');
} finally { renderer.dispose(); }
