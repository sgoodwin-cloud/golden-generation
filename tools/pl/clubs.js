// Which clubs played in each Premier League season, with their league record.
// 1992-93 to 2023-24 from the Fjelstul English Football Database (CC BY-SA 4.0);
// later seasons from each season's Wikipedia league table.

import { get, label, wikiUrl, FIRST, LAST } from './common.js';
import { tables } from './html.js';

const CSV = 'https://raw.githubusercontent.com/jfjelstul/englishfootball/master/data-csv/standings.csv';

export function clubSeasons() {
  const rows = get(CSV, 'standings.csv').trim().split('\n').map((l) => l.trim().split(','));
  const head = rows.shift();
  const out = rows
    .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])))
    .filter((r) => Number(r.tier) === 1 && Number(r.season) >= FIRST)
    .map((r) => ({
      year: Number(r.season), club: r.team_name, position: Number(r.position), games: Number(r.played),
      scored: Number(r.goals_for), conceded: Number(r.goals_against),
    }));
  const have = new Set(out.map((c) => c.year));
  for (let year = FIRST; year <= LAST; year++) {
    if (!have.has(year)) out.push(...fromWikipedia(year));
  }
  return out.sort((a, b) => a.year - b.year || a.position - b.position);
}

function fromWikipedia(year) {
  const title = `${label(year)} Premier League`;
  const html = get(wikiUrl(title), `league-${year}.html`);
  for (const { grid } of tables(html)) {
    const head = grid[0].map((c) => c.text);
    const col = (re) => head.findIndex((h) => re.test(h));
    const [pos, team, pld, gf, ga] = [/^Pos/, /^Team/, /^Pld/, /^GF/, /^GA/].map(col);
    if (Math.min(pos, team, pld, gf, ga) < 0 || grid.length !== 21) continue;
    return grid.slice(1).map((r) => ({
      year,
      club: r[team].text.replace(/\s*\([A-Z, ]+\)$/, '').trim(),
      position: Number(r[pos].text), games: Number(r[pld].text),
      scored: Number(r[gf].text), conceded: Number(r[ga].text),
    }));
  }
  throw new Error(`No league table in ${title}`);
}
