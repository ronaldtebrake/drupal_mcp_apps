import { blocks } from './canvas.js';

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

export function membership(dishes, matches, minutes) {
  const table = el('membership');
  for (const button of document.querySelectorAll('[data-limit]')) {
    button.setAttribute('aria-pressed', Number(button.dataset.limit) === minutes);
  }
  table.replaceChildren();
  let count = 0;
  for (const dish of dishes) {
    const row = document.createElement('tr');
    cell(row, 'th', dish.title).scope = 'row';
    cell(row, 'td', dish.preparation_minutes + ' min');
    const included = matches.includes(dish.entity_id);
    if (included) count++;
    cell(row, 'td', included ? 'Yes' : 'No').dataset.match = String(included);
    table.append(row);
  }
  el('all-dishes').textContent = 'All dishes (' + dishes.length + ')';
  el('view-matches').textContent = 'View matches (' + count + ')';
  el('view-count').textContent = count + ' of ' + dishes.length + ' dishes fit the ' + minutes + '-minute limit.';
  const prep = dishes[0].preparation_minutes;
  el('try-edit').textContent = prep > minutes && prep <= 15
    ? 'Raise the limit to 15 minutes. Watch the first dish rejoin the View.'
    : prep > 10 && prep <= minutes
      ? 'Try a 10-minute limit. Both dishes will stay on your menu.'
      : 'Edit the first dish to ' + (prep <= minutes ? (minutes < 12 ? 12 : 20) : 3) + ' minutes. Your menu keeps both dishes as the View changes.';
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
  if ((ids.length !== 1 && ids.length !== 2) || !ids.every(id => /^[1-9]\d{0,18}$/.test(id))) throw new Error('Expected one or two Drupal recipe IDs.');
  if (ids.length === 1) return ['root = Page([dish])', 'dish = RecipeCard("' + ids[0] + '")'];
  return [
    ...(sideBySide ? ['root = Page([pair])', 'pair = Columns(firstDish, secondDish)'] : ['root = Page([firstDish, secondDish])']),
    'firstDish = RecipeCard("' + ids[0] + '")',
    'secondDish = RecipeCard("' + ids[1] + '")',
  ];
}

export function displayMenu({ draft, page, dishes, matches, minutes, mode, move, setMode }) {
  if (page) {
    receipt(page, 'Canvas page');
    blocks(page, dishes, move, setMode);
    return 'Drupal Canvas · ' + dishes.length + ' linked recipe blocks';
  }
  if (draft) receipt(draft, 'Drupal collection');
  el('menu-name').textContent = draft?.title || 'Tonight’s menu';
  el('menu-note').textContent = draft
    ? 'Four Drupal view modes show different fields from the same two recipes.'
    : 'Switch the Drupal view mode, then save the pair to use it in Canvas.';
  membership(dishes, matches, minutes);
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
