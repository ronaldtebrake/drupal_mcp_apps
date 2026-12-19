import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const target = new URL(process.argv[2]);
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(30000);
  // Allow the initial static download only. Never log request bodies, URLs or browser storage.
  const context = page.context();
  const assets = new Set([
    target.href,
    ...['app.js', 'renderer.js', 'worker.js', 'php_8_4.js', 'php.bin', 'umami.bin',
      'picker.css', 'dm.woff2', 'fraunces.woff2', 'tomatoes.webp', 'canvas.png']
      .map(file => new URL(file, target).href),
  ]);
  const pages = new Set(['dinner', 'studio', 'live', 'menu', 'canvas'].map(name => new URL('#' + name, target).href));
  let loaded = false, blocked = 0, errors = 0, unexpectedLocation = false;
  page.on('pageerror', () => errors++);
  page.on('console', message => { if (message.type() === 'error') errors++; });
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame() && !pages.has(frame.url())) unexpectedLocation = true;
  });
  await context.routeWebSocket('**/*', socket => {
    blocked++;
    return socket.close();
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const validVersion = !url.search || /^\?v=[0-9a-f]{12}$/.test(url.search);
    url.search = url.hash = '';
    if (['blob:', 'data:'].includes(url.protocol)) return route.continue();
    const headers = await request.allHeaders();
    if (!loaded && assets.has(url.href) && validVersion && request.method() === 'GET'
        && !headers.authorization && !headers.cookie) return route.continue();
    blocked++;
    return route.abort();
  });
  const privateState = async () => {
    assert(!unexpectedLocation && pages.has(page.url()), 'Unexpected URL in the walkthrough.');
    assert.equal(blocked, 0, 'Unexpected network activity.');
    assert.equal((await context.cookies()).length, 0);
    assert.deepEqual(await page.evaluate(async () => [
      localStorage.length, sessionStorage.length, (await indexedDB.databases()).length,
      (await caches.keys()).length, location.protocol === 'file:' ? 0 : (await navigator.serviceWorker.getRegistrations()).length,
    ]), [0, 0, 0, 0, 0]);
  };

  // Count writes and real View queries, without logging any session or review tokens.
  await page.addInitScript(() => {
    window.writes = [];
    window.limits = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      const call = message.call;
      if (['create', 'revise', 'canvas_create', 'canvas_mode', 'canvas_reorder'].includes(call?.method)) {
        window.writes.push(call.method);
      }
      if (call?.method === 'query' && call.name === 'quick_recipes') window.limits.push(call.args.minutes);
      return post.call(this, message, ...args);
    };
  });

  const click = selector => page.locator(selector + ':enabled').click();
  const ready = () => page.locator('#workspace[aria-busy="false"]').waitFor();
  const frame = page.frameLocator('#work-frame');
  const main = /garlic mushrooms on toast/i;
  const soup = /watercress soup/i;
  const cards = frame.locator('.umami-card.node--type-recipe');
  const receipt = () => page.locator('#receipt').innerText();
  const source = () => page.locator('#work-source').textContent();
  const fits = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Page overflows horizontally.');
    assert(await frame.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth), 'Preview overflows horizontally.');
  };

  await page.goto(new URL('#dinner', target).href);
  await page.locator('#ask').waitFor({ timeout: 90000 });
  await privateState();
  loaded = true;
  await context.setOffline(true);
  await click('#ask');
  await page.frameLocator('#preview').locator('.umami-card').first().filter({ hasText: main }).waitFor();
  await page.locator('#take-to-studio').click();
  await cards.first().filter({ hasText: main }).waitFor();
  await cards.nth(1).filter({ hasText: soup }).waitFor();
  await click('#draft');
  await page.locator('#draft-title').fill('Saturday dinner 946');
  await click('#review');
  await page.locator('#create:enabled').waitFor();
  assert.match(await page.locator('#items').innerText(), /garlic mushrooms[\s\S]*watercress soup/i);
  await click('#create');
  await page.waitForURL(new URL('#menu', target).href);
  const guests = frame.locator('.openui-recipe--guest');
  await guests.nth(1).waitFor();
  assert.match(await receipt(), /Saturday dinner 946.*unpublished/i);
  await privateState();

  // Start again from Review. The handoff changes the suggested pair only,
  // leaving the chart and table in the View's original result order.
  await page.locator('#sections a[href="#studio"]').click();
  await cards.first().filter({ hasText: main }).waitFor();
  await cards.nth(1).filter({ hasText: soup }).waitFor();
  await page.locator('#plan-dishes').click();
  await page.waitForURL(new URL('#live', target).href);
  const planner = page.frameLocator('#planner-frame');
  const limit = planner.locator('select[data-openui-input="minutes"]:enabled');
  const pair = planner.locator('.openui-form p');
  const reviewedPair = /garlic mushrooms on toast.*watercress soup/is;
  await pair.filter({ hasText: reviewedPair }).waitFor();
  assert.equal(await planner.locator('input[data-openui-input="title"]').inputValue(), 'Dinner in a hurry');
  await limit.selectOption('5');
  await pair.filter({ hasText: /garlic mushrooms on toast.*pasta bake/is }).waitFor();
  await limit.selectOption('10');
  await pair.filter({ hasText: reviewedPair }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.limits.slice(-3)), [10, 5, 10]);
  assert.equal(await planner.getByRole('tab', { name: 'Recipes' }).getAttribute('aria-selected'), 'true');
  const rows = planner.locator('[role="tabpanel"]:visible tbody tr');
  assert.equal(await rows.count(), 4);
  assert.match(await rows.nth(0).innerText(), main);
  assert.match(await rows.nth(1).innerText(), /pasta bake/i);
  assert.match(await rows.nth(2).innerText(), soup);
  await planner.getByRole('button', { name: 'Review two dishes' }).click();
  await page.locator('#planner-save:enabled').waitFor();
  assert.match(await page.locator('#planner-items').innerText(), reviewedPair);
  assert.deepEqual(await page.evaluate(() => window.writes), ['create']);
  await click('#planner-save');
  await page.waitForURL(new URL('#menu', target).href);
  await guests.nth(1).waitFor();
  const draft = await receipt();
  assert.match(draft, /Dinner in a hurry.*unpublished/i);
  assert.match(await guests.first().innerText(), main);
  assert.match(await guests.nth(1).innerText(), soup);
  await privateState();

  for (const mode of ['kitchen', 'shopping', 'guest']) {
    await click('[data-mode="' + mode + '"]');
    const sheets = frame.locator('.openui-recipe--' + mode);
    await sheets.nth(1).waitFor();
    assert.match(await sheets.first().innerText(), main);
    assert.match(await sheets.nth(1).innerText(), soup);
    assert.equal(await receipt(), draft);
    await fits();
  }

  const program = await source();
  const row = page.locator('#membership tr').first();
  assert.match(await row.innerText(), /garlic mushrooms.*3 min.*yes/is);
  await click('#menu-edit');
  assert.equal(await page.locator('#dish').inputValue(), '20');
  await page.locator('#prep').fill('12');
  await click('#save-recipe');
  await guests.first().filter({ hasText: /12 minutes/i }).waitFor();
  await ready();
  assert.match(await row.innerText(), /garlic mushrooms.*12 min.*no/is);
  assert.equal(await page.evaluate(() => window.limits.at(-1)), 10);
  assert.equal(await source(), program);
  assert.equal(await receipt(), draft);
  await privateState();

  // Scope the preview to the menu's intersection with the actual View.
  await click('#view-matches');
  await ready();
  await guests.first().filter({ hasText: soup }).waitFor();
  assert.equal(await guests.count(), 1);
  assert.match(await source(), /RecipeCard\("4"\)/);
  assert.doesNotMatch(await source(), /RecipeCard\("20"\)/);
  assert.equal(await page.locator('#view-matches').getAttribute('aria-pressed'), 'true');
  await page.setViewportSize({ width: 375, height: 800 });
  await fits();
  await page.setViewportSize({ width: 1280, height: 900 });
  await click('[data-limit="5"]');
  await ready();
  assert.equal(await page.locator('#work-frame').isVisible(), false);
  assert.equal(await page.locator('#live-source').isVisible(), false);
  assert.match(await page.locator('#work-status').innerText(), /No menu dishes/);
  await click('[data-limit="15"]');
  await ready();
  await guests.nth(1).waitFor();
  assert.match(await guests.first().innerText(), /12 minutes/i);
  assert.equal(await source(), program);
  assert.equal(await receipt(), draft);
  await click('[data-limit="10"]');
  await ready();
  await click('#all-dishes');
  await ready();
  await guests.nth(1).waitFor();
  assert.equal(await source(), program);
  assert.equal(await receipt(), draft);
  // The View checks membership independently. Filtering must leave the saved menu mounted.
  const guest = await guests.first().elementHandle();
  await click('[data-limit="15"]');
  await row.locator('[data-match="true"]').waitFor();
  await ready();
  assert.deepEqual(await page.evaluate(() => window.limits.slice(-2)), [10, 15]);
  assert.equal(new URL(page.url()).hash, '#menu');
  assert(await guest.evaluate(node => node.isConnected));
  assert.equal(await source(), program);
  assert.equal(await receipt(), draft);

  await page.setViewportSize({ width: 375, height: 800 });
  await fits();
  await click('#to-canvas');
  await page.waitForURL(new URL('#canvas', target).href);
  await cards.nth(1).waitFor();
  const blocks = page.locator('#blocks li');
  const order = () => blocks.evaluateAll(items => items.map(item => item.dataset.block));
  const [toastId, soupId] = await order();
  assert(toastId && soupId && toastId !== soupId);
  const kitchen = frame.locator('.openui-recipe--kitchen').filter({ hasText: /12 minutes/i });
  const checkMixedPage = async expected => {
    await kitchen.waitFor();
    await cards.filter({ hasText: soup }).waitFor();
    await ready();
    assert.deepEqual(await order(), expected);
    assert.equal(await cards.count(), 1);
    assert.match(await kitchen.innerText(), main);
    const rendered = frame.locator('.openui-recipe--kitchen, .umami-card.node--type-recipe');
    assert.match(await rendered.first().innerText(), expected[0] === toastId ? main : soup);
    assert.equal(await blocks.filter({ hasText: main }).locator('select').inputValue(), 'openui_kitchen');
    assert.equal(await blocks.filter({ hasText: soup }).locator('select').inputValue(), 'card');
    assert.match(await receipt(), /unpublished/i);
    await fits();
  };
  await blocks.first().locator('select').selectOption('openui_kitchen');
  await checkMixedPage([toastId, soupId]);
  await blocks.first().locator('button').click();
  await blocks.first().filter({ hasText: soup }).waitFor();
  await checkMixedPage([soupId, toastId]);
  const savedPage = await receipt();
  await page.locator('#canvas-guide a[href="#menu"]').click();
  await guests.first().filter({ hasText: main }).waitFor();
  assert.equal(await source(), program);
  assert.equal(await receipt(), draft);
  await click('#to-canvas');
  await checkMixedPage([soupId, toastId]);
  assert.equal(await receipt(), savedPage);
  assert.deepEqual(await page.evaluate(() => window.writes), ['create', 'create', 'revise', 'canvas_create', 'canvas_mode', 'canvas_reorder']);
  await privateState();
  assert.equal(errors, 0);
  console.log('PASS Offline answer, meal planner handoff, direct and planned drafts, inline View, Canvas mode and order, no extra requests, cookies or web storage.');
} finally {
  await browser.close();
}
