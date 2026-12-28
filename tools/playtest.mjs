// npm run playtest: full runs at iPhone size, then again with the network off.
// Screenshots go to dist/playtest/.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
const out = `${root}dist/playtest/`;
mkdirSync(out, { recursive: true });

const server = await serve(root);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 763 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const act = (name) => page.click(`[data-act="${name}"]:not([disabled])`);
const shot = async (name) => {
  await page.screenshot({ path: `${out}${name}.png` });
  const spill = await page.evaluate(() => ({
    page: document.documentElement.scrollHeight - innerHeight,
    wide: [...document.querySelectorAll('#app *:not(svg):not(svg *):not(table *):not(textarea)')]
      .filter((el) => el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.className).slice(0, 5),
    button: [...document.querySelectorAll('.actions .btn')].some((b) => b.getBoundingClientRect().bottom > innerHeight),
  }));
  assert.deepEqual(spill, { page: 0, wide: [], button: false }, `layout on ${name}`);
};

async function fullRun(label) {
  await act('start');
  for (let n = 0; n < 11; n++) {
    if (n === 0) await shot(`${label}-roll`);
    await page.locator('.scroll .row:not([disabled])').first().click();
    if (n === 6) await shot(`${label}-pick`);
    await act('add');
  }
  await shot(`${label}-ready`);
  await act('kickoff');
  await shot(`${label}-match`);
  await page.locator('[data-act="next"]').click();
  await act('skip').catch(() => {});
  await page.waitForSelector('.result-title');
  await shot(`${label}-result`);
}

async function careerRun(label) {
  await act('career');
  await shot(`${label}-career-slots`);
  await page.locator('[data-act="c-new"]').first().click();
  await page.fill('#club-name', 'Kemptown Wanderers');
  await shot(`${label}-career-setup`);
  await act('c-create');
  for (let n = 0; n < 11; n++) {
    await page.locator('[data-act="c-choose"]').first().click();
    if (n === 7) await shot(`${label}-career-draft`);
    await act('c-add');
  }
  await shot(`${label}-career-club`);
  await page.click('.actions [data-act="c-team"]');
  await page.locator('[data-act="c-formation"]:not([disabled])').first().click();
  await act('c-best');
  await shot(`${label}-career-team`);
  await page.click('.actions [data-act="c-club"]');
  let signedOne = false;
  for (let n = 0; n < 7; n++) {
    await act('c-play');
    if (n === 0) await shot(`${label}-career-match`);
    await act('c-on');
    if (await page.locator('[data-act="c-sign"]').count()) {
      await page.locator('[data-act="c-mark"]').first().click();
      if (!signedOne) await shot(`${label}-career-offer`);
      if (await page.locator('[data-act="c-sign"]:not([disabled])').count()) { await act('c-sign'); signedOne = true; }
      else await act('c-pass');
    }
  }
  await shot(`${label}-career-season-end`);
  await page.click('.actions [data-act="c-squad"]');
  await page.locator('[data-act="c-mark"]').first().click();
  await act('c-focus');
  await page.locator('[data-act="c-mark"]').first().click();
  await shot(`${label}-career-squad`);
  await page.click('.bar [data-act="c-club"]');
  await page.click('.actions [data-act="c-honours"]');
  await shot(`${label}-career-stats`);
  await page.locator('[data-tab="awards"]').click();
  await page.locator('[data-act="c-expand"]').first().click();
  await shot(`${label}-career-awards`);
  await page.click('.bar [data-act="c-club"]');
  await shot(`${label}-career-perks`);
  await page.locator('[data-act="c-perk"]').first().click();
  await page.locator('[data-act="c-perk"]', { hasText: 'Tap again' }).click();
  await page.locator('.upgrade').last().scrollIntoViewIfNeeded();
  await shot(`${label}-career-upgrades`);
  const buy = page.locator('[data-act="c-buy"]:not([disabled])').first();
  if (await buy.count()) { await buy.click(); await page.locator('[data-act="c-buy"]:not([disabled])', { hasText: 'Tap again' }).click(); }
  await act('c-season');
  await page.reload();
  await page.waitForSelector('[data-act="career"]');
  await act('career');
  await page.locator('[data-act="c-open"]').first().click();
  assert.match(await page.locator('.bar').innerText(), /Season 2/);
  await page.click('.bar [data-act="career"]');
  await act('c-delete');
  await act('c-delete');
  assert.equal(await page.locator('[data-act="c-open"]').count(), 0);
  await act('home');
}

await page.goto(server.url);
await page.waitForSelector('[data-act="start"]');
await shot('home');
await careerRun('first');
await act('rules');
await shot('rules');
await act('checkupdate');
await page.waitForSelector('text=You’re up to date');
await act('back');
await act('records');
await shot('records-empty');
await act('home');
await act('stats');
await shot('allstats-empty');
await act('home');
await act('awards');
await shot('awards-empty');
await act('home');
await fullRun('first');
await page.locator('[data-tab="stats"]').click();
await shot('stats');
await page.evaluate(() => { navigator.share = async (x) => { window.shared = x.text; }; });
await act('share');
assert.match(await page.evaluate(() => window.shared), /My XI/);

// Offline: the worker has everything, so a reload, a whole run and the records all work.
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await context.setOffline(true);
await page.reload();
await page.waitForSelector('[data-act="start"]');
assert.equal(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px Archivo'))), true);
await fullRun('offline');
await act('home');
await careerRun('offline');
await act('records');
const runRows = page.locator('[data-act="open"]').filter({ hasText: 'let in' });
assert.equal(await runRows.count(), 2);
assert.equal(await page.locator('text=Highest rated XI').count(), 1);
assert.equal(await page.locator('text=Lowest rated XI').count(), 1);
await shot('records');
for (const by of ['assists', 'runs']) {
  await page.locator(`[data-by="${by}"]`).click();
  assert.equal(await page.locator(`[data-by="${by}"][aria-pressed="true"]`).count(), 1);
  await shot(`records-${by}`);
}
await page.locator('[data-act="open"]').last().click();
await shot('past');
await page.locator('[data-tab="stats"]').click();
await shot('past-stats');
await act('records');

await act('home');
await act('stats');
assert.equal(await page.locator('.board .magnet').count(), 11);
await shot('allstats');
for (const by of ['style', 'both']) {
  await page.locator(`[data-act="compare"][data-by="${by}"]`).click();
  assert.equal(await page.locator(`[data-by="${by}"][aria-pressed="true"]`).count(), 1);
}
await shot('allstats-setups');

await act('home');
await act('awards');
assert.equal(await page.locator('.award').count(), 4 + 7 + 5 + 3);
await shot('awards');
for (const id of ['tactician', 'globetrotter', 'traveller', 'giantkiller']) {
  await page.locator(`[data-act="expand"][data-id="${id}"]`).click();
  assert.equal(await page.locator(`[data-id="${id}"][aria-expanded="true"]`).count(), 1);
  await page.locator(`[data-id="${id}"]`).scrollIntoViewIfNeeded();
  await shot(`awards-${id}`);
  await page.locator(`[data-act="expand"][data-id="${id}"]`).click();
}

// A cache cleared by another app on the same address is filled again.
await context.setOffline(false);
await page.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); });
await page.reload();
const cache = (await (await fetch(`${server.url}sw.js`)).text()).match(/golden-generation-v\d+(?=')/)[0];
await page.waitForFunction(async (name) => (await (await caches.open(name)).keys()).length >= 20, cache);

assert.deepEqual(errors, []);
console.log('Play-through passed. Screenshots in dist/playtest/.');
await browser.close();
server.close();
