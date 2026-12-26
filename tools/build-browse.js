// Run with: npm run build:browse
// Builds dist/browse.html: the squad browser and its data as one page, to
// publish as an artifact.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (file) => readFileSync(`${root}${file}`, 'utf8');
const inline = (file) => read(file).replace(/^import .*$/gm, '').replace(/^export /gm, '');

const page = read('index.html');
const body = page.match(/<body>([\s\S]*)<script type="module"/)[1];
const head = [...page.matchAll(/<title>.*<\/title>|<meta name="claude:[^>]*>/g)].map((m) => m[0]).join('\n');
const data = JSON.stringify(JSON.parse(read('data/squads.json'))).replace(/</g, '\\u003c');

const html = `${head}
<style>${read('css/browse.css')}</style>
${body}
<script>globalThis.SQUAD_DATA = ${data};</script>
<script type="module">${inline('js/squads.js')}${inline('js/browse.js')}</script>
`;
mkdirSync(`${root}dist`, { recursive: true });
writeFileSync(`${root}dist/browse.html`, html);
console.log(`dist/browse.html ${(html.length / 1024).toFixed(0)} KB`);
