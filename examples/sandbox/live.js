import { createLiveRenderer } from './renderer.js';
import { plannerProgram } from './planner.js';

const el = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export function setupPlanner(request, openDraft) {
  const frame = el('planner-frame');
  const status = el('planner-status');
  const review = el('planner-review');
  const save = el('planner-save');
  const launch = el('planner-replay');
  const source = el('planner-source');
  let renderer, generation = 0;
  window.addEventListener('message', event => {
    const { type, height } = event.data || {};
    if (frame.contentWindow && event.source === frame.contentWindow && type === 'openui:resize'
        && Number.isFinite(height) && height > 0) frame.style.height = Math.min(3000, Math.ceil(height)) + 'px';
  });

  function stop() {
    generation++;
    renderer?.dispose();
    frame.hidden = review.hidden = true;
    frame.removeAttribute('srcdoc');
    save.onclick = null;
  }

  async function start(preferred) {
    stop();
    const planner = plannerProgram(Boolean(preferred));
    launch.onclick = () => start(preferred);
    const current = generation;
    const active = () => current === generation;
    launch.disabled = true;
    status.textContent = 'Reading the View’s filters from Drupal…';
    source.textContent = '';
    let confirmation, matches, schema, queryCount = 0;
    const discard = () => {
      confirmation = null;
      review.hidden = true;
      save.disabled = true;
    };
    function failure() {
      if (!active()) return;
      discard();
      launch.disabled = false;
      status.textContent = 'Drupal couldn’t prepare this menu. Replay the example to try again.';
    }
    async function read({ minutes }) {
      if (!active()) throw new Error('Closed planner.');
      discard();
      matches = undefined;
      if (minutes === '') return { ids: [], times: [], titles: [], order: [] };
      if (!['5', '10', '15', '40'].includes(minutes)) throw new Error('Unsupported time limit.');
      const defaults = Object.fromEntries(schema.filters.map(filter => [filter.id, filter.value]));
      const { ids } = await request('query', { name: schema.name, args: { ...defaults, minutes: Number(minutes) } });
      // Read fresh titles and times, including any local revisions in Review.
      const { recipes } = await request('start');
      const rows = ids.map(id => recipes.find(item => item.entity_id === id));
      if (active() && renderer.snapshot?.state.$limit === minutes) {
        matches = ids;
        queryCount++;
      }
      // Keep the chart and table in the View's order. Give the reviewed
      // pair priority only when both IDs occur in this fresh result.
      const indices = ids.map((_, index) => index);
      const pair = preferred?.map(id => ids.indexOf(id));
      const order = pair?.every(index => index >= 0)
        ? [...pair, ...indices.filter(index => !pair.includes(index))]
        : indices;
      return { ids, order, titles: rows.map(row => row.title), times: rows.map(row => Number(row.preparation_minutes)) };
    }

    async function check({ title, ids }) {
      discard();
      if (!title.trim() || /[<>]/.test(title) || title.length > 80) throw new Error('Use a plain menu name.');
      if (!active() || !matches || ids.length !== 2 || ids[0] === ids[1] || !ids.every(id => matches.includes(id))) {
        throw new Error('Select at least two matches.');
      }
      const { session_id } = await request('start');
      const composition = ids.map(entity_id => ({
        component: 'openui_content:entity', props: { entity_type: 'node', entity_id, view_mode: 'card' }, slots: {},
      }));
      await request('preview', { session_id, composition });
      const result = await request('review', { session_id, title: title.trim() });
      if (!active()) return;
      // Only this host owns the confirmation. The program and its iframe
      // receive no draft authority, worker credentials or review tokens.
      confirmation = { args: { session_id, token: result.token }, title, limit: renderer.snapshot.state.$limit, offset: renderer.snapshot.state.$offset };
      el('planner-title').textContent = result.title;
      el('planner-items').replaceChildren(...result.items.map(item => {
        const row = document.createElement('li');
        row.textContent = item.title;
        return row;
      }));
      review.hidden = false;
      save.disabled = false;
      review.focus();
      return { count: result.items.length };
    }

    save.onclick = async () => {
      if (!active() || !confirmation || save.disabled) return;
      const { args, limit } = confirmation;
      confirmation = null;
      save.disabled = launch.disabled = true;
      frame.inert = true;
      try {
        const draft = await request('create', args);
        if (active()) openDraft(draft, Number(limit));
      } catch {
        failure();
      } finally {
        if (active()) frame.inert = false;
      }
    };
    frame.inert = false;

    try {
      schema = await request('filters');
      if (!active()) return;
      if (schema.name !== 'quick_recipes') throw new Error('Missing recipe View.');
      renderer = createLiveRenderer({
        frame,
        transport: {
          start: () => request('live_start'),
          preview: args => request('live_preview', args),
          asset: args => request('live_asset', args),
        },
        queries: { quick_recipes: read },
        mutations: { review_menu: check },
        onState({ state, loading, acting }) {
          if (!active()) return;
          if (confirmation && (state.$title !== confirmation.title || state.$limit !== confirmation.limit || state.$offset !== confirmation.offset)) discard();
          if (loading) status.textContent = 'Running the Drupal View…';
          if (acting) status.textContent = 'Checking your selection in Drupal…';
        },
        onCommit({ streaming, loading, acting, state, errors }) {
          if (!active()) return;
          frame.hidden = false;
          if (streaming || loading || acting) return;
          launch.disabled = false;
          status.textContent = !state.$limit ? 'Choose a preparation time.'
            : errors.length ? 'Use a plain menu name and a limit with at least two dishes.'
            : !matches || matches.length < 2 ? 'Fewer than two dishes match. Increase the time limit.'
            : matches.length + ' recipes in ' + state.$limit + ' minutes or less · ' + queryCount
              + (queryCount === 1 ? ' View run' : ' View runs');
        },
        onError(error) {
          // A partial reference can be unresolved while its line is arriving.
          if (error instanceof Error) failure();
        },
      });
      // The input is a reproducible example, independent of the recorded AI
      // conversation. Stream cumulative statements through the same renderer.
      for (const end of [3, 8, 10, 14, planner.length]) {
        if (!active()) return;
        const streaming = end < planner.length;
        const text = planner.slice(0, end).join('\n');
        source.textContent = text;
        status.textContent = 'Streaming OpenUI · ' + end + ' of ' + planner.length + ' statements';
        renderer.update(text, { streaming });
        if (streaming) await wait(480);
      }
    } catch { failure(); }
  }

  return { start, stop };
}
