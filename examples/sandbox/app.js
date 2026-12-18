import { createDrupalRenderer, createPreviewFrame } from './renderer.js';
import { dinnerPicker } from '../umami-codex/browser/picker.mjs';
import { createReplyStream } from './stream.js';
import { connect } from './transport.js';

const byId = id => document.getElementById(id);
const frame = byId('preview');
const preview = createPreviewFrame(frame);
const dialog = byId('recipe');
const next = byId('next');
const toggle = byId('toggle');
const ask = byId('ask');
const restart = byId('restart');
const replay = byId('replay');
const pause = byId('pause');
const status = byId('stream-status');
const incoming = byId('incoming');
const [first, followUp] = RECORDED_TURNS;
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

function showGuide() {
  const fragment = ['#stream', '#follow-up'].includes(location.hash) ? location.hash : '#browse';
  for (const link of byId('examples').querySelectorAll('a')) {
    if (link.hash === fragment) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('browse-guide').hidden = byId('browse-note').hidden = fragment !== '#browse';
  byId('stream-guide').hidden = byId('stream-note').hidden = fragment !== '#stream';
  byId('chat-guide').hidden = byId('chat-note').hidden = fragment !== '#follow-up';
}

async function start() {
  byId('loading').hidden = false;
  const { recipes, transport, detail } = await connect(progress);
  const picker = dinnerPicker(recipes);
  if (!picker) throw new Error('No matching recipes.');
  byId('edit').textContent = followUp.program;
  progress('Rendering the first pair…');

  let navigation = {};
  let ready = false;
  function setReady(value) {
    ready = value;
    byId('picker').setAttribute('aria-busy', String(!ready));
    for (const button of [next, toggle, ask, restart, replay]) button.setAttribute('aria-disabled', String(!ready));
  }
  window.addEventListener('message', event => {
    if (!frame.contentWindow || event.source !== frame.contentWindow) return;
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
    const target = navigation[id];
    if (typeof target !== 'string' || !URL.canParse(target)) return;
    const url = new URL(target);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return;
    const recipe = recipes.find(item => new URL(item.url, url.origin).href === url.href);
    if (recipe) void showRecipe(recipe, detail);
  });

  function showTurn(question, turn, program) {
    const edited = turn === followUp;
    byId('speaker').textContent = edited ? 'Follow-up' : 'Question';
    byId('question').textContent = question;
    byId('answer').textContent = turn.reply;
    byId('turn').hidden = false;
    const minutes = id => recipes.find(recipe => recipe.entity_id === id).total_minutes;
    byId('position').textContent = edited
      ? 'Main changed · ' + minutes('3') + ' min → ' + minutes('20') + ' min'
      : 'Pasta bake · ' + minutes('3') + ' min';
    byId('source-title').textContent = edited ? 'Merged program' : 'First reply';
    byId('change').hidden = !edited;
    byId('state').textContent = '';
    byId('program').textContent = program;
    const moveFocus = document.activeElement === (edited ? ask : restart);
    ask.hidden = edited;
    restart.hidden = !edited;
    if (moveFocus) (edited ? restart : ask).focus({ preventScroll: true });
  }

  function showPicker(actions, program) {
    const [cycle, ingredients] = actions;
    next.querySelector('span').textContent = cycle.label;
    next.hidden = false;
    byId('position').textContent = 'Main ' + (cycle.value + 1) + ' of ' + cycle.size;
    toggle.hidden = !ingredients;
    if (ingredients) {
      toggle.textContent = ingredients.label;
      toggle.setAttribute('aria-expanded', String(ingredients.value));
    }
    byId('source-title').textContent = 'Current state';
    byId('state').textContent = actions.map(action => action.variable + ' = ' + action.value).join('   ');
    byId('program').textContent = program;
  }

  // A replay starts a new conversation with a fresh one-shot action. Reuse
  // the Drupal worker and the preview document, including its shortlist.
  let renderer, stream;
  function openExample(play = location.hash === '#stream') {
    stream?.stop();
    stream = null;
    pause.hidden = replay.hidden = status.hidden = incoming.hidden = true;
    renderer?.dispose();
    setReady(false);
    const streamingExample = location.hash === '#stream';
    const chat = streamingExample || location.hash === '#follow-up';
    byId('position').hidden = streamingExample;
    byId('stream-hint').hidden = !play;
    byId('stream-result').hidden = play;
    byId('error').hidden = true;
    if (dialog.open) dialog.close();

    let snapshot, message, restoreFocus;
    function finishStream() {
      stream?.stop();
      stream = null;
      status.hidden = pause.hidden = incoming.hidden = true;
      replay.hidden = !streamingExample;
      byId('stream-hint').hidden = true;
      byId('stream-result').hidden = false;
    }
    const instance = createDrupalRenderer({
      transport,
      interactive: true,
      onToAssistant: chat ? label => {
        if (label !== followUp.input || message) throw new Error('No matching recorded turn.');
        message = label;
      } : undefined,
      onPreview(html, metadata) {
        if (snapshot.streaming) {
          stream.preview(snapshot.program);
          // Validate the empty layout too, but keep the same preview document
          // and its local shortlist until there's an actual card to display.
          if (!snapshot.tree[0]?.slots.first?.length) return;
          status.textContent = 'Streaming the soup card…';
          pause.hidden = false;
        }
        incoming.hidden = !snapshot.streaming;
        navigation = metadata.navigation;
        preview.render(html);
        frame.hidden = false;
        byId('loading').hidden = true;
      },
      onState(state) {
        snapshot = state;
        setReady(false);
        if (state.error) {
          finishStream();
          return reportFailure();
        }
        // An outbound action is consumed before dispatch. The edit below
        // explicitly releases the UI after the new program is accepted.
        if (state.busy || !state.actions.length) return;
        if (chat) {
          finishStream();
          next.hidden = toggle.hidden = true;
          ask.querySelector('span').textContent = state.action.label;
          showTurn(first.input, first, state.program);
          if (restoreFocus && document.activeElement === document.body) ask.focus({ preventScroll: true });
        } else {
          ask.hidden = restart.hidden = byId('turn').hidden = byId('change').hidden = true;
          showPicker(state.actions, state.program);
        }
        byId('actions').hidden = byId('inspector').hidden = false;
        setReady(true);
      },
    });
    renderer = instance;
    [next, toggle].forEach((button, index) => {
      button.onclick = () => {
        if (ready && !chat && snapshot.actions[index]) void instance.triggerAction(index, snapshot.actions);
      };
    });
    ask.onclick = async () => {
      if (!ready || !chat || message) return;
      try {
        // Wait for the renderer to finish dispatch before editing the same
        // preview. Only the exact question delivered by @ToAssistant matches.
        await instance.triggerAction(0, snapshot.actions);
        if (renderer !== instance || !message) return;
        await instance.patch([followUp.program]);
        if (renderer !== instance) return;
        showTurn(message, followUp, snapshot.program);
        setReady(true);
      } catch {
        if (renderer === instance) reportFailure();
      }
    };
    if (!play) {
      void instance.update(chat ? first.program : picker.program);
      return;
    }

    // Only the recorded reply text precedes the stream. Reveal each line
    // of OpenUI Lang at the same time it enters the renderer.
    showTurn(first.input, first, '');
    byId('loading').hidden = byId('change').hidden = true;
    next.hidden = toggle.hidden = ask.hidden = frame.hidden = true;
    byId('actions').hidden = byId('inspector').hidden = status.hidden = incoming.hidden = false;
    byId('source-title').textContent = 'Streaming reply';
    status.textContent = 'Rendering the layout…';
    pause.textContent = 'Pause stream';
    stream = createReplyStream(first.program, (source, partial) => {
      byId('program').textContent = source;
      byId('line').textContent = source.split('\n').at(-1);
      if (partial && frame.hidden && source.includes('\nmain =')) status.textContent = 'Rendering the pasta…';
      if (!partial) {
        restoreFocus = document.activeElement === pause;
        status.textContent = 'Rendering the soup…';
        pause.hidden = true;
      }
      void instance.update(source, { streaming: partial });
    });
    stream.start();
  }
  pause.onclick = () => {
    if (!stream || pause.hidden) return;
    const paused = stream.togglePause();
    pause.textContent = paused ? 'Resume stream' : 'Pause stream';
    status.textContent = paused ? 'Stream paused' : 'Streaming the soup card…';
  };
  replay.onclick = () => { if (ready) openExample(true); };
  restart.onclick = () => { if (ready) openExample(false); };
  window.addEventListener('hashchange', () => openExample());
  openExample();
}

window.addEventListener('hashchange', showGuide);
showGuide();
start().catch(reportFailure);
