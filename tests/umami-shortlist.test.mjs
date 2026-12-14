import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const behavior = readFileSync(new URL('../modules/openui_umami/ui/shortlist.js', import.meta.url), 'utf8');
const card = (title, { image = true, digest } = {}) => `<article class="node--type-recipe umami-card">
  <div class="umami-card__wrapper">
    <h2 class="umami-card__title">${title}</h2>
    ${image ? '<img alt="">' : ''}
    ${digest ? `<a class="umami-card__read-more" data-openui-link="${digest}" href="#">View recipe</a>` : ''}
  </div>
</article>`;
const pastaId = 'a'.repeat(64);
const soupId = 'b'.repeat(64);
const pressed = button => button.getAttribute('aria-pressed') === 'true';

function fixture(t, markup) {
  const { window } = new JSDOM(markup, { runScripts: 'outside-only' });
  t.after(() => window.close());
  window.Drupal = { behaviors: {}, t: text => text };
  // Match Drupal once() by identity, including when a region is reattached.
  const seen = new Map();
  window.once = (id, selector, context) => {
    if (!seen.has(id)) seen.set(id, new WeakSet());
    const processed = seen.get(id);
    return [...context.querySelectorAll(selector)].filter(element => {
      if (processed.has(element)) return false;
      processed.add(element);
      return true;
    });
  };
  window.eval(behavior);
  const { document } = window;
  const { attach } = window.Drupal.behaviors.openuiUmamiShortlist;
  attach(document);
  return { document, attach };
}

test('each recipe has one accessible, independent toggle that survives other region updates', t => {
  const { document, attach } = fixture(t, `
    <div data-openui-region="0">${card(' &lt;em&gt;Pasta&lt;/em&gt; &amp; basil ')}${card('Soup')}</div>
    <div data-openui-region="1">Summary</div>`);
  const [cards, summary] = document.querySelectorAll('[data-openui-region]');
  attach(cards);
  const buttons = cards.querySelectorAll('button.umami-shortlist');
  assert.equal(buttons.length, 2);
  const [pasta, soup] = buttons;
  for (const [button, title] of [[pasta, '<em>Pasta</em> & basil'], [soup, 'Soup']]) {
    assert.equal(button.type, 'button');
    assert.equal(button.getAttribute('aria-label'), 'Shortlist this recipe for this comparison — ' + title);
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.equal(button.querySelector('svg').getAttribute('aria-hidden'), 'true');
  }
  assert.equal(cards.querySelector('em'), null);
  pasta.click();
  assert.equal(pasta.getAttribute('aria-pressed'), 'true');
  assert.equal(soup.getAttribute('aria-pressed'), 'false');

  const details = summary.cloneNode(false);
  details.innerHTML = card('Salad');
  summary.replaceWith(details);
  attach(details);
  attach(document);
  assert.equal(details.querySelectorAll('button').length, 1);
  const retained = cards.querySelectorAll('button');
  assert.equal(retained.length, 2);
  assert.equal(retained[0], pasta);
  assert.equal(retained[1], soup);
  assert.equal(pasta.getAttribute('aria-pressed'), 'true');
  soup.click();
  pasta.click();
  assert.equal(pasta.getAttribute('aria-pressed'), 'false');
  assert.equal(soup.getAttribute('aria-pressed'), 'true');
});

test('shortlisting skips non-preview cards and recipes without a name or image', t => {
  const { document } = fixture(t, `
    ${card('Outside')}
    <div data-openui-region="0">
      ${card('   ')}${card('No image', { image: false })}
      ${card('Article').replace('node--type-recipe', 'node--type-article')}
    </div>`);
  assert.equal(document.querySelectorAll('button').length, 0);
});

test('a heart follows the recipe across replacement and reordering in one preview', t => {
  const { document, attach } = fixture(t, '<main></main>');
  const main = document.querySelector('main');
  function render(...cards) {
    main.innerHTML = cards.map((html, i) => `<div data-openui-region="${i}">${html}</div>`).join('');
    for (const region of main.children) attach(region);
    attach(document);
    return [...main.querySelectorAll('button')];
  }

  const pasta = card('Dinner', { digest: pastaId });
  const soup = card('Dinner', { digest: soupId });
  render(pasta)[0].click();
  assert.deepEqual(render(soup).map(pressed), [false]);
  assert.deepEqual(render(soup, card('Pasta', { digest: pastaId })).map(pressed), [false, true]);
  const next = fixture(t, `<div data-openui-region="0">${pasta}</div>`);
  assert.equal(pressed(next.document.querySelector('button')), false);
  render(pasta)[0].click();
  render(soup);
  assert.deepEqual(render(pasta, soup).map(pressed), [false, false]);
});

test('all visible copies of the same recipe stay in sync as regions are added', t => {
  const pasta = card('Pasta', { digest: pastaId });
  const { document, attach } = fixture(t, `<div data-openui-region="0">${pasta}</div>`);
  const first = document.querySelector('button');
  first.click();
  const second = document.createElement('div');
  second.dataset.openuiRegion = '1';
  second.innerHTML = pasta;
  document.body.append(second);
  attach(second);
  const copy = second.querySelector('button');
  assert.equal(pressed(copy), true);
  copy.click();
  assert.equal(pressed(first), false);
  first.click();
  assert.equal(pressed(copy), true);
});

test('missing or malformed links never share a selection or inherit a remembered one', t => {
  for (const digest of [undefined, 'abc', 'A'.repeat(64), pastaId + '0']) {
    const item = card('Pasta', { digest });
    const { document, attach } = fixture(t, `<div data-openui-region="0">${item}${item}</div>`);
    const [first, copy] = document.querySelectorAll('button');
    first.click();
    assert.equal(pressed(first), true);
    assert.equal(pressed(copy), false);
    const region = document.querySelector('[data-openui-region]');
    region.innerHTML = item;
    attach(region);
    assert.equal(pressed(region.querySelector('button')), false);
  }
});

test('the oldest selection is released when the preview reaches its memory limit', t => {
  const items = Array.from({ length: 65 }, (_, i) =>
    card('Dinner', { digest: i.toString(16).padStart(64, '0') }));
  const { document, attach } = fixture(t, `<div data-openui-region="0">${items.join('')}</div>`);
  const buttons = [...document.querySelectorAll('button')];
  buttons.forEach(button => button.click());
  assert.equal(pressed(buttons[0]), false);
  assert.equal(buttons.filter(pressed).length, 64);
  const region = document.querySelector('[data-openui-region]');
  region.innerHTML = items[0] + items[1];
  attach(region);
  assert.deepEqual([...region.querySelectorAll('button')].map(pressed), [false, true]);
});
