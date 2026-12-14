import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { render, selectRecipes, programFor } from './preview.mjs';
import { createEngine } from '@openuidev/channels';
import { slackChannel } from '@openuidev/channels/slack';

const recipes = JSON.parse(await readFile(new URL('./recipes.json', import.meta.url), 'utf8'));

test('select only the Drupal cards the agent referenced in declaration order', () => {
  const program = ['3', '7'].map(id =>
    'card' + id + ' = DrupalComponent("openui_content:entity", {"entity_type":"node","entity_id":"' + id + '","view_mode":"card"}, {})'
  ).join('\n');
  const input = {
    answer: { program },
    catalog: { recipes: [{ entity_id: '9' }, ...recipes.slice().reverse().map(item => ({ ...item, extra: true }))] },
  };
  assert.deepEqual(selectRecipes(input), recipes);
  input.catalog.recipes.pop();
  assert.throws(() => selectRecipes(input), /missing from the catalog/);
});

test('reject unexpected card data and unsafe markup', () => {
  assert.throws(() => selectRecipes({ answer: { program: '' } }), /two distinct/);
  assert.throws(() => programFor([{ ...recipes[0], title: '<!channel>' }, recipes[1]]), /title/);
  assert.throws(() => programFor([{ ...recipes[0], preparation_minutes: 42 }, recipes[1]]), /25 minutes/);
});

test('the official Slack renderer creates reversible prep and cooking comparisons', async () => {
  const { prep, cook, program } = await render(recipes);
  assert.deepEqual(prep.blocks.map(block => block.type), ['header', 'section', 'divider', 'section', 'context', 'actions']);
  assert.match(prep.blocks[1].text.text, /pasta bake\* saves 5 minutes of prep time/);
  assert.match(cook.blocks[1].text.text, /Thai green curry\* saves 5 minutes of cooking time/);
  assert.deepEqual(prep.blocks[3], cook.blocks[3]);
  assert.equal(prep.blocks[5].elements[0].text.text, 'Compare cooking time');
  assert.equal(cook.blocks[5].elements[0].text.text, 'Compare prep time');
  const again = await createEngine(slackChannel).applyInteraction(program, { $cook: true }, {
    actionId: cook.blocks[5].elements[0].action_id,
  });
  assert.deepEqual(again.output, prep.blocks);
  assert.equal(again.state.$cook, false);
});
