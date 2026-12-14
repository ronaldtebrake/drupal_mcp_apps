/**
 * @file
 * A shortlist held only in this preview document.
 */
((Drupal, once) => {
  // Regions are replaced as the comparison changes. Remember the canonical
  // link digests, never the positions, titles or discarded DOM elements.
  const selected = new Set();
  const limit = 64;

  function toggle(button, id) {
    if (!id) {
      // Without a Drupal link, a heart belongs only to its current card.
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
      return;
    }
    if (!selected.delete(id)) {
      if (selected.size === limit) selected.delete(selected.values().next().value);
      selected.add(id);
    }
    // Include other copies of this recipe and any evicted selection.
    document.querySelectorAll('button.umami-shortlist[data-shortlist-id]').forEach(heart => {
      const pressed = String(selected.has(heart.dataset.shortlistId));
      if (heart.getAttribute('aria-pressed') !== pressed) heart.setAttribute('aria-pressed', pressed);
    });
  }

  Drupal.behaviors.openuiUmamiShortlist = {
    attach(context) {
      once('openui-umami-shortlist', '[data-openui-region] .node--type-recipe.umami-card .umami-card__wrapper', context).forEach(wrapper => {
        const name = wrapper.querySelector('.umami-card__title')?.textContent.trim();
        if (!name || !wrapper.querySelector('img')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'umami-shortlist';
        button.title = Drupal.t('Shortlist this recipe for this comparison');
        button.setAttribute('aria-label', button.title + ' — ' + name);
        const digest = wrapper.querySelector(':scope > a.umami-card__read-more[data-openui-link]')?.dataset.openuiLink;
        const id = /^[a-f0-9]{64}$/.test(digest) ? digest : null;
        if (id) button.dataset.shortlistId = id;
        button.setAttribute('aria-pressed', String(selected.has(id)));
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('aria-hidden', 'true');
        const heart = document.createElementNS(icon.namespaceURI, 'path');
        heart.setAttribute('d', 'M12 20.5 4 13C-1 8 5 0 10.5 5.5L12 7l1.5-1.5C19 0 25 8 20 13Z');
        icon.append(heart);
        button.append(icon);
        button.addEventListener('click', () => toggle(button, id));
        wrapper.prepend(button);
      });
    },
  };
})(Drupal, once);
