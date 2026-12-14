/** Actual MCP HTTP + official Apps lifecycle + native UI; no provider calls. */
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/client';
import { App } from '@modelcontextprotocol/ext-apps';
import { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { quickMains, recipeProgram, inputPrefixes } from './program.js';
import { mountUmami } from '../../modules/openui_umami/ui/app.js';
import { createUmamiMcpAdapter } from '../../modules/openui_umami_mcp/ui/adapter.js';
import { bindUmamiInput } from '../../modules/openui_umami_mcp/ui/input.js';

const endpoint = new URL(process.env.UMAMI_HOST_URL || 'http://127.0.0.1:8921/mcp');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname), 'Use a local test host.');
const wait = async (check, label) => {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail('Timed out: ' + label);
};
const nodes = tree => tree.flatMap(node => [node, ...Object.values(node.slots || {}).flatMap(nodes)]);
const ids = tree => [...new Set(nodes(tree).filter(node => node.component === 'openui_content:entity').map(node => node.props.entity_id))];
const client = new Client({ name: 'Umami agent integration test', version: '1' }, {
  capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
});
let generationCalls = 0;
const call = (params, options) => {
  if (params.name === 'openui_umami_generate') { generationCalls++; throw new Error('This test must never invoke generation.'); }
  return client.callTool(params, undefined, options);
};
await client.connect(new StreamableHTTPClientTransport(endpoint));
try {
  const tools = new Map((await client.listTools()).tools.map(tool => [tool.name, tool]));
  for (const name of ['openui_umami_catalog', 'openui_umami_open', 'openui_umami_render']) assert.ok(tools.has(name));
  assert.equal(tools.get('openui_umami_catalog').inputSchema.type, 'object');
  assert.equal(tools.get('openui_umami_catalog').inputSchema.additionalProperties, false);
  assert.equal(tools.get('openui_umami_catalog')._meta?.ui?.resourceUri, undefined);
  assert.notDeepEqual(tools.get('openui_umami_catalog')._meta?.ui?.visibility, ['app']);
  assert.equal(tools.get('openui_umami_open').inputSchema.properties.program.type, 'string');
  assert.equal(tools.get('openui_umami_open').inputSchema.properties.program.maxLength, 65536);
  assert.equal(tools.get('openui_umami_open').inputSchema.properties.question.type, 'string');
  assert.notDeepEqual(tools.get('openui_umami_open')._meta.ui.visibility, ['app']);
  for (const name of ['openui_umami_render', 'openui_umami_generate']) {
    if (tools.has(name)) assert.deepEqual(tools.get(name)._meta.ui.visibility, ['app']);
  }
  const catalog = await call({ name: 'openui_umami_catalog', arguments: {} });
  assert.equal(catalog.isError, false);
  assert.equal(catalog._meta?.ui, undefined);
  const recipes = catalog.structuredContent.recipes;
  assert.ok(Array.isArray(recipes) && recipes.length >= 2 && recipes.length <= 24);
  for (const recipe of recipes) {
    assert.match(recipe.entity_id, /^[1-9][0-9]{0,18}$/);
    assert.equal(typeof recipe.title, 'string');
    assert.equal(recipe.url, undefined);
    assert.equal(recipe.image, undefined);
  }
  const selected = quickMains(recipes), expectedIds = selected.map(recipe => recipe.entity_id);
  assert.equal(selected.length, 2, 'The stock site needs two quick mains for four people.');
  const program = recipeProgram(...selected, true), question = 'Compare these two published recipes and their timings.';
  const args = { program, question };

  for (const mode of ['streamed', 'result-only']) {
    const opened = await call({ name: 'openui_umami_open', arguments: args });
    assert.equal(opened.isError, false);
    assert.equal(opened._meta.ui.agent_program, program);
    assert.equal(opened._meta.ui.question, question);
    assert.equal(opened._meta.ui.program, '', 'Agent source is not trusted bootstrap data.');
    assert.deepEqual(opened._meta.ui.tree, []);
    const dom = new JSDOM('<div id="app"></div>', { url: endpoint.origin });
    const previousWindow = globalThis.window;
    globalThis.window = dom.window;
    const root = dom.window.document.getElementById('app');
    const bridge = new AppBridge(null, { name: 'Agent integration host', version: '1' }, { serverTools: {} });
    const app = new App({ name: 'Native Umami integration app', version: '1' }, {}, { autoResize: false });
    const [hostTransport, appTransport] = InMemoryTransport.createLinkedPair();
    const previews = [];
    bridge.oncalltool = async (params, extra) => {
      assert.equal(params.name, 'openui_umami_render', 'The app must only call the native renderer.');
      if (params.arguments.operation === 'preview') previews.push(params.arguments.arguments.composition);
      return call(params, { signal: extra.mcpReq.signal, timeout: 60000 });
    };
    const adapter = createUmamiMcpAdapter(app);
    let boots = 0, inputs = 0, results = 0, finalSent = false;
    const ui = mountUmami({ root, transport: adapter.transport, config: { awaitingInput: true },
      generate: async function* () { generationCalls++; throw new Error('No AI generation is allowed.'); },
    });
    const binding = bindUmamiInput(app, { ...ui, boot(value) { boots++; return ui.boot(value); }, input(...values) { inputs++; return ui.input(...values); } });
    app.ontoolresult = undefined;
    app.ontoolresult = (value) => { binding.result(value); results++; };
    const frame = root.querySelector('iframe');
    const cards = () => (frame.srcdoc.match(/<article\b[^>]*class="[^"]*\bumami-card\b/g) || []).length;
    const settled = () => cards() === 2 && root.querySelector('.openui-ask-preview').getAttribute('aria-busy') === 'false';
    try {
      await bridge.connect(hostTransport);
      await app.connect(appTransport);
      assert.equal(previews.length, 0, 'Handshake must wait for host input instead of starting the example.');
      if (mode === 'streamed') {
        // Official notifications carry cumulative source. Pause only until the
        // first native card proves rendering happened before final input.
        const prefix = [...inputPrefixes(program)].find(value => value.includes('firstCard = ') && value.endsWith('\n'));
        assert.ok(prefix && prefix.length < program.length);
        await bridge.sendToolInputPartial({ arguments: { question, program: prefix } });
        await wait(() => cards() === 1, 'native card before final source');
        assert.equal(finalSent, false);
        assert.deepEqual(ids(previews.at(-1)), expectedIds.slice(0, 1));
        finalSent = true;
        await bridge.sendToolInput({ arguments: args });
        await wait(settled, 'completed native comparison');
        const count = previews.length, delivered = inputs, received = results;
        await bridge.sendToolResult(opened);
        await wait(() => results > received, 'official final result delivery');
        await wait(settled, 'deduplicated final result');
        assert.equal(inputs, delivered, 'An identical final result must not apply the completed source again.');
        assert.equal(previews.length, count, 'Final input plus tool result must not duplicate native rendering.');
      } else {
        finalSent = true;
        await bridge.sendToolResult(opened);
        await wait(settled, 'result-only native comparison');
        assert.equal(previews.length, 1, 'A result-only host renders the completed source once.');
      }
      assert.deepEqual(ids(previews.at(-1)), expectedIds);
      assert.equal(results, 1, 'The official result notification must reach the lifecycle binding exactly once.');
      const fields = nodes(previews.at(-1)).filter(node => node.component === 'openui_content:field');
      assert.equal(fields.length, 6);
      assert.equal(fields.filter(node => node.props.field_name === 'field_number_of_servings').length, 2);
      assert.equal(boots, 0, 'Agent source must not fall back to the opening result’s prewritten example.');
      assert.equal(root.classList.contains('oui-example'), false);
      assert.equal(root.querySelector('.oui-copy').textContent, question);
      assert.equal(root.querySelector('pre').textContent, program);
      assert.equal(root.querySelector('.openui-ask-provider').textContent, 'OpenUI via MCP');
      assert.equal(root.querySelector('.openui-ask-error').hidden, true);
      assert.doesNotMatch(frame.srcdoc, /mcp-asset:/, 'Actual native assets must be materialized through MCP.');
      assert.equal(generationCalls, 0);
      console.log(JSON.stringify({ mode, nativeRenders: previews.length, nativeCards: cards(), nativeFields: fields.length, generationCalls, exampleTakeovers: boots }));
    } finally {
      ui.dispose(); await app.close(); await bridge.close(); dom.window.close(); globalThis.window = previousWindow;
    }
    if (mode === 'streamed') {
      const text = opened.content.filter(item => item.type === 'text').map(item => item.text).join('\n');
      const link = text.match(/http:\/\/[^\s]+\/#answer=([A-Za-z0-9_-]+)/)?.[0];
      if (link) {
        const answer = new URL(link);
        assert.equal(answer.origin, endpoint.origin);
        const take = () => fetch(new URL('/answer', endpoint), { method: 'POST', headers: { 'X-OpenUI-Answer': answer.hash.slice('#answer='.length) }, redirect: 'error' });
        const first = await take(); assert.equal(first.status, 200); assert.deepEqual(await first.json(), args);
        assert.equal((await take()).status, 404, 'The non-browser answer link is single-use.');
      }
    }
  }
  console.log('PASS: real MCP catalog → sample OpenUI tool input → official Apps lifecycle → native Drupal cards/assets, without generation.');
} finally { await client.close(); }
