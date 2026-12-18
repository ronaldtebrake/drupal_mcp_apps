// Feed the recorded program through the renderer as each preview is ready.
// The trace records the interval between card requests, not individual tokens.
export function createReplyStream(program, interval, send) {
  const lines = program.split('\n');
  const layout = lines.slice(0, 3).join('\n');
  const main = lines.slice(0, 4).join('\n');
  const soup = lines[4];
  let paused = false;
  let elapsed = 0;
  let lastTime;
  let frame;
  let received = 0;

  function advance(now) {
    if (lastTime !== undefined && !paused) elapsed += now - lastTime;
    lastTime = now;
    if (elapsed >= interval) {
      send(program, false);
      return;
    }
    // Leave the slots argument for strict validation on the final update.
    const count = Math.min(soup.lastIndexOf(', {}'), 10 + Math.floor(elapsed / interval * 10) * 10);
    if (count > received) {
      received = count;
      send(main + '\n' + soup.slice(0, count), true);
    }
    if (!paused) frame = requestAnimationFrame(advance);
  }

  return {
    start() {
      send(layout, true);
    },
    preview(source) {
      if (source === layout) frame = requestAnimationFrame(() => send(main, true));
      if (source === main) frame = requestAnimationFrame(advance);
    },
    setPaused(value) {
      paused = value;
      if (!paused && received) {
        lastTime = undefined;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(advance);
      }
    },
    stop() {
      cancelAnimationFrame(frame);
    },
  };
}
