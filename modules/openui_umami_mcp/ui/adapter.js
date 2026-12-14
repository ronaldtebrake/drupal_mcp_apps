import { mcpUi } from '@drupal/openui/mcp';
import { serializeCalls } from '@drupal/openui/host';

const MAX_SOURCE_BYTES = 65536;

/** MCP hosts can reject a link with a result instead of a failed request. */
export async function openUmamiLink(app, url) {
  const result = await app.openLink({ url });
  if (result?.isError) throw new Error('The MCP host could not open this recipe.');
}

/** Only this adapter knows MCP tools, result envelopes and progress framing. */
export function createUmamiMcpAdapter(app, { ready = () => Promise.resolve() } = {}) {
  // Render+asset calls can be serial without queuing behind the generation
  // request: PHP emits progress while that long-running request is open.
  const render = serializeCalls(async (operation, args) => {
    await ready();
    return mcpUi(await app.callServerTool({ name: 'openui_umami_render', arguments: { operation, arguments: args } }));
  });
  const transport = {
    start: (args = {}) => render('start', args),
    preview: (args) => render('preview', args),
    asset: (args) => render('asset', args),
  };

  async function* generate({ prompt, context = {}, signal }) {
    await ready();
    signal?.throwIfAborted();
    const abort = new AbortController();
    const stop = () => abort.abort(signal?.reason);
    signal?.addEventListener('abort', stop, { once: true });
    let source = '', count = 0, sequence = 0, complete = false, failure, wake;
    const queue = [];
    const push = (event) => {
      // A slow UI needs the newest cumulative snapshot, not an unbounded queue.
      if (event.type === 'source' && queue.at(-1)?.type === 'source') queue[queue.length - 1] = event;
      else queue.push(event);
      wake?.(); wake = null;
    };
    const request = app.callServerTool({ name: 'openui_umami_generate', arguments: { prompt, context } }, {
      // The backend permits 120 seconds. Final-only hosts cannot reset this
      // timer with progress, so their initial timeout must cover that budget.
      signal: abort.signal, timeout: 180000, resetTimeoutOnProgress: true, maxTotalTimeout: 180000,
      onprogress(progress) {
        if (abort.signal.aborted || complete || typeof progress.message !== 'string') return;
        let event;
        try {
          if (new TextEncoder().encode(progress.message).byteLength > 16384) throw new Error('Umami progress is too large.');
          event = JSON.parse(progress.message);
        } catch { abort.abort(new Error('The host returned invalid umami progress.')); return; }
        if (event.kind !== 'openui-umami' || event.version !== 1) return;
        if (typeof event.delta !== 'string' || typeof event.reset !== 'boolean' || event.type !== 'source' || !Number.isFinite(progress.progress) || progress.progress <= sequence) {
          abort.abort(new Error('The host returned invalid umami progress.')); return;
        }
        sequence = progress.progress;
        source = (event.reset ? '' : source) + event.delta;
        if (new TextEncoder().encode(source).byteLength > MAX_SOURCE_BYTES) {
          abort.abort(new Error('Umami source exceeded 65536 bytes.')); return;
        }
        count++;
        push({ type: 'source', delta: event.delta, source });
      },
    }).then((result) => {
      if (abort.signal.aborted) return;
      const final = mcpUi(result).source;
      if (typeof final !== 'string' || !final.trim() || new TextEncoder().encode(final).byteLength > MAX_SOURCE_BYTES) throw new Error('The host did not return valid umami source.');
      if (!count) push({ type: 'status', message: 'This host delivered the completed generation without progress updates. The preview shows the final result.' });
      push({ type: 'done', source: final });
    }).catch((error) => { failure = error; }).finally(() => { complete = true; wake?.(); wake = null; });
    try {
      while (!complete || queue.length) {
        signal?.throwIfAborted();
        abort.signal.throwIfAborted();
        if (queue.length) yield queue.shift();
        else await new Promise((resolve) => { wake = resolve; });
      }
      if (failure) throw failure;
    } finally {
      abort.abort();
      signal?.removeEventListener('abort', stop);
      await request;
    }
  }
  return { transport, generate };
}
