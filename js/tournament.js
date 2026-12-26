// A run: three group matches, then last 16, quarter-final, semi-final, final.
// Opponents are real squads, stronger as the run goes on. The whole run follows
// from the seed, so it can be saved as XI + formation + style + seed.

import { hashSeed, makeRng } from './rng.js';
import { bestXI, strength } from './team.js';
import { playMatch } from './match.js';

export const STAGES = ['Group', 'Group', 'Group', 'Last 16', 'Quarter-final', 'Semi-final', 'Final'];

// Which slice of all 432 squads each opponent comes from: 0 weakest, 1 best.
export const BANDS = {
  group: [0, 0.61],
  'Last 16': [0.32, 0.62],
  'Quarter-final': [0.45, 0.75],
  'Semi-final': [0.57, 0.87],
  Final: [0.7, 1],
};

const ranked = new WeakMap();

/** Every squad with its best eleven, weakest first. */
export function opponentPool(squads) {
  if (!ranked.has(squads)) {
    ranked.set(squads, squads
      .map((squad) => {
        const xi = bestXI(squad, '4-4-2');
        if (!xi) return null;
        const s = strength(xi, '4-4-2');
        return {
          name: `${squad.team} ${squad.year}`, code: squad.code, squad, xi, strength: s,
          overall: xi.reduce((sum, p) => sum + p.rating, 0) / 11,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.overall - b.overall || a.squad.index - b.squad.index));
  }
  return ranked.get(squads);
}

function draw(pool, [lo, hi], rng, used) {
  const slice = pool.slice(Math.floor(lo * pool.length), Math.ceil(hi * pool.length));
  const free = slice.filter((t) => !used.codes.has(t.code) && !t.xi.some((p) => used.players.has(p.id)));
  const team = rng.pick(free.length ? free : slice);
  used.codes.add(team.code);
  return team;
}

function groupTable(teams, matches) {
  const rows = teams.map((team, i) => ({ i, team, p: 0, gf: 0, ga: 0, pts: 0 }));
  for (const m of matches) {
    m.sides.forEach((i, side) => {
      const row = rows[i];
      row.p++;
      row.gf += m.score[side];
      row.ga += m.score[1 - side];
      row.pts += m.winner === null ? 1 : m.winner === side ? 3 : 0;
    });
  }
  return rows;
}

/**
 * you: { name, xi, formation, style }. Returns the matches in order, the group
 * table, and how far the run got.
 */
export function playTournament(squads, you, seed) {
  const pool = opponentPool(squads);
  const rng = makeRng(hashSeed('draw', seed));
  const me = { name: you.name || 'Your XI', xi: you.xi, strength: strength(you.xi, you.formation, you.style) };
  const used = { codes: new Set(), players: new Set(you.xi.map((p) => p.id)) };
  const matches = [];

  const group = [me, ...[0, 1, 2].map(() => draw(pool, BANDS.group, rng, used))];
  const fixtures = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
  const played = fixtures.map(([a, b], n) => {
    const result = playMatch([group[a], group[b]], `${seed}:group:${n}`);
    const match = { stage: 'Group', sides: [a, b], ...result };
    if (a === 0) matches.push({ ...match, opponent: group[b].name });
    return match;
  });
  const tiebreak = makeRng(hashSeed('lots', seed));
  const table = groupTable(group.map((t) => t.name), played)
    .map((r) => ({ ...r, lot: tiebreak.next() }))
    .sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.lot - y.lot);

  let out = table.findIndex((r) => r.i === 0) > 1 ? 'Group' : null;
  if (!out) {
    for (const stage of STAGES.slice(3)) {
      const them = draw(pool, BANDS[stage], rng, used);
      const result = playMatch([me, them], `${seed}:${stage}`, { knockout: true });
      matches.push({ stage, sides: [0, 1], opponent: them.name, ...result });
      if (result.winner !== 0) { out = stage; break; }
    }
  }

  const wins = matches.filter((m) => m.winner === 0 && !m.pens).length;
  const conceded = matches.reduce((sum, m) => sum + m.score[1], 0);
  return {
    matches,
    table: table.map(({ team, p, gf, ga, pts }) => ({ team, p, gf, ga, pts })),
    champions: !out,
    out, // stage where the run ended, or null
    wins,
    conceded,
    perfect: !out && wins === 7 && conceded === 0,
  };
}
