/** Feed the real parser progressively. This is labelled example playback, never AI. */
export async function* playExample(program, signal, animate) {
  if (animate) {
    // Declarations are also a useful stepping point for reading the source.
    const lines = program.split('\n');
    let source = '';
    for (const [index, line] of lines.entries()) {
      if (signal.aborted) return;
      source += (index ? '\n' : '') + line;
      yield { type: 'source', source };
      if (index < lines.length - 1) {
        await new Promise((resolve) => {
          const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
          const timer = setTimeout(finish, lines.length > 6 ? 360 : 680);
          signal.addEventListener('abort', finish, { once: true });
        });
      }
    }
  }
  if (!signal.aborted) yield { type: 'done', source: program };
}
