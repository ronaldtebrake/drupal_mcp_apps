import assert from 'node:assert/strict';
import test from 'node:test';
import { assertLocalRequest, callDrupal, drupalConnection, readJson, validateOperation } from '../src/lib/drupal.server.mjs';

const env = { DRUPAL_BASE_URL: 'http://127.0.0.1:8898', DRUPAL_USERNAME: 'example-user', DRUPAL_PASSWORD: 'example-password' };

test('local proxy rejects external hosts and cross-origin browser requests', () => {
  assert.doesNotThrow(() => assertLocalRequest(new Request('http://127.0.0.1:3000/api/drupal', { headers: { origin: 'http://127.0.0.1:3000' } })));
  assert.doesNotThrow(() => assertLocalRequest(new Request('http://localhost:3000/api/drupal', { headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' } })));
  for (const [url, headers] of [
    ['https://example.com/api/drupal', {}],
    ['http://127.0.0.1:3000/api/drupal', { origin: 'https://example.com' }],
    ['http://localhost:3000/api/drupal', { host: '127.0.0.1:3000', origin: 'http://localhost:3000' }],
    ['http://127.0.0.1:3000/api/drupal', { host: 'attacker.example' }],
    ['http://127.0.0.1:3000/api/drupal', { 'sec-fetch-site': 'cross-site' }],
  ]) assert.throws(() => assertLocalRequest(new Request(url, { headers })), { status: 403 });
});

test('proxy allows only bounded renderer operations and never a supplied target', () => {
  assert.deepEqual(validateOperation({ operation: 'start', arguments: {} }), { operation: 'start', arguments: {} });
  for (const body of [
    { operation: 'tools/call', arguments: {} },
    { operation: 'toString', arguments: {} },
    { operation: '__proto__', arguments: {} },
    { operation: 'start', arguments: {}, url: 'https://example.com' },
    { operation: 'start', arguments: { theme: '../../etc' } },
    { operation: 'preview', arguments: { session_id: 'test', composition: '[]' } },
    { operation: 'asset', arguments: { session_id: 'test', asset_id: 'a', offset: -1 } },
    { operation: 'start', arguments: { authorization: 'injected' } },
  ]) assert.throws(() => validateOperation(body));
});

test('upstream request uses fixed endpoint, server credentials and no redirects', async () => {
  const abort = new AbortController();
  let called = 0;
  const result = await callDrupal({ operation: 'start', arguments: {} }, {
    env, signal: abort.signal,
    fetchImpl: async (url, options) => {
      called++;
      assert.equal(String(url), 'http://127.0.0.1:8898/openui/render');
      assert.equal(options.headers.Authorization, 'Basic ' + Buffer.from('example-user:example-password').toString('base64'));
      assert.equal(options.redirect, 'error');
      assert.equal(options.signal, abort.signal);
      assert.deepEqual(JSON.parse(options.body), { operation: 'start', arguments: {} });
      return Response.json({ session_id: 'test', catalog: [] });
    },
  });
  assert.equal(called, 1);
  assert.equal(result.session_id, 'test');
  for (const url of ['http://example.com', 'https://user:password@example.com', 'https://example.com?url=x', 'file:///etc/passwd']) {
    assert.throws(() => drupalConnection({ ...env, DRUPAL_BASE_URL: url }));
  }
});

test('JSON body limits also apply without a content-length header', async () => {
  const request = (body, contentType = 'application/json') => new Request('http://127.0.0.1/api/drupal', { method: 'POST', headers: { 'content-type': contentType }, body });
  assert.deepEqual(await readJson(request('{"ok":true}')), { ok: true });
  await assert.rejects(readJson(request('"' + 'x'.repeat(30) + '"'), 20), { status: 413 });
  await assert.rejects(readJson(request('{')), { status: 400 });
  await assert.rejects(readJson(request('{}', 'text/plain')), { status: 415 });
});
