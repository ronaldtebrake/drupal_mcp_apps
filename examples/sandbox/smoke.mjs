import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const target = new URL(process.argv[2]);
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  page.setDefaultTimeout(30000);
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 400));
  });
  page.context().on('request', request => {
    if (request.url().startsWith('http')) requests.push(request.url());
  });
  await page.goto(target.href);
  const frame = page.frameLocator('#preview');
  const cards = frame.locator('.umami-card.node--type-recipe');
  const hearts = frame.locator('button.umami-shortlist');
  const loaded = async title => {
    await cards.first().filter({ hasText: title }).waitFor();
    await hearts.nth(1).waitFor();
    await page.locator('#picker[aria-busy=false]').waitFor();
    assert.match(await cards.nth(1).innerText(), /watercress soup/i);
    assert.equal(await cards.count(), 2);
    await cards.evaluateAll(nodes => Promise.all(nodes.flatMap(node =>
      Array.from(node.querySelectorAll('img'), img => img.decode()))));
  };
  await page.locator('#actions:visible, #error:visible').first().waitFor({ timeout: 90000 });
  assert.equal(await page.locator('#error').isVisible(), false, errors.join('\n'));
  await loaded(/pasta bake/i);
  const [mainHeight, soupHeight] = await cards.evaluateAll(nodes => nodes.map(n => n.offsetHeight));
  assert.equal(mainHeight, soupHeight);
  assert(requests.every(url => url.startsWith(target.href)), 'Only the sandbox should receive requests.');
  const downloaded = requests.length;
  const soup = await hearts.nth(1).elementHandle();
  await hearts.first().click();
  await page.locator('#toggle').click();
  const lists = frame.locator('.field--name-field-ingredients');
  await lists.nth(1).waitFor();
  const original = await lists.first().innerText();
  assert.ok(original.length > 10);
  for (const main of [/quiche/i, /pizza/i, /green curry/i, /pasta bake/i]) {
    await page.locator('#next').click();
    await loaded(main);
    assert(await soup.evaluate(node => node.isConnected), 'The soup heart should stay mounted.');
    assert.equal((await lists.first().innerText()) === original, main.source === 'pasta bake');
    assert.equal(await hearts.first().getAttribute('aria-pressed'), String(main.source === 'pasta bake'));
  }
  await page.locator('#toggle').click();
  await lists.first().waitFor({ state: 'detached' });
  await cards.first().locator('.umami-card__read-more').click();
  await page.locator('dialog[open] ol li').first().waitFor();
  assert.match(await page.locator('#name').innerText(), /pasta bake/i);
  await page.keyboard.press('Escape');
  await page.locator('#inspector summary').click();
  assert.match(await page.locator('#program').textContent(), /@Set\(\$index,/);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator('#next').click();
  await loaded(/quiche/i);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(requests.length, downloaded, 'Interactions should run entirely inside the browser.');
  assert.deepEqual(errors, []);
  console.log('PASS Drupal in the browser: four mains, stable soup, ingredients, hearts, recipe details, @Set and mobile layout.');
}
finally {
  await browser.close();
}
