import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const target = new URL(process.argv[2]);
assert(target.protocol === 'file:' || (target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname)));
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.setDefaultTimeout(25000);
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

  // Record only operation names and tree sizes. Never export session or review data.
  await page.addInitScript(() => {
    window.calls = [];
    const size = nodes => nodes.reduce((sum, node) => sum + 1 + Object.values(node.slots).reduce((n, slot) => n + size(slot), 0), 0);
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      const call = message.call;
      if (call) window.calls.push(call.method === 'live_preview' ? size(call.composition) : call.method);
      return post.call(this, message, ...args);
    };
  });
  const calls = () => page.evaluate(() => window.calls);
  const frame = page.frameLocator('#planner-frame');
  const field = frame.locator('input[data-openui-input="title"]:enabled');
  const limit = frame.locator('select[data-openui-input="minutes"]:enabled');
  const review = frame.getByRole('button', { name: 'Review two dishes' });
  const status = text => page.locator('#planner-status').filter({ hasText: text }).waitFor();
  const bars = frame.locator('svg rect[data-series]');
  await page.goto(new URL('#live', target).href);
  await field.waitFor({ timeout: 90000 });
  await status('4 recipes in 10 minutes');
  offline = true;
  await context.setOffline(true);
  assert(new Set((await calls()).filter(Number.isInteger)).size >= 2, 'Expected progressively larger Drupal previews.');
  assert.equal((await calls()).filter(name => name === 'query').length, 1);
  assert.equal(await bars.count(), 4);
  assert.equal(await field.inputValue(), 'Friday supper');
  assert.equal(await field.getAttribute('name'), null);
  const ids = await frame.locator('[data-component-id]').evaluateAll(nodes => [...new Set(nodes.map(node => node.dataset.componentId))]);
  for (const id of ['form', 'form-control', 'input', 'select', 'tabs', 'tab-item', 'table', 'bar-chart']) {
    assert(ids.includes('openui_elements:' + id), 'Missing Drupal ' + id);
  }
  const pair = frame.locator('.openui-form p');
  const first = await pair.innerText();
  await frame.getByRole('button', { name: 'Next pair' }).click();
  await pair.filter({ hasNotText: first }).waitFor();
  assert.equal((await calls()).filter(name => name === 'query').length, 1, 'Local state must reuse View results.');
  await frame.getByRole('button', { name: 'Reset' }).click();
  await pair.filter({ hasText: first }).waitFor();
  await field.fill('');
  await review.click();
  await frame.locator('[role="alert"]').filter({ hasText: /required/ }).waitFor();
  assert(!(await calls()).includes('review'));
  await field.fill('Five-minute menu');
  await frame.locator('[role="alert"]').waitFor({ state: 'detached' });
  await limit.selectOption('5');
  await status('2 recipes in 5 minutes');
  assert.equal(await bars.count(), 2);
  assert.equal((await calls()).filter(name => name === 'query').length, 2);
  await frame.getByRole('tab', { name: 'Recipes' }).press('ArrowRight');
  await bars.first().waitFor();
  await frame.getByRole('tab', { name: 'Prep time' }).press('ArrowLeft');
  const rows = frame.locator('[role="tabpanel"]:visible tbody tr');
  await rows.nth(1).waitFor();
  assert.equal(await rows.count(), 2);
  const titles = await rows.locator('td:first-child').allInnerTexts();
  assert(await page.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth));
  assert(await frame.locator('html').evaluate(el => el.scrollWidth <= el.clientWidth));
  await review.click();
  const save = page.locator('#planner-save:enabled');
  await save.waitFor();
  assert.equal(await page.locator('#planner-title').innerText(), 'Five-minute menu');
  assert.deepEqual(await page.locator('#planner-items li').allInnerTexts(), titles);
  assert(!(await calls()).includes('create'));
  await field.fill('A new name');
  await save.waitFor({ state: 'hidden' });
  // The host withdraws consent before Drupal returns the new HTML. Wait for
  // the server-rendered value attribute and rearmed controls after that patch.
  await frame.locator('input[data-openui-input="title"][value="A new name"]:enabled').waitFor();
  await review.click();
  await page.locator('#planner-title').filter({ hasText: 'A new name' }).waitFor();
  await save.click();
  await page.waitForURL(new URL('#menu', target).href);
  await page.frameLocator('#work-frame').locator('.openui-recipe--guest').nth(1).waitFor();
  assert.match(await page.locator('#receipt').innerText(), /A new name · Unpublished/);
  assert.equal((await calls()).filter(name => name === 'create').length, 1);
  await page.locator('#to-canvas:enabled').click();
  await page.waitForURL(new URL('#canvas', target).href);
  await page.locator('#blocks select').nth(1).waitFor();
  assert.deepEqual(context.serviceWorkers(), []);
  assert.equal(errors, 0);
  assert.equal(blocked, 0);
  assert.equal((await context.cookies()).length, 0);
  assert.deepEqual(await page.evaluate(async () => [
    localStorage.length, sessionStorage.length, (await indexedDB.databases()).length,
  ]), [0, 0, 0]);
  console.log('PASS Live form, state and reset, validation, View, table, chart, tabs, review, confirmed draft, Canvas, mobile and offline.');
} finally {
  await browser.close();
}
