import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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
    // On a phone the second Drupal image can be below the lazy-load area.
    for (const index of [0, 1]) {
      const photo = cards.nth(index).locator('img');
      await photo.scrollIntoViewIfNeeded();
      await photo.evaluate(img => Promise.race([
        img.decode(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Recipe image did not load.')), 10000)),
      ]));
    }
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

  const followUp = page.locator('#ask');
  const restart = page.locator('#restart');
  const readExample = async file => (await readFile(new URL('../../docs/buildathon/evidence/' + file, import.meta.url), 'utf8')).trim();
  const first = await readExample('first.openui');
  const edit = await readExample('edit.openui');
  const { turns, operations } = JSON.parse(await readExample('recording.json'));
  const checkTurn = async index => {
    assert.equal(await page.locator('#question').textContent(), turns[index].input);
    assert.equal(await page.locator('#answer').textContent(), turns[index].output.split('\n')[0]);
    assert.equal(await page.locator('#change').isVisible(), index === 1);
    assert.equal(await page.locator('#program').textContent(), index ? first.replace(/^main = .+$/m, edit) : first);
  };
  await page.locator('a[href="#follow-up"]').click();
  await followUp.waitFor();
  await loaded(/pasta bake/i);
  await checkTurn(0);
  assert.equal(await followUp.locator('span').textContent(), turns[1].input);
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'true');
  await hearts.nth(1).click();
  const originalMain = await cards.first().elementHandle();
  const originalSoup = await cards.nth(1).elementHandle();
  // Dispatch both clicks before the Drupal worker can respond.
  await followUp.evaluate(button => { button.click(); button.click(); });
  await loaded(/garlic mushrooms/i);
  await checkTurn(1);
  assert.equal(await followUp.isVisible(), false);
  assert.equal(await page.locator('#edit').textContent(), edit);
  assert.equal(await originalMain.evaluate(node => node.isConnected), false);
  assert(await originalSoup.evaluate(node => node.isConnected));
  assert(await soup.evaluate(node => node.isConnected && node.getAttribute('aria-pressed') === 'true'));
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'false');
  await cards.first().locator('.umami-card__read-more').click();
  await page.locator('dialog[open] ol li').first().waitFor();
  assert.match(await page.locator('#name').innerText(), /garlic mushrooms/i);
  assert.match(await page.locator('#steps ul').innerText(), /mushrooms/i);
  await page.keyboard.press('Escape');
  await restart.click();
  await loaded(/pasta bake/i);
  await checkTurn(0);
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'true');
  assert(await soup.evaluate(node => node.isConnected && node.getAttribute('aria-pressed') === 'true'));

  await page.setViewportSize({ width: 375, height: 800 });
  await followUp.press('Enter');
  await loaded(/garlic mushrooms/i);
  await checkTurn(1);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('a[href="#browse"]').click();
  await page.locator('#next').waitFor();
  await loaded(/pasta bake/i);
  await page.locator('#next').click();
  await loaded(/quiche/i);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(requests.length, downloaded, 'Interactions should run entirely inside the browser.');
  // Start with a new document so this tests a cold entry via the judge link.
  await page.goto('about:blank');
  await page.goto(new URL('#follow-up', target).href);
  await page.locator('#actions:visible, #error:visible').first().waitFor({ timeout: 90000 });
  assert.equal(await page.locator('#error').isVisible(), false, errors.join('\n'));
  assert.equal(await followUp.isVisible(), true);
  await loaded(/pasta bake/i);
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'false');
  await followUp.click();
  await loaded(/garlic mushrooms/i);
  assert.equal(await page.locator('#error').isVisible(), false);
  // Load the judge link with a fresh iframe and capture the actual preview
  // compositions sent to the Drupal worker before the app code runs.
  await page.addInitScript(() => {
    window.previews = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message.call?.method === 'preview') window.previews.push(message.call.composition);
      return post.call(this, message, ...args);
    };
  });
  await page.goto('about:blank');
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.goto(new URL('#stream', target).href);
  const pause = page.locator('#pause');
  await page.locator('#pause:visible, #error:visible').first().waitFor({ timeout: 90000 });
  assert.equal(await page.locator('#error').isVisible(), false, errors.join('\n'));
  await page.locator('#line').filter({ hasText: /^soup = / }).waitFor();
  await pause.click();
  const streamRequests = requests.length;
  const partial = await page.locator('#program').textContent();
  assert(first.startsWith(partial) && first.length > partial.length);
  assert.equal(await pause.textContent(), 'Resume stream');
  assert.equal(await followUp.isVisible(), false);
  assert.equal(await cards.count(), 1);
  assert.match(await cards.first().innerText(), /pasta bake/i);
  assert(await cards.first().isVisible());
  assert(await page.locator('#incoming').isVisible());
  const pasta = await cards.first().elementHandle();
  await hearts.first().click();
  await page.locator('#inspector summary').click();
  await cards.first().locator('.umami-card__read-more').click();
  await page.locator('dialog[open] ol li').first().waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#program').textContent(), partial);
  const expected = operations.filter(op => op.operation === 'preview').map(op => op.composition);
  assert.deepEqual(await page.evaluate(() => window.previews), expected.slice(0, 2));
  await pause.click();
  await followUp.waitFor();
  await loaded(/pasta bake/i);
  await checkTurn(0);
  assert(await pasta.evaluate(node => node.isConnected), 'The first card stayed mounted through streaming.');
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#incoming').isVisible(), false);
  await followUp.click();
  await loaded(/garlic mushrooms/i);
  await checkTurn(1);
  assert.deepEqual(await page.evaluate(() => window.previews), expected);

  // The replay also works on a phone. Leaving it cancels future chunks.
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator('#replay').click();
  await pause.waitFor();
  await page.locator('#line').filter({ hasText: /^soup = / }).waitFor();
  assert.equal(await cards.count(), 1);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('a[href="#browse"]').click();
  await page.locator('#next').waitFor();
  await loaded(/pasta bake/i);
  await page.locator('#next').click();
  await loaded(/quiche/i);
  assert.match(await page.locator('#program').textContent(), /@Set\(\$index,/);
  assert.equal(await page.locator('#incoming').isVisible(), false);
  assert.equal(requests.length, streamRequests, 'Streaming should run entirely inside the browser.');
  assert(requests.every(url => url.startsWith(target.href)), 'The replay should only load sandbox assets.');
  assert.deepEqual(errors, []);
  console.log('PASS Drupal in the browser: four mains, stable soup, ingredients, hearts, recipe details, @Set, @ToAssistant, incremental edit, streamed cards, pause, replay, mobile and direct links.');
}
finally {
  await browser.close();
}
