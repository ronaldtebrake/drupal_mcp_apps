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
  // Compare the actual requests the sandbox sends to its Drupal worker.
  await page.addInitScript(() => {
    window.previews = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message.call?.method === 'preview') {
        window.previews.push({ at: performance.now(), tree: message.call.composition });
      }
      return post.call(this, message, ...args);
    };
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
  const readExample = async file => (await readFile(new URL('../../docs/buildathon/evidence/' + file, import.meta.url), 'utf8')).trim();
  const first = await readExample('first.openui');
  const edit = await readExample('edit.openui');
  const { turns, operations } = JSON.parse(await readExample('recording.json'));
  const expected = operations.filter(op => op.operation === 'preview').map(op => op.composition);
  const compositions = () => page.evaluate(() => window.previews.map(entry => entry.tree));
  const checkTurn = async index => {
    assert.equal(await page.locator('#question').textContent(), turns[index].input);
    assert.equal(await page.locator('#answer').textContent(), turns[index].output.split('\n')[0]);
    assert.equal(await page.locator('#change').isVisible(), index === 1);
    assert.equal(await page.locator('#program').textContent(), index ? first.replace(/^main = .+$/m, edit) : first);
  };
  const ask = page.locator('#ask');
  const next = page.locator('#next');
  const toggle = page.locator('#toggle');
  const pause = page.locator('#pause');
  const lists = frame.locator('.field--name-field-ingredients');

  // Stop immediately on a visible failure instead of timing out on a card.
  const alert = page.locator('#error:visible');
  const waitForStage = async (control, timeout = 30000) => {
    await control.filter({ visible: true }).or(alert).first().waitFor({ timeout });
    assert.equal(await alert.isVisible(), false, errors.join('\n') || 'Drupal could not render the requested selection.');
  };

  // Queue a pause during bootstrap. No one has to race the short stream.
  await pause.click();
  await waitForStage(page.locator('#line').filter({ hasText: /^soup = / }), 90000);
  assert.equal(await page.locator('#examples').count(), 0);
  assert.equal(await pause.textContent(), 'Resume stream');
  assert.equal(await ask.isVisible(), false);
  assert.equal(await next.isVisible(), false);
  const downloaded = requests.length;
  const partial = await page.locator('#program').textContent();
  assert(first.startsWith(partial) && first.length > partial.length);
  await cards.first().filter({ hasText: /pasta bake/i }).waitFor();
  assert.equal(await cards.count(), 1);
  const pasta = await cards.first().elementHandle();
  await hearts.first().click();
  await page.locator('#inspector summary').click();
  await cards.first().locator('.umami-card__read-more').click();
  await page.locator('dialog[open] ol li').first().waitFor();
  assert.match(await page.locator('#name').innerText(), /pasta bake/i);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#program').textContent(), partial);
  assert.deepEqual(await compositions(), expected.slice(0, 2));
  await pause.click();
  await loaded(/pasta bake/i);
  await checkTurn(0);
  assert(await pasta.evaluate(node => node.isConnected));
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#incoming').isVisible(), false);
  assert.equal(await ask.locator('span').textContent(), turns[1].input);
  assert.deepEqual(await compositions(), expected.slice(0, 3));
  const [mainHeight, soupHeight] = await cards.evaluateAll(nodes => nodes.map(n => n.offsetHeight));
  assert.equal(mainHeight, soupHeight);
  const soup = await hearts.nth(1).elementHandle();
  await hearts.nth(1).click();

  // Two rapid clicks must still consume only one recorded turn.
  await ask.evaluate(button => { button.click(); button.click(); });
  await waitForStage(next);
  await loaded(/garlic mushrooms/i);
  await checkTurn(1);
  assert.equal(await ask.isVisible(), false);
  assert.equal(await page.locator('#edit').textContent(), edit);
  assert.equal(await pasta.evaluate(node => node.isConnected), false);
  assert(await soup.evaluate(node => node.isConnected && node.getAttribute('aria-pressed') === 'true'));
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'false');
  const previews = await compositions();
  assert.equal(previews.length, 5);
  assert.deepEqual(previews.slice(0, 4), expected);
  // The sandbox adds a collapsed ingredients region below the edited pair.
  assert.deepEqual(previews[4][0], previews[3][0]);
  assert.deepEqual(previews[4][1].slots, {});
  assert.match(await page.locator('#picker-program').textContent(), /@Set\(\$index,/);
  await cards.first().locator('.umami-card__read-more').click();
  await page.locator('dialog[open] ol li').first().waitFor();
  assert.match(await page.locator('#name').innerText(), /garlic mushrooms/i);
  assert.match(await page.locator('#steps ul').innerText(), /mushrooms/i);
  await page.keyboard.press('Escape');

  await toggle.click();
  await lists.nth(1).waitFor();
  const original = await lists.first().innerText();
  assert.match(original, /mushrooms/i);
  for (const main of [/pasta bake/i, /quiche/i, /pizza/i, /green curry/i, /garlic mushrooms/i]) {
    await next.click();
    await loaded(main);
    assert.match(await page.locator('#answer').textContent(), main);
    assert.equal(await page.locator('#reply-label').textContent(), 'Selected main');
    assert(await soup.evaluate(node => node.isConnected && node.getAttribute('aria-pressed') === 'true'));
    assert.equal((await lists.first().innerText()) === original, main.source === 'garlic mushrooms');
    assert.equal(await hearts.first().getAttribute('aria-pressed'), String(main.source === 'pasta bake'));
    assert.equal(await ask.isVisible(), false);
  }
  await toggle.click();
  await lists.first().waitFor({ state: 'detached' });

  // One uninterrupted replay on a phone, including a fresh one-shot action.
  await page.setViewportSize({ width: 375, height: 800 });
  // The cards stack before the iframe posts its new height. Replay sits
  // below the iframe and can move between pointerdown and pointerup.
  const preview = await (await page.locator('#preview').elementHandle()).contentFrame();
  await preview.waitForFunction(() => {
    const [main, soup] = document.querySelectorAll('.umami-card.node--type-recipe');
    return soup.getBoundingClientRect().top >= main.getBoundingClientRect().bottom
      && innerHeight === Math.ceil(document.querySelector('main').getBoundingClientRect().height);
  });
  const offset = (await compositions()).length;
  await page.locator('#replay').click();
  assert.equal(await next.isVisible(), false, 'Replay should leave browsing immediately.');
  await waitForStage(ask);
  assert(await ask.evaluate(button => {
    const rect = button.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  }), 'The replay should keep the next action in view.');
  await loaded(/pasta bake/i);
  await checkTurn(0);
  assert.deepEqual((await compositions()).slice(offset), expected.slice(0, 3));
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'true');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ask.press('Enter');
  await waitForStage(next);
  await loaded(/garlic mushrooms/i);
  await checkTurn(1);
  await next.click();
  await loaded(/pasta bake/i);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(requests.length, downloaded, 'All interactions should run entirely inside the browser.');
  assert(requests.every(url => url.startsWith(target.href)), 'Only the sandbox should receive requests.');
  assert.deepEqual(errors, []);
  const gap = await page.evaluate(() => window.previews.at(-4).at - window.previews.at(-5).at);
  console.log('PASS One continuous Drupal stream, pause, @ToAssistant, incremental edit, @Set, matching ingredients, hearts, mobile and replay. Card request gap on replay:', Math.round(gap), 'ms.');
}
catch (error) {
  // Surface the failing assertion on the public workflow summary, too.
  if (process.env.GITHUB_ACTIONS) {
    const message = (error.stack || String(error)).slice(0, 2000)
      .replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error('::error title=Dinner picker browser check::' + message);
  }
  throw error;
}
finally {
  await browser.close();
}
