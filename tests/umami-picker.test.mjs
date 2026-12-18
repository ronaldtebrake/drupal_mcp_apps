import assert from 'node:assert/strict';
import test from 'node:test';
import { readSwitch } from '@drupal/openui/interactions';
import { library } from '@drupal/openui/spec';
import { dinnerPicker } from '../examples/umami-codex/browser/picker.mjs';

const catalog = [
  { title: 'Watercress soup', entity_id: '19' },
  { title: 'Pizza', entity_id: '71' },
  { title: 'Green curry', entity_id: '42' },
  { title: 'Pasta bake "never put this in source"', entity_id: '15' },
  { title: 'Quiche', entity_id: '81' },
];

test('one click advances the main, retains the soup and wraps without a host action', async () => {
  const { program } = dinnerPicker(catalog);
  assert.doesNotMatch(program, /never put|ToAssistant|OpenUrl/);
  const picker = () => readSwitch(program, library, false);
  let state = picker().evaluate();
  for (const id of ['15', '81', '71', '42', '15', '81']) {
    assert.equal(state.actions.length, 1);
    assert.equal(state.action.label, 'Next recipe');
    const { first, second } = state.tree[0].slots;
    assert.equal(first[0].props.entity_id, id);
    assert.equal(second[0].props.entity_id, '19');
    state = await picker().trigger(state.action.value);
  }
});

test('ingredient lists follow the main while expanded and remain hidden after closing', async () => {
  const recipes = catalog.map(recipe => ({ ...recipe, ingredients: ['never put this in source'] }));
  const { program } = dinnerPicker(recipes);
  assert.doesNotMatch(program, /never put/);
  const picker = () => readSwitch(program, library, false);
  let state = picker().evaluate();
  assert.deepEqual(state.actions.map(a => a.label), ['Next recipe', 'Show ingredients']);
  const click = async index => {
    state = await picker().trigger(state.actions[0].value, index, state.actions[1].value);
  };
  await click(1);
  for (const id of ['15', '81', '71', '42', '15']) {
    assert.equal(state.actions[1].label, 'Hide ingredients');
    const [cards, lists] = state.tree;
    for (const [slot, expected] of [['first', id], ['second', '19']]) {
      assert.equal(cards.slots[slot][0].props.entity_id, expected);
      assert.equal(lists.slots[slot][0].props.entity_id, expected);
      assert.equal(lists.slots[slot][0].props.field_name, 'field_ingredients');
    }
    await click(0);
  }
  await click(1);
  await click(0);
  assert.deepEqual(state.tree[1].slots, {});
  assert.equal(state.actions[1].label, 'Show ingredients');
  delete recipes[0].ingredients;
  assert.doesNotMatch(dinnerPicker(recipes).program, /field_ingredients/);
});

test('use only available dishes and require the starting pair plus another main', () => {
  assert.equal(dinnerPicker(catalog.slice(1)), null);
  assert.equal(dinnerPicker(catalog.slice(0, 3)), null);
  const pair = [catalog[0], catalog[3]];
  assert.equal(dinnerPicker([...pair, { title: 'Pizza', entity_id: '7")' }]), null);
  const { program } = dinnerPicker([...pair, catalog[1]]);
  assert.equal(readSwitch(program, library, false).evaluate().action.size, 2);
});

test('the picker continues from the edited main and retains its matching ingredients', async () => {
  const available = [...catalog, { title: 'Mushrooms', entity_id: '20' }]
    .map(item => ({ ...item, ingredients: ['sample'] }));
  const { program } = dinnerPicker(available, { firstMainId: '20' });
  const picker = () => readSwitch(program, library, false);
  let state = await picker().trigger(0, 1, false);
  for (const id of ['20', '15', '81', '71', '42', '20']) {
    for (const region of state.tree) {
      assert.equal(region.slots.first[0].props.entity_id, id);
      assert.equal(region.slots.second[0].props.entity_id, '19');
    }
    state = await picker().trigger(state.action.value, 0, true);
  }
  assert.equal(dinnerPicker(available, { firstMainId: '19' }), null);
  assert.equal(dinnerPicker(available, { firstMainId: '999' }), null);
  assert.equal(dinnerPicker(available, { firstMainId: '15' }).program, dinnerPicker(available).program);
});
