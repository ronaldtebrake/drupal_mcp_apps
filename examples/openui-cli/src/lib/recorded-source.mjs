// Illustrative input, not the output of a live model call.
export const RECORDED_SOURCE = `root = Page([overview, details])
overview = DrupalComponent("openui_examples:panel", {"title":"Team snapshot","tone":"accent"}, {"content":[intro, open, ready]})
intro = DrupalComponent("openui_examples:text", {"text":"A recorded source stream, rendered with Drupal's original templates and assets."}, {})
open = DrupalComponent("openui_examples:metric", {"label":"Open items","value":"24","note":"Illustrative data. Select Highlight to try this component's native JavaScript."}, {})
ready = DrupalComponent("openui_examples:metric", {"label":"Ready for review","value":"8","note":"No content is created or changed."}, {})
details = DrupalComponent("openui_examples:panel", {"title":"Your components, in Drupal","tone":"quiet"}, {"content":[note]})
note = DrupalComponent("openui_examples:text", {"text":"The model supplies a composition. Drupal owns its markup, styles and behavior."}, {})`;

export async function* recordedChunks({ signal, delayMs = 28, chunkSize = 24 } = {}) {
  const chars = Array.from(RECORDED_SOURCE);
  for (let offset = 0; offset < chars.length; offset += chunkSize) {
    signal?.throwIfAborted();
    if (delayMs) await new Promise((resolve, reject) => {
      const stop = () => { clearTimeout(timer); reject(signal.reason); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, delayMs);
      signal?.addEventListener('abort', stop, { once: true });
    });
    yield chars.slice(offset, offset + chunkSize).join('');
  }
}
