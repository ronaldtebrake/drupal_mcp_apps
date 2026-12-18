/** Choose readable Umami dishes. Only the numeric Drupal IDs enter the program. */
export function dinnerPicker(recipes, { firstMainId } = {}) {
  const available = recipes.filter(recipe => /^[1-9]\d{0,18}$/.test(String(recipe.entity_id)));
  const soup = available.find(recipe => /watercress soup/i.test(recipe.title));
  const mains = [];
  for (const pattern of [/pasta bake/i, /quiche/i, /pizza/i, /green curry/i]) {
    const option = available.find(recipe => pattern.test(recipe.title)
      && recipe.entity_id !== soup?.entity_id && !mains.some(main => main.entity_id === recipe.entity_id));
    if (option) mains.push(option);
  }
  if (!soup || mains.length < 2 || !/pasta bake/i.test(mains[0].title)) return null;
  // A host can continue from an already displayed main. Resolve its ID
  // against the same readable catalog and keep the usual MCP order otherwise.
  if (firstMainId !== undefined) {
    const first = available.find(recipe => recipe.entity_id === firstMainId);
    if (!first || first === soup) return null;
    const index = mains.indexOf(first);
    if (index >= 0) mains.splice(index, 1);
    mains.unshift(first);
  }
  const card = recipe => 'DrupalComponent("openui_content:entity", ' +
    JSON.stringify({ entity_type: 'node', entity_id: String(recipe.entity_id), view_mode: 'card' }) + ', {})';
  const choices = mains.map((_, i) => 'pair' + i);
  const withIngredients = [...mains, soup].every(recipe => Array.isArray(recipe.ingredients) && recipe.ingredients.length);
  const lists = mains.map((_, i) => 'lists' + i);
  const ingredients = recipe => 'DrupalComponent("openui_content:field", ' +
    JSON.stringify({ entity_type: 'node', entity_id: String(recipe.entity_id), field_name: 'field_ingredients', view_mode: 'full' }) + ', {})';
  const program = [
    withIngredients ? 'root = Page([layout, details, next, toggle])' : 'root = Page([layout, next])',
    '$index = 0',
    'layout = [' + choices.join(', ') + '][$index]',
    'next = Button("Next recipe", @Set($index, ($index + 1) % ' + mains.length + '))',
    ...(withIngredients ? [
      '$expanded = false',
      'details = $expanded ? [' + lists.join(', ') + '][$index] : collapsed',
      'toggle = Button($expanded ? "Hide ingredients" : "Show ingredients", @Set($expanded, !$expanded))',
    ] : []),
    ...choices.map((name, i) => name + ' = DrupalComponent("openui_content:columns", {}, {"first":[main' + i + '],"second":[soup]})'),
    ...mains.map((recipe, i) => 'main' + i + ' = ' + card(recipe)),
    'soup = ' + card(soup),
    ...(withIngredients ? [
      'collapsed = DrupalComponent("openui_content:columns", {}, {})',
      ...lists.map((name, i) => name + ' = DrupalComponent("openui_content:columns", {}, {"first":[items' + i + '],"second":[soupItems]})'),
      ...mains.map((recipe, i) => 'items' + i + ' = ' + ingredients(recipe)),
      'soupItems = ' + ingredients(soup),
    ] : []),
  ].join('\n');
  return { title: 'What goes with watercress soup?', recipes: [], program };
}
