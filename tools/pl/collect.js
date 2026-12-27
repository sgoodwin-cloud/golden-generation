// Run with: npm run pl:collect
// Reads every Premier League club season and writes data/pl-stats.json: who was
// in each squad with their league appearances and goals, and where each figure
// came from. Downloads are kept in raw/, so it can be stopped and run again.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { clubSeasons } from './clubs.js';
import { AGENT, cache, get, root, slug, sleep, wikiUrl } from './common.js';
import { seasonPage } from './fetch.js';
import { broad, careerSeason, infobox, spellSeason } from './player.js';
import { readSeason } from './season.js';

/** Infoboxes for many players at once, following redirects. */
function players(titles) {
  const file = `${cache}/players.json`;
  const known = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const todo = titles.filter((t) => !(t in known));
  for (let i = 0; i < todo.length; i += 40) {
    const batch = todo.slice(i, i + 40);
    const moved = new Map();
    const pages = new Map();
    let more = {};
    do {
      const d = api({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: 1, format: 'json', formatversion: 2, titles: batch.join('|'), ...more });
      for (const r of [...(d.query.normalized || []), ...(d.query.redirects || [])]) moved.set(r.from, r.to);
      for (const p of d.query.pages) if (p.revisions) pages.set(p.title, p.revisions[0].slots.main.content);
      more = d.continue || null;
    } while (more);
    for (const t of batch) {
      let to = t;
      for (let hop = 0; hop < 3 && moved.has(to); hop++) to = moved.get(to);
      const wikitext = pages.get(to);
      known[t] = wikitext && /infobox (football|soccer)/i.test(wikitext) ? { title: to, ...infobox(wikitext) } : null;
    }
    writeFileSync(file, JSON.stringify(known));
    if (i % 400 === 0) console.log('players', i, '/', todo.length);
  }
  return known;
}

function api(params) {
  const body = new URLSearchParams(params).toString();
  for (let attempt = 1; attempt <= 8; attempt++) {
    const out = execFileSync('curl', ['-sS', '--max-time', '90', '-A', AGENT, '--data-binary', '@-', '-w', '\n%{http_code}', 'https://en.wikipedia.org/w/api.php'], { input: body, encoding: 'utf8', maxBuffer: 5e7 });
    const cut = out.lastIndexOf('\n');
    if (out.slice(cut + 1) === '200') { sleep(500); return JSON.parse(out.slice(0, cut)); }
    sleep(Math.min(60, 5 * attempt) * 1000);
  }
  throw new Error('Wikipedia API kept refusing');
}

const seasons = clubSeasons().map((cs) => {
  const page = seasonPage(cs);
  return { ...cs, page: page?.title || null, ...(page ? readSeason(page.html, cs) : { squad: new Map(), stats: null, goals: null }) };
});
console.log('season pages read', seasons.length);
const boxes = players([...new Set(seasons.flatMap((s) => [...s.squad.keys()]))].sort());

let looked = 0;
const career = (box, cs) => {
  const html = get(wikiUrl(box.title), `player-${slug(box.title)}.html`);
  if (++looked % 1000 === 0) console.log('player pages', looked);
  return html && careerSeason(html, cs.club, cs.year);
};

/**
 * Spell averages can add up to more games than a club plays. Scale the
 * estimates down so the squad fits one season; figures from tables stay.
 */
function shareOut(rows, s) {
  for (const [col, limit] of [[3, s.games * 11], [5, s.scored]]) {
    const known = rows.filter((r) => r[6] !== 'e').reduce((n, r) => n + r[col], 0);
    const guessed = rows.filter((r) => r[6] === 'e').reduce((n, r) => n + r[col], 0);
    const factor = Math.max(0, limit - known) / guessed;
    if (factor >= 1 || !guessed) continue;
    for (const r of rows) if (r[6] === 'e') r[col] = col === 3 ? Math.max(1, Math.round(r[col] * factor)) : Math.round(r[col] * factor);
  }
}

const out = seasons.map((s) => {
  const rows = new Map();
  for (const [link, p] of s.squad) {
    const box = boxes[link];
    if (!box || rows.has(box.title)) continue;
    // Someone born too late or too early is a namesake or a coach.
    if (box.born && (s.year - box.born < 14 || s.year - box.born > 45)) continue;
    let stat = s.stats?.get(link);
    let from = 't';
    if (!s.stats) {
      stat = career(box, s);
      from = 'c';
      if (!stat) { stat = spellSeason(box, s.club, s.year); from = 'e'; }
    } else if (stat) {
      // The player's own page is a second source. A season table that has
      // fallen behind shows far fewer games than the career table does.
      const own = career(box, s);
      if (own && own.starts + own.subs >= stat.starts + stat.subs + 6 && own.starts + own.subs <= s.games) {
        stat = own;
        from = 'c';
      } else if (s.goals === null) {
        const other = own || spellSeason(box, s.club, s.year);
        stat = { ...stat, goals: other?.goals || 0 };
      }
    }
    if (!stat || stat.starts + stat.subs < 1) continue;
    const pos = broad(box.position || '') || p.pos;
    if (!pos) continue;
    const name = box.title.replace(/ \(.*\)$/, '');
    rows.set(box.title, [box.title, name, p.pos || pos, stat.starts, stat.subs, stat.goals, from]);
  }
  if (!s.stats) shareOut([...rows.values()], s);
  return {
    year: s.year, club: s.club, finish: s.position, games: s.games, scored: s.scored, conceded: s.conceded, page: s.page,
    source: s.stats ? 'table' : 'players', goalsChecked: s.goals !== null,
    players: [...rows.values()],
  };
});

writeFileSync(`${root}data/pl-stats.json`, `{"seasons": [\n${out.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`);
console.log('club seasons', out.length, 'rows', out.reduce((n, s) => n + s.players.length, 0),
  'from tables', out.filter((s) => s.source === 'table').length);
