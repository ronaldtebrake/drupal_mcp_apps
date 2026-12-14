/** Read a bounded NDJSON source stream, retaining UTF-8 across network chunks. */
export async function* readGeneration(response) {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `The content discovery request failed (${response.status}).`);
  }
  if (!response.body) throw new Error('The content discovery response did not contain a stream.');
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let pending = '';
  const parse = (line) => {
    const event = JSON.parse(line);
    if (typeof event !== 'object' || event === null || typeof event.type !== 'string') throw new Error('The content discovery response contained an invalid event.');
    if (event.source !== undefined && (typeof event.source !== 'string' || new TextEncoder().encode(event.source).byteLength > 65536)) throw new Error('The content discovery composition exceeded its source limit.');
    return event;
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      pending += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let newline;
      while ((newline = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, newline).trim(); pending = pending.slice(newline + 1);
        if (line) { if (line.length > 524288) throw new Error('The content discovery response exceeded its event limit.'); yield parse(line); }
      }
      if (pending.length > 524288) throw new Error('The content discovery response exceeded its event limit.');
      if (done) break;
    }
    if (pending.trim()) yield parse(pending.trim());
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
export function createHttpGenerator({ endpoint, token, fetch: fetcher = globalThis.fetch }) {
  return async function* generate({ prompt, context, signal }) {
    const response = await fetcher(endpoint, {
      method: 'POST', credentials: 'same-origin', signal,
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
      body: JSON.stringify({ prompt, context }),
    });
    yield* readGeneration(response);
  };
}
