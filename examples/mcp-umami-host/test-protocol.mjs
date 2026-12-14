import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/client';
import { App } from '@modelcontextprotocol/ext-apps';
import { AppBridge } from '@modelcontextprotocol/ext-apps/app-bridge';
import { forwardUmamiTools } from './forward.js';
import { createUmamiLinks } from './links.js';
import { createUmamiMcpAdapter } from '../../modules/openui_umami_mcp/ui/adapter.js';
import { createDrupalRenderer } from '@drupal/openui/renderer';

// The default is deliberately key-free. --live explicitly authorizes one
// real generation request and verifies progress delivery through this host.
const live = process.argv.includes('--live');
const nodes = (tree) => tree.flatMap((node) => [node, ...Object.values(node.slots || {}).flatMap(nodes)]);
const client = new Client({ name: 'Umami HTTP integration test', version: '1' }, { capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } } });
const transport = new StreamableHTTPClientTransport(new URL(process.env.UMAMI_HOST_URL || 'http://127.0.0.1:8921/mcp'));
const wait = async (check) => { for (let i = 0; i < 500; i++) { if (check()) return; await new Promise((resolve) => setTimeout(resolve, 10)); } throw new Error('Umami render timed out.'); };
await client.connect(transport);
let bridge, app, renderer;
try {
  const resource = await client.readResource({ uri: 'ui://drupal/openui-umami' });
  assert.equal(resource.contents[0].mimeType, 'text/html;profile=mcp-app');
  assert.deepEqual(resource.contents[0]._meta.ui.csp.connectDomains, []);
  const opened = await client.callTool({ name: 'openui_umami_open', arguments: {} });
  assert.equal(opened.isError, false);
  assert.equal(opened._meta.ui.generation.test_fixture, !live, live
    ? 'A live check must use a real Drupal AI provider, not the test fixture.'
    : 'This reproducible test must use the explicitly labelled test provider. Pass --live to make one real model request.');
  assert.ok(opened._meta.ui.generation.configured, 'Configure a default Chat provider and model first.');

  for (const forwardProgress of live ? [true] : [true, false]) {
    const [hostTransport, appTransport] = InMemoryTransport.createLinkedPair();
    bridge = new AppBridge(null, { name: 'Integration host', version: '1' }, { serverTools: {}, openLinks: {} });
    let recipeUrl;
    const openedUrls = [];
    const links = createUmamiLinks((url) => openedUrls.push(url));
    bridge.onopenlink = links.handle;
    let generationFinished = false, firstBeforeFinal = false, previews = 0, progress = 0, state, finalSource;
    let latestSourceBytes = 0, firstRecipeSourceBytes, firstRecipeBeforeFinal = false;
    const snapshots = new Set();
    const types = [];
    forwardUmamiTools(bridge, client, { progress: forwardProgress, observe(event) {
      if (event.type === 'result' && event.name === 'openui_umami_generate') generationFinished = true;
      if (event.type === 'result' && event.name === 'openui_umami_render') {
        links.remember(event.result);
        recipeUrl ||= Object.values(event.result?._meta?.ui?.navigation || {})[0];
      }
      if (event.type === 'progress') progress++;
    } });
    app = new App({ name: 'Umami integration app', version: '1' }, {}, { autoResize: false });
    await bridge.connect(hostTransport);
    await app.connect(appTransport);
    const adapter = createUmamiMcpAdapter(app);
    renderer = createDrupalRenderer({ transport: adapter.transport,
      onState: (value) => { state = value; },
      onPreview: (html) => {
        previews++;
        if (!generationFinished) firstBeforeFinal = true;
        assert.match(html, /umami-card/);
        assert.doesNotMatch(html, /mcp-asset:/, 'Actual attached assets are materialized through MCP.');
        if (firstRecipeSourceBytes === undefined && /<article\b[^>]*class="[^"]*\bumami-card\b/.test(html)) {
          firstRecipeSourceBytes = latestSourceBytes;
          firstRecipeBeforeFinal = !generationFinished;
        }
      },
    });
    // A comparison includes real field nodes after the first recipe card, so
    // the test can distinguish partial rendering from a fast completed answer.
    for await (const event of adapter.generate({ prompt: 'Compare two recipes for dinner. Show their existing cards, preparation and cooking time, servings, and ingredients.', context: { mode: 'comparison' } })) {
      types.push(event.type);
      if (event.type === 'source') {
        latestSourceBytes = Buffer.byteLength(event.source);
        snapshots.add(createHash('sha256').update(event.source).digest('hex'));
        await renderer.update(event.source, { streaming: true });
      }
      if (event.type === 'done') { finalSource = event.source; latestSourceBytes = Buffer.byteLength(finalSource); await renderer.update(event.source, { streaming: false }); }
    }
    await wait(() => previews > 0 && state && !state.busy && !state.streaming);
    assert.equal(state.error, '');
    assert.ok(new Set(nodes(state.tree).filter((node) => node.component === 'openui_content:entity').map((node) => node.props.entity_id)).size >= 2);
    assert.ok(recipeUrl, 'Drupal must return canonical recipe navigation metadata.');
    assert.notEqual((await app.openLink({ url: recipeUrl })).isError, true);
    assert.deepEqual(openedUrls, [recipeUrl]);
    assert.equal((await app.openLink({ url: 'https://unrelated.invalid/' })).isError, true);
    if (forwardProgress) {
      assert.ok(progress > 0);
      assert.equal(firstBeforeFinal, true, 'A native preview must arrive before the generate tool result.');
      assert.ok(types.includes('source'));
      assert.ok(firstRecipeBeforeFinal && firstRecipeSourceBytes < Buffer.byteLength(finalSource) && snapshots.size > 1, 'A native recipe card must render while OpenUI source is still arriving, not just before a delayed result.');
    } else {
      assert.equal(progress, 0);
      assert.equal(firstBeforeFinal, false);
      assert.ok(types.includes('status'), 'Final-only delivery must be explained, not replayed as live.');
    }
    console.log(JSON.stringify({ mode: forwardProgress ? 'progress' : 'final-only', provider: opened._meta.ui.generation.provider, model: opened._meta.ui.generation.model, test_fixture: !live, progress, previews, nativePreviewBeforeFinalResult: firstBeforeFinal, distinctSourceSnapshots: snapshots.size, sourceBytesAtFirstRecipe: firstRecipeSourceBytes, finalSourceBytes: Buffer.byteLength(finalSource), nativeRecipeBeforeFullSource: firstRecipeBeforeFinal && firstRecipeSourceBytes < Buffer.byteLength(finalSource) }));
    renderer.dispose(); renderer = null;
    await app.close(); app = null;
    await bridge.close(); bridge = null;
  }
  console.log(live
    ? 'PASS: real Drupal AI generation through HTTP + MCP + official App SDK bridge, with native rendering/assets before completion.'
    : 'PASS: real Drupal HTTP + MCP + official App SDK bridge, native rendering/assets, progress and honest final-result fallback. Test provider; no model call.');
} finally {
  renderer?.dispose(); await app?.close(); await bridge?.close(); await client.close();
}
