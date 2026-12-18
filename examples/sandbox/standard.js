import { createLiveRenderer } from './renderer.js';
import signatures from '../../../drupal_openui/tests/fixtures/standard-signatures.json';
import layout from '../../../drupal_openui/tests/fixtures/standard/layout.json';
import forms from '../../../drupal_openui/tests/fixtures/standard/forms.json';
import charts from '../../../drupal_openui/tests/fixtures/standard/charts.json';
import cards from '../../../drupal_openui/tests/fixtures/standard/cards.json';

// Only fixed examples run here. Never execute the editable card input in the
// live library. There are no tools, model calls, content writes or navigation.
const programs = [...layout, ...forms, ...charts, ...cards];
const find = name => programs.find(sample => sample.calls.includes(name));
const ids = tree => tree.flatMap(node => [node.component, ...ids(Object.values(node.slots).flat())]);

export function setupStandard(select) {
  for (const name of Object.keys(signatures).sort()) {
    const option = document.createElement('option');
    option.textContent = option.value = name;
    select.append(option);
  }
  select.value = 'LineChart';
}

export function showStandard({ request, frame, name, ready, failure }) {
  const { source } = find(name);
  const reply = document.getElementById('element-reply');
  const output = document.getElementById('element-progress');
  const signature = key => key + '(' + signatures[key].split(' ').join(', ') + ')';
  document.getElementById('element-source').value = source;
  document.getElementById('element-signatures').textContent = Object.keys(signatures).sort().map(signature).join('\n');
  document.getElementById('standard-signature').textContent = signature(name);
  document.getElementById('catalog-ids').textContent = '';
  output.textContent = '';
  const renderer = createLiveRenderer({
    frame,
    transport: {
      start: () => request('live_start'),
      preview: args => request('live_preview', args),
      asset: args => request('live_asset', args),
    },
    onAction() {
      reply.textContent = 'OpenUI handled the action in this tab. Nothing was saved or sent.';
    },
    onError(error) {
      // The OpenUI runtime also reports an empty diagnostics list on success.
      if (!Array.isArray(error) || error.length) failure();
    },
    onCommit(snapshot) {
      if (snapshot.acting || snapshot.streaming) return;
      const components = [...new Set(ids(snapshot.tree))].map(id => id.replace('openui_elements:', ''));
      output.textContent = 'Drupal components · ' + components.join(', ');
      ready();
    },
  });
  renderer.update(source);
  return renderer;
}
