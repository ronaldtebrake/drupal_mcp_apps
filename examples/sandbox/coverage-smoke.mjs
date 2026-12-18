import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const target = new URL(process.argv[2]);
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(30000);
  const context = page.context();
  let offline = false, blocked = 0, errors = 0;
  page.on('pageerror', () => errors++);
  page.on('console', message => { if (message.type() === 'error') errors++; });
  await context.routeWebSocket('**/*', socket => { blocked++; return socket.close(); });
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (['blob:', 'data:'].includes(url.protocol)) return route.continue();
    if (!offline && request.method() === 'GET' && url.origin === target.origin) return route.continue();
    blocked++;
    return route.abort();
  });
  // Only collect names. Do not copy the worker's session IDs or content.
  await page.addInitScript(() => {
    window.elementTrees = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message.call?.method === 'elements_preview') {
        const names = nodes => nodes.flatMap(node => [node.component, ...names(node.slots.children || [])]);
        window.elementTrees.push(names(message.call.composition));
      }
      return post.call(this, message, ...args);
    };
  });

  await page.goto(new URL('#compatibility', target).href);
  const frame = page.frameLocator('#element-frame');
  const ready = () => page.locator('#run-elements:enabled').waitFor();
  const status = () => page.locator('#element-status').textContent();
  const sample = page.locator('#element-source');
  const pick = name => page.locator('[data-example="' + name + '"]').click();
  const trees = () => page.evaluate(() => window.elementTrees);
  const button = frame.getByRole('button', { name: 'Ship it' });
  await button.waitFor({ timeout: 90000 });
  await ready();
  await page.locator('#ask').waitFor();
  offline = true;
  await context.setOffline(true);
  assert.match(await page.locator('#catalog-summary').innerText(), /8 OpenUI elements .* 3 Drupal content components .* 11 recipes/);
  const card = ['card', 'card-header', 'stat', 'button'].map(id => 'openui_elements:' + id);
  assert.deepEqual(await trees(), card.map((_, n) => card.slice(0, n + 1)));
  assert.equal(await frame.locator('article h2').innerText(), 'All green');
  assert.equal(await frame.locator('dd').innerText(), '188');
  await button.click();
  await page.locator('#element-reply').filter({ hasText: 'You chose “Ship it”' }).waitFor();
  assert(await button.isDisabled());
  await pick('list');
  await ready();
  assert.deepEqual(await frame.locator('ol li strong').allTextContents(), ['Starter', 'Main']);
  assert.match(await frame.locator('p.openui-text-content').innerText(), /Tonight/);
  assert.match(await page.locator('#element-progress').innerText(), /8 of 8 elements rendered/);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('#element-details summary').click();
  assert(await page.locator('#coverage').evaluate(el => el.scrollWidth <= el.clientWidth));
  assert(await frame.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth));
  await sample.fill('root = Card([TextContent("An edited example")], "sunk")');
  await page.locator('#run-elements').click();
  await ready();
  assert.match(await status(), /Rendered by Drupal/);
  assert.equal(await frame.locator('article[data-component-variant="sunk"] p').innerText(), 'An edited example');
  const valid = await trees();
  for (const invalid of ['DrupalComponent("openui_content:entity", {}, {})', 'Mutation("write", {})', 'Button("Ask", @ToAssistant("Hidden"))']) {
    await sample.fill('root = Card([' + invalid + '])');
    await page.locator('#run-elements').click();
    await ready();
    assert.match(await status(), /Couldn’t render/);
    assert.deepEqual(await trees(), valid);
    assert(await page.locator('#element-frame').isHidden());
  }
  await pick('card');
  await ready();
  await page.keyboard.press('Escape');
  await page.locator('#coverage').waitFor({ state: 'hidden' });
  await page.locator('#ask').click();
  await page.locator('#next').waitFor();
  await page.locator('#support').click();
  await page.locator('#coverage form button').click();
  await page.locator('#next').click();
  assert(await page.locator('#next').isVisible());
  assert.equal(errors, 0);
  assert.equal(blocked, 0);
  assert.equal((await context.cookies()).length, 0);
  assert.deepEqual(await page.evaluate(async () => [
    localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, (await caches.keys()).length,
  ]), [0, 0, 0, 0]);
  console.log('PASS 8 native elements, 4 progressive card previews, local button, list, edit, rejected calls, offline and mobile.');
} finally {
  await browser.close();
}
