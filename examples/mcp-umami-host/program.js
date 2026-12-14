/** Match UmamiExamples::build() against the current account's readable catalog. */
export function quickMains(recipes) {
  return recipes.filter(recipe =>
    recipe.categories?.some(category => /^(main courses?|platos principales)$/i.test(category))
    && recipe.servings === 4 && Number.isFinite(recipe.preparation_minutes)
    && Number.isFinite(recipe.cooking_minutes) && Number.isFinite(recipe.total_minutes)
    && recipe.total_minutes > 0 && recipe.total_minutes <= 30
  ).sort((a, b) => a.total_minutes - b.total_minutes).slice(0, 2);
}

const facts = [
  ['Serves', 'servings', 'field_number_of_servings'],
  ['Prep', 'preparation_minutes', 'field_preparation_time'],
  ['Cook', 'cooking_minutes', 'field_cooking_time'],
];

/** Declare each card first so it can render while its facts are still arriving. */
export function recipeProgram(left, right, timings = false, interactive = false) {
  const component = (type, props) => 'DrupalComponent("openui_content:' + type + '", ' + JSON.stringify(props) + ', {})';
  const lines = ['root = Page([layout])'];
  const slots = [];
  for (const [prefix, recipe] of [['first', left], ['second', right]]) {
    if (!recipe || !/^[1-9][0-9]{0,18}$/.test(recipe.entity_id)) throw new Error('Choose a recipe from this site.');
    const props = { entity_type: 'node', entity_id: String(recipe.entity_id) };
    const children = [];
    lines.push(prefix + 'Card = ' + component('entity', { ...props, view_mode: 'card' }));
    if (timings) {
      for (const [suffix, fact, field] of facts) {
        if (!Number.isFinite(recipe[fact])) continue;
        children.push(prefix + suffix);
        lines.push(prefix + suffix + ' = ' + component('field', { ...props, field_name: field, view_mode: 'full' }));
      }
    }
    // The slot controls display order independently of declaration order.
    children.push(prefix + 'Card');
    slots.push('"' + prefix + '": [' + children.join(', ') + ']');
  }
  lines.splice(1, 0, 'layout = DrupalComponent("openui_content:columns", {}, {' + slots.join(', ') + '})');
  if (interactive && lines.length > 4) {
    lines[1] = lines[1].replace(/^layout =/, 'details =');
    lines.splice(0, 1, 'root = Page([layout, toggle])', '$compact = false',
      'layout = $compact ? cards : details',
      'toggle = Button($compact ? "Compare timings" : "Show cards only", @Set($compact, !$compact))');
    lines.push('cards = DrupalComponent("openui_content:columns", {}, {"first": [firstCard], "second": [secondCard]})');
  }
  return lines.join('\n');
}

// These are local playback boundaries, not model tokens. Cap total work on
// pasted source and always pass the exact original string as final input.
export function* inputPrefixes(program) {
  const parts = program.match(/[^\n]*\n|[^\n]+$/g) || [];
  const step = Math.max(1, Math.ceil(parts.length / 16));
  for (let index = step; index < parts.length; index += step) yield parts.slice(0, index).join('');
}

export async function sendAnswer(bridge, args, result, { signal, playback = false, pause } = {}) {
  if (playback && args.program) {
    for (const program of inputPrefixes(args.program)) {
      if (signal?.aborted) return;
      await bridge.sendToolInputPartial({ arguments: { ...args, program } });
      await pause();
    }
  }
  if (signal?.aborted) return;
  await bridge.sendToolInput({ arguments: args });
  if (!signal?.aborted) await bridge.sendToolResult(result);
}
