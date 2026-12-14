import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
import { forwardUmamiTools } from './forward.js';
import { createUmamiBrowserLinks } from './links.js';
import { createEditor } from './editor.js';
import { sendAnswer } from './program.js';

const status = document.getElementById('status'), details = document.querySelector('details');
const progress = new URLSearchParams(location.search).get('progress') !== 'off';
document.getElementById('capability').textContent = progress ? 'Partial inputs enabled' : 'Final input only';
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && details.open) { details.open = false; details.querySelector('summary').focus(); }
});
document.addEventListener('click', (event) => { if (!details.contains(event.target)) details.open = false; });
if (!progress) {
  const link = document.getElementById('progress');
  link.href = '/';
  link.textContent = 'Restore streaming';
}
const client = new Client({ name: 'Local OpenUI host', version: '1.0.0' }, {
  capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
});
const transport = new StreamableHTTPClientTransport(new URL('/mcp', location.href), {
  requestInit: { headers: { 'X-OpenUI-Viewer': '1' } },
});
const warning = document.getElementById('warning');
const editor = createEditor(openAnswer, { progress });
const local = document.getElementById('local'), generate = document.getElementById('generate');
const modelStatus = document.getElementById('model-status');
const ask = document.getElementById('ask'), again = document.getElementById('again');
const localModel = document.body.hasAttribute('data-local-model');
function showQuestion(visible) {
  local.hidden = !localModel || !visible;
  again.hidden = !localModel || visible;
}
let liveRequest;
showQuestion(true);
again.onclick = () => { showQuestion(true); ask.focus(); ask.select(); };
local.onsubmit = event => {
  event.preventDefault();
  if (liveRequest) { liveRequest.abort(); return; }
  const question = ask.value.trim();
  if (question) void openAnswer({ question }, 'local');
};
// No host credentials, network or parent access in either sandbox. Drupal's
// authorized CSS, scripts and media are materialized as self-contained assets.
const policy = "default-src 'none'; script-src 'unsafe-inline' blob: data:; style-src 'unsafe-inline' blob: data:; img-src blob: data:; font-src blob: data:; frame-src 'self' blob: about:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
let bridge, appDocument, invocation;
function report(error) {
  warning.textContent = error.message || 'The local MCP connection failed.';
  warning.hidden = false;
  details.dataset.state = 'error';
  status.textContent = 'Check the local Drupal connection.';
}
async function call(name, args) {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw new Error(result.content?.find((item) => item.type === 'text')?.text || 'Drupal could not open Umami.');
  return result;
}

// Preload the app before the model writes tool arguments. Forward the actual
// token stream as cumulative partial input. There is no replay timer here.
async function askLocal(app, question, signal) {
  const request = liveRequest = new AbortController();
  const stop = AbortSignal.any([signal, request.signal]);
  editor.busy(true);
  ask.readOnly = true;
  generate.disabled = false;
  generate.textContent = 'Stop generation';
  modelStatus.textContent = 'Reading Drupal recipes…';
  try {
    const catalog = await call('openui_umami_catalog', {});
    const recipes = catalog.structuredContent.recipes.map(({ entity_id, title, categories, servings,
      preparation_minutes, cooking_minutes, total_minutes }) =>
      ({ entity_id, title, categories, servings, preparation_minutes, cooking_minutes, total_minutes }));
    stop.throwIfAborted();
    if (progress) await app.sendToolInputPartial({ arguments: { question, program: '' } });
    modelStatus.textContent = 'Generating on this device…';
    const response = await fetch('/compare', {
      method: 'POST', signal: stop, redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'X-OpenUI-Viewer': '1' },
      body: JSON.stringify({ recipes, question }),
    });
    if (!response.ok) throw new Error('The local model is unavailable or busy. Please retry.');
    let program = '';
    try {
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        program += value;
        if (progress) await app.sendToolInputPartial({ arguments: { question, program } });
      }
    } catch (error) {
      stop.throwIfAborted();
      throw new Error('The model did not finish a valid comparison. Name two recipes from this site and try again.', { cause: error });
    }
    if (!program.trim()) throw new Error('The local model returned no OpenUI. Please retry.');
    stop.throwIfAborted();
    const args = { question, program };
    await app.sendToolInput({ arguments: args });
    const result = await call('openui_umami_open', args);
    stop.throwIfAborted();
    await app.sendToolResult(result);
    stop.throwIfAborted();
    editor.showAnswer(args, 'local');
    showQuestion(false);
    modelStatus.textContent = '';
  } catch (error) {
    if (!signal.aborted) {
      modelStatus.textContent = request.signal.aborted ? 'Generation stopped.' : 'Generation failed.';
      await app.sendToolCancelled({ reason: 'Local generation stopped.' });
      if (signal.aborted) return;
      editor.resetAnswer();
      if (!request.signal.aborted) {
        warning.textContent = error.message || 'The model could not finish this comparison.';
        warning.hidden = false;
      }
    }
  } finally {
    if (liveRequest === request) {
      liveRequest = null;
      ask.readOnly = false;
      generate.textContent = 'Ask local model';
      editor.busy(false);
    }
  }
}

// Each call gets its own app instance, just as a new tool call in a chat does.
async function openAnswer(args, origin = '') {
  editor.busy(true);
  generate.disabled = true;
  modelStatus.textContent = '';
  warning.hidden = true;
  try {
    const result = origin === 'local' ? null : await call('openui_umami_open', args);
    invocation?.abort();
    invocation = new AbortController();
    const { signal } = invocation;
    await bridge?.close();
    const previous = document.getElementById('app');
    const frame = document.createElement('iframe');
    frame.id = 'app';
    frame.title = 'Drupal umami MCP App';
    frame.sandbox = 'allow-scripts';
    previous.replaceWith(frame);
    const links = createUmamiBrowserLinks(window.location);
    let notifications = 0;
    bridge = new AppBridge(null, { name: 'Local Drupal Umami host', version: '1.0.0' }, { serverTools: {}, openLinks: {} });
    bridge.onopenlink = links.handle;
    forwardUmamiTools(bridge, client, { progress, observe(event) {
      if (signal.aborted) return;
      if (event.type === 'result' && event.name === 'openui_umami_render') links.remember(event.result);
      if (event.type === 'progress') status.textContent = 'Received ' + ++notifications + ' Drupal AI updates';
      if (event.type === 'call' && event.name === 'openui_umami_generate') { notifications = 0; status.textContent = 'Drupal AI generation requested'; }
      if (event.type === 'result' && event.name === 'openui_umami_generate') status.textContent = notifications ? 'Generation complete · ' + notifications + ' progress updates' : 'Generation complete · final result only';
    } });
    bridge.oninitialized = async () => {
      if (signal.aborted) return;
      details.dataset.state = 'ready';
      status.textContent = 'Connected to Drupal over MCP';
      try {
        if (origin === 'local') return await askLocal(bridge, args.question, signal);
        // Only the editor replays completed source. A received agent answer
        // is delivered exactly once, never passed off as a live model stream.
        const playback = origin === 'editor' && progress;
        const interval = args.program?.length > 1200 ? 380 : 720;
        await sendAnswer(bridge, args, result, { signal, playback, pause: () => new Promise((resolve) => setTimeout(resolve, interval)) });
      } catch (error) { if (!signal.aborted) report(error); }
    };
    bridge.onsizechange = ({ height }) => {
      if (Number.isFinite(height)) frame.style.height = Math.min(14000, Math.max(300, Math.ceil(height))) + 'px';
    };
    await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
    showQuestion(!origin || origin === 'local');
    if (origin === 'local') document.getElementById('context').hidden = true;
    else editor.showAnswer(args, origin);
    // Only the host can cancel inference. Avoid a second, renderer-only Stop.
    frame.srcdoc = origin === 'local'
      ? appDocument.replace('data-openui-hosted', 'data-openui-hosted data-host-cancel')
      : appDocument;
    return true;
  } catch (error) { report(error); return false; }
  finally { editor.busy(false); generate.disabled = false; }
}

async function start() {
  await client.connect(transport);
  const { tools } = await client.listTools();
  const opener = tools.find((tool) => tool.name === 'openui_umami_open');
  const uri = opener?._meta?.ui?.resourceUri;
  if (uri !== 'ui://drupal/openui-umami') throw new Error('Enable OpenUI Umami MCP App and grant the demo role access.');
  const resource = await client.readResource({ uri });
  const html = resource.contents.find((item) => item.mimeType === 'text/html;profile=mcp-app')?.text;
  if (typeof html !== 'string') throw new Error('Drupal did not return an MCP App resource.');
  appDocument = html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">');
  const catalog = await call('openui_umami_catalog', {});
  if (!catalog.structuredContent?.recipes?.length) throw new Error('Drupal returned no readable recipes for this account.');
  editor.ready(catalog.structuredContent);
  // A local client can open its one-use link in an already running viewer.
  // Fragment navigation doesn't reload the page or recreate the MCP client.
  window.addEventListener('hashchange', () => {
    if (answerTicket()) void openLocation().catch(report);
  });
  await openLocation();
}
const answerTicket = () => location.hash.match(/^#answer=([a-f0-9]{48})$/)?.[1];
async function openLocation() {
  const ticket = answerTicket();
  let args = {}, expired = false;
  if (ticket) {
    history.replaceState(null, '', location.pathname + location.search);
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    const response = await fetch('/answer', { method: 'POST', headers: { 'X-OpenUI-Answer': ticket } });
    if (response.ok) args = await response.json();
    else expired = true;
  }
  const opened = await openAnswer(args, args.program ? 'agent' : '');
  if (opened && expired) {
    warning.hidden = false;
    warning.textContent = 'This preview link has expired or was already opened. Showing the example instead.';
  }
}
try { await start(); } catch (error) { report(error); }
window.addEventListener('pagehide', () => { invocation?.abort(); void bridge?.close(); void client.close(); }, { once: true });
// A history snapshot contains a closed MCP client and a disposed bridge.
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
