// Run with: node tools/pl/fetch.js
// Downloads every club season page into raw/wiki. Safe to stop and run again.

import { clubSeasons } from './clubs.js';
import { get, label, slug, wikiUrl } from './common.js';

export function titlesFor({ year, club }) {
  const s = label(year);
  if (/Bournemouth/.test(club)) return [`${s} AFC Bournemouth season`];
  const name = club.replace(/ (A\.?F\.?C\.?|F\.C\.)$/, '');
  return [`${s} ${name} F.C. season`, `${s} ${name} A.F.C. season`];
}

export function seasonPage(cs) {
  for (const title of titlesFor(cs)) {
    const html = get(wikiUrl(title), `season-${slug(title)}.html`);
    if (html) return { title, html };
  }
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = clubSeasons();
  let missing = 0;
  for (const [i, cs] of all.entries()) {
    if (!seasonPage(cs)) { missing++; console.log('missing', cs.year, cs.club); }
    if (i % 50 === 0) console.log(i, '/', all.length);
  }
  console.log('done', all.length, 'missing', missing);
}
