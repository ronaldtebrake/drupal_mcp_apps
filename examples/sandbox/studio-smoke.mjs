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
    window.proof = { creates: 0, queries: [] };
    const seen = new WeakSet();
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (!seen.has(this)) {
        seen.add(this);
        this.addEventListener('message', ({ data: { result } }) => {
          if (result?.published === false && result.ids) {
            window.proof.draft = { title: result.title, ids: result.ids.map(String), revision: result.revision };
          }
        });
      }
      const call = message.call;
      if (call?.method === 'create') window.proof.creates++;
      if (call?.method === 'query') window.proof.queries.push([call.name, call.args.minutes]);
      return post.call(this, message, ...args);
    };
  });

  const proof = () => page.evaluate(() => window.proof);
  const open = async name => {
    // A six-card phone preview can be several screens tall.
    const link = page.locator('a[href="#' + name + '"]');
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
  console.log('PASS Legacy bookmark, compact edit, live recipe, audiences, reviewed draft, reactive Views, return to Dinner and mobile layout.');
}
finally {
  await browser.close();
}
