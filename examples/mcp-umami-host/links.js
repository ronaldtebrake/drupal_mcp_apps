/** Only URLs supplied by Drupal's successful renderer results can be opened. */
export function createUmamiLinks(open) {
  const allowed = new Set();
  return {
    remember(result) {
      if (result?.isError) return;
      for (const value of Object.values(result?._meta?.ui?.navigation || {})) {
        try {
          const url = new URL(value);
          if (typeof value === 'string' && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) allowed.add(value);
        } catch { /* Invalid navigation metadata is never opened. */ }
      }
    },
    async handle({ url }) {
      if (!allowed.has(url)) return { isError: true };
      await open(url);
      return {};
    },
  };
}

/** Local host navigation must also work after asynchronous SDK message hops. */
export function createUmamiBrowserLinks(location) {
  // A new-window request may lose transient user activation and be blocked.
  // Navigating the host's own tab needs no popup permission or iframe escape.
  return createUmamiLinks((url) => location.assign(url));
}
