import { readFileSync } from 'node:fs';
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
  const fixture = path => JSON.parse(readFileSync(new URL(
    '../../../drupal_openui/tests/fixtures/' + path + '.json', import.meta.url), 'utf8'));
  const programs = ['layout', 'forms', 'charts', 'cards'].flatMap(group => fixture('standard/' + group));
  const names = Object.keys(fixture('standard-signatures')).sort();
  const select = page.locator('#standard-choice');
  const frame = page.frameLocator('#element-frame');
  const status = page.locator('#element-status');
  const ready = async name => {
    await page.locator('#run-elements:enabled').waitFor();
    assert.equal(await status.textContent(), name + ' · Rendered by Drupal');
  };
  target.hash = 'compatibility';
  target.searchParams.set('component', 'LineChart');
  await page.goto(target.href);
  await ready('LineChart');
  assert.equal(await select.inputValue(), 'LineChart');
  assert.equal(names.length, 82);
  assert.deepEqual(await select.locator('option').allTextContents(), names);
  await context.setOffline(true);
  offline = true;
  const seen = new Set();
  for (const name of names) {
    await select.selectOption(name);
    await ready(name);
    const example = programs.find(program => program.calls.includes(name));
    seen.add(example);
    assert.equal(await page.locator('#element-source').inputValue(), example.source);
    const ids = await frame.locator('[data-component-id]').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('data-component-id')));
    for (const id of example.expected) {
      const index = ids.indexOf('openui_elements:' + id);
      assert.notEqual(index, -1, name + ' missing ' + id + ' in ' + ids.join(', '));
      ids.splice(index, 1);
    }
    if (name === 'ImageGallery') {
      const photos = frame.locator('img');
      assert.equal(await photos.count(), 3);
      await photos.evaluateAll(images => Promise.all(images.map(image => image.decode())));
      assert.deepEqual(await photos.evaluateAll(images => images.map(image => image.alt)),
        ['Watercress soup', 'Mediterranean quiche', 'Victoria sponge cake']);
    }
    if (name === 'Form') {
      await frame.locator('input').fill('Soup');
      await frame.getByRole('button', { name: 'Plan' }).click();
      await page.locator('#element-reply').getByText(/handled the action/).waitFor();
    }
    if (name === 'EditableTable') {
      const count = frame.locator('input[type=number]').first();
      await count.fill('4');
      await frame.getByRole('button', { name: 'Save Changes' }).click();
      await page.locator('#element-reply').getByText(/handled the action/).waitFor();
      assert.equal(await count.inputValue(), '4');
      await page.locator('#run-elements').click();
      await ready(name);
      assert.equal(await count.inputValue(), '2');
    }
    if (name === 'Table') {
      await frame.getByRole('button', { name: 'Toast first' }).click();
      await frame.getByText('First course: Toast').waitFor();
    }
    if (name === 'Modal') {
      const dialog = frame.getByRole('dialog');
      await dialog.getByRole('button', { name: 'Close dialog' }).click();
      await dialog.waitFor({ state: 'hidden' });
      await frame.getByRole('button', { name: 'Show menu' }).click();
      await dialog.waitFor();
    }
    if (name === 'Tabs') {
      await frame.getByText('OpenUI', { exact: true }).click();
      await frame.locator('pre code').waitFor();
    }
  }
  assert.equal(seen.size, programs.length);
  await page.setViewportSize({ width: 375, height: 812 });
  assert(await page.locator('#coverage').evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.equal(blocked, 0);
  assert.equal(errors, 0);
  assert.deepEqual(await context.cookies(), []);
  assert.deepEqual(await page.evaluate(async () => [
    localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, (await caches.keys()).length,
  ]), [0, 0, 0, 0]);
  console.log('Offline Drupal rendered all ' + names.length + ' calls in ' + seen.size + ' examples.');
}
finally {
  await browser.close();
}
