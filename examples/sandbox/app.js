import { createDrupalRenderer, createPreviewFrame } from './renderer.js';
import { dinnerPicker } from '../umami-codex/browser/picker.mjs';
import { createReplyStream } from './stream.js';
import { matchRecipe, setupStudio } from './studio.js';
import { setupCoverage } from './coverage.js';
import { connect } from './transport.js';

const coverage = setupCoverage();
const byId = id => document.getElementById(id);
const frame = byId('preview');
const bytes = source => new TextEncoder().encode(source).length;
let started, previews, editing = false;
const preview = createPreviewFrame(frame, {
  onCommit({ type, retained, replaced, inserted }) {
    const change = type === 'load' ? 'Frame loaded'
      : [retained + ' kept', replaced + ' replaced', ...(inserted ? [inserted + ' added'] : [])].join(' · ');
    if (editing && type === 'patch' && replaced) {
      editing = false;
      byId('patch-stats').textContent = change;
    }
    byId('dom').textContent = byId('patch-stats').textContent && byId('live-bytes').textContent.endsWith('edit')
      ? 'Edit · ' + byId('patch-stats').textContent : change;
    byId('latest-dom').textContent = change;
  },
});
const dialog = byId('recipe');
const next = byId('next');
const toggle = byId('toggle');
const ask = byId('ask');
const position = byId('position');
const replay = byId('replay');
const pause = byId('pause');
const status = byId('stream-status');
const incoming = byId('incoming');
const [first, followUp] = RECORDED_TURNS;
const progress = text => { byId('stage').textContent = text; };

// Fetch the optional film only on request, preserving the current Drupal session.
const film = byId('film');
const movie = byId('walkthrough');
byId('watch').onclick = () => {
  if (!movie.src) {
    const captions = movie.querySelector('track');
    captions.src = captions.dataset.src;
    movie.src = movie.dataset.src;
  }
  film.showModal();
  movie.play().catch(() => movie.focus());
};
film.onclose = () => movie.pause();

function reportFailure() {
  coverage.failed();
  byId('loading').hidden = true;
  byId('picker').setAttribute('aria-busy', 'false');
  byId('actions').hidden = incoming.hidden = replay.hidden = true;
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

function showGuide(step) {
  byId('intro-title').hidden = step === 'browse';
  for (const name of ['stream', 'chat', 'browse']) {
    byId(name + '-guide').hidden = name !== step;
  }
}

function showTurn(question, turn) {
  byId('reply-label').textContent = 'Recorded reply';
  byId('speaker').textContent = turn === first ? 'Question' : 'Follow-up';
  byId('question').textContent = question;
  byId('answer').textContent = turn.reply;
  byId('turn').hidden = false;
}

async function start() {
  let renderer, stream, snapshot, message;
  let paused = false, browsing = false;
  function showPauseState() {
    pause.textContent = paused ? 'Resume stream' : 'Pause on first card';
    status.textContent = frame.hidden ? 'Preparing the first card…'
      : paused ? 'Stream paused' : 'Streaming the soup card…';
  }
  pause.onclick = () => {
    if (pause.getAttribute('aria-disabled') === 'true') return;
    paused = !paused;
    stream?.setPaused(paused);
    showPauseState();
  };
  byId('loading').hidden = byId('actions').hidden = false;
  showTurn(first.input, first);
  const connection = await connect(progress);
  coverage.ready(connection);
  const { recipes, transport, detail } = connection;
  // The recorded conversation identifies the soup before any local renames.
  const recordedRecipes = structuredClone(recipes);
  setupStudio(connection, {
    showRecipe, first, followUp, replay: play,
    pickedMain: () => snapshot?.tree?.[0]?.slots?.first?.[0]?.props?.entity_id,
  });
  const recipeFor = slot => recipes.find(recipe => recipe.entity_id === slot[0].props.entity_id);
  byId('edit').textContent = followUp.program;
  progress('Rendering the pasta…');

  let navigation = {};
  let ready = false;
  function setReady(value) {
    ready = value;
    byId('picker').setAttribute('aria-busy', String(!ready));
    for (const button of [next, toggle, ask, replay]) button.setAttribute('aria-disabled', String(!ready));
  }
  window.addEventListener('message', event => {
    if (!frame.contentWindow || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'openui:navigate' && byId('dinner-page').hidden) return;
    const { type, height, id } = event.data || {};
    if (type === 'openui:resize' && Number.isFinite(height) && height > 0) {
      frame.style.height = Math.min(8000, Math.ceil(height)) + 'px';
    }
    // The first streamed card is already a validated Drupal preview. Its
    // own navigation works while the conversation action is still withheld.
    if (type !== 'openui:navigate' || (!ready && (!stream || frame.hidden)) || dialog.open
        || typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !Object.hasOwn(navigation, id)) return;
    // The preview sends only a digest. Match its authorized destination to
    // a known catalog entry and display it locally, never follow a raw URL.
    const recipe = matchRecipe(navigation, recipes, id);
    if (recipe) void showRecipe(recipe, detail);
  });

  function showPicker(state) {
    const [cycle, ingredients] = state.actions;
    const moveFocus = document.activeElement === ask;
    showGuide('browse');
    ask.hidden = true;
    next.querySelector('span').textContent = cycle.label;
    next.hidden = false;
    toggle.hidden = !ingredients;
    if (ingredients) {
      toggle.textContent = ingredients.label;
      toggle.setAttribute('aria-expanded', String(ingredients.value));
    }
    const { first, second } = state.tree[0].slots;
    const main = recipeFor(first);
    const soup = recipeFor(second);
    position.textContent = 'Main ' + (cycle.value + 1) + ' of ' + cycle.size + ' · ' + main.total_minutes + ' min';
    // Once the visitor cycles away from the recorded answer, describe the
    // current pair using Drupal's catalog instead of attributing it to AI.
    if (cycle.value !== 0) browsing = true;
    byId('return-tip').hidden = browsing;
    byId('compare-tip').hidden = !browsing;
    if (browsing) {
      byId('speaker').textContent = 'Starter';
      byId('question').textContent = soup.title;
      byId('reply-label').textContent = 'Selected main';
      byId('answer').textContent = main.title;
    }
    byId('state').textContent = state.actions.map(action => action.variable + ' = ' + action.value).join('   ');
    byId('picker-program').textContent = state.program;
    if (browsing || ingredients?.value) {
      byId('live-bytes').textContent = bytes(state.program) + ' B picker';
      byId('dom').textContent = byId('latest-dom').textContent;
    }
    byId('picker-source').hidden = false;
    if (moveFocus) next.focus({ preventScroll: true });
  }

  function onPreview(html, metadata) {
    if (snapshot.streaming) {
      stream.preview(snapshot.program);
      // The first validated composition is just the empty two-column layout.
      if (!snapshot.tree[0]?.slots.first?.length) return;
    }
    if (!byId('first-card').textContent) {
      byId('first-card').textContent = 'First card ' + Math.round(performance.now() - started) + ' ms';
    }
    navigation = metadata.navigation;
    preview.render(html);
    frame.hidden = false;
    byId('loading').hidden = true;
    incoming.hidden = !snapshot.streaming;
    if (snapshot.streaming) showPauseState();
  }

  function onState(state) {
    snapshot = state;
    setReady(false);
    if (state.error) {
      stream?.stop();
      return reportFailure();
    }
    // A one-shot action is consumed before dispatch. Wait until the next
    // validated program has its own actions before enabling the toolbar.
    if (state.busy || !state.actions.length) return;
    if (state.action.type === 'continue_conversation') {
      stream.stop();
      stream = null;
      const moveFocus = document.activeElement === pause;
      showGuide('chat');
      pause.hidden = status.hidden = true;
      ask.querySelector('span').textContent = state.action.label;
      ask.hidden = false;
      position.textContent = 'Pasta bake · ' + recipeFor(state.tree[0].slots.first).total_minutes + ' min';
      byId('source-title').textContent = 'First reply';
      if (moveFocus) ask.focus({ preventScroll: true });
    } else {
      showPicker(state);
    }
    replay.hidden = position.hidden = false;
    setReady(true);
  }

  function play() {
    renderer?.dispose();
    stream?.stop();
    started = performance.now();
    previews = 0;
    editing = false;
    byId('metrics').hidden = false;
    for (const id of ['first-card', 'dom', 'patch-stats']) byId(id).textContent = '';
    message = null;
    browsing = false;
    setReady(false);
    showGuide('stream');
    showTurn(first.input, first);
    frame.hidden = next.hidden = toggle.hidden = ask.hidden = replay.hidden = position.hidden = true;
    byId('change').hidden = byId('edit-note').hidden = byId('picker-source').hidden = true;
    status.hidden = pause.hidden = byId('stream-note').hidden = byId('inspector').hidden = false;
    incoming.hidden = !byId('loading').hidden;
    byId('source-title').textContent = 'Streaming reply';
    showPauseState();
    renderer = createDrupalRenderer({
      transport: {
        ...transport,
        preview(args) {
          byId('requests').textContent = (++previews) + (previews === 1 ? ' preview' : ' previews');
          return transport.preview(args);
        },
      },
      interactive: true, onState, onPreview,
      onToAssistant(label) {
        if (label !== followUp.input || message) throw new Error('No matching recorded turn.');
        message = label;
      },
    });
    stream = createReplyStream(first.program, CARD_INTERVAL_MS, (source, partial) => {
      byId('live-bytes').textContent = bytes(source) + ' B received';
      byId('program').textContent = source;
      byId('line').textContent = source.split('\n').at(-1);
      if (!partial) {
        status.textContent = 'Rendering the soup…';
        pause.setAttribute('aria-disabled', 'true');
      }
      void renderer.update(source, { streaming: partial });
    });
    pause.removeAttribute('aria-disabled');
    stream.setPaused(paused);
    stream.start();
  }

  ask.onclick = async () => {
    if (!ready || message || ask.hidden) return;
    try {
      await renderer.triggerAction(0, snapshot.actions);
      if (!message) return;
      editing = true;
      byId('change').hidden = false;
      byId('live-bytes').textContent = bytes(followUp.program) + ' B edit';
      await renderer.patch([followUp.program]);
      showTurn(message, followUp);
      byId('stream-note').hidden = true;
      byId('change').hidden = byId('edit-note').hidden = false;
      byId('source-title').textContent = 'Merged reply';
      byId('program').textContent = snapshot.program;

      // Preserve the recorded edit verbatim. Start the picker's @Set controls
      // on that same pair, reusing the iframe, Drupal session and asset cache.
      const firstMainId = snapshot.tree[0].slots.first[0].props.entity_id;
      const picker = dinnerPicker(recordedRecipes, { firstMainId });
      if (!picker) throw new Error('The edited recipe is not available.');
      await renderer.update(picker.program);
    } catch {
      reportFailure();
    }
  };
  [next, toggle].forEach((button, index) => {
    button.onclick = () => {
      if (ready && !button.hidden && snapshot.actions[index]) void renderer.triggerAction(index, snapshot.actions);
    };
  });
  replay.onclick = () => {
    if (!ready) return;
    play();
    // Replay sits below both cards on a phone. Keep the stream in view
    // even when the inspector is open far down the page.
    const picker = byId('picker');
    if (picker.getBoundingClientRect().top < 0) picker.scrollIntoView();
    pause.focus({ preventScroll: true });
  };
  play();
}

start().catch(reportFailure);
