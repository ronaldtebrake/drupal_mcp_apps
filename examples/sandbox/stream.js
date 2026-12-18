// The recording has preview boundaries, not token timestamps. Feed the
// recorded source back at a readable pace. Wait for Drupal's real previews
// so a slow first render can't be coalesced with the completed response.
export function createReplyStream(program, send) {
  const lines = program.split('\n');
  const layout = lines.slice(0, 3).join('\n');
  const main = lines.slice(0, 4).join('\n');
  let timer;
  let paused = false;
  let remaining = '';
  let stopped = false;

  function schedule() {
    clearTimeout(timer);
    if (paused || stopped || !remaining) return;
    timer = setTimeout(() => {
      // Keep the final slots argument together. The streaming parser
      // can otherwise repair the closing braces before they arrive.
      remaining = remaining.length > 16 ? remaining.slice(10) : '';
      send(program.slice(0, program.length - remaining.length), Boolean(remaining));
      schedule();
    }, 480);
  }

  return {
    start() {
      send(layout, true);
    },
    preview(source) {
      if (source === layout) {
        timer = setTimeout(() => send(main, true), 450);
      } else if (source === main) {
        remaining = program.slice(main.length);
        schedule();
      }
    },
    togglePause() {
      paused = !paused;
      schedule();
      return paused;
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
