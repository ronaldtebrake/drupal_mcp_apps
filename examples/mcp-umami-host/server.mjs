import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { build } from 'esbuild';
import { createAnswers } from './answers.mjs';
import { library, promptOptions } from '@drupal/openui/spec';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureIndex = process.argv.indexOf('--fixture');
const fixture = fixtureIndex >= 0 ? JSON.parse(await readFile(process.argv[fixtureIndex + 1], 'utf8')) : null;
const base = new URL(fixture?.base_url || process.env.DRUPAL_BASE_URL || 'http://127.0.0.1:8920');
const username = fixture?.username || process.env.DRUPAL_USERNAME;
const password = fixture?.password || process.env.DRUPAL_PASSWORD;
const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);
if (!username || !password || !loopback.has(base.hostname) || !['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error('Configure server-held credentials and a loopback Drupal URL.');
const path = (suffix) => new URL(base.pathname.replace(/\/$/, '') + suffix, base);
const port = Number(process.env.PORT || 8921);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Use an unprivileged local port.');
const output = await build({ absWorkingDir: resolve(here, '../..'), entryPoints: [resolve(here, 'browser.js')], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', write: false, minify: true });
const script = output.outputFiles[0].text;
let session;
async function cookie() {
  if (!session) session = fetch(path('/user/login?_format=json'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: username, pass: password }), redirect: 'error',
  }).then(async (response) => {
    if (!response.ok) throw new Error('Drupal login failed.');
    const cookies = response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
    if (!cookies) throw new Error('Drupal did not return a session.');
    // Consume the login JSON without exposing its tokens to the browser.
    await response.arrayBuffer();
    return cookies;
  }).catch((error) => { session = null; throw error; });
  return session;
}
const answers = createAnswers();
// OpenUI's own prompt generator uses the same component definitions as the
// renderer and CLI app. Users may copy it to a model of their choice.
const instructions = library.prompt(promptOptions);
const allowedTools = new Set(['openui_umami_catalog', 'openui_umami_open', 'openui_umami_render']);
// Never let the key-free host spend a site's configured AI budget by default.
const allowAi = process.argv.includes('--drupal-ai');
if (allowAi) allowedTools.add('openui_umami_generate');
// Optional, explicitly requested local inference. No provider, network model
// download or credentials. The normal judge installation never imports it.
const modelIndex = process.argv.indexOf('--gguf');
if (modelIndex >= 0 && !process.argv[modelIndex + 1]) throw new Error('Provide a local GGUF model path.');
const local = modelIndex < 0 ? null
  : await (await import('./local-model.mjs')).loadLocalModel(process.argv[modelIndex + 1]);
let generating = false;
function allowRpc(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) return false;
  if (['initialize', 'notifications/initialized', 'notifications/cancelled', 'ping', 'tools/list'].includes(message.method)) return true;
  if (message.method === 'tools/call') return allowedTools.has(message.params?.name);
  return message.method === 'resources/read' && message.params?.uri === 'ui://drupal/openui-umami';
}
const server = createServer(async (req, res) => {
  try {
    const authority = new URL('http://' + (req.headers.host || ''));
    if (!loopback.has(authority.hostname) || authority.username || authority.password || authority.pathname !== '/' || authority.search || authority.hash || (req.headers.origin && req.headers.origin !== authority.origin) || req.headers['sec-fetch-site'] === 'cross-site') {
      res.writeHead(403); res.end('Local same-origin requests only.'); return;
    }
    const url = new URL(req.url, authority);
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
    if (local && req.method === 'POST' && url.pathname === '/compare') {
      if (req.headers.origin !== authority.origin || req.headers['x-openui-viewer'] !== '1') {
        res.writeHead(403).end(); return;
      }
      if (generating) { res.writeHead(409).end(); return; }
      generating = true;
      const controller = new AbortController();
      res.on('close', () => controller.abort());
      const timer = setTimeout(() => controller.abort(), 120000);
      try {
        const chunks = [];
        let length = 0;
        for await (const chunk of req) {
          length += chunk.length;
          if (length > 16000) { res.writeHead(413).end(); return; }
          chunks.push(chunk);
        }
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        await local(data, controller.signal, text => res.write(text));
        res.end();
      } catch {
        if (!res.headersSent) res.writeHead(400).end();
        else res.destroy();
      } finally { clearTimeout(timer); generating = false; }
      return;
    }
    if (req.method === 'GET' && url.pathname === '/instructions') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(instructions); return;
    }
    if (req.method === 'POST' && url.pathname === '/answer') {
      const ticket = req.headers['x-openui-answer'];
      const args = typeof ticket === 'string' && answers.take(ticket);
      res.writeHead(args ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(args || {}));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/') {
      const page = await readFile(resolve(here, 'index.html'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(local ? page.replace('<body>', '<body data-local-model>') : page);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/host.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(script); return; }
    if (url.pathname !== '/mcp' || !['GET', 'POST', 'DELETE'].includes(req.method)) { res.writeHead(404); res.end(); return; }
    let body, message;
    if (req.method === 'POST') {
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > 131072) throw new Error('Request too large.'); chunks.push(chunk); }
      body = Buffer.concat(chunks).toString('utf8');
      message = JSON.parse(body);
      if (!allowRpc(message)) { res.writeHead(403); res.end('Umami methods only.'); return; }
    }
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Cookie: await cookie() };
    for (const name of ['mcp-session-id', 'mcp-protocol-version', 'last-event-id']) if (req.headers[name]) {
      const value = req.headers[name];
      if (typeof value !== 'string' || value.length > 200 || /[\r\n]/.test(value)) throw new Error('Invalid protocol header.');
      headers[name] = value;
    }
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    const upstream = await fetch(path('/mcp'), { method: req.method, headers, body, redirect: 'error', signal: abort.signal });
    // Filter discovery as well as dispatch. Drupal returns JSON for discovery
    // and opening the app. Leave streaming responses on the raw transport.
    const list = message?.method === 'tools/list';
    const open = message?.method === 'tools/call' && message.params.name === 'openui_umami_open';
    if (list && upstream.ok && !upstream.headers.get('content-type')?.includes('application/json')) {
      await upstream.body?.cancel();
      throw new Error('Unsupported tool listing response.');
    }
    if ((list || open) && upstream.ok && upstream.headers.get('content-type')?.includes('application/json')) {
      const response = await upstream.json();
      const result = response.result;
      if (list && result?.tools) result.tools = result.tools.filter((tool) => allowedTools.has(tool.name));
      if (open && result && !result.isError) {
        const ui = result._meta?.ui;
        if (ui && !allowAi) ui.generation = { configured: false };
        if (ui?.agent_program && !req.headers['x-openui-viewer']) {
          const ticket = answers.add({ program: ui.agent_program, question: ui.question });
          if (ticket) result.content.push({ type: 'text', text: 'If your client cannot display MCP Apps, open this one-use preview on this computer within ten minutes: http://127.0.0.1:' + port + '/#answer=' + ticket });
        }
      }
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(response)); return;
    }
    const outgoing = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    for (const name of ['content-type', 'mcp-session-id', 'mcp-protocol-version']) if (upstream.headers.get(name)) outgoing[name] = upstream.headers.get(name);
    res.writeHead(upstream.status, outgoing);
    if (upstream.body) Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
    else res.end();
  } catch {
    if (!res.headersSent) { res.writeHead(502, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'The local umami MCP request failed.' })); }
    else res.destroy();
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Umami MCP host ready at http://127.0.0.1:${port}`));
