import { App } from '@modelcontextprotocol/ext-apps';
import { mountUmami } from '../../openui_umami/ui/app.js';
import { createUmamiMcpAdapter, openUmamiLink } from './adapter.js';
import { bindUmamiInput } from './input.js';

const app = new App({ name: 'Drupal Umami renderer', version: '1.0.0' }, {}, { autoResize: true });
let ready;
const adapter = createUmamiMcpAdapter(app, { ready: () => ready });
const root = document.getElementById('app');
const ui = mountUmami({ root, ...adapter, config: { awaitingInput: true }, navigate: (url) => openUmamiLink(app, url) });
const showError = (error) => {
  const output = root.querySelector('.openui-ask-error');
  output.textContent = error.message || 'The MCP host could not open the umami app.';
  output.hidden = false;
};
// Register partial/full input, final result and cancellation before connect.
bindUmamiInput(app, ui);
app.onteardown = async () => { ui.dispose(); return {}; };
ready = app.connect().catch((error) => { showError(error); throw error; });
// Avoid an unhandled promise if the user has not submitted a request yet.
void ready.catch(() => {});
window.addEventListener('pagehide', () => { ui.dispose(); void app.close(); }, { once: true });
