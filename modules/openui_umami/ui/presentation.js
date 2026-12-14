// All markup here is static. Source, server labels and recipe data use textContent.
const symbols = {
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2.5-15-3 18"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  replay: '<path d="M3.3 11a9 9 0 1 1 2.2 7M3 4v7h7"/><path d="m10 8 6 4-6 4z" fill="currentColor" stroke="none"/>',
  book: '<path d="M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zm9 1v15"/>',
  grid: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/><path d="M3 10h7m4 0h7"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  edit: '<path d="M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4"/>',
  prompt: '<path d="M4 5h16v12H9l-5 4zm4 4h8m-8 4h5"/>',
};
export const icon = (id) => '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + symbols[id] + '</svg>';

/** Enhance the actual Form API controls. Only an MCP host needs the fallback form. */
export function present(root) {
  const d = root.ownerDocument;
  if (!root.querySelector('[data-openui-umami-form]')) {
    root.innerHTML = `<form data-openui-umami-form><label>What would you like to cook?<textarea data-openui-umami-prompt rows="2" maxlength="4000"></textarea></label>
      <button type="submit" data-openui-umami-submit>Find recipes</button>
      <button type="button" data-openui-umami-compare>Compare these recipes</button>
      <button type="button" data-openui-umami-stop hidden>Stop</button></form><div data-openui-umami-output></div>`;
  }
  const q = (selector) => root.querySelector(selector);
  const el = (name) => q('[data-openui-umami-' + name + ']');
  const form = el('form'), promptInput = el('prompt'), submit = el('submit'), compare = el('compare'), stop = el('stop'), output = el('output');
  if (!form || !promptInput || !submit || !compare || !stop || !output) throw new Error('The Drupal discovery form is incomplete.');
  // Preserve form actions and their exact order for Drupal AJAX reattachment.
  const markers = [form, submit, compare, stop].map((control) => {
    const marker = d.createComment('openui');
    control.before(marker);
    return [marker, control];
  });
  const restore = () => {
    for (const [marker, control] of markers) marker.replaceWith(control);
    story.remove();
    output.replaceChildren();
    output.classList.remove('oui-results');
    root.classList.remove('oui', 'oui-site', 'oui-hosted', 'oui-comparing', 'oui-example',
      'oui-has-result', 'oui-busy', 'oui-inspecting', 'oui-awaiting');
  };
  const hosted = root.hasAttribute('data-openui-hosted');
  const title = hosted ? 'h1' : 'h3';
  const story = d.createElement('div');
  story.className = 'oui-story';
  story.innerHTML = `<div class="oui-hero">
      <div class="oui-art" aria-hidden="true"></div>
      <div class="oui-heading">
      <${title} class="oui-title">What’s for<br><em>dinner?</em></${title}></div>
    </div>
    <div class="oui-controls">
      <div class="oui-question"><span class="oui-label">Your question</span>
      <div class="oui-copy"></div><div class="oui-form"></div></div>
      <div class="oui-actions"><span class="oui-primary"></span><button type="button" class="oui-replay">${icon('replay')} Replay stream</button></div>
      <div class="oui-mode"><span class="openui-ask-provider"></span><button class="oui-switch" type="button" hidden></button></div>
    </div>`;
  root.classList.add('oui', hosted ? 'oui-hosted' : 'oui-site');
  root.insertBefore(story, root.firstChild);
  story.querySelector('.oui-form').append(form);
  output.classList.add('oui-results');
  output.innerHTML = `<div class="oui-toolrow">
      <div class="oui-cap"><i aria-hidden="true"></i> <span class="oui-state">Drupal preview</span></div>
      <button type="button" class="oui-code" aria-expanded="false">${icon('code')} <span>Inspect OpenUI</span></button>
    </div>
    <div class="oui-inspector" hidden>
      <div class="oui-scripthead"><span>OpenUI Lang</span><span class="oui-bytes"></span></div>
      <pre class="openui-ask-source" aria-label="OpenUI source" tabindex="0"></pre>
      <div class="oui-patch" hidden></div>
      <div class="oui-proof"></div>
      <div class="oui-progress" hidden></div>
    </div>
    <p class="openui-ask-status oui-sr" role="status" aria-live="polite"></p>
    <p class="openui-ask-notice" role="status" hidden></p><p class="openui-ask-error" role="alert" hidden></p>
    <div class="openui-ask-preview" aria-busy="false">
      <div class="oui-empty">${icon('book')}<span>Recipes from Umami will appear here.</span></div>
      <iframe title="Drupal recipe results" sandbox="allow-scripts" hidden></iframe>
    </div>
    <div class="oui-caption"><div class="oui-native">${icon('layers')} <span></span></div><div class="oui-views">
    <button class="oui-action" type="button" hidden></button>
    <button class="oui-times" type="button" hidden>Just the timings</button>
    <span class="oui-compare">${icon('grid')}</span></div></div>`;
  // Preserve actual form controls, names, Drupal behaviours and keyboard activation.
  promptInput.setAttribute('aria-label', 'What would you like to cook?');
  const primary = q('.oui-primary'), compareBox = q('.oui-compare');
  primary.append(submit, stop);
  primary.insertAdjacentHTML('beforeend', icon('arrow'));
  compareBox.append(compare);
  if (!hosted) q('.oui-label').textContent = 'Ask Umami';
  const inspector = q('.oui-inspector'), source = q('pre'), inspect = q('.oui-code');
  story.insertBefore(inspector, q('.oui-controls'));
  const toggleSource = (show) => {
    root.classList.toggle('oui-inspecting', show);
    inspector.hidden = !show;
    inspect.setAttribute('aria-expanded', String(show));
    inspect.querySelector('span').textContent = show ? 'Close source' : 'Inspect OpenUI';
  };
  return { q, restore, form, promptInput, submit, compare, stop, output, primary, compareBox, inspector, source, inspect, toggleSource,
    replay: q('.oui-replay'), change: q('.oui-switch'), times: q('.oui-times'), frame: q('iframe'),
    provider: q('.openui-ask-provider'), status: q('.openui-ask-status'), notice: q('.openui-ask-notice'),
    error: q('.openui-ask-error'), preview: q('.openui-ask-preview') };
}

/** Count what Drupal actually rendered, including SDCs nested by the theme. */
export function describePreview(html) {
  const ids = [...html.matchAll(/\sdata-component-id="([\w-]+:[\w-]+)"/g)].map((match) => match[1]);
  return { count: ids.length, components: [...new Set(ids)] };
}

export function paintSource(view, program, streaming) {
  const { source, inspector, q } = view;
  source.textContent = program;
  if (inspector.hidden) return;
  q('.oui-bytes').textContent = new TextEncoder().encode(program).length.toLocaleString('en-US') + ' bytes';
  // Token colouring only. Never evaluate or interpolate the response as HTML.
  if (program.length <= 8192) {
    // Emphasise the changed statement while keeping the exact source copyable.
    const lines = program.split('\n');
    const fragment = source.ownerDocument.createDocumentFragment();
    const patch = !q('.oui-patch').hidden;
    for (const [index, line] of lines.entries()) {
      if (index) fragment.append('\n');
      const highlight = patch ? line.startsWith('layout =') : streaming && index === lines.length - 1;
      const row = highlight ? source.ownerDocument.createElement('mark') : fragment;
      const parts = line.split(/("(?:[^"\\]|\\.)*"|\b(?:Page|DrupalComponent|Button)\b|@Set\b|\$\w+)/g);
      for (const [i, part] of parts.entries()) {
        if (!(i % 2)) { row.append(part); continue; }
        const span = source.ownerDocument.createElement('span');
        span.className = part.startsWith('"') ? 'oui-string' : 'oui-function';
        span.textContent = part;
        row.append(span);
      }
      if (highlight) fragment.append(row);
    }
    source.replaceChildren(fragment);
  }
  source.scrollTop = streaming ? source.scrollHeight : 0;
}
