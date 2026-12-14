import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';

const element = id => document.getElementById(id);
const partial = location.pathname === '/partial';
const edits = location.pathname === '/edits';
const picker = location.pathname === '/picker';
let sessionId;
let revision = 0;
const swap = element('swap');
const count = id => element(id).textContent = String(Number(element(id).textContent) + 1);

function notice(text) {
  element('notice').textContent = text;
  element('notice').hidden = false;
  element('complete').disabled = true;
  swap.disabled = true;
}

async function stageEdit() {
  const current = revision;
  swap.disabled = true;
  const { staged } = await post('/edit', { session_id: sessionId, revision: current });
  // The viewer may already have acknowledged the edit while this was in flight.
  if (revision !== current || !swap.disabled) return;
  if (!staged) {
    notice('Drupal declined the edit. Reload to start a new comparison.');
    return;
  }
  received('Waiting for the viewer. Choose Check for edits if needed.');
}

function acknowledge(args, ui) {
  if (ui?.revision === revision + 1) {
    revision = ui.revision;
    const changed = revision % 2 === 1;
    swap.textContent = changed ? 'Bring pasta back' : 'Swap for quiche';
    received(changed ? 'Quiche takes the first spot. The soup stays.' : 'The pasta is back. Check its heart.');
    swap.disabled = false;
  }
  else if (args.decision === 'reject' && ui?.revision === revision) {
    received('The viewer declined the edit. The comparison stays as it was.');
    swap.disabled = false;
  }
}

async function post(path, payload) {
  try {
    // The local server injects a fresh nonce while bundling this script.
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-OpenUI-Test': nonce },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Local request failed.');
    return await response.json();
  }
  catch {
    notice('The local host may have expired or lost its Drupal connection. Restart the host and open its new address.');
    throw new Error('Local host unavailable.');
  }
}

function showRecipes(recipes) {
  for (const { title, prep, cook } of recipes) {
    const row = document.createElement('li');
    row.textContent = title;
    if ([prep, cook].every(value => /^\d+$/.test(String(value)))) {
      const time = document.createElement('strong');
      time.textContent = (Number(prep) + Number(cook)) + ' min';
      row.append(' · ', time);
    }
    element('recipes').append(row);
  }
  element('recipes').hidden = !recipes.length;
}

function received(text) {
  element('received').textContent = text;
  element('receipt').classList.add('active');
}

async function connect(html, site) {
  // Only the latest successful preview can authorize a Drupal destination.
  let links = new Set();
  const capabilities = { serverTools: {}, openLinks: {} };
  if (!partial && !edits && !picker) capabilities.message = { text: {} };
  const bridge = new AppBridge(null, { name: 'Local Umami host', version: '1.0.0' }, capabilities);
  bridge.oncalltool = async ({ name, arguments: args }) => {
    if (name === 'tool_api__component_composer_changes' && edits && sessionId && args?.session_id === sessionId) {
      const result = await post('/call', { name, arguments: args });
      if (result.isError) notice('Drupal could not check for edits. Reload to start again.');
      else acknowledge(args, result._meta?.ui);
      return result;
    }
    const match = /^tool_api__component_composer_(start|preview|asset)$/.exec(name);
    if (!match) throw new Error('Unsupported viewer tool.');
    const result = await post('/call', { name, arguments: args });
    if (!result.isError && match[1] !== 'start') count(match[1]);
    if (!result.isError && match[1] === 'preview') {
      links = new Set(Object.values(result._meta?.ui?.navigation ?? {}).filter(url => {
        if (!URL.canParse(url)) return false;
        const { origin, username, password } = new URL(url);
        return origin === site && !username && !password;
      }));
    }
    return result;
  };
  bridge.onopenlink = async ({ url }) => {
    if (!links.has(url)) return { isError: true };
    location.assign(url);
    return {};
  };
  if (capabilities.message) {
    // Acknowledge the SDK message locally. There is no model in this host.
    bridge.onmessage = async ({ role, content }) => {
      if (role !== 'user' || content.length !== 1 || content[0].type !== 'text') return { isError: true };
      received(content[0].text);
      count('message');
      return {};
    };
  }

  const frame = element('app');
  if (edits || picker) {
    // Match the native app height when ingredients appear or disappear.
    bridge.addEventListener('sizechange', ({ height }) => {
      if (Number.isFinite(height) && height > 0) {
        frame.style.height = Math.min(1150, Math.max(300, Math.ceil(height) + 2)) + 'px';
      }
    });
  }
  await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Viewer did not initialize.')), 10000);
    bridge.oninitialized = () => {
      clearTimeout(timer);
      resolve();
    };
    frame.srcdoc = html;
  });
  return bridge;
}

function failed() {
  if (element('notice').hidden) {
    notice('The Drupal viewer could not start. Check the viewer build and the local host log, then reload.');
  }
}

async function begin() {
  document.querySelector('nav a[href="' + location.pathname + '"]')?.setAttribute('aria-current', 'page');
  if (edits || picker) document.body.classList.add('edits');
  const mode = { partial, edits, picker };
  const { html, title, recipes, site, program, first, unavailable } = await post('/setup', mode);
  if (unavailable) {
    notice(picker ? 'The dinner picker needs readable pasta bake, watercress soup and another main course.'
      : 'This example needs the Drupal edit tool and readable pasta bake, watercress soup and quiche recipes.');
    return;
  }
  element('notice').hidden = true;
  element('title').textContent = title || (partial ? 'One preview, two recipe cards' : 'Compare recipes');
  showRecipes(recipes);
  if (picker) {
    document.body.classList.add('picker');
    element('kind').textContent = 'DINNER PICKER';
    element('info').textContent = program.includes('field_ingredients')
      ? 'Heart the pasta bake. Show ingredients, then choose Next recipe. Watch the main and its list change together while the soup stays in place.'
      : 'Heart the pasta bake. Choose Next recipe until the pasta comes back. Watch the soup stay in place and the heart return.';
    element('receipt').hidden = true;
    element('note').textContent = 'OpenUI’s @Set chooses the next main. Drupal checks each pair, and the viewer updates just the changed column. Your hearts last for this preview.';
  }
  if (edits) {
    element('kind').hidden = true;
    element('info').textContent = 'Select the heart on the pasta bake. Try the quiche in its place, then bring the pasta back. Its heart will still be selected.';
    element('source').hidden = true;
    element('received').textContent = 'Opening the comparison…';
    element('note').textContent = 'These controls send edits directly to Drupal. Your shortlist lasts only in this preview.';
    element('input').querySelector('summary').textContent = 'Original OpenUI input';
    swap.hidden = false;
    swap.onclick = () => stageEdit().catch(failed);
  }
  if (partial) {
    document.body.classList.add('partial');
    element('kind').textContent = 'INCREMENTAL RENDERING';
    element('info').textContent = 'The host sends part of an OpenUI program. Drupal renders the first card before the full input arrives.';
    element('source').textContent = 'MCP Apps input';
    element('received').textContent = 'Waiting for input';
    element('note').textContent = 'Send the rest of the program to see Drupal add the second card while keeping the first in place.';
  }

  const bridge = await connect(html, site);
  const input = source => {
    element('input').hidden = false;
    element('program').textContent = source;
    return { arguments: { title, program: source, ...(edits ? { editable: true } : {}) } };
  };
  async function finish() {
    await bridge.sendToolInput(input(program));
    const result = await post('/open', mode);
    if (edits && result._meta?.ui?.editable === true) sessionId = result._meta.ui.session_id;
    await bridge.sendToolResult(result);
    if (result.isError) {
      notice('Drupal declined the preview. Check the enabled component library and the local host log.');
    }
    else if (edits) {
      if (!sessionId) return notice('This viewer cannot receive edits. Check the Drupal MCP adapter and viewer build.');
      swap.disabled = false;
      received('Pasta bake and watercress soup');
    }
    else if (partial) {
      received('Complete input sent');
      element('note').textContent = 'The complete program adds the second recipe. Open the input below the viewer to inspect both component declarations.';
      element('complete').hidden = true;
    }
  }

  if (partial) {
    await bridge.sendToolInputPartial(input(first));
    received('Partial input sent');
    element('complete').hidden = false;
    element('complete').onclick = () => {
      element('complete').disabled = true;
      finish().catch(failed);
    };
  }
  else {
    await finish();
  }
}

begin().catch(failed);
