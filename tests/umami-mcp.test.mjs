import assert from 'node:assert/strict';
import test from 'node:test';
import { createUmamiMcpAdapter, openUmamiLink } from '../modules/openui_umami_mcp/ui/adapter.js';
import { createUmamiLinks, createUmamiBrowserLinks } from '../examples/mcp-umami-host/links.js';

const envelope = (ui) => ({ _meta: { ui } });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('MCP link rejection results reject navigation so the shared UI can show an error', async () => {
  const url = 'http://127.0.0.1:8920/recipes/a';
  let received;
  await openUmamiLink({ openLink: async (params) => { received = params; return {}; } }, url);
  assert.deepEqual(received, { url });
  await assert.rejects(openUmamiLink({ openLink: async () => ({ isError: true }) }, url), /host could not open this recipe/);
  await assert.rejects(openUmamiLink({ openLink: async () => { throw new Error('Host disconnected'); } }, url), /Host disconnected/);
});

const progress = (delta, sequence, reset = false) => ({ progress: sequence, message: JSON.stringify({ kind: 'openui-umami', version: 1, type: 'source', delta, reset }) });
function harness() {
  let resolve, reject, options;
  const calls = [];
  const pending = new Promise((a, b) => { resolve = a; reject = b; });
  const app = { callServerTool(args, settings) {
    calls.push(args);
    if (args.name === 'openui_umami_generate') {
      options = settings;
      settings.signal.addEventListener('abort', () => reject(settings.signal.reason), { once: true });
      return pending;
    }
    return Promise.resolve(envelope({ session_id: 'renderer-session', operation: args.arguments.operation }));
  } };
  return { adapter: createUmamiMcpAdapter(app), calls, get options() { return options; },
    progress: (...args) => options.onprogress(progress(...args)),
    finish: (source) => resolve(envelope({ source })),
  };
}

test('MCP generation forwards cumulative snapshots, coalesces slow consumers and supports replacements', async () => {
  const h = harness();
  const events = h.adapter.generate({ prompt: 'Find dinner recipes' });
  const first = events.next(); await tick();
  h.progress('old', 1);
  assert.equal((await first).value.source, 'old');
  h.progress('rewritten', 2, true);
  h.progress(' €', 3);
  assert.equal((await events.next()).value.source, 'rewritten €');
  h.finish('final €');
  assert.deepEqual((await events.next()).value, { type: 'done', source: 'final €' });
  assert.equal((await events.next()).done, true);
});

test('renderer requests are not queued behind an open generation request', async () => {
  const h = harness();
  const events = h.adapter.generate({ prompt: 'Find dinner recipes' });
  const first = events.next(); await tick();
  assert.equal((await h.adapter.transport.start()).session_id, 'renderer-session');
  assert.equal((await h.adapter.transport.preview({ session_id: 'renderer-session', composition: [] })).operation, 'preview');
  h.progress('source', 1); await first;
  h.finish('source');
  await events.next(); await events.next();
  assert.deepEqual(h.calls.map((call) => call.name), ['openui_umami_generate', 'openui_umami_render', 'openui_umami_render']);
});

test('hosts without progress get a clear final-only notice and no simulated source stream', async () => {
  const h = harness();
  const events = h.adapter.generate({ prompt: 'Find dinner recipes' });
  const first = events.next(); await tick(); h.finish('final source');
  assert.equal(h.options.timeout, 180000, 'Final-only hosts can wait for the backend generation budget.');
  assert.match((await first).value.message, /without progress updates/);
  assert.deepEqual((await events.next()).value, { type: 'done', source: 'final source' });
  assert.equal((await events.next()).done, true);
});

test('cancelling generation rejects pending iteration and ignores late progress and final source', async () => {
  const h = harness(), signal = new AbortController();
  const events = h.adapter.generate({ prompt: 'Find dinner recipes', signal: signal.signal });
  const pending = events.next(); await tick();
  const rejected = assert.rejects(pending, /Stopped/);
  signal.abort(new Error('Stopped'));
  h.progress('late source', 1); h.finish('late final');
  await rejected;
  assert.equal(h.options.signal.aborted, true);
  assert.equal((await events.next()).done, true);
  assert.equal(h.calls.length, 1);
});

test('malformed, out-of-order and oversized umami progress fail before renderer calls', async () => {
  for (const invalid of ['malformed', 'order', 'message-limit', 'source-limit']) {
    const h = harness();
    const events = h.adapter.generate({ prompt: 'Find dinner recipes' });
    let pending = events.next(); await tick();
    if (invalid === 'source-limit') {
      for (let i = 1; i <= 32; i++) h.progress('x'.repeat(2048), i);
      await pending;
      pending = events.next();
    }
    const rejected = assert.rejects(pending, /invalid umami progress|exceeded 65536/);
    if (invalid === 'malformed') h.options.onprogress({ progress: 1, message: '{' });
    if (invalid === 'order') h.progress('source', 0);
    if (invalid === 'message-limit') h.progress('x'.repeat(16384), 1);
    if (invalid === 'source-limit') h.progress('x', 33);
    await rejected;
    assert.equal(h.options.signal.aborted, true);
    assert.equal(h.calls.length, 1);
  }
});

test('local MCP host opens only canonical URLs from successful renderer metadata', async () => {
  const opened = [];
  const links = createUmamiLinks((url) => opened.push(url));
  links.remember({ _meta: { ui: { navigation: { one: 'http://127.0.0.1:8920/recipes/a', script: 'javascript:alert(1)', auth: 'https://user:password@example.invalid/' } } } });
  links.remember({ isError: true, _meta: { ui: { navigation: { error: 'http://127.0.0.1:8920/admin' } } } });
  for (const url of ['javascript:alert(1)', 'https://user:password@example.invalid/', 'http://127.0.0.1:8920/admin', 'https://unrelated.invalid/']) {
    assert.equal((await links.handle({ url })).isError, true);
  }
  assert.deepEqual(await links.handle({ url: 'http://127.0.0.1:8920/recipes/a' }), {});
  assert.deepEqual(opened, ['http://127.0.0.1:8920/recipes/a']);
});

test('browser host uses its own tab after async SDK messages without opening a popup', async () => {
  const navigated = [];
  const links = createUmamiBrowserLinks({ assign: (url) => navigated.push(url) });
  links.remember({ _meta: { ui: { navigation: { one: 'http://127.0.0.1:8920/recipes/a' } } } });
  await Promise.resolve();
  assert.deepEqual(await links.handle({ url: 'http://127.0.0.1:8920/recipes/a' }), {});
  assert.equal((await links.handle({ url: 'https://unrelated.invalid/' })).isError, true);
  assert.deepEqual(navigated, ['http://127.0.0.1:8920/recipes/a']);
});
