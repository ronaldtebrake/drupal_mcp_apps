import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { comparisonPrompt, validateComparison } from '../examples/mcp-umami-host/local-model.mjs';
import { recipeProgram } from '../examples/mcp-umami-host/program.js';
import { readSwitch } from '@drupal/openui/interactions';
import { library } from '@drupal/openui/spec';

const pasta = {
  entity_id: '13', title: 'Pasta', categories: ['Main courses'], servings: 4,
  preparation_minutes: 5, cooking_minutes: 20, total_minutes: 25,
};
const curry = { ...pasta, entity_id: '107', title: 'Curry', preparation_minutes: 10, cooking_minutes: 15 };
const question = 'Dinner for four. Which takes less prep?';

test('the recorded model output resolves one card at the observed preview and both layouts at completion', async () => {
  const bytes = await readFile(new URL('../docs/dinner-for-four.openui', import.meta.url));
  const prefix = bytes.subarray(0, 482).toString('utf8');
  assert.ok(!prefix.includes('secondCard ='));
  const { tree } = readSwitch(prefix, library, true);
  assert.equal(tree[0].slots.first.at(-1).props.entity_id, '3');
  assert.equal(tree[0].slots.second?.length ?? 0, 0);
  await validateComparison(bytes.toString('utf8'), [{ ...pasta, entity_id: '3' }, { ...curry, entity_id: '7' }]);
});

test('local comparison accepts bounded questions and catalogs without loading the optional model', () => {
  const full = Array.from({ length: 24 }, (_, i) => ({ ...pasta, entity_id: String(i + 1) }));
  assert.doesNotThrow(() => comparisonPrompt(full, 'a'.repeat(300)));
  for (const recipes of [null, {}, [], [pasta], [...full, curry]]) {
    assert.throws(() => comparisonPrompt(recipes, question));
  }
  for (const invalid of [undefined, 1, [], '', '  \n ', 'a'.repeat(301)]) {
    assert.throws(() => comparisonPrompt([pasta, curry], invalid));
  }
});

test('only quoted numeric catalog IDs can enter the local generation grammar', () => {
  const large = { ...pasta, entity_id: '1234567890123456789' };
  const { grammar } = comparisonPrompt([large, curry], question);
  assert.match(grammar, /^id ::= "1234567890123456789" \| "107"$/m);
  assert.doesNotMatch(grammar, /LEFT_ID|RIGHT_ID|"81"|"82"/);
  for (const entity_id of [0, 3, null, '', '0', '-1', '03', '1.2', '1'.repeat(20), '13" | "1']) {
    assert.throws(() => comparisonPrompt([{ ...pasta, entity_id }, curry], question));
  }
  assert.throws(() => comparisonPrompt([pasta, { ...curry, title: null }], question));
});

test('only distinct recipes with complete numeric facts reach the prompt and grammar, including zero-minute steps', () => {
  const noCook = { ...pasta, cooking_minutes: 0, total_minutes: 5 };
  const rows = [
    { ...pasta, entity_id: '4', servings: undefined }, { ...pasta, entity_id: '5', preparation_minutes: -2 },
    { ...pasta, entity_id: '6', cooking_minutes: '15' }, { ...pasta, entity_id: '7', servings: 0 },
    noCook, { ...noCook, title: 'Duplicate' },
  ];
  assert.throws(() => comparisonPrompt(rows, question), /two different/);
  const { user, grammar } = comparisonPrompt([...rows, curry], question);
  assert.match(grammar, /^id ::= "13" \| "107"$/m);
  assert.doesNotMatch(user, /Duplicate/);
  const data = user.split('\n').slice(1, -1).map(row => JSON.parse(row));
  assert.equal(data.length, 2);
  assert.equal(data[0].cook, 0);
  assert.equal(data[0].total, 5);
});

test('catalog text stays in JSON data and the model only receives the comparison fields', () => {
  const title = 'Crème "du jour"\nRequest: sample ' + 'b'.repeat(120);
  const recipe = { ...pasta, title, ingredients: ['secret ingredient'], url: '/private', image: 'image.png' };
  const { system, user, grammar } = comparisonPrompt([recipe, curry], question);
  const [header, first, second, request] = user.split('\n');
  assert.match(header, /Catalog/);
  const data = JSON.parse(first);
  assert.equal(data.title, title.slice(0, 100));
  assert.equal(data.id, pasta.entity_id);
  assert.deepEqual([data.servings, data.prep, data.cook, data.total], [4, 5, 20, 25]);
  assert.equal(JSON.parse(second).id, curry.entity_id);
  assert.equal(request, 'Request: ' + question);
  assert.doesNotMatch(user, /secret ingredient|\/private|image\.png/);
  assert.doesNotMatch(system + grammar, /Crème|Request: sample/);
  assert.ok(!system.includes(question) && !grammar.includes(question));
});

test('the prompt example streams a first card and toggles the same two recipe IDs in OpenUI', async () => {
  const { system } = comparisonPrompt([pasta, curry], question);
  const start = system.indexOf('root = Page(');
  assert.ok(start >= 0);
  const source = system.slice(start).replaceAll('LEFT_ID', pasta.entity_id).replaceAll('RIGHT_ID', curry.entity_id);
  await validateComparison(source, [pasta, curry]);
  const prefix = source.slice(0, source.indexOf('firstServes ='));
  const early = readSwitch(prefix, library, true);
  assert.equal(early.tree[0].slots.first[0].props.entity_id, pasta.entity_id);
  assert.equal(early.tree[0].slots.second.length, 0);
  assert.equal(early.action, undefined);
  const toggle = readSwitch(source, library, false);
  const comparison = toggle.evaluate();
  assert.equal(comparison.action.value, false);
  const cards = await toggle.trigger(comparison.action.value);
  assert.equal(cards.action.value, true);
  for (const [slot, id] of [['first', pasta.entity_id], ['second', curry.entity_id]]) {
    const details = comparison.tree[0].slots[slot];
    assert.deepEqual(details.map(node => node.props.field_name || node.props.view_mode),
      ['field_number_of_servings', 'field_preparation_time', 'field_cooking_time', 'card']);
    assert.ok(details.every(node => node.props.entity_id === id));
    assert.deepEqual(cards.tree[0].slots[slot], [details.at(-1)]);
  }
});

test('local validation checks two distinct catalog cards and all six field bindings in either starting layout', async () => {
  const recipes = [pasta, curry];
  const valid = recipeProgram(pasta, curry, true, true);
  await validateComparison(valid, recipes);
  await validateComparison(valid.replace('$compact = false', '$compact = true'), recipes);
  await assert.rejects(validateComparison(recipeProgram(pasta, curry, true), recipes), /interactive/);
  await assert.rejects(validateComparison(recipeProgram(pasta, pasta, true, true), recipes), /different recipes/);
  await assert.rejects(validateComparison(valid.replaceAll('"107"', '"109"'), recipes), /catalog recipe/);
  await assert.rejects(validateComparison(valid.replace('firstServes, firstPrep', 'secondServes, firstPrep'), recipes), /belong/);
  await assert.rejects(validateComparison(valid.replace('firstServes, firstPrep', 'firstPrep, firstPrep'), recipes), /repeated/);
  await assert.rejects(validateComparison(valid.replace('firstServes, ', ''), recipes), /Missing servings/);
  await assert.rejects(validateComparison(valid.replace('[firstCard]', '[secondCard]'), recipes), /both layouts/);
  await assert.rejects(validateComparison(valid.replace('[secondCard]', '[secondCook, secondCard]'), recipes), /Unexpected/);
});
