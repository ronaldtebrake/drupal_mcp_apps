// The editor supplies only a display choice. Drupal resolves the current
// selection, recipe data and View membership again on every menu visit.
const el = id => document.getElementById(id);
const displays = {
  guest: 'Guest menu', kitchen: 'Kitchen', shopping: 'Shopping list', print: 'Print layout',
};

function cell(row, tag, text) {
  const part = document.createElement(tag);
  part.textContent = text;
  row.append(part);
  return part;
}

function membership(dishes, matches, saved) {
  const table = el('membership');
  table.replaceChildren();
  for (const dish of dishes) {
    const row = document.createElement('tr');
    cell(row, 'th', dish.title).scope = 'row';
    cell(row, 'td', dish.preparation_minutes + ' min');
    const included = matches.includes(dish.entity_id);
    cell(row, 'td', included ? 'Yes' : 'No').dataset.match = String(included);
    table.append(row);
  }
  const main = dishes[0];
  const quick = matches.includes(main.entity_id);
  el('try-edit').textContent = 'Try changing the first dish to ' + (quick ? '12' : '3') +
    ' minutes of prep. It will ' + (quick ? 'leave' : 'join') + ' the View and stay on ' +
    (saved ? 'your saved menu.' : 'this menu.');
}

function blocks(page, dishes, move) {
  const list = el('blocks');
  list.replaceChildren();
  for (const [index, dish] of dishes.entries()) {
    const row = document.createElement('li');
    const block = page.items[index];
    row.dataset.block = block.uuid;
    cell(row, 'span', dish.title);
    const button = cell(row, 'button', index === 0 ? 'Move down' : 'Move up');
    button.setAttribute('aria-label', button.textContent + ' · ' + dish.title);
    button.disabled = true;
    button.onclick = () => {
      const order = page.items.map(item => item.uuid);
      const target = index === 0 ? 1 : index - 1;
      [order[index], order[target]] = [order[target], order[index]];
      move(order, block.uuid);
    };
    list.append(row);
  }
}

function receipt(record, label) {
  const summary = el('receipt');
  summary.replaceChildren();
  cell(summary, 'strong', record.title + ' · Unpublished');
  summary.append(label + ' ' + record.id + ' · Revision ' + record.revision);
  summary.hidden = false;
}

// Only the ordered IDs enter OpenUI. All field formatting happens in Drupal.
export function menuProgram(ids, sideBySide) {
  if (ids.length !== 2 || !ids.every(id => /^[1-9]\d{0,18}$/.test(id))) throw new Error('Expected two Drupal recipe IDs.');
  return [
    ...(sideBySide ? ['root = Page([pair])', 'pair = Columns(firstDish, secondDish)'] : ['root = Page([firstDish, secondDish])']),
    'firstDish = RecipeCard("' + ids[0] + '")',
    'secondDish = RecipeCard("' + ids[1] + '")',
  ];
}

export function displayMenu({ draft, page, dishes, matches, mode, move }) {
  if (page) {
    receipt(page, 'Canvas page');
    blocks(page, dishes, move);
    return 'Drupal Canvas · ' + dishes.length + ' linked recipe blocks';
  }
  if (draft) receipt(draft, 'Drupal collection');
  el('menu-name').textContent = draft?.title || 'Tonight’s menu';
  el('menu-note').textContent = draft
    ? 'One saved selection, four Drupal view modes. Edit a recipe to see what changes.'
    : 'Switch the Drupal view mode, then save the pair to use it in Canvas.';
  membership(dishes, matches, draft);
  return displays[mode] + ' · Drupal view mode openui_' + mode;
}

// A browser paginates an iframe as one indivisible box. Build a flowing
// paper copy from the print display's text only. Keep the document inert:
// never attach nodes, attributes or markup from a preview to the host.
export function printSheets(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const paper = el('paper');
  paper.replaceChildren();
  for (const recipe of template.content.querySelectorAll('article.openui-recipe--print')) {
    const sheet = cell(paper, 'article', '');
    cell(sheet, 'h2', recipe.querySelector('h2')?.textContent.trim());
    const facts = cell(sheet, 'dl', '');
    for (const field of recipe.querySelectorAll('.openui-recipe__facts .field')) {
      const pair = cell(facts, 'div', '');
      cell(pair, 'dt', field.querySelector('.field__label')?.textContent.trim());
      cell(pair, 'dd', field.querySelector('.field__item')?.textContent.trim());
    }
    for (const field of recipe.querySelectorAll('.openui-recipe__details .field')) {
      const heading = field.querySelector('.field__label');
      if (heading) cell(sheet, 'h3', heading.textContent.trim());
      const lines = field.querySelectorAll('li, p:not(li p)');
      const list = cell(sheet, lines.length ? 'ol' : 'ul', '');
      for (const line of lines.length ? lines : field.querySelectorAll('.field__item')) {
        cell(list, 'li', line.textContent.trim());
      }
    }
  }
}
