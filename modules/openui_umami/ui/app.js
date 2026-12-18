import { toProgram } from '@drupal/openui/composition';
import { createDrupalRenderer, library, mergeDrupalProgram } from '@drupal/openui/renderer';
import { present, describePreview, paintSource } from './presentation.js';
import { playExample } from './example.js';

export const defaultPrompts = {
  discovery: 'Show me quick dinners for four people from this site.',
  comparison: 'Compare these recipes by preparation time, cooking time, servings and ingredients.',
};
const label = (control, value) => {
  if (control.tagName === 'INPUT') control.value = value;
  else control.textContent = value;
};
const boundedQuestion = (value) => {
  if (typeof value !== 'string' || new TextEncoder().encode(value).byteLength > 4000) {
    throw new Error('Use a question of at most 4000 UTF-8 bytes.');
  }
  return value;
};

/** One interface for Drupal's Form API block and the optional MCP host. */
export function mountUmami({ root, transport, generate, config = {}, navigate }) {
  if (!root || !transport) throw new Error('The content interface needs a root and a renderer transport.');
  const prompts = { ...defaultPrompts, ...config.defaultPrompts };
  const view = present(root);
  const hostCancel = root.hasAttribute('data-host-cancel');
  const { q, form, promptInput, submit, compare, stop, frame, provider, status, notice, error, preview,
    replay, change, times, primary, compareBox, inspector, inspect, toggleSource } = view;
  if (!promptInput.value) promptInput.value = prompts.discovery;
  let generation = config.boot?.generation || config.generation, example;
  let active = false, disposed = false, runId = 0, abort, renderer, lastHtml = '', lastSource = '';
  let rendererState = { busy: false, streaming: false }, selectedIds = [], navigation = {};
  let mode = 'discovery', displayedMode = '', usingExample = false, displayedExample = false, playing = false;
  let currentSource = '', previewCount = 0, themeComponents = [], sourceEvents = 0;
  const review = root.ownerDocument.createElement('a');
  review.hidden = true;
  review.textContent = 'Save as draft';
  review.className = 'oui-draft';
  if (!root.hasAttribute('data-openui-hosted')) q('.oui-actions').append(review);
  const action = q('.oui-action'), progress = q('.oui-progress');
  let firstCardBytes = 0;
  const sourceBytes = () => new TextEncoder().encode(currentSource).length;
  let lastQuestion = promptInput.value, discovery = '';
  let awaitingInput = !!config.awaitingInput, externalInput = false, inputStarted = false, inputStopped = false, inputQuestion = '';
  const showError = (message) => { error.textContent = message || ''; error.hidden = !message; };
  const working = () => active || rendererState.busy || rendererState.streaming;
  const showProof = () => {
    const n = previewCount;
    const steps = [sourceEvents + (sourceEvents === 1 ? ' source update' : ' source updates'),
      n + (n === 1 ? ' native render' : ' native renders')];
    q('.oui-proof').textContent = steps.join('  →  ') + (themeComponents.length ? '\n' + themeComponents.join('  ·  ') : '');
    const observed = firstCardBytes > 0 && firstCardBytes < sourceBytes();
    const state = rendererState.action;
    progress.hidden = !observed && !state;
    progress.textContent = [
      observed && 'First card at ' + firstCardBytes + ' of ' + sourceBytes() + ' bytes',
      state && state.variable + ' = ' + state.value,
    ].filter(Boolean).join('   ·   ');
  };
  const refresh = () => {
    const busy = working(), available = !!generate && generation?.configured;
    const inputView = awaitingInput || externalInput;
    const hasResult = !!lastHtml;
    const comparing = !inputView && (displayedMode === 'comparison' || displayedMode === 'timings');
    const canCompare = !inputView && usingExample === displayedExample && (comparing
      ? displayedExample || !!discovery
      : selectedIds.length >= 2 && (displayedExample || available));
    const examplePrompt = mode === 'timings' ? 'Just show me the prep and cooking times.' : example?.[mode]?.prompt;
    review.hidden = !review.hasAttribute('href') || !hasResult || !selectedIds.length || !!busy
      || inputView || !error.hidden || !!abort?.signal.aborted || !previewCount;
    root.classList.toggle('oui-example', usingExample);
    const control = rendererState.action;
    action.hidden = !control;
    action.disabled = !!busy;
    action.textContent = control?.label || '';
    root.classList.toggle('oui-comparing', comparing || !!control);
    root.classList.toggle('oui-busy', !!busy);
    root.classList.toggle('oui-has-result', hasResult);
    q('.oui-copy').hidden = !usingExample && !inputView;
    q('.oui-copy').textContent = inputView ? inputQuestion || (externalInput ? 'OpenUI supplied by the host.' : 'Waiting for OpenUI from the host.') : usingExample ? '“' + examplePrompt + '”' : '';
    q('.oui-form').hidden = usingExample || inputView;
    q('.oui-label').textContent = inputView ? (inputQuestion ? 'The question' : 'OpenUI input') : usingExample ? 'The question' : 'Ask Umami';
    promptInput.disabled = submit.disabled = !!busy || !available || inputView;
    submit.hidden = !!busy || usingExample || inputView;
    stop.hidden = hostCancel || !busy;
    primary.hidden = hostCancel || (!busy && (usingExample || inputView));
    replay.hidden = inputView || !usingExample || !!busy;
    change.hidden = inputView || !example || !available;
    change.disabled = !!busy;
    change.textContent = usingExample ? (generation?.test_fixture ? 'Try test provider' : 'Ask your own') : 'Use example';
    compare.disabled = !!busy || !canCompare;
    compareBox.hidden = !canCompare;
    label(compare, comparing ? 'Back to recipes' : selectedIds.length > 2 ? 'Compare first two' : 'Compare recipes');
    times.hidden = !comparing || !usingExample || !displayedExample || !example?.comparison?.patch;
    times.disabled = !!busy;
    times.textContent = displayedMode === 'timings' ? 'Show all details' : 'Just the timings';
    preview.setAttribute('aria-busy', String(!!busy));
    frame.inert = !!busy;
    const awaitingCard = playing && busy && previewCount === 0;
    root.classList.toggle('oui-awaiting', awaitingCard);
    q('.oui-empty').hidden = hasResult && !awaitingCard;
    q('.oui-empty span').textContent = inputView ? (busy ? 'Rendering OpenUI in Drupal…' : 'The host’s OpenUI will appear here.') : awaitingCard ? 'Waiting for the first recipe…' : busy || !generation ? 'Loading Umami recipes…' : 'Recipes from Umami will appear here.';
    q('.oui-caption').hidden = !hasResult;
    q('.oui-state').textContent = inputView && rendererState.streaming ? 'Receiving OpenUI' : playing && busy ? 'Replaying OpenUI' : busy ? (active && !usingExample ? 'Receiving OpenUI' : 'Rendering in Drupal') : 'Drupal preview';
    provider.textContent = inputView ? 'OpenUI via MCP' : usingExample ? 'Example stream · no AI call'
      : !generation ? 'Connecting to Drupal…'
      : !generation.configured ? 'Configure a default Chat provider and model in Drupal AI to generate a response.'
      : generation.test_fixture ? 'Test provider · no model call' : [generation.label || 'Drupal AI', generation.model].filter(Boolean).join(' · ');
    status.textContent = busy ? (inputView ? 'Rendering the supplied OpenUI in Drupal…' : usingExample ? 'Rendering the OpenUI example…' : 'Finding recipes on this site…')
      : !error.hidden ? 'The response needs attention.' : hasResult ? selectedIds.length + ' recipes displayed.' : 'Ask about the recipes already on this site.';
  };

  const resetRenderer = () => {
    renderer?.dispose();
    const id = runId;
    rendererState = { busy: false, streaming: false };
    review.removeAttribute('href');
    // Bind review to this renderer's own server-issued session. A newer
    // request, a cancelled stream or an MCP input cannot inherit this URL.
    const scoped = {
      ...transport,
      async start(args) {
        const boot = await transport.start(args);
        if (!disposed && id === runId && typeof boot.collection_url === 'string') {
          const url = new URL(boot.collection_url, window.location.href);
          if (url.origin === window.location.origin && /^https?:$/.test(url.protocol)) review.href = url.href;
        }
        return boot;
      },
    };
    renderer = createDrupalRenderer({ transport: scoped, interactive: true,
      onState(state) {
        if (disposed || id !== runId) return;
        rendererState = state;
        showProof();
        showError(active && state.streaming ? '' : state.error);
        refresh();
      },
      onPreview(html, metadata) {
        if (disposed || id !== runId) return;
        const ids = [];
        const collect = (nodes) => nodes?.forEach((node) => {
          if (['openui_content:entity', 'openui_content:field'].includes(node.component) && node.props.entity_type === 'node') ids.push(String(node.props.entity_id));
          Object.values(node.slots || {}).forEach(collect);
        });
        collect(metadata.tree);
        if (!ids.length && rendererState.streaming) return;
        selectedIds = [...new Set(ids)];
        navigation = metadata.navigation;
        displayedMode = mode;
        displayedExample = usingExample;
        lastHtml = html;
        lastSource = currentSource;
        // The last source event can be ahead of this preview. Restore only
        // the accepted tree, even when the final update was deduplicated.
        if (!externalInput && !usingExample && mode === 'discovery') discovery = toProgram(metadata.tree, library);
        const native = describePreview(html);
        if (!firstCardBytes && native.components.includes('umami:card')) firstCardBytes = sourceBytes();
        themeComponents = native.components;
        previewCount++;
        showProof();
        q('.oui-native span').textContent = selectedIds.length + (selectedIds.length === 1 ? ' recipe' : ' recipes')
          + (native.count ? ' · ' + native.count + ' native components' : '');
        frame.srcdoc = html;
        frame.hidden = false;
        refresh();
      },
    });
    return renderer;
  };
  resetRenderer();
  const cancel = () => {
    if (disposed) return;
    abort?.abort();
    active = false;
    if (externalInput) inputStopped = true;
    renderer.cancel('');
    notice.textContent = lastHtml ? 'Stopped. The last successful results remain visible.' : 'Stopped.';
    notice.hidden = false;
    refresh();
  };
  async function run(prompt, context, program = null, animate = false) {
    if (disposed || !prompt.trim() || (!program && (!generate || !generation?.configured)) || working()) return;
    // A successful example can keep its own versioned, session-scoped
    // asset cache. Every new tree still goes to Drupal for access checks.
    const reuse = program && usingExample && displayedExample && !abort?.signal.aborted && !rendererState.error;
    abort?.abort();
    abort = new AbortController();
    if (!reuse) runId++;
    const signal = abort.signal, id = runId, current = reuse ? renderer : resetRenderer();
    mode = context.mode;
    active = true;
    playing = animate;
    notice.hidden = true;
    currentSource = '';
    firstCardBytes = previewCount = sourceEvents = 0;
    themeComponents = [];
    q('.oui-patch').hidden = mode !== 'timings';
    if (mode === 'timings') q('.oui-patch').textContent = 'Only the layout statement changed. Drupal reuses the same two recipe IDs.';
    showProof();
    paintSource(view, '', false);
    showError('');
    refresh();
    let completed = false;
    try {
      const events = program ? playExample(program, signal, animate) : generate({ prompt: prompt.trim(), context, signal });
      for await (const event of events) {
        if (disposed || id !== runId || signal.aborted) return;
        if (event.type === 'error') throw new Error(event.message || 'Drupal AI could not finish this response.');
        if (event.type === 'status') { notice.textContent = event.message; notice.hidden = false; continue; }
        if (event.type !== 'source' && event.type !== 'done') continue;
        if (typeof event.source !== 'string') throw new Error('The generator returned an invalid source update.');
        if (event.source !== currentSource) sourceEvents++;
        currentSource = event.source;
        paintSource(view, currentSource, event.type === 'source');
        showProof();
        const update = current.update(currentSource, { streaming: event.type !== 'done' });
        if (event.type === 'done') { await update; completed = true; }
      }
      if (!completed && !signal.aborted) throw new Error('The generation stream ended before the response was complete.');
    } catch (failure) {
      if (!disposed && id === runId && !signal.aborted) current.cancel(failure.message || 'The response could not be generated.');
    } finally {
      if (!disposed && id === runId) { active = false; refresh(); }
    }
  }
  const submitForm = (event) => {
    event.preventDefault();
    if (usingExample || externalInput || awaitingInput || !promptInput.value.trim()) return;
    lastQuestion = promptInput.value;
    void run(lastQuestion, { mode: 'discovery' });
  };
  const showExample = (next, animate = false) => {
    if (!example || externalInput || awaitingInput || working()) return;
    const item = next === 'discovery' ? example.discovery : example.comparison;
    let program = item.source;
    try {
      if (next === 'timings') program = mergeDrupalProgram(item.source, item.patch);
    } catch (failure) { showError(failure.message); return; }
    usingExample = true;
    if (animate || next === 'timings') toggleSource(true);
    void run(item.prompt, { mode: next }, program, animate);
  };
  const compareRecipes = (event) => {
    event.preventDefault();
    if (compare.disabled || working()) return;
    const next = displayedMode === 'discovery' ? 'comparison' : 'discovery';
    if (displayedExample) { showExample(next, false); return; }
    promptInput.value = next === 'comparison' ? prompts.comparison : lastQuestion;
    if (next === 'discovery') {
      if (discovery) void run(lastQuestion, { mode: next }, discovery);
      return;
    }
    void run(promptInput.value, { mode: next, entity_ids: selectedIds.slice(0, 2) });
  };
  const message = (event) => {
    if (disposed || event.source !== frame.contentWindow) return;
    if (event.data?.type === 'openui:resize') {
      const height = event.data.height;
      if (Number.isFinite(height) && height > 0 && height <= 12000) frame.style.height = Math.max(160, Math.ceil(height)) + 'px';
    }
    if (event.data?.type === 'openui:navigate' && !working() && navigate) {
      const id = event.data.id;
      const url = typeof id === 'string' && Object.hasOwn(navigation, id) ? navigation[id] : undefined;
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return;
      Promise.resolve().then(() => navigate(url)).catch(() => showError('This host could not open the Drupal content link.'));
    }
  };
  const loadBoot = (value) => {
    if (disposed || !value) return;
    if (value.generation) generation = value.generation;
    if (value.example?.discovery?.source && value.example?.comparison?.source) example = value.example;
    // A tool result may carry the opening tool's default tree. Once host
    // source was accepted, only that source owns the displayed composition.
    if (externalInput) { refresh(); return; }
    awaitingInput = false;
    if (value.program || value.tree?.length) renderer.boot(value);
    else if (example && !lastHtml && !working()) showExample('discovery');
    refresh();
  };
  const events = [
    [form, 'submit', submitForm], [submit, 'click', submitForm], [compare, 'click', compareRecipes],
    [stop, 'click', cancel], [window, 'message', message],
    [inspect, 'click', () => {
      toggleSource(inspector.hidden);
      paintSource(view, currentSource || lastSource, false);
    }],
    [times, 'click', () => showExample(displayedMode === 'timings' ? 'comparison' : 'timings')],
    [action, 'click', () => { if (!working() && rendererState.action) void renderer.triggerAction(); }],
    [replay, 'click', () => showExample(mode, true)],
    [change, 'click', () => {
      if (externalInput || awaitingInput) return;
      if (!usingExample) { showExample('discovery'); return; }
      usingExample = false;
      refresh();
      promptInput.focus();
      promptInput.select();
    }],
  ];
  for (const [target, name, fn] of events) target.addEventListener(name, fn);
  loadBoot(config.boot);
  refresh();
  const failInput = (failure) => {
    if (disposed || inputStopped) return;
    abort?.abort(); active = false; inputStopped = true;
    renderer.cancel(failure?.message || String(failure));
    notice.hidden = true; refresh();
  };
  const beginInput = ({ question, inspect: showSource = false } = {}) => {
    if (disposed) return;
    try { if (question !== undefined) boundedQuestion(question); }
    catch (failure) { failInput(failure); return; }
    abort?.abort(); active = false; playing = false;
    usingExample = false; awaitingInput = false; externalInput = true;
    inputStarted = true; inputStopped = false;
    inputQuestion = typeof question === 'string' ? question : '';
    mode = 'input'; runId++; resetRenderer();
    currentSource = ''; firstCardBytes = previewCount = sourceEvents = 0; themeComponents = [];
    notice.hidden = true; q('.oui-patch').hidden = true;
    showError(''); showProof();
    if (showSource) toggleSource(true);
    paintSource(view, '', false); refresh();
  };
  return {
    beginInput,
    input(program, { streaming = false, question, inspect: showSource = false } = {}) {
      if (disposed || inputStopped || typeof program !== 'string') return;
      try { if (question !== undefined) boundedQuestion(question); }
      catch (failure) { failInput(failure); return; }
      if (!inputStarted) beginInput({ question, inspect: showSource });
      if (typeof question === 'string') inputQuestion = question;
      if (showSource) toggleSource(true);
      if (program !== currentSource) sourceEvents++;
      currentSource = program;
      paintSource(view, program, streaming); showProof(); refresh();
      return renderer.update(program, { streaming });
    },
    setInputQuestion(question) {
      if (disposed || inputStopped) return;
      try { inputQuestion = boundedQuestion(question); refresh(); }
      catch (failure) { failInput(failure); }
    },
    failInput,
    boot: loadBoot, cancel,
    dispose() {
      if (disposed) return;
      disposed = true; runId++; abort?.abort(); renderer.dispose();
      for (const [target, name, fn] of events) target.removeEventListener(name, fn);
      view.restore();
    },
  };
}
