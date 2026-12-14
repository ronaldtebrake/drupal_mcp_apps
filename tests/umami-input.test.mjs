import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { mountUmami } from '../modules/openui_umami/ui/app.js';
import { bindUmamiInput } from '../modules/openui_umami_mcp/ui/input.js';

const example = JSON.parse(await readFile(new URL('./fixtures/umami-example.json', import.meta.url), 'utf8'));
const card = (id) => `DrupalComponent("openui_content:entity", {"entity_type":"node","entity_id":"${id}","view_mode":"card"}, {})`;
const source = (...ids) => `root = Page([${ids.map(card).join(',')}])`;
const partial = (...ids) => source(...ids).slice(0, -2) + ',';
const envelope = (ui) => ({ content: [], _meta: { ui } });
const boot = { session_id: 'tool-result-session', theme: 'umami', catalog: {}, tree: [], generation: { configured: false }, example };
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const until = async (check) => {
  for (let i = 0; i < 400; i++) { if (check()) return; await tick(); }
  assert.fail('The MCP input lifecycle did not settle.');
};
const deferred = () => {
  let resolve;
  const promise = new Promise((yes) => { resolve = yes; });
  return { promise, resolve };
};
const nodes = (tree) => tree.flatMap((node) => [node, ...Object.values(node.slots || {}).flatMap(nodes)]);
function harness(t, overrides = {}) {
  const dom = new JSDOM('<div id="app" data-openui-hosted></div>', { url: 'https://mcp-app.invalid' });
  const previous = globalThis.window;
  globalThis.window = dom.window;
  const root = dom.window.document.getElementById('app'), calls = [], generated = [], inputs = [], app = {};
  const ui = mountUmami({ root, config: { awaitingInput: true },
    generate: async function* (args) { generated.push(args); yield { type: 'done', source: source('provider') }; },
    transport: {
      start: async (args) => { calls.push(['start', args]); await overrides.start?.(); return { session_id: 'input-session', theme: 'umami', catalog: {} }; },
      preview: async (args) => {
        calls.push(['preview', args]); await overrides.preview?.(args);
        const ids = nodes(args.composition).filter((node) => node.component === 'openui_content:entity').map((node) => node.props.entity_id);
        return { html: `<html><body>${ids.map((id) => `<article class="umami-card">${id}</article>`).join('')}</body></html>`, assets: {}, tree: args.composition };
      },
    },
  });
  const applyInput = ui.input;
  ui.input = (...args) => { inputs.push(args); return applyInput(...args); };
  const lifecycle = bindUmamiInput(app, ui);
  let closed = false;
  const close = () => { if (!closed) { closed = true; ui.dispose(); dom.window.close(); globalThis.window = previous; } };
  t.after(close);
  const q = (selector) => root.querySelector(selector);
  return { app, ui, lifecycle, calls, generated, inputs, q, close,
    html: () => q('iframe').srcdoc,
    partial: (program, question) => app.ontoolinputpartial({ arguments: { program, ...(question === undefined ? {} : { question }) } }),
    full: (program, question) => app.ontoolinput({ arguments: { program, ...(question === undefined ? {} : { question }) } }),
    result: (value) => app.ontoolresult(value),
    previews: () => calls.filter(([operation]) => operation === 'preview'),
  };
}

test('MCP handshake waits for host input without showing a provider form or starting generation', async (t) => {
  const h = harness(t);
  await tick();
  assert.equal(h.q('.openui-ask-provider').textContent, 'OpenUI via MCP');
  assert.equal(h.q('.oui-form').hidden, true);
  assert.equal(h.q('.oui-switch').hidden, true);
  assert.equal(h.q('.oui-replay').hidden, true);
  assert.equal(h.q('.oui-compare').hidden, true);
  assert.equal(h.q('iframe').hidden, true);
  assert.deepEqual(h.calls, []);
  assert.deepEqual(h.generated, []);
});

test('partial arguments display native recipes and the actual question before any tool result', async (t) => {
  const h = harness(t), question = 'Dinner for two? <img src=x onerror=alert(1)>';
  h.partial(partial('7'), question);
  await until(() => h.html().includes('>7</article>'));
  assert.equal(h.q('.oui-copy').textContent, question);
  assert.equal(h.q('.oui-copy').querySelector('img'), null);
  assert.equal(h.q('.oui-inspector').hidden, false);
  assert.equal(h.q('.oui-code').getAttribute('aria-expanded'), 'true');
  assert.equal(h.q('.openui-ask-provider').textContent, 'OpenUI via MCP');
  assert.equal(h.q('.oui-form').hidden, true);
  assert.equal(h.q('.oui-compare').hidden, true);
  assert.equal(h.q('.oui-times').hidden, true);
  assert.equal(h.q('.oui-replay').hidden, true);
  assert.equal(h.q('[data-openui-umami-stop]').hidden, false);
  assert.deepEqual(h.generated, []);
});

test('complete arguments and an echoed final result do not render twice or replace input with an example', async (t) => {
  const h = harness(t);
  h.partial(partial('7'), 'A quick dinner');
  await until(() => h.previews().length === 1 && h.html());
  h.full(source('7'));
  h.full(source('7'));
  h.partial(partial('late'));
  h.result(envelope({ ...boot, agent_program: source('7'), question: 'The final question' }));
  await until(() => h.q('[data-openui-umami-stop]').hidden);
  assert.equal(h.previews().length, 1);
  assert.equal(h.inputs.length, 2, 'The same completed source is applied once, including its final-result echo.');
  assert.equal(h.calls.filter(([operation]) => operation === 'start').length, 1);
  assert.equal(h.previews()[0][1].session_id, 'input-session');
  assert.equal(h.q('.oui-copy').textContent, 'The final question');
  assert.match(h.html(), />7<\/article>/);
  assert.equal(h.q('.oui-form').hidden, true);
  h.partial(partial('late'));
  h.result(envelope({ ...boot, agent_program: source('late') }));
  await tick();
  assert.equal(h.previews().length, 1, 'Late notifications cannot reopen a completed invocation.');
  assert.deepEqual(h.generated, []);
});

test('a final-only host can supply agent_program without an AI provider and leaves Inspect available', async (t) => {
  const h = harness(t);
  h.result(envelope({ ...boot, agent_program: source('3', '7'), question: 'Compare the existing recipes' }));
  await until(() => h.html().includes('>7</article>'));
  assert.equal(h.q('.oui-copy').textContent, 'Compare the existing recipes');
  assert.equal(h.q('.oui-inspector').hidden, true);
  assert.equal(h.q('.oui-code').hidden, false);
  assert.equal(h.q('.oui-compare').hidden, true, 'An agent-authored result must not offer a separate automatic comparison.');
  assert.equal(h.previews().length, 1);
  assert.deepEqual(h.generated, []);
});

test('a result without agent_program finalizes prior input without booting its default tree', async (t) => {
  const h = harness(t);
  h.partial(partial('7'), 'Keep this answer');
  await until(() => h.html());
  h.result(envelope({ ...boot, program: source('default'), question: 'Keep this answer' }));
  await until(() => h.q('[data-openui-umami-stop]').hidden);
  assert.equal(h.previews().length, 1);
  assert.match(h.html(), />7<\/article>/);
  assert.doesNotMatch(h.html(), /default/);
  assert.deepEqual(h.generated, []);
});

test('empty partial input suppresses examples, but an empty final program fails clearly', async (t) => {
  const h = harness(t);
  h.partial('', 'Still receiving source');
  h.result(envelope(boot));
  await tick();
  assert.deepEqual(h.calls, []);
  assert.equal(h.q('.oui-copy').textContent, 'Still receiving source');
  assert.equal(h.q('.oui-replay').hidden, true);
  assert.equal(h.q('[data-openui-umami-stop]').hidden, true);
  assert.match(h.q('.openui-ask-error').textContent, /Provide a non-empty OpenUI program/);
});

test('a whitespace-only final result does not render a blank answer or an example', async (t) => {
  const h = harness(t);
  h.result(envelope({ ...boot, agent_program: '  \n\t ', question: 'Dinner?' }));
  await tick();
  assert.deepEqual(h.calls, []);
  assert.equal(h.html(), '');
  assert.match(h.q('.openui-ask-error').textContent, /Provide a non-empty OpenUI program/);
});

test('a manually closed inspector stays closed as more partial and final source arrives', async (t) => {
  const h = harness(t);
  h.partial(partial('3'));
  await until(() => h.html());
  assert.equal(h.q('.oui-inspector').hidden, false);
  h.q('.oui-code').click();
  assert.equal(h.q('.oui-inspector').hidden, true);
  h.partial(partial('3', '7'));
  await until(() => h.html().includes('>7</article>'));
  assert.equal(h.q('.oui-inspector').hidden, true);
  h.full(source('3', '7'));
  h.result(envelope({ ...boot, agent_program: source('3', '7') }));
  await until(() => h.q('[data-openui-umami-stop]').hidden);
  assert.equal(h.q('.oui-inspector').hidden, true);
  h.q('.oui-code').click();
  assert.equal(h.q('pre').textContent, source('3', '7'));
});

test('question length is bounded in UTF-8 before partial source or a result can display it', async (t) => {
  const oversized = 'é'.repeat(2001);
  for (const kind of ['question-only partial', 'full input', 'final result', 'direct UI input']) {
    const h = harness(t);
    if (kind === 'question-only partial') h.app.ontoolinputpartial({ arguments: { question: oversized } });
    if (kind === 'full input') h.full(source('7'), oversized);
    if (kind === 'final result') h.result(envelope({ ...boot, agent_program: source('7'), question: oversized }));
    if (kind === 'direct UI input') h.ui.input(source('7'), { question: oversized });
    await tick();
    assert.deepEqual(h.calls, [], kind);
    assert.match(h.q('.openui-ask-error').textContent, /4000 UTF-8 bytes/, kind);
    assert.notEqual(h.q('.oui-copy').textContent, oversized, kind);
    h.close();
  }
  const allowed = harness(t), question = '🍲'.repeat(1000);
  allowed.full(source('7'), question);
  await until(() => allowed.html());
  assert.equal(allowed.q('.oui-copy').textContent, question);
});

test('normal empty arguments retain the existing example and explicit Drupal AI controls', async (t) => {
  const h = harness(t);
  h.app.ontoolinput({ arguments: {} });
  h.result(envelope({ ...boot, generation: { configured: true, label: 'Test fixture', test_fixture: true } }));
  await until(() => h.html() && h.q('[data-openui-umami-stop]').hidden);
  assert.match(h.q('.openui-ask-provider').textContent, /Example stream · no AI call/);
  assert.equal(h.q('.oui-replay').hidden, false);
  assert.equal(h.q('.oui-switch').hidden, false);
  assert.deepEqual(h.generated, []);
  h.q('.oui-switch').click();
  h.q('[data-openui-umami-submit]').click();
  await until(() => h.generated.length === 1 && h.html().includes('provider'));
});

test('cancellation discards a late bootstrap and ignores partial, full and final notifications', async (t) => {
  const gate = deferred(), h = harness(t, { start: () => gate.promise });
  h.partial(partial('7'));
  await until(() => h.calls.length === 1);
  h.app.ontoolcancelled({ reason: 'User stopped the tool.' });
  h.partial(partial('late'));
  h.full(source('late'));
  h.result(envelope({ ...boot, agent_program: source('late') }));
  gate.resolve(); await tick(); await tick();
  assert.equal(h.calls.length, 1);
  assert.equal(h.html(), '');
  assert.match(h.q('.openui-ask-notice').textContent, /Stopped/);
});

test('the app Stop control retains the displayed preview and rejects a late native replacement/result', async (t) => {
  const gate = deferred(), h = harness(t, { preview: ({ composition }) => composition.length > 1 ? gate.promise : undefined });
  h.partial(partial('3'));
  await until(() => h.html());
  const previous = h.html();
  h.partial(partial('3', '7'));
  await until(() => h.previews().length === 2);
  h.q('[data-openui-umami-stop]').click();
  h.result(envelope({ ...boot, agent_program: source('3', '7') }));
  gate.resolve(); await tick(); await tick();
  assert.equal(h.html(), previous);
  assert.match(h.q('.openui-ask-notice').textContent, /last successful/);
  assert.equal(h.q('[data-openui-umami-stop]').hidden, true);
});

test('an error result preserves the native preview and a fresh invocation can retry', async (t) => {
  const h = harness(t);
  h.partial(partial('3'));
  await until(() => h.html());
  const previous = h.html();
  h.result({ isError: true, content: [{ type: 'text', text: 'The tool could not complete this request.' }] });
  await tick();
  assert.equal(h.html(), previous);
  assert.match(h.q('.openui-ask-error').textContent, /could not complete/);
  h.full(source('late')); await tick();
  assert.equal(h.previews().length, 1);
  h.close();
  const retry = harness(t);
  retry.full(source('7'), 'Try again');
  retry.result(envelope({ ...boot, agent_program: source('7') }));
  await until(() => retry.html());
  assert.match(retry.html(), />7<\/article>/);
  assert.equal(retry.q('.openui-ask-error').hidden, true);
});

test('a terminal tool error invalidates an in-flight native replacement without clearing the error later', async (t) => {
  const gate = deferred(), h = harness(t, { preview: ({ composition }) => composition.length > 1 ? gate.promise : undefined });
  h.partial(partial('3'));
  await until(() => h.html());
  const previous = h.html();
  h.partial(partial('3', '7'));
  await until(() => h.previews().length === 2);
  h.result({ isError: true, content: [{ type: 'text', text: 'Host rejected the completed tool call.' }] });
  gate.resolve(); await tick(); await tick();
  assert.equal(h.html(), previous);
  assert.equal(h.q('.openui-ask-error').hidden, false);
  assert.match(h.q('.openui-ask-error').textContent, /Host rejected/);
  assert.equal(h.q('[data-openui-umami-stop]').hidden, true);
});

test('executable expressions never reach Drupal, and cumulative input replacements use the latest source', async (t) => {
  const h = harness(t);
  h.partial('root = Page([Query("remote")])', 'Invalid source');
  await until(() => !h.q('.openui-ask-error').hidden);
  assert.deepEqual(h.calls, []);
  h.partial(partial('3'), 'First choice');
  await until(() => h.html().includes('>3</article>'));
  h.partial(partial('7'), 'Replacement choice');
  await until(() => h.html().includes('>7</article>'));
  h.full(source('7'));
  h.result(envelope({ ...boot, agent_program: source('7') }));
  await until(() => h.q('[data-openui-umami-stop]').hidden);
  assert.equal(h.q('.oui-copy').textContent, 'Replacement choice');
  assert.equal(h.q('.openui-ask-error').hidden, true);
  assert.equal(h.previews().length, 2);
  assert.deepEqual(h.generated, []);
});
