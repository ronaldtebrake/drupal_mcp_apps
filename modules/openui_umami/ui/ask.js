import { createHttpTransport } from '@drupal/openui/renderer';
import { mountUmami } from './app.js';
import { createHttpGenerator } from './http.js';

const instances = new Map(), selector = '[data-openui-umami]';
window.Drupal.behaviors.openuiUmami = {
  attach(context, settings) {
    const config = settings.openuiUmami;
    window.once('openui-umami', selector, context).forEach((root) => {
      if (!config?.endpoint || !config?.generationEndpoint || !config?.token) {
        root.textContent = window.Drupal.t('Reload this page to load the content discovery configuration.');
        return;
      }
      const app = mountUmami({ root, config,
        transport: createHttpTransport({ endpoint: config.endpoint, token: config.token }),
        generate: createHttpGenerator({ endpoint: config.generationEndpoint, token: config.token }),
        navigate(url) {
          const target = new URL(url, window.location.href);
          if (target.origin !== window.location.origin) throw new Error('Use a link on this Drupal site.');
          window.location.assign(target.href);
        },
      });
      instances.set(root, app);
      // BigPipe can insert the block after the initial fragment navigation.
      const block = root.closest('.block[id]');
      if (block && window.location.hash === '#' + block.id) block.scrollIntoView();
    });
  },
  detach(context, settings, trigger) {
    if (trigger !== 'unload') return;
    window.once.remove('openui-umami', selector, context).forEach((root) => {
      instances.get(root)?.dispose(); instances.delete(root);
    });
  },
};
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  instances.forEach((app) => app.dispose()); instances.clear();
});
