// Local, read-only MCP Apps example for a trusted generated Umami demo site.
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { build } from 'esbuild';
import { dinnerPicker } from './picker.mjs';

if (!process.argv[2]) throw new Error('Supply the path to your generated Umami demo site.');
// The launcher supplies a checked port. Standalone runs use a free port.
const hostPort = process.argv[3] === undefined ? 0 : Number(process.argv[3]);
if (process.argv[3] !== undefined && (!Number.isInteger(hostPort) || hostPort < 1024 || hostPort > 65535)) {
  throw new Error('Choose a local host port from 1024 through 65535.');
}
const root = realpathSync(process.argv[2]);
const site = JSON.parse(readFileSync(join(root, 'private/site.json'), 'utf8'));
const drush = join(root, 'vendor/drush/drush/drush.php');
if (site.mcp !== true || !Number.isInteger(site.port) || site.port < 1024 || site.port > 65535 ||
    site.base_url !== 'http://127.0.0.1:' + site.port || !existsSync(drush) ||
    !existsSync(join(root, 'private/site.sqlite')) || !existsSync(join(root, 'web/core/lib/Drupal.php'))) {
  throw new Error('Expected a local Umami demo site with MCP enabled.');
}

const openTool = 'tool_api__component_composer_open';
const editTool = 'tool_api__component_composer_edit';
const changesTool = 'tool_api__component_composer_changes';
const viewerFields = new Map([
  ['tool_api__component_composer_start', ['theme']],
  ['tool_api__component_composer_preview', ['session_id', 'composition']],
  ['tool_api__component_composer_asset', ['session_id', 'asset_id', 'offset']],
]);
const only = (object, fields) => Object.keys(object).every(key => fields.includes(key));
const viewerType = 'text/html;profile=mcp-app';
const client = new Client({ name: 'Local Umami host', version: '1.0.0' }, {
  capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [viewerType] } } },
});
const call = (name, args = {}) => client.callTool({ name, arguments: args });

// Build the examples from the published recipes the demo account can read.
// Use only numeric catalog IDs in OpenUI. Titles stay in the sidebar.
function examples(catalog) {
  const available = catalog.filter(r => /^[1-9]\d*$/.test(r.entity_id) && r.ingredients?.length);
  const preference = r => /pasta bake/i.test(r.title) ? 0 : /watercress soup/i.test(r.title) ? 1 : 2;
  const pair = available.sort((a, b) => preference(a) - preference(b)).slice(0, 2);
  if (pair.length < 2) throw new Error('The demo needs two readable recipes with ingredients.');
  const recipes = pair.map(r => ({ title: r.title, prep: r.preparation_minutes, cook: r.cooking_minutes }));
  const node = r => ({ entity_type: 'node', entity_id: String(r.entity_id) });
  const [left, right] = pair.map(node);
  const card = node => 'DrupalComponent("openui_content:entity", ' +
    JSON.stringify({ ...node, view_mode: 'card' }) + ', {})';
  const ingredients = node => 'DrupalComponent("openui_content:field", ' +
    JSON.stringify({ ...node, field_name: 'field_ingredients', view_mode: 'full' }) + ', {})';
  const cards = ['leftCard = ' + card(left), 'rightCard = ' + card(right)];
  const compare = ask => [
    ask ? 'root = Page([cards, layout, toggle, ask])' : 'root = Page([cards, layout, toggle])',
    '$show = false',
    'layout = $show ? details : collapsed',
    'toggle = Button($show ? "Hide ingredients" : "Show ingredients", @Set($show, !$show))',
    ...(ask ? ['ask = Button("Which recipe takes less preparation?", @ToAssistant("Which recipe takes less preparation?"))'] : []),
    'cards = DrupalComponent("openui_content:columns", {}, {"first":[leftCard],"second":[rightCard]})',
    'collapsed = DrupalComponent("openui_content:columns", {}, {})',
    'details = DrupalComponent("openui_content:columns", {}, {"first":[leftItems],"second":[rightItems]})',
    ...cards,
    'leftItems = ' + ingredients(left),
    'rightItems = ' + ingredients(right),
  ].join('\n');
  const first = 'root = Page([leftCard, rightCard])\n' + cards[0] + '\n';
  const quiche = available.find(r => /quiche/i.test(r.title) && !pair.includes(r));
  const patch = recipe => 'leftCard = ' + card(recipe) + '\nleftItems = ' + ingredients(recipe);
  return {
    interactive: { title: 'Compare two recipes', recipes, program: compare(true) },
    partial: { title: 'One preview, two Drupal cards', recipes, first, program: first + cards[1] },
    editable: { title: 'Keep your favourites', recipes: [], program: compare(false) },
    patches: quiche && preference(pair[0]) === 0 && preference(pair[1]) === 1
      ? [patch(node(quiche)), patch(left)] : null,
  };
}

async function start() {
  await client.connect(new StdioClientTransport({
    command: 'php',
    args: ['-d', 'memory_limit=512M', drush, '--root=' + join(root, 'web'), '--uri=' + site.base_url, 'mcp:server', 'umami_demo'],
    cwd: root,
    stderr: 'inherit',
  }));
  const { tools } = await client.listTools();
  const uri = tools.find(tool => tool.name === openTool)?._meta?.ui?.resourceUri;
  if (uri !== 'ui://drupal/component-composer') throw new Error('Build the optional OpenUI MCP viewer and clear Drupal caches.');
  const { contents } = await client.readResource({ uri });
  const html = contents.find(item => item.mimeType === viewerType)?.text;
  if (!html) throw new Error('The Drupal MCP viewer resource is unavailable.');
  const catalog = await call('openui_umami_catalog');
  if (catalog.isError || !catalog.structuredContent?.recipes) throw new Error('The Umami catalog is unavailable.');
  const { partial, interactive, editable, patches } = examples(catalog.structuredContent.recipes);
  const picker = dinnerPicker(catalog.structuredContent.recipes);
  const enabled = !!patches && tools.some(tool => tool.name === editTool);
  // Only this host's opt-in viewers can receive a patch. Never accept OpenUI
  // or a target recipe from the browser, even when it knows the local nonce.
  const sessions = new Map();
  function sessionFor(id) {
    const session = sessions.get(id);
    if (session?.expires > Date.now()) return session;
    sessions.delete(id);
  }
  const nonce = randomBytes(24).toString('hex');
  const document = readFileSync(new URL('./host.html', import.meta.url));
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('./host.js', import.meta.url))],
    bundle: true, minify: true, write: false, target: 'es2022',
    define: { nonce: JSON.stringify(nonce) },
  });

  // Keep the browser on this process's origin. Never expose a general MCP proxy.
  let origin;
  const server = createServer(async (req, res) => {
    const finish = (status, body, type = 'text/plain') => {
      res.writeHead(status, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
      });
      res.end(body);
    };
    const send = data => finish(200, JSON.stringify(data), 'application/json');
    const deny = () => finish(403, 'Denied');
    try {
      if ('http://' + req.headers.host !== origin) return deny();
      if (req.method === 'GET') {
        if (['/', '/partial', '/edits', '/picker'].includes(req.url)) return finish(200, document, 'text/html');
        if (req.url === '/host.js' && req.headers['sec-fetch-site'] === 'same-origin') {
          return finish(200, bundle.outputFiles[0].contents, 'text/javascript');
        }
        return finish(404, 'Not found');
      }
      if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-openui-test'] !== nonce ||
          req.headers['content-type'] !== 'application/json') return deny();
      let raw = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > 65536) return deny();
      }
      let payload;
      try { payload = JSON.parse(raw); }
      catch { return deny(); }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return deny();
      if (req.url === '/edit') {
        const { session_id, revision } = payload;
        const session = sessionFor(session_id);
        if (!session || session.waiting || revision !== session.revision ||
            !only(payload, ['session_id', 'revision'])) return deny();
        session.waiting = true;
        const result = await call(editTool, { session_id, revision, patch: patches[revision % 2] });
        if (result.isError) session.waiting = false;
        return send({ staged: !result.isError });
      }
      if (req.url === '/call') {
        const args = payload.arguments;
        if (!only(payload, ['name', 'arguments']) || !args || typeof args !== 'object' || Array.isArray(args)) return deny();
        if (payload.name === changesTool) {
          const session = sessionFor(args.session_id);
          if (!session || !only(args, ['session_id', 'revision', 'decision', 'token']) ||
              !Number.isSafeInteger(args.revision) || args.revision < 0) return deny();
          if (args.decision !== undefined || args.token !== undefined) {
            if (!session.waiting || !['accept', 'reject'].includes(args.decision) ||
                typeof args.token !== 'string' || !/^[a-f0-9]{48}$/.test(args.token)) return deny();
          }
          const result = await call(changesTool, args);
          const revision = result._meta?.ui?.revision;
          if (!result.isError && session.waiting && (revision === session.revision + 1 ||
              (args.decision === 'reject' && revision === session.revision))) {
            session.revision = revision;
            session.waiting = false;
          }
          return send(result);
        }
        const fields = viewerFields.get(payload.name);
        if (!fields || !only(args, fields)) return deny();
        return send(await call(payload.name, args));
      }
      if (typeof payload.partial !== 'boolean' || !only(payload, ['partial', 'edits', 'picker']) ||
          Object.values(payload).some(value => typeof value !== 'boolean') ||
          Object.values(payload).filter(Boolean).length > 1) return deny();
      const example = payload.picker ? picker : payload.edits ? editable : payload.partial ? partial : interactive;
      if (!example || (payload.edits && !enabled)) return req.url === '/setup' ? send({ unavailable: true }) : deny();
      if (req.url === '/setup') return send({ html, site: site.base_url, ...example });
      if (req.url === '/open') {
        const result = await call(openTool, {
          title: example.title, program: example.program, ...(payload.edits ? { editable: true } : {}),
        });
        const ui = result._meta?.ui;
        if (payload.edits && !result.isError && ui?.editable === true && typeof ui.session_id === 'string' && ui.session_id) {
          if (sessions.size >= 32) sessions.delete(sessions.keys().next().value);
          sessions.set(ui.session_id, { revision: 0, waiting: false, expires: Date.now() + 600000 });
        }
        return send(result);
      }
      return deny();
    }
    catch {
      finish(500, 'The local MCP request failed.');
    }
  });
  server.listen(hostPort, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  console.log('Compare recipes     %s/', origin);
  console.log('Dinner picker       %s/picker', origin);
  console.log('Incremental preview %s/partial', origin);
  console.log('Edit a comparison   %s/edits', origin);
  console.log('Press Ctrl+C to stop the local host.');
  const stop = () => {
    server.close();
    server.closeAllConnections();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await once(server, 'close');
}

try {
  await start();
}
finally {
  await client.close();
}
