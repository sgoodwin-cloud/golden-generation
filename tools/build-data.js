// Run with: npm run data
// Builds data/squads.json from the Fjelstul World Cup Database (CC BY-SA 4.0),
// pinned to one commit so the result can always be reproduced.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { rawScore, rate } from '../js/ratings.js';

const REPO = 'https://github.com/jfjelstul/worldcup.git';
const COMMIT = '35a8667f518b07469182ae16d35574dd0e7a00fb';
const root = new URL('..', import.meta.url).pathname;
const raw = `${root}raw/worldcup`;

if (!existsSync(raw)) {
  execFileSync('git', ['clone', '-q', REPO, raw], { stdio: 'inherit' });
}
execFileSync('git', ['-C', raw, 'checkout', '-q', COMMIT], { stdio: 'inherit' });

function csv(name) {
  const text = readFileSync(`${raw}/data-csv/${name}.csv`, 'utf8');
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// Men's tournaments from 1954 (earlier squads have no shirt numbers).
const years = new Map(
  csv('tournaments')
    .filter((t) => t.tournament_name.includes("Men's") && Number(t.year) >= 1954)
    .map((t) => [t.tournament_id, Number(t.year)]),
);
const mine = (name) => csv(name).filter((r) => years.has(r.tournament_id));
const key = (r, id = r.team_id) => `${r.tournament_id}|${id}`;

const finish = new Map();
const PERFORMANCE = {
  'quarter-finals': 'QF', 'quarter-final': 'QF', 'round of 16': 'R2',
  'second group stage': 'R2', 'group stage': 'G',
};
for (const r of mine('qualified_teams')) finish.set(key(r), PERFORMANCE[r.performance]);
for (const r of mine('tournament_standings')) {
  finish.set(key(r), { 1: 'W', 2: 'RU', 3: '3', 4: '4' }[r.position]);
}

const games = new Map();
const against = new Map();
for (const m of mine('matches')) {
  for (const [team, conceded] of [
    [m.home_team_id, m.away_team_score],
    [m.away_team_id, m.home_team_score],
  ]) {
    const k = key(m, team);
    games.set(k, (games.get(k) || 0) + 1);
    against.set(k, (against.get(k) || 0) + Number(conceded));
  }
}

const who = (r) => `${r.tournament_id}|${r.player_id}`;
const goals = new Map();
for (const g of mine('goals')) {
  if (g.own_goal === '1') continue;
  goals.set(who(g), (goals.get(who(g)) || 0) + 1);
}
const starts = new Map();
const subs = new Map();
const careerStarts = new Map();
const lineupYears = new Set();
for (const a of mine('player_appearances')) {
  lineupYears.add(a.tournament_id);
  const map = a.starter === '1' ? starts : subs;
  map.set(who(a), (map.get(who(a)) || 0) + 1);
  if (a.starter === '1') careerStarts.set(a.player_id, (careerStarts.get(a.player_id) || 0) + 1);
}
const awards = new Map();
for (const a of mine('award_winners')) {
  if (!awards.has(who(a))) awards.set(who(a), []);
  awards.get(who(a)).push(a.award_name);
}

const squads = new Map();
const lines = [];
for (const r of mine('squads')) {
  const k = key(r);
  const year = years.get(r.tournament_id);
  if (!finish.get(k)) throw new Error(`No finish for ${year} ${r.team_name}`);
  if (!squads.has(k)) {
    squads.set(k, {
      year, code: r.team_code, team: r.team_name, finish: finish.get(k), games: games.get(k), players: [],
    });
  }
  const known = lineupYears.has(r.tournament_id);
  const line = {
    id: Number(r.player_id.slice(2)),
    name: [r.given_name, r.family_name].filter((n) => n && n !== 'not applicable').join(' '),
    pos: r.position_code,
    shirt: Number(r.shirt_number),
    starts: known ? starts.get(who(r)) || 0 : null,
    subs: known ? subs.get(who(r)) || 0 : null,
    goals: goals.get(who(r)) || 0,
    awards: awards.get(who(r)) || [],
    year,
    games: games.get(k),
    finish: finish.get(k),
    conceded: against.get(k) / games.get(k),
    otherStarts: (careerStarts.get(r.player_id) || 0) - (starts.get(who(r)) || 0),
    squad: squads.get(k),
  };
  line.raw = rawScore(line);
  lines.push(line);
}
rate(lines).forEach((rating, i) => (lines[i].rating = rating));

// Hand corrections. Each must match exactly one player, so a typo fails the build.
const overrides = JSON.parse(readFileSync(`${root}data/overrides.json`, 'utf8'));
const missed = [];
for (const [year, code, name, rating, pos] of overrides.players) {
  const found = lines.filter((l) => l.year === year && l.squad.code === code && l.name === name);
  if (found.length !== 1) {
    missed.push(`${year} ${code} ${name} (${found.length} matches)`);
    continue;
  }
  found[0].formula = found[0].rating;
  found[0].rating = rating;
  if (pos) found[0].pos = pos;
}
if (missed.length) throw new Error(`Overrides not matched:\n  ${missed.join('\n  ')}`);

for (const l of lines) {
  // [id, name, position, shirt, starts, sub appearances, goals, rating, formula rating if corrected]
  const row = [l.id, l.name, l.pos, l.shirt, l.starts, l.subs, l.goals, l.rating];
  if (l.formula !== undefined) row.push(l.formula);
  l.squad.players.push(row);
}
const out = [...squads.values()].sort((a, b) => a.year - b.year || a.team.localeCompare(b.team, 'en'));

const header = {
  source: 'Fjelstul World Cup Database, © 2023 Joshua C. Fjelstul, Ph.D.',
  link: 'https://www.github.com/jfjelstul/worldcup',
  commit: COMMIT,
  licence: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/legalcode',
  changes: "Men's squads 1954-2022 only; reduced to the fields the game needs; player ratings added by Golden Generation; some positions corrected.",
};
writeFileSync(
  `${root}data/squads.json`,
  `{\n${Object.entries(header).map(([k, v]) => `"${k}": ${JSON.stringify(v)},`).join('\n')}\n"squads": [\n${out.map((s) => JSON.stringify(s)).join(',\n')}\n]\n}\n`,
);
console.log(`${out.length} squads, ${lines.length} players, ${overrides.players.length} hand corrections`);
