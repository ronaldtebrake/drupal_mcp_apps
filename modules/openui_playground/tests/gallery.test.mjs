import test from 'node:test';
import assert from 'node:assert/strict';
import { addReplay, exampleFor, matches, maxReplays, readReplays } from '../ui/gallery.mjs';

const entry = {
  id: 'my_theme:panel',
  provider: 'my_theme',
  name: 'Team overview',
  description: 'Statistics for your team',
  props: {
    properties: {
      title: { examples: ['Quarterly report'], default: 'Example' },
      highlighted: { default: false },
      count: { examples: [0] },
      tone: { enum: ['quiet', 'accent'] },
      image: { type: 'object' },
    },
  },
  slots: { content: { title: 'Panel content' } },
};

test('search includes IDs, display names, descriptions, props and named slots', () => {
  for (const query of ['my_theme:panel', '  OVERVIEW ', 'statistics', 'highlighted', 'content']) {
    assert.equal(matches(entry, query, ''), true);
  }
  assert.equal(matches(entry, 'unknown', 'my_theme'), false);
  assert.equal(matches(entry, '', 'other_provider'), false);
  assert.equal(matches({ id: 'unknown:broken', supported: false }, 'broken', ''), true);
});

test('preview respects declared examples, defaults and enums without fabricating media IDs', () => {
  assert.deepEqual(exampleFor(entry, []), {
    component: entry.id,
    props: { title: 'Quarterly report', highlighted: false, count: 0, tone: 'quiet' },
    slots: {},
  });
});

test('preview prefers the site example, preserving nested slots without mutating defaults', () => {
  const node = { component: entry.id, props: { title: 'Team snapshot' }, slots: { content: [{ component: 'my_theme:text' }] } };
  const result = exampleFor(entry, [{ node }]);
  assert.deepEqual(result, node);
  result.slots.content.pop();
  assert.equal(node.slots.content.length, 1);
});

test('named replays deduplicate exact source and bound tab storage', () => {
  let list = [];
  for (let i = 0; i <= maxReplays; i++) list = addReplay(list, 'Sample', String(i));
  assert.equal(list.length, maxReplays);
  assert.equal(list.at(-1).source, '1');
  list = addReplay(list, ' New name ', '1');
  assert.equal(list.length, maxReplays);
  assert.deepEqual(list[0], { name: 'New name', source: '1' });
});

test('storage ignores unrelated fields, malformed records and oversized UTF-8 input', () => {
  assert.deepEqual(readReplays(null), []);
  assert.deepEqual(readReplays('{}'), []);
  assert.throws(() => readReplays('broken'), SyntaxError);
  const items = [null, {}, { name: 'Empty', source: ' ' }, { name: 'Huge', source: '😀'.repeat(16385) },
    { name: 'Demo', source: 'root = Page([])', session_id: 'old', token: 'ignored', html: 'old preview' }];
  assert.deepEqual(readReplays(JSON.stringify(items)), [{ name: 'Demo', source: 'root = Page([])' }]);
});
