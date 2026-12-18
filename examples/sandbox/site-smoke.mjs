import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

// Only for a throwaway local --studio site. Creates unpublished examples.
const { base_url, username, password } = JSON.parse(await readFile(resolve(process.argv[2], 'private/demo-credentials.json'), 'utf8'));
assert.match(base_url, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(20000);
try {
  await page.goto(base_url + '/user/login');
  await page.locator('input[name=name]').fill(username);
  await page.locator('input[name=pass]').fill(password);
  await page.locator('form.user-login-form input[type=submit]').click();
  await page.waitForURL(url => !url.pathname.endsWith('/login'));
  await page.goto(base_url + '/recipes');
  await page.locator('a.oui-draft:visible').click();
  await page.locator('input[name=title]').fill('Dinner for friends');
  await page.getByRole('button', { name: 'Review collection' }).click();
  await page.locator('input[name=confirm]').check();
  await page.getByRole('button', { name: 'Create unpublished draft' }).click();
  await page.locator('a.openui-canvas-create').click();
  await page.getByRole('button', { name: 'Create draft and open Canvas' }).click();
  await page.getByText('Unpublished', { exact: true }).first().waitFor();
  console.log('PASS Umami answer, native review form, collection, Canvas editor.');
} finally {
  await browser.close();
}
