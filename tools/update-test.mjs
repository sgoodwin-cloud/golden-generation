// npm run update-test: install this version, release a copy one version higher
// while the server still hands out an old file for a moment, and check the
// phone gets the banner, updates and keeps its records.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
let released = false;
let stale = 1; // how many times the new js/app.js is still the old one
let now = 1;

const server = await serve(root, async (path, read) => {
  const body = await read(path);
  if (!released) return body;
  if (path === '/sw.js') return String(body).replace(`golden-generation-v${now}'`, `golden-generation-v${now + 1}'`);
  if (path === '/js/app.js') {
    if (stale-- > 0) return body;
    return String(body).replace(`APP_VERSION = '${now}'`, `APP_VERSION = '${now + 1}'`);
  }
  return body;
});
now = Number((await (await fetch(`${server.url}sw.js`)).text()).match(/golden-generation-v(\d+)'/)[1]);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 763 } });
await page.goto(server.url);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForTimeout(500);
assert.equal(await page.locator('#update').isHidden(), true, 'no banner on a first install');
await page.evaluate(() => {
  const key = 'golden-generation';
  localStorage.setItem(key, JSON.stringify({ v: 2, setup: { formation: '3-4-3', style: 'attacking', mode: 'memory' }, run: null, history: [] }));
});
await page.reload();
released = true;
await page.click('[data-act="rules"]');
await page.click('[data-act="checkupdate"]');
await page.waitForSelector('#update:not([hidden])', { timeout: 30000 });
await page.click('#update');
await page.waitForSelector(`text=Version ${now + 1}`, { timeout: 15000 });
const keys = await page.evaluate(() => caches.keys());
assert.deepEqual(keys, [`golden-generation-v${now + 1}`]);
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('golden-generation')).setup.formation), '3-4-3');
console.log(`Update test passed: version ${now} to ${now + 1}.`);
await browser.close();
server.close();
