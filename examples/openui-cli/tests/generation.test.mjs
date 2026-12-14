import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { streamGeneration } from '../src/lib/generation.server.mjs';
import { responseChunks } from '../src/lib/consume-stream.mjs';

const librarySpec = JSON.parse(readFileSync(new URL('../src/generated/spec.json', import.meta.url), 'utf8'));

test('live generation uses the generated spec and supported Drupal catalog mapping', async () => {
  const abort = new AbortController();
  const env = { THESYS_API_KEY: 'test-key-not-a-credential', OPENUI_MODEL: 'test-model' };
  let modelCalled = false;
  const response = await streamGeneration('Show a snapshot', {
    librarySpec, env, signal: abort.signal,
    callDrupalImpl: async (request, options) => {
      assert.deepEqual(request, { operation: 'start', arguments: {} });
      assert.equal(options.signal, abort.signal);
      return { catalog: {
        'example:panel': { id: 'example:panel', supported: true, props: { title: { type: 'string' } }, slots: {} },
        'example:unsupported': { id: 'example:unsupported', supported: false, reason: 'Unsupported schema' },
      } };
    },
    modelFactory: (options) => {
      assert.equal(options.baseURL, 'https://api.thesys.dev/v1');
      assert.equal(options.apiKey, env.THESYS_API_KEY);
      return { chat: (model) => { assert.equal(model, 'test-model'); return 'fake-provider-model'; } };
    },
    streamTextImpl: (options) => {
      modelCalled = true;
      assert.equal(options.model, 'fake-provider-model');
      assert.equal(options.prompt, 'Show a snapshot');
      assert.equal(options.abortSignal, abort.signal);
      assert.equal(options.tools, undefined);
      assert.match(options.system, /^\]\]>openui:config\n/);
      const config = JSON.parse(options.system.split('\n')[1]);
      assert.equal(config.chatLibrary.root, 'Page');
      assert.ok(config.chatLibrary.schema.$defs.DrupalComponent);
      assert.match(config.systemPromptOptions.additionalRules.join(' '), /static JSON/);
      assert.match(options.system, /example:panel/);
      assert.doesNotMatch(options.system, /example:unsupported/);
      return { stream: new ReadableStream({ start(controller) { controller.enqueue({ type: 'text-delta', text: 'root = Page([])' }); controller.close(); } }) };
    },
  });
  let text = '';
  for await (const chunk of responseChunks(response)) text += chunk;
  assert.equal(text, 'root = Page([])');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(modelCalled, true);
});

test('model error events and oversized output fail instead of completing the source', async () => {
  for (const part of [{ type: 'error', error: new Error('Private upstream detail') }, { type: 'text-delta', text: 'x'.repeat(65537) }]) {
    const response = await streamGeneration('test', {
      librarySpec, env: { THESYS_API_KEY: 'test', OPENUI_MODEL: 'test' },
      callDrupalImpl: async () => ({ catalog: { 'example:yes': { supported: true } } }),
      modelFactory: () => ({ chat: () => 'fake' }),
      streamTextImpl: () => ({ stream: new ReadableStream({ start(controller) { controller.enqueue(part); controller.close(); } }) }),
    });
    await assert.rejects(response.text(), /did not complete|exceeded/);
  }
});

test('live generation fails before model work when unconfigured or no supported components exist', async () => {
  let called = false;
  await assert.rejects(streamGeneration('test', { librarySpec, env: {}, callDrupalImpl: async () => { called = true; } }), { status: 503 });
  assert.equal(called, false);
  await assert.rejects(streamGeneration('test', {
    librarySpec, env: { THESYS_API_KEY: 'test', OPENUI_MODEL: 'test' },
    callDrupalImpl: async () => ({ catalog: { 'example:no': { supported: false } } }),
    modelFactory: () => { throw new Error('Model must not be created'); },
  }), { status: 502 });
});
