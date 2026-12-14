/** Fixed-rate local playback through the real MCP renderer. No model or browser. */
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createUmamiMcpAdapter } from '../../modules/openui_umami_mcp/ui/adapter.js';
import { createDrupalRenderer } from '@drupal/openui/renderer';
import { quickMains, recipeProgram } from './program.js';

const flags = process.argv.slice(2);
assert.ok(flags.length === 0 || (flags.length === 1 && flags[0] === '--assert'),
  'Usage: node examples/mcp-umami-host/measure-stream.mjs [--assert]');
const endpoint = new URL(process.env.UMAMI_HOST_URL || 'http://127.0.0.1:8921/mcp');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname)
  && ['http:', 'https:'].includes(endpoint.protocol) && !endpoint.username && !endpoint.password,
  'Use a local UMAMI_HOST_URL.');

async function measure(client, program, bytesPerSecond) {
  const { transport } = createUmamiMcpAdapter({
    callServerTool(params) {
      assert.equal(params.name, 'openui_umami_render');
      return client.callTool(params, undefined, { timeout: 15000 });
    },
  });
  const intervalMs = 50;
  const chunkSize = bytesPerSecond * intervalMs / 1000;
  // Generated source only contains the ASCII schema, identifiers and numeric IDs.
  const sourceBytes = Buffer.byteLength(program);
  assert.equal(program.length, sourceBytes);
  let state, delivered = 0, firstCardMs, firstCardBytes, finalCards, finalFields, nativeRenders = 0;
  const start = performance.now();
  const elapsed = () => performance.now() - start;
  const renderer = createDrupalRenderer({
    transport,
    onState(value) { state = value; },
    onPreview(html, metadata) {
      nativeRenders++;
      const cards = html.match(/<article\b[^>]*class="[^"]*\bumami-card\b/g) || [];
      if (cards.length && firstCardMs === undefined && !html.includes('mcp-asset:')) {
        firstCardMs = elapsed();
        firstCardBytes = delivered;
      }
      finalCards = cards.length;
      finalFields = Object.values(metadata.tree[0]?.slots || {}).flat()
        .filter(node => node.component === 'openui_content:field').length;
    },
  });

  try {
    // Never block the producer on a card, a bootstrap or a Drupal request.
    // The absolute schedule prevents parser work from stretching the stream.
    while (delivered < sourceBytes) {
      const next = Math.min(delivered + chunkSize, sourceBytes);
      const due = next * 1000 / bytesPerSecond;
      if (due > elapsed()) await delay(due - elapsed());
      delivered = next;
      if (delivered === sourceBytes) break;
      void renderer.update(program.slice(0, delivered), { streaming: true });
    }
    const finalSourceMs = elapsed();
    await renderer.update(program, { streaming: false });
    while (state.busy && elapsed() < finalSourceMs + 30000) await delay(10);
    assert.ok(!state.busy, 'Timed out waiting for final native rendering.');
    assert.equal(state.error, '');
    assert.equal(finalCards, 2, 'Expected both native recipe cards.');
    assert.equal(finalFields, 6, 'Expected servings, prep and cooking time for each card.');
    assert.ok(firstCardMs !== undefined, 'No native card with resolved assets arrived.');
    return {
      mode: 'fixed-rate playback', bytesPerSecond, sourceBytes, firstCardBytes,
      firstCardMs: Math.round(firstCardMs), finalSourceMs: Math.round(finalSourceMs),
      firstCardBeforeFinalSource: firstCardBytes < sourceBytes && firstCardMs < finalSourceMs,
      nativeRenders, finalCards, finalFields,
    };
  } finally { renderer.dispose(); }
}

const client = new Client({ name: 'Umami streaming check', version: '1' }, {
  capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
});
try {
  await client.connect(new StreamableHTTPClientTransport(endpoint, { requestInit: { redirect: 'error' } }));
  const catalog = await client.callTool({ name: 'openui_umami_catalog', arguments: {} });
  assert.ok(!catalog.isError && Array.isArray(catalog.structuredContent?.recipes), 'Could not load the Drupal catalog.');
  const selected = quickMains(catalog.structuredContent.recipes);
  assert.equal(selected.length, 2, 'The stock site needs two quick mains for four people.');
  const program = recipeProgram(...selected, true);
  let passed = true;
  for (const rate of [400, 1000]) {
    const report = await measure(client, program, rate);
    console.log(JSON.stringify(report));
    passed &&= report.firstCardBeforeFinalSource;
  }
  if (flags.includes('--assert')) assert.ok(passed, 'A recipe card must render before final source at both rates.');
} finally { await client.close(); }
