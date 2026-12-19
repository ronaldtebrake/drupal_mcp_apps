import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const target = new URL(process.argv[2]);
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  page.setDefaultTimeout(30000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 400));
  });
  page.context().on('request', request => {
    if (request.url().startsWith('http')) requests.push(request.url());
  });

  // Check real Drupal worker replies without recording session or review tokens.
  await page.addInitScript(() => {
    window.proof = { creates: 0, queries: [], limited: [], denials: 0 };
    const seen = new WeakSet();
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (!seen.has(this)) {
        seen.add(this);
        this.addEventListener('message', ({ data: { result } }) => {
          if (result?.denied && !result.html) window.proof.denials++;
          if (result?.published === false && result.ids) {
            window.proof.draft = { title: result.title, ids: result.ids.map(String), revision: result.revision };
          }
        });
      }
      const call = message.call;
      if (call?.audience === 'limited') window.proof.limited.push(call.method);
      if (call?.method === 'create') window.proof.creates++;
      if (call?.method === 'query') window.proof.queries.push([call.name, call.args.minutes]);
      return post.call(this, message, ...args);
    };
  });

  const proof = () => page.evaluate(() => window.proof);
  const open = async name => {
    // A six-card phone preview can be several screens tall.
    const link = page.locator('#sections a[href="#' + name + '"]');
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await page.waitForURL(new URL('#' + name, target).href);
  };
  const click = selector => page.locator(selector + ':enabled').click();
  const source = () => page.locator('#work-source').textContent();
  const frame = page.frameLocator('#work-frame');
  const cards = frame.locator('.umami-card.node--type-recipe');
  const card = title => cards.filter({ hasText: title }).first().waitFor();
  const fits = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Page overflows horizontally.');
    if (await page.locator('#work-frame').isVisible()) {
      assert(await frame.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth), 'Preview overflows horizontally.');
    }
  };

  // Old bookmarks should open the Dinner picker.
  await page.goto(new URL('#challenge', target).href);
  await page.locator('#ask').waitFor({ timeout: 90000 });
  assert.equal(await page.locator('a[href$="#challenge"]').count(), 0);
  assert.equal(await page.locator('a[href="#dinner"]').getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('#work').isVisible(), false);
  const downloaded = requests.length;
  await open('studio');
  await card(/pasta bake/i);
  await card(/watercress soup/i);
  const recorded = async file => (await readFile(new URL('../../docs/buildathon/evidence/' + file, import.meta.url), 'utf8')).trim();
  const original = await recorded('first.openui');
  const first = await source();
  assert.equal(await page.locator('#canonical').textContent(), original);
  assert.equal(Buffer.byteLength(first), 170);
  assert.equal(Buffer.byteLength(original), 406);
  assert.match(first, /RecipeCard\("3"\)/);
  await click('#quick');
  await card(/garlic mushrooms/i);
  const program = await source();
  assert.equal(await page.locator('#canonical').textContent(), original.replace(/^main = .+$/m, await recorded('edit.openui')));
  assert.equal(Buffer.byteLength(program.split('\n')[3]), 23);
  assert.equal(program, first.replace('RecipeCard("3")', 'RecipeCard("20")'));
  await fits();

  const soup = 'Garden watercress soup';
  await click('#revise');
  await page.locator('#recipe-title').fill(soup);
  await page.locator('#difficulty').selectOption('medium');
  await click('#save-recipe');
  await card(soup);
  assert.match(await cards.filter({ hasText: soup }).innerText(), /medium/i);
  assert.equal(await source(), program, 'A Drupal edit must preserve the OpenUI source.');
  await click('[data-audience="es"]');
  await card(/sopa de berro/i);
  assert.equal(await source(), program);
  await click('[data-audience="limited"]');
  await page.locator('#work-status').filter({ hasText: /permission/i }).waitFor();
  assert.equal(await page.locator('#work-frame').isVisible(), false);
  assert.equal(await page.locator('#work-frame').getAttribute('srcdoc'), null);
  assert.deepEqual((await proof()).limited, ['start', 'preview']);
  assert.equal((await proof()).denials, 1);
  assert.match(await page.locator('#work-status').innerText(), /Render configured content through OpenUI/);
  assert.equal(await source(), '');
  await click('[data-audience="en"]');
  await card(soup);

  await page.setViewportSize({ width: 375, height: 800 });
  await fits();
  await click('#draft');
  const title = 'Friday dinner';
  await page.locator('#draft-title').fill(title);
  await click('#review');
  await page.locator('#create:enabled').waitFor();
  assert.match(await page.locator('#items').innerText(), /garlic mushrooms[\s\S]*garden watercress soup/i);
  assert.equal((await proof()).creates, 0, 'Review must not save anything.');
  await fits();
  await click('#create');
  await page.locator('#receipt').filter({ hasText: /unpublished/i }).waitFor();
  const { creates, draft } = await proof();
  assert.equal(creates, 1);
  assert.equal(draft.title, title);
  assert.deepEqual(draft.ids, ['20', '4']);
  assert(Number(draft.revision) > 0);
  await fits();

  await open('views');
  await click('[data-minutes="2"]');
  await page.locator('#work-status').filter({ hasText: /no recipes/i }).waitFor();
  assert.equal(await page.locator('#work-frame').isVisible(), false);
  assert.match(await source(), /Query\("quick_recipes"/);
  for (const [minutes, count] of [[5, 2], [10, 4]]) {
    await click('[data-minutes="' + minutes + '"]');
    await cards.nth(count - 1).waitFor();
    await cards.nth(count).waitFor({ state: 'detached' });
    assert.equal(await cards.count(), count);
    assert.deepEqual((await proof()).queries.at(-1), ['quick_recipes', minutes]);
    await fits();
  }
  await card(soup);
  await click('[data-minutes="40"]');
  await cards.nth(5).waitFor();
  assert.equal(await cards.count(), 6);
  for (const image of await cards.locator('img').all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(node => node.decode());
  }

  // Reopen actual references, edit one source node, and compare the stored
  // selection with a fresh query against the very same Drupal database.
  const waitReady = () => page.locator('#workspace[aria-busy="false"]').waitFor();
  await page.locator('#saved-link').scrollIntoViewIfNeeded();
  await page.locator('#saved-link').click();
  await page.waitForURL(new URL('#menu', target).href, { waitUntil: 'commit' });
  await frame.locator('.openui-recipe--guest').nth(1).waitFor();
  const membership = page.locator('#membership tr').first();
  assert.match(await membership.innerText(), /garlic mushrooms.*3 min.*yes/is);
  const guestProgram = await source();
  const savedReceipt = await page.locator('#receipt').innerText();
  await click('#menu-edit');
  assert.equal(await page.locator('#dish').inputValue(), '20');
  await page.locator('#prep').fill('12');
  await click('#save-recipe');
  await membership.filter({ hasText: /12 min/ }).waitFor();
  await waitReady();
  assert.match(await membership.innerText(), /garlic mushrooms.*12 min.*no/is);
  assert.match(await frame.locator('.openui-recipe--guest').first().innerText(), /12 minutes/i);
  assert.equal(await source(), guestProgram);
  assert.equal(await page.locator('#receipt').innerText(), savedReceipt);
  assert.equal((await proof()).creates, 1, 'A recipe edit must not recreate its collection.');
  await fits();
  for (const display of ['kitchen', 'shopping', 'print']) {
    await click('[data-mode="' + display + '"]');
    const sheets = frame.locator('.openui-recipe--' + display);
    await sheets.nth(1).waitFor();
    assert.match(await sheets.first().innerText(), /300 g chestnut mushrooms/i);
    assert.match(await page.locator('#canonical').textContent(), new RegExp('openui_' + display));
    if (display === 'shopping') {
      const item = sheets.first().locator('input[type="checkbox"]').first();
      await item.focus();
      await page.keyboard.press('Space');
      assert(await item.isChecked());
    }
    if (display === 'kitchen') assert.match(await sheets.first().innerText(), /Slice the mushrooms/i);
    if (display === 'print') {
      assert(await page.locator('#print').isVisible());
      await page.emulateMedia({ media: 'print' });
      const paper = page.locator('#paper article');
      assert.equal(await paper.count(), 2);
      assert.match(await paper.first().innerText(), /12 minutes/i);
      assert.match(await paper.first().innerText(), /slice the mushrooms/i);
      assert.match(await paper.last().innerText(), /garden watercress soup/i);
      assert(!await page.locator('#work-frame').isVisible());
      await page.emulateMedia({ media: 'screen' });
    }
    await fits();
  }
  await click('#to-canvas');
  await page.waitForURL(new URL('#canvas', target).href);
  await card(soup);
  const blocks = page.locator('#blocks li');
  const order = async () => blocks.evaluateAll(items => items.map(item => item.dataset.block));
  const initial = await order();
  assert.equal(new Set(initial).size, 2);
  assert.match(await blocks.first().innerText(), /garlic mushrooms/i);
  await blocks.first().locator('button').click();
  await page.locator('#work-status').filter({ hasText: /canvas revision/i }).waitFor();
  await cards.first().filter({ hasText: soup }).waitFor();
  assert.deepEqual(await order(), initial.reverse());
  assert.match(await page.locator('#receipt').innerText(), /unpublished/i);
  await fits();
  await page.locator('#canvas-guide a[href="#menu"]').click();
  await page.waitForURL(new URL('#menu', target).href, { waitUntil: 'commit' });
  await waitReady();
  assert.match(await membership.innerText(), /garlic mushrooms/i, 'Changing Canvas must not reorder the source collection.');
  await click('#to-canvas');
  await cards.first().filter({ hasText: soup }).waitFor();
  assert.deepEqual(await order(), initial);
  await open('views');
  await cards.nth(2).waitFor();
  assert.equal(await cards.count(), 3);
  assert.equal(await cards.filter({ hasText: /garlic mushrooms/i }).count(), 0);
  await click('[data-minutes="15"]');
  await card(/garlic mushrooms/i);
  await page.locator('#view-filters select[name=difficulty]').selectOption('easy');
  await waitReady();
  await card(/garlic mushrooms/i);
  assert.equal(await cards.filter({ hasText: soup }).count(), 0);
  const categories = page.locator('#view-filters select[name=category]');
  assert(await categories.locator('option').count() > 1);
  await categories.selectOption({ label: 'Main courses' });
  await waitReady();
  await card(/garlic mushrooms/i);
  assert.match(await source(), /category/);
  assert.match(await page.locator('#work-label').innerText(), /difficulty = easy/);
  await fits();

  await open('studio');
  await page.locator('[data-audience="en"][aria-pressed="true"]:enabled').waitFor();
  await card(/garlic mushrooms/i);
  await card(soup);
  assert.equal(await cards.count(), 2);
  assert.equal(await source(), program);
  await fits();
  await open('dinner');
  const dinner = page.frameLocator('#preview').locator('.umami-card.node--type-recipe');
  await dinner.nth(1).filter({ hasText: soup }).waitFor();
  await click('#ask');
  await dinner.first().filter({ hasText: /garlic mushrooms/i }).waitFor();
  await page.locator('#next').waitFor();
  assert.match(await dinner.nth(1).filter({ hasText: soup }).innerText(), /medium/i);
  await fits();
  assert.equal(requests.length, downloaded, 'All interactions should run entirely inside the browser.');
  assert(requests.every(url => url.startsWith(target.href)), 'Only the sandbox should receive requests.');
  assert.deepEqual(errors, []);
  console.log('PASS Legacy bookmark, compact edit, live recipe, audiences, living collection, four displays, Canvas reorder, discovered Views filters, return to Dinner and mobile layout.');
}
finally {
  await browser.close();
}
