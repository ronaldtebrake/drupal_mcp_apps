import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createEngine } from '@openuidev/channels';
import { slackChannel } from '@openuidev/channels/slack';

// This adapter only reads the two static, one-line card declarations emitted
// by this recorded Drupal demo. It never evaluates model-authored code.
export function selectRecipes({ answer, catalog }) {
  const pattern = /^\w+\s*=\s*DrupalComponent\("openui_content:entity",\s*(\{[^\n]*?\}),\s*\{\}\)\s*$/gm;
  const ids = [...answer.program.matchAll(pattern)].map(([, json]) => {
    const props = JSON.parse(json);
    if (props.entity_type !== 'node' || props.view_mode !== 'card') throw new Error('Expected recipe cards.');
    return props.entity_id;
  });
  if (new Set(ids).size !== 2 || ids.length !== 2) throw new Error('Expected two distinct card IDs.');
  return ids.map(id => {
    const item = catalog.recipes.find(recipe => recipe.entity_id === id);
    if (!item) throw new Error('Card ID missing from the catalog.');
    const { entity_id, title, servings, preparation_minutes, cooking_minutes } = item;
    return { entity_id, title, servings, preparation_minutes, cooking_minutes };
  });
}

// The Drupal renderer uses Page/DrupalComponent. The Slack channel uses
// Root, Header, Section, Fields and Actions. Only structured data crosses over.
export function programFor(recipes) {
  if (recipes.length !== 2) throw new Error('Choose two recipes.');
  const [a, b] = recipes;
  for (const item of recipes) {
    if (!/^[\p{L}\p{M}\p{N} ,.'’()\-]{1,120}$/u.test(item.title)) throw new Error('Invalid recipe title.');
    if (item.servings !== 4 || ![item.preparation_minutes, item.cooking_minutes].every(t => Number.isSafeInteger(t) && t >= 0)
      || item.preparation_minutes + item.cooking_minutes !== 25) throw new Error('Expected four servings in 25 minutes.');
  }
  function comparison(field, label) {
    const difference = Math.abs(a[field] - b[field]);
    if (difference === 0) return JSON.stringify('Both recipes take the same ' + label + ' time.');
    const winner = a[field] < b[field] ? a : b;
    return JSON.stringify('*' + winner.title + '* saves ' + difference + (difference === 1 ? ' minute' : ' minutes') + ' of ' + label + ' time.');
  }
  const fields = recipes.map(item => 'Field(' + JSON.stringify(item.title) + ', "' +
    item.preparation_minutes + ' min prep · ' + item.cooking_minutes + ' min cook")');
  return [
    'root = Root([Header("Dinner for four in 25 minutes"), summary, Divider(), recipes, source, compare])',
    '$cook = false',
    'summary = Section($cook ? ' + comparison('cooking_minutes', 'cooking') + ' : ' + comparison('preparation_minutes', 'prep') + ')',
    'recipes = Fields([' + fields.join(', ') + '])',
    'source = Context("Drupal · Umami recipes")',
    'compare = Actions([Button($cook ? "Compare prep time" : "Compare cooking time", Action([@Set($cook, !$cook)]))])',
  ].join('\n');
}

export async function render(recipes) {
  const program = programFor(recipes);
  const engine = createEngine(slackChannel);
  const prep = await engine.renderState(program);
  const button = prep.output.find(block => block.type === 'actions').elements[0];
  const cook = await engine.applyInteraction(program, prep.state, { actionId: button.action_id });
  const payload = ({ text, output }) => ({ text, blocks: output });
  return { program, prep: payload(prep), cook: payload(cook) };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const input = process.argv[2] || new URL('./recipes.json', import.meta.url);
  const data = JSON.parse(await readFile(input, 'utf8'));
  const { program, prep, cook } = await render(Array.isArray(data) ? data : selectRecipes(data));
  await writeFile('comparison.openui', program + '\n');
  for (const [view, message] of Object.entries({ prep, cook })) {
    await writeFile('slack-' + view + '.json', JSON.stringify(message, null, 2) + '\n');
  }
  console.log('Compiled two Block Kit views locally. Nothing was sent.');
  await import("./build-html.mjs");
}
