// Canvas stores the display with each block, so a layout can mix view modes.
const modes = new Map([
  ['card', 'Card'],
  ['openui_guest', 'Guest menu'],
  ['openui_kitchen', 'Kitchen'],
  ['openui_shopping', 'Shopping list'],
  ['openui_print', 'Print'],
]);

export const canvasAliases = {
  Columns: 'openui_content:columns',
  Recipe: { component: 'openui_content:entity', props: ['entity_id', 'view_mode'], fixed: { entity_type: 'node' } },
};

export function canvasProgram(items) {
  if (items.length !== 2 || !items.every(({ id, mode }) => /^[1-9]\d{0,18}$/.test(id) && modes.has(mode))) {
    throw new Error('Expected two Canvas recipe blocks with approved displays.');
  }
  const compact = items.every(item => item.mode === 'card' || item.mode === 'openui_guest');
  const recipe = item => 'Recipe("' + item.id + '", "' + item.mode + '")';
  return [
    ...(compact ? ['root = Page([pair])', 'pair = Columns(firstDish, secondDish)'] : ['root = Page([firstDish, secondDish])']),
    'firstDish = ' + recipe(items[0]),
    'secondDish = ' + recipe(items[1]),
  ];
}

export function blocks(page, dishes, move, setMode) {
  const list = document.getElementById('blocks');
  list.replaceChildren();
  for (const [index, block] of page.items.entries()) {
    const row = document.createElement('li');
    row.dataset.block = block.uuid;
    const title = document.createElement('span');
    title.textContent = dishes[index].title;
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'View mode · ' + title.textContent);
    for (const [id, label] of modes) select.add(new Option(label, id));
    select.value = block.mode;
    select.disabled = true;
    select.onchange = () => setMode(block.uuid, select.value);

    const button = document.createElement('button');
    button.textContent = index === 0 ? 'Move down' : 'Move up';
    button.setAttribute('aria-label', button.textContent + ' · ' + title.textContent);
    button.disabled = true;
    button.onclick = () => move(page.items.map(item => item.uuid).reverse(), block.uuid);
    row.append(title, select, button);
    list.append(row);
  }
}
