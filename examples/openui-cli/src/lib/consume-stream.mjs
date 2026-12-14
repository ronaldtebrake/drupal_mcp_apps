import { parseMessage } from '@openuidev/lang-core';

/** Pass accumulated source to the renderer's static validation boundary. */
export async function consumeSource(chunks, renderer, { signal, onSource = () => {} } = {}) {
  let wire = '';
  for await (const chunk of chunks) {
    signal?.throwIfAborted();
    wire += chunk;
    // Bound the entire wire message, including any non-rendered metadata.
    if (new TextEncoder().encode(wire).byteLength > 65536) throw new Error('The composition exceeded 65536 bytes.');
    // The official reader handles split marker lines and replacement content
    // after a Gateway retry. Context/attributes never reach the renderer.
    const { content: program } = parseMessage(wire, { streaming: true });
    onSource(program);
    renderer.update(program, { streaming: true });
  }
  signal?.throwIfAborted();
  const { content: program } = parseMessage(wire);
  onSource(program);
  renderer.update(program, { streaming: false });
  return program;
}

export async function* responseChunks(response) {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Generation failed (${response.status}).`);
  }
  if (!response.body) throw new Error('The model response did not contain a stream.');
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      yield decoder.decode(value, { stream: true });
    }
    const tail = decoder.decode();
    if (tail) yield tail;
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
