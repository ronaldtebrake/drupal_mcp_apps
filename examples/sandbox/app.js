import { createDrupalRenderer, createPreviewFrame } from './renderer.js';
import { dinnerPicker } from '../umami-codex/browser/picker.mjs';
import { connect } from './transport.js';

const byId = id => document.getElementById(id);
const frame = byId('preview');
const preview = createPreviewFrame(frame);
const dialog = byId('recipe');
const next = byId('next');
const toggle = byId('toggle');
const progress = text => { byId('stage').textContent = text; };

function reportFailure() {
  byId('loading').hidden = true;
  byId('picker').setAttribute('aria-busy', 'false');
  byId('error').hidden = false;
}

// Recipe text comes from the same Drupal installation as the cards. A close
// followed by a new click must never display a previous recipe's instructions.
async function showRecipe(recipe, detail) {
  const page = document.createElement('div');
  page.textContent = 'Loading recipe…';
  byId('steps').replaceChildren(page);
  byId('name').textContent = recipe.title;
  dialog.showModal();
  dialog.scrollTop = 0;
  try {
    const { ingredients, instructions } = await detail(recipe.entity_id);
    page.replaceChildren();
    for (const [heading, tag, items] of [['Ingredients', 'ul', ingredients], ['Method', 'ol', instructions]]) {
      const title = document.createElement('h3');
      title.textContent = heading;
      const list = document.createElement(tag);
      for (const text of items) {
        const item = document.createElement('li');
        item.textContent = text;
        list.append(item);
      }
      page.append(title, list);
    }
  } catch {
    page.textContent = 'Drupal couldn’t open this recipe. Close this window and try again.';
  }
}

async function start() {
  byId('loading').hidden = false;
  const { recipes, transport, detail } = await connect(progress);
  const picker = dinnerPicker(recipes);
  if (!picker) throw new Error('No matching recipes.');
  byId('program').textContent = picker.program;
  progress('Rendering the first pair…');

  let navigation = {};
  let actions = [];
  window.addEventListener('message', event => {
    if (!frame.contentWindow || event.source !== frame.contentWindow) return;
    const { type, height, id } = event.data || {};
    if (type === 'openui:resize' && Number.isFinite(height) && height > 0) {
      frame.style.height = Math.min(8000, Math.ceil(height)) + 'px';
    }
    if (type !== 'openui:navigate' || !actions.length || dialog.open
        || typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !Object.hasOwn(navigation, id)) return;
    // The preview sends only a digest. Match its authorized destination to
    // a known catalog entry and display it locally, never follow a raw URL.
    const target = navigation[id];
    if (typeof target !== 'string' || !URL.canParse(target)) return;
    const url = new URL(target);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return;
    const recipe = recipes.find(item => new URL(item.url, url.origin).href === url.href);
    if (recipe) void showRecipe(recipe, detail);
  });

  const renderer = createDrupalRenderer({
    transport,
    interactive: true,
    onPreview(html, metadata) {
      navigation = metadata.navigation;
      preview.render(html);
      frame.hidden = false;
      byId('loading').hidden = true;
    },
    onState(state) {
      // Keep the controls mounted and focused while the renderer revokes
      // the previous snapshot and Drupal checks the new selection.
      actions = state.busy ? [] : state.actions;
      const pending = !actions.length;
      byId('picker').setAttribute('aria-busy', String(pending));
      for (const button of [next, toggle]) button.setAttribute('aria-disabled', String(pending));
      byId('error').hidden = !state.error;
      if (state.error) reportFailure();
      if (pending) return;
      const [cycle, ingredients] = actions;
      next.querySelector('span').textContent = cycle.label;
      byId('position').textContent = 'Main ' + (cycle.value + 1) + ' of ' + cycle.size;
      toggle.hidden = !ingredients;
      if (ingredients) {
        toggle.textContent = ingredients.label;
        toggle.setAttribute('aria-expanded', String(ingredients.value));
      }
      byId('state').textContent = actions.map(action => action.variable + ' = ' + action.value).join('   ');
      byId('actions').hidden = false;
      byId('inspector').hidden = false;
    },
  });
  [next, toggle].forEach((button, index) => {
    button.addEventListener('click', () => {
      if (actions[index]) void renderer.triggerAction(index, actions);
    });
  });
  await renderer.update(picker.program);
}

start().catch(reportFailure);
