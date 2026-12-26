import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (file) => readFileSync(`${root}${file}`, 'utf8');
const sw = read('sw.js');
const core = [...sw.matchAll(/^ {2}'\.\/([^']*)',$/gm)].map((m) => m[1]).filter(Boolean);

test('every file the game needs is in the offline list', () => {
  const needed = new Set(['index.html', 'manifest.json', 'data/squads.json']);
  const walk = (file) => {
    if (needed.has(file)) return;
    needed.add(file);
    for (const m of read(file).matchAll(/from '(\.[^']+)'/g)) walk(new URL(m[1], `file:///${file}`).pathname.slice(1));
  };
  for (const m of read('index.html').matchAll(/(?:href|src)="([^":]+)"/g)) {
    if (m[1].endsWith('.js')) walk(m[1]);
    else needed.add(m[1]);
  }
  for (const dir of ['fonts', 'icons']) {
    for (const f of readdirSync(`${root}${dir}`)) if (/\.(woff2|png)$/.test(f)) needed.add(`${dir}/${f}`);
  }
  for (const file of needed) assert.ok(core.includes(file), `${file} is missing from CORE in sw.js`);
  for (const file of core) assert.ok(existsSync(`${root}${file}`), `${file} is in CORE but not there`);
});

test('the two version numbers match', () => {
  const app = read('js/app.js').match(/APP_VERSION = '(\d+)'/)[1];
  assert.equal(sw.match(/VERSION = 'golden-generation-v(\d+)'/)[1], app);
});
