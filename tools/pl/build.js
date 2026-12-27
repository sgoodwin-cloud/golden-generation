// Run with: npm run pl:data
// Turns data/pl-stats.json into data/pl.json by adding a rating to every player.

import { readFileSync, writeFileSync } from 'node:fs';
import { hashSeed } from '../../js/rng.js';
import { ratePL } from '../../js/pl-ratings.js';
import { root } from './common.js';

const stats = JSON.parse(readFileSync(`${root}data/pl-stats.json`, 'utf8')).seasons;
const hand = JSON.parse(readFileSync(`${root}data/pl-overrides.json`, 'utf8'));

const lines = [];
for (const s of stats) {
  for (const [title, name, pos, starts, subs, goals, from] of s.players) {
    lines.push({ title, name, pos, starts, subs, goals, from, year: s.year, club: s.club, games: s.games, finish: s.finish, conceded: s.conceded / s.games, awards: [] });
  }
}

const find = (year, name) => {
  const found = lines.filter((l) => l.year === year && l.name === name);
  if (found.length > 1) {
    // Two clubs in one season: the one they played most for.
    found.sort((a, b) => b.starts - a.starts);
  }
  return found[0];
};
const missed = [];
for (const [year, name] of hand.playerOfTheYear) {
  const line = find(year, name);
  if (line) line.awards.push('Player of the Year');
  else missed.push(`${year} ${name}`);
}
for (const year of new Set(lines.map((l) => l.year))) {
  const season = lines.filter((l) => l.year === year);
  const top = Math.max(...season.map((l) => l.goals));
  for (const l of season) if (l.goals === top) l.awards.push('Top scorer');
}

ratePL(lines);

for (const [year, name, rating] of hand.players) {
  const line = find(year, name);
  if (!line) { missed.push(`${year} ${name}`); continue; }
  line.formula = line.rating;
  line.rating = rating;
}
if (missed.length) throw new Error(`Hand entries not matched:\n  ${missed.join('\n  ')}`);

// One id per footballer, the same in every season.
const ids = new Map();
for (const l of lines) {
  if (ids.has(l.title)) continue;
  ids.set(l.title, hashSeed('player', l.title));
}
if (new Set(ids.values()).size !== ids.size) throw new Error('Two players share an id');

const squads = stats.map((s) => ({
  year: s.year, team: s.club, finish: s.finish, games: s.games, source: s.source, page: s.page,
  players: lines.filter((l) => l.year === s.year && l.club === s.club)
    .map((l) => [ids.get(l.title), l.name, l.pos, l.starts, l.subs, l.goals, l.rating, l.from, ...(l.formula === undefined ? [] : [l.formula])]),
}));

const header = {
  source: 'Wikipedia contributors (club season and player pages); league tables from the Fjelstul English Football Database, © 2023 Joshua C. Fjelstul, Ph.D.',
  link: 'https://en.wikipedia.org/',
  licence: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/legalcode',
  changes: 'Premier League seasons 1992-93 to 2025-26; reduced to appearances, goals and positions; missing seasons estimated; player ratings added by Golden Generation.',
};
writeFileSync(
  `${root}data/pl.json`,
  `{\n${Object.entries(header).map(([k, v]) => `"${k}": ${JSON.stringify(v)},`).join('\n')}\n"squads": [\n${squads.map((s) => JSON.stringify(s)).join(',\n')}\n]\n}\n`,
);
console.log(`${squads.length} club seasons, ${lines.length} rows, ${ids.size} players`);
