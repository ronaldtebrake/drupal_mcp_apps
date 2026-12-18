import { setupStandard, showStandard } from './standard.js';
import { createDrupalRenderer, createElementLibrary, createPreviewFrame } from './renderer.js';

// The first program is the sample in the Renderer FAQ at burnthechat.com.
// Its statistic is illustrative, independent of the verification suites.
const samples = {
  card: [
    'root = Card([h, s, b])',
    'h = CardHeader("All green")',
    's = Stat("Tests", "188")',
    'b = Button("Ship it")',
  ],
  list: [
    'root = Stack([title, steps])',
    'title = TextContent("Tonight’s menu", "large-heavy")',
    'steps = ListBlock([a, b], "number")',
    'a = ListItem("Starter", "Watercress soup")',
    'b = ListItem("Main", "Garlic mushrooms on toast")',
  ],
};
const byId = id => document.getElementById(id);
const supported = catalog => Object.keys(catalog).filter(id => catalog[id].supported).sort();

export function setupCoverage() {
  const panel = byId('coverage'), frame = byId('element-frame');
  const source = byId('element-source'), run = byId('run-elements');
  const status = byId('element-status'), reply = byId('element-reply');
  const presets = panel.querySelectorAll('[data-example]');
  const seen = new Set();
  const choice = byId('standard-choice');
  setupStandard(choice);
  let standard = false;
  let connection, renderer, preview, generation = 0;
  source.value = samples.card.join('\n');

  function stop() {
    generation++;
    renderer?.dispose();
    preview?.dispose();
    frame.hidden = true;
    frame.removeAttribute('srcdoc');
  }

  async function play() {
    byId('standard-browser').hidden = !standard;
    byId('element-hint').textContent = standard ? '· Tested example' : '· Edit the sample and run it again';
    run.textContent = standard ? 'Reset example' : 'Stream in Drupal';
    byId('element-progress').textContent = '';
    if (!connection) return;
    stop();
    const current = generation;
    const { request, recipes, catalog } = connection;
    const lines = source.value.split(/\r?\n/).filter(line => line.trim());
    run.disabled = source.readOnly = true;
    reply.textContent = '';
    status.textContent = 'Opening a Drupal preview…';
    try {
      if (standard) {
        byId('catalog-summary').textContent = 'Choose a call to run its example in Drupal. Try the controls in the preview.';
        status.textContent = 'Rendering in Drupal…';
        renderer = showStandard({
          request, frame, name: choice.value,
          ready() {
            if (generation !== current) return;
            frame.hidden = false;
            run.disabled = false;
            status.textContent = choice.value + ' · Rendered by Drupal';
          },
          failure() {
            if (generation !== current) return;
            stop();
            run.disabled = false;
            status.textContent = 'Drupal could not render this example. Choose another or reset.';
          },
        });
        return;
      }
      // Separate sessions keep the editable sample out of the dinner picker.
      const boot = await request('elements_start');
      if (generation !== current) return;
      const compact = createElementLibrary(boot.catalog);
      const elements = supported(boot.catalog), bindings = supported(catalog);
      byId('catalog-summary').textContent = 'Editable samples · ' + elements.length + ' OpenUI elements · ' + bindings.length
        + ' Drupal content components · ' + recipes.length + ' recipes in English and Spanish';
      byId('element-signatures').textContent = compact.prompt;
      byId('catalog-ids').textContent = 'Elements: ' + elements.join(', ') + '. Recipes: ' + bindings.join(', ') + '.';
      if (!lines.length || lines.length > 20 || !/^root\s*=/.test(lines[0])) throw new Error();
      const transport = {
        start: async () => boot,
        preview: args => request('elements_preview', args),
        asset: args => request('elements_asset', args),
      };

      let state, idle, commit, labels;
      preview = createPreviewFrame(frame, { onCommit: () => commit?.resolve() });
      renderer = createDrupalRenderer({
        transport, compact,
        onState(value) {
          state = value;
          if (!value.busy) idle?.resolve();
        },
        onPreview(html) {
          // Count IDs Drupal actually put on Twig elements, including nested
          // slots. Parse as inert markup. Only the sandbox displays it.
          const doc = new DOMParser().parseFromString(html, 'text/html');
          for (const node of doc.querySelectorAll('[data-component-id]')) {
            if (elements.includes(node.dataset.componentId)) seen.add(node.dataset.componentId);
          }
          labels = [...doc.querySelectorAll('button[data-openui-button]')].map(button => button.textContent);
          byId('element-progress').textContent = seen.size + ' of ' + elements.length
            + ' elements rendered in this tab' + (seen.size < elements.length ? ' · Try both examples' : '');
          frame.hidden = false;
          commit = Promise.withResolvers();
          preview.render(html);
        },
      });

      for (let n = 1; n <= lines.length; n++) {
        const streaming = n < lines.length;
        status.textContent = 'Line ' + n + ' of ' + lines.length + ' · ' + lines[n - 1].split('=')[0].trim();
        // Wait for Drupal and for the iframe. A line that leaves the tree
        // unchanged needs neither a request nor a second frame commit.
        commit = idle = null;
        await renderer.update(lines.slice(0, n).join('\n'), { streaming });
        if (generation !== current) return;
        if (state.busy) {
          idle = Promise.withResolvers();
          await idle.promise;
        }
        if (generation !== current) return;
        if (state.error) throw new Error();
        if (commit) {
          let timeout;
          const limit = new Promise((_, reject) => { timeout = setTimeout(reject, 5000); });
          await Promise.race([commit.promise, limit]).finally(() => clearTimeout(timeout));
        }
        if (generation !== current) return;
        if (streaming) await new Promise(resolve => setTimeout(resolve, 330));
        if (generation !== current) return;
      }
      status.textContent = lines.length + ' lines · Rendered by Drupal';
      if (labels?.length) {
        reply.textContent = 'Try the button. Its label stays in this tab.';
        preview.enableButtons(index => {
          if (generation === current && labels[index]) reply.textContent = 'You chose “' + labels[index] + '”. No message was sent.';
        });
      }
    } catch {
      if (generation !== current) return;
      stop();
      status.textContent = 'Couldn’t render this example. Check the calls below or choose a sample.';
    }
    run.disabled = false;
    source.readOnly = standard;
  }

  function open() {
    panel.showModal();
    panel.scrollTop = 0;
    const requested = new URLSearchParams(location.search).get('component');
    if (requested && [...choice.options].some(option => option.value === requested)) {
      choice.value = requested;
      panel.querySelector('[data-example="standard"]').click();
      return;
    }
    void play();
  }
  window.addEventListener('message', event => {
    if (frame.contentWindow && event.source === frame.contentWindow && event.data?.type === 'openui:resize'
        && Number.isFinite(event.data.height) && event.data.height > 0) {
      frame.style.height = Math.min(800, Math.ceil(event.data.height)) + 'px';
    }
  });
  choice.onchange = () => { if (standard && panel.open) void play(); };
  for (const button of presets) {
    button.onclick = () => {
      for (const item of presets) item.setAttribute('aria-pressed', String(item === button));
      standard = button.dataset.example === 'standard';
      if (!standard) source.value = samples[button.dataset.example].join('\n');
      void play();
    };
  }
  run.onclick = play;
  byId('support').onclick = open;
  byId('coverage-dinner').onclick = () => {
    panel.close();
    location.hash = 'dinner';
  };
  panel.onclose = () => {
    stop();
    if (location.hash === '#compatibility') location.hash = 'dinner';
  };
  function bookmark() {
    if (location.hash === '#compatibility' && !panel.open) open();
    else if (location.hash !== '#compatibility' && panel.open) panel.close();
  }
  window.addEventListener('hashchange', bookmark);
  bookmark();
  return {
    ready(value) {
      connection = value;
      if (panel.open) void play();
    },
    failed() {
      if (!connection) byId('catalog-summary').textContent = 'Drupal couldn’t start. Reload the page to try again.';
    },
  };
}
