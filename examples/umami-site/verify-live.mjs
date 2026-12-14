/** Opt-in proof of real Drupal AI generation through the public HTTP consumer. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { createDrupalRenderer, createHttpTransport } from '@drupal/openui/renderer';
import { createHttpGenerator } from '../../modules/openui_umami/ui/http.js';

const argument = (name) => {
  const index = process.argv.indexOf(name);
  if (index < 0) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`Supply a value for ${name}.`);
  return value;
};
if (!process.argv.includes('--live')) {
  throw new Error('This check makes two real model requests. Run with --live and --credentials /path/to/demo-credentials.json.');
}
const file = argument('--credentials');
const credentials = file ? JSON.parse(await readFile(file, 'utf8')) : {
  base_url: process.env.DRUPAL_BASE_URL,
  username: process.env.DRUPAL_USERNAME,
  password: process.env.DRUPAL_PASSWORD,
};
const base = new URL(credentials.base_url || 'http://127.0.0.1:8920');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) || !['http:', 'https:'].includes(base.protocol)
  || base.username || base.password || base.search || base.hash || !credentials.username || !credentials.password) {
  throw new Error('Supply demo-account credentials and a loopback Drupal URL.');
}
const url = (suffix) => new URL(base.pathname.replace(/\/$/, '') + suffix, base);
const login = await fetch(url('/user/login?_format=json'), {
  method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: credentials.username, pass: credentials.password }),
});
assert.ok(login.ok, 'The demo account must be able to sign in.');
const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
const session = await login.json();
assert.ok(cookie && session.csrf_token, 'Drupal must return an authenticated session and CSRF token.');
const authenticatedFetch = (input, options = {}) => fetch(input, {
  ...options, redirect: 'error', signal: options.signal || AbortSignal.timeout(180000),
  headers: { ...options.headers, Cookie: cookie },
});
const transport = createHttpTransport({ endpoint: url('/openui/umami/render'), token: session.csrf_token, fetch: authenticatedFetch });
const boot = await transport.start({});
assert.ok(boot.generation?.configured, 'Configure a default Chat provider and model in Drupal AI first.');
assert.equal(boot.generation.test_fixture, false, 'A deterministic fixture is not live-model proof. No generation request was made.');
// Obtain canonical URLs from the same access-checked catalog shown to this
// account. A nonempty link map alone cannot prove each result is navigable.
const page = await authenticatedFetch(url('/recipes'));
assert.ok(page.ok, 'The signed-in recipes page must be available.');
const document = new JSDOM(await page.text());
const settings = document.window.document.querySelector('script[data-drupal-selector="drupal-settings-json"]');
assert.ok(settings, 'The recipes page must provide its Drupal settings.');
let recipes = JSON.parse(settings.textContent).openuiUmami?.catalog?.recipes;
// Personalized blocks can arrive in BigPipe replacements after the initial
// settings tag. Inspect JSON settings commands only; never execute page code.
for (const script of document.window.document.querySelectorAll('script[type="application/vnd.drupal-ajax"]')) {
  if (!script.textContent.trim()) continue;
  const commands = JSON.parse(script.textContent);
  assert.ok(Array.isArray(commands), 'BigPipe replacements must contain JSON commands.');
  for (const command of commands) {
    if (command.command === 'settings' && command.settings?.openuiUmami?.catalog?.recipes) {
      recipes = command.settings.openuiUmami.catalog.recipes;
    }
  }
}
document.window.close();
assert.ok(recipes && Object.keys(recipes).length >= 2, 'The Ask this site block must expose at least two readable recipes.');
const generate = createHttpGenerator({ endpoint: url('/openui/umami/generate'), token: session.csrf_token, fetch: authenticatedFetch });
const componentIds = (tree) => tree.flatMap((node) => [node.component, ...Object.values(node.slots || {}).flatMap(componentIds)]);
const entityIds = (tree) => [...new Set(tree.flatMap((node) => [
  ...(['openui_content:entity', 'openui_content:field'].includes(node.component) ? [String(node.props.entity_id)] : []),
  ...Object.values(node.slots || {}).flatMap(entityIds),
]))];
const report = {
  checked_at: new Date().toISOString(),
  provider: boot.generation.provider,
  model: boot.generation.model,
  test_fixture: false,
  surface: 'Drupal HTTP with shared OpenUI renderer and native assets',
  runs: [],
};

async function run(prompt, context) {
  let state, firstPreview, firstCardPreview, finalReceived, previews = 0, events = 0, source = '', assets = 0, upstreamCard = false;
  let displayed;
  let latestSourceBytes = 0, firstCardSourceBytes;
  const snapshots = new Set();
  const started = performance.now();
  const renderer = createDrupalRenderer({
    transport: { ...transport, async asset(args) { assets++; return transport.asset(args); } },
    onState(value) { state = value; },
    onPreview(html, metadata) {
      assert.match(html, /umami-card/);
      assert.doesNotMatch(html, /mcp-asset:/, 'Native attached assets must be materialized.');
      assert.ok(Array.isArray(metadata.tree), 'The renderer must supply the displayed native tree.');
      displayed = { html, tree: metadata.tree, navigation: metadata.navigation };
      previews++;
      firstPreview ??= performance.now() - started;
      if (firstCardPreview === undefined && /<article\b[^>]*class="[^"]*\bumami-card\b/.test(html)) {
        firstCardPreview = performance.now() - started;
        firstCardSourceBytes = latestSourceBytes;
      }
      upstreamCard = /<(?:article|div)\b[^>]*class="[^"]*\bumami-card\b/.test(html);
    },
  });
  try {
    for await (const event of generate({ prompt, context, signal: AbortSignal.timeout(180000) })) {
      if (event.type === 'error') throw new Error(event.message);
      if (event.type === 'source') {
        events++;
        latestSourceBytes = Buffer.byteLength(event.source);
        snapshots.add(createHash('sha256').update(event.source).digest('hex'));
        // Keep consuming the provider while the renderer coalesces snapshots.
        void renderer.update(event.source, { streaming: true });
      }
      if (event.type === 'done') {
        source = event.source;
        latestSourceBytes = Buffer.byteLength(source);
        finalReceived = performance.now() - started;
        await renderer.update(source, { streaming: false });
      }
    }
    assert.ok(source, 'The provider must finish with OpenUI source.');
    const deadline = performance.now() + 30000;
    while (state?.busy && performance.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(state && !state.busy && !state.streaming, 'The final native render must finish.');
    assert.equal(state.error, '', 'The complete model response must pass the OpenUI parser and Drupal validation.');
    assert.ok(previews > 0, 'At least one native preview must render.');
    assert.ok(displayed, 'A validated native composition must be displayed.');
    const tree = displayed.tree;
    const ids = entityIds(tree);
    assert.ok(ids.length >= 2, 'The request must produce at least two real Drupal recipes.');
    const fields = Object.fromEntries(ids.map((id) => [id, []]));
    const collectFields = (nodes) => nodes.forEach((node) => {
      if (node.component === 'openui_content:field') fields[String(node.props.entity_id)].push(node.props.field_name);
      Object.values(node.slots || {}).forEach(collectFields);
    });
    collectFields(tree);
    if (context.mode === 'comparison') {
      assert.ok(componentIds(tree).includes('openui_content:columns'), 'A comparison must use the native column layout.');
      for (const id of context.entity_ids) {
        for (const field of ['field_preparation_time', 'field_cooking_time', 'field_ingredients']) {
          assert.ok(fields[id]?.includes(field), `The displayed comparison must include ${field} for recipe ${id}.`);
        }
      }
    }
    assert.ok(upstreamCard && componentIds(tree).includes('openui_content:entity'), 'The answer must render the installed Umami recipe card.');
    if (context.entity_ids) assert.deepEqual([...ids].sort(), [...context.entity_ids].sort(), 'The comparison must keep the recipes from the prior answer.');
    assert.ok(displayed.navigation && Object.keys(displayed.navigation).length > 0, 'The displayed recipes must have approved native links.');
    for (const [id, target] of Object.entries(displayed.navigation)) {
      const link = new URL(target);
      assert.equal(link.origin, base.origin, 'Approved recipe links must stay on the Drupal site.');
      assert.equal(id, createHash('sha256').update(target).digest('hex'), 'Navigation identifiers must match the server-approved canonical URLs.');
    }
    for (const id of ids) {
      assert.ok(recipes[id], 'Every displayed recipe must belong to the readable catalog.');
      const target = new URL(recipes[id].url, base).href;
      const linkId = createHash('sha256').update(target).digest('hex');
      assert.equal(displayed.navigation[linkId], target, `Recipe ${id} must retain its approved canonical URL.`);
      assert.ok(displayed.html.includes(`data-openui-link="${linkId}"`), `Recipe ${id} must have an actionable native link in the displayed HTML.`);
    }
    const result = {
      mode: context.mode, source_events: events, native_previews: previews, asset_reads: assets,
      first_preview_ms: Math.round(firstPreview), generation_finished_ms: Math.round(finalReceived),
      native_preview_before_completion: firstPreview < finalReceived,
      first_card_preview_ms: firstCardPreview === undefined ? null : Math.round(firstCardPreview),
      card_visible_before_completion: firstCardPreview !== undefined && firstCardPreview < finalReceived,
      distinct_source_snapshots: snapshots.size,
      source_bytes_when_first_card_visible: firstCardSourceBytes ?? null,
      card_visible_before_full_source: firstCardSourceBytes !== undefined && firstCardSourceBytes < Buffer.byteLength(source),
      native_umami_card_rendered: upstreamCard,
      source_bytes: Buffer.byteLength(source), source_sha256: createHash('sha256').update(source).digest('hex'),
      component_ids: [...new Set(componentIds(tree))], entity_ids: ids,
      comparison_fields: fields,
      composition_sha256: createHash('sha256').update(JSON.stringify(tree)).digest('hex'),
      approved_recipe_links: ids.length,
    };
    report.runs.push(result);
    console.log(JSON.stringify(result));
    return ids;
  } finally { renderer.dispose(); }
}

try {
  const ids = await run('Show me two quick dinners for four people from this site.', { mode: 'discovery' });
  await run('Compare these two recipes side by side. Include each recipe’s preparation time, cooking time and ingredients using the native fields.', { mode: 'comparison', entity_ids: ids.slice(0, 2) });
  assert.notEqual(report.runs[0].composition_sha256, report.runs[1].composition_sha256, 'The follow-up must display a different composition from discovery.');
  assert.ok(report.runs.every((run) => run.card_visible_before_completion && run.card_visible_before_full_source && run.distinct_source_snapshots > 1), 'Both requests must show a native recipe card while the source is still arriving, not just before a delayed done event.');
  report.passed = true;
  console.log('PASS: two real Drupal AI responses, native rendering before completion, and a grounded follow-up comparison.');
} catch (error) {
  report.passed = false;
  throw error;
} finally {
  const destination = argument('--report');
  if (destination) await writeFile(destination, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
}
