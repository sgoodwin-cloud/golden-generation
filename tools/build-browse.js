// Run with: npm run build:browse (World Cup) or npm run pl:browse (leagues)
// Builds one of the data browsers and its data as one page in dist/, to publish
// as an artifact.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (file) => readFileSync(`${root}${file}`, 'utf8');
const inline = (file) => read(file).replace(/^import .*$/gm, '').replace(/^export /gm, '');

const BROWSERS = {
  browse: {
    data: 'data/squads.json', global: 'SQUAD_DATA', scripts: ['js/squads.js', 'js/browse.js'],
    search: 'A browser for World Cup squads from 1954 to 2022 with player ratings from 50 to 99. Filter the top rated, open a squad or search for a player.',
  },
  pl: {
    data: 'data/pl.json', global: 'PL_DATA', scripts: ['js/pl-browse.js'],
    search: 'A browser for league club squads from 1992-93 to 2025-26 with player ratings from 50 to 99. Filter the top rated, open a club season or search for a player.',
  },
};
const name = process.argv[2] || 'browse';
const spec = BROWSERS[name];
const page = read(`${name}.html`);
const body = page.match(/<body>([\s\S]*)<script type="module"/)[1];
const head = [...page.matchAll(/<title>.*<\/title>|<meta name="claude:[^>]*>/g)].map((m) => m[0]).join('\n');
const data = JSON.stringify(JSON.parse(read(spec.data))).replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="en-GB">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head}
<meta name="claude:search" content="${spec.search}">
<style>${read('css/browse.css')}</style>
${body}
<script>globalThis.${spec.global} = ${data};</script>
<script type="module">${spec.scripts.map(inline).join('')}</script>
`;
mkdirSync(`${root}dist`, { recursive: true });
writeFileSync(`${root}dist/${name}.html`, html);
console.log(`dist/${name}.html ${(html.length / 1024).toFixed(0)} KB`);
