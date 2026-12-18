export async function connect(onProgress) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const pending = new Map();
  let next = 0;
  let failure;
  function request(method, args = {}) {
    return new Promise((resolve, reject) => {
      if (failure) return reject(failure);
      const id = ++next;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, call: { method, ...args } });
    });
  }
  worker.onmessage = ({ data: { id, result, error, progress } }) => {
    if (progress) return onProgress(progress);
    const task = pending.get(id);
    if (!task) return;
    pending.delete(id);
    if (error) task.reject(new Error(error));
    else task.resolve(result);
  };
  worker.onerror = () => {
    failure = new Error('Unable to start the Drupal sandbox. Refresh to try again.');
    for (const task of pending.values()) task.reject(failure);
    pending.clear();
    worker.terminate();
  };
  const { recipes, ...session } = await request('start');
  let first = true;
  return {
    request, recipes, catalog: session.catalog,
    detail: id => request('detail', { id }),
    transport: {
      // A replay starts a fresh renderer without the previous asset cache.
      // Let Drupal include fresh assets instead of refetching each one.
      async start() {
        if (!first) return request('start');
        first = false;
        return session;
      },
      preview: args => request('preview', args),
      asset: args => request('asset', args),
    },
  };
}
