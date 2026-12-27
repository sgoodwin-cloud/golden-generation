// The Stats page's figures, worked out from every finished run. No screen code.

import { FORMATIONS, POSITIONS } from './team.js';

// What a player earns towards the all-time XI, match by match. Clean sheets
// count so that keepers and defenders can get in.
export const POINTS = { goal: 4, assist: 3, win: 1, cleanSheet: { GK: 4, DF: 4, MF: 1, FW: 0 } };

// How many runs a player needs before their win rate means anything.
export const CHARM_RUNS = 3;

const share = (part, whole) => (whole ? part / whole : 0);

/** The key with the highest count; level keys go to the one counted last. */
const commonest = (counts) => [...counts].reduce((best, e) => (!best || e[1] >= best[1] ? e : best), null)?.[0] ?? null;
const bump = (map, key, by = 1) => map.set(key, (map.get(key) || 0) + by);

/** Every player ever picked. The same footballer counts as one, whichever World Cup he came from. */
function playerTotals(history) {
  const players = new Map();
  for (const r of history) {
    const inRun = new Map();
    for (const p of r.xi) {
      let row = players.get(p.id);
      if (!row) players.set(p.id, row = { id: p.id, name: p.name, code: p.code, pos: p.pos, spots: new Map(), runs: 0, cups: 0, goals: 0, assists: 0, cleanSheets: 0, points: 0 });
      row.code = p.code;
      row.runs++;
      if (r.champions) row.cups++;
      bump(row.spots, p.pos);
      inRun.set(p.id, p);
    }
    for (const m of r.matches) {
      for (const [id, , assist] of m.goals) {
        const scorer = players.get(id);
        scorer.goals++;
        scorer.points += POINTS.goal;
        if (assist !== null && assist !== undefined) {
          const helper = players.get(assist);
          helper.assists++;
          helper.points += POINTS.assist;
        }
      }
      for (const p of inRun.values()) {
        const row = players.get(p.id);
        if (m.winner === 0) row.points += POINTS.win;
        if (m.score[1] === 0) {
          row.points += POINTS.cleanSheet[p.pos];
          if (p.pos === 'GK' || p.pos === 'DF') row.cleanSheets++;
        }
      }
    }
  }
  for (const row of players.values()) row.pos = commonest(row.spots);
  return [...players.values()];
}

/** The highest scorers on points in each position, in the formation used most. */
function allTimeXI(history, players) {
  const used = new Map();
  for (const r of history) bump(used, r.formation);
  const formation = commonest(used);
  const order = (a, b) => b.points - a.points || a.runs - b.runs || a.name.localeCompare(b.name);
  const xi = POSITIONS.flatMap((pos) => players.filter((p) => p.pos === pos).sort(order).slice(0, FORMATIONS[formation][pos]));
  return { formation, xi };
}

/** Best World Cup win rate among players picked often enough. */
function luckyCharms(players, limit = 5) {
  return players.filter((p) => p.runs >= CHARM_RUNS && p.cups > 0)
    .map((p) => ({ name: p.name, runs: p.runs, cups: p.cups, rate: share(p.cups, p.runs) }))
    .sort((a, b) => b.rate - a.rate || b.cups - a.cups || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Who has set up whom most often. */
function partnerships(history, limit = 5) {
  const pairs = new Map();
  for (const r of history) {
    const names = new Map(r.xi.map((p) => [p.id, p.name]));
    for (const m of r.matches) {
      for (const [id, , assist] of m.goals) {
        if (assist === null || assist === undefined) continue;
        const key = `${assist}>${id}`;
        const row = pairs.get(key) || { from: names.get(assist), to: names.get(id), goals: 0 };
        row.goals++;
        pairs.set(key, row);
      }
    }
  }
  return [...pairs.values()]
    .sort((a, b) => b.goals - a.goals || a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
    .slice(0, limit);
}

/** Your record against each country, over all its World Cup squads. */
function opponents(history) {
  const teams = new Map();
  for (const r of history) {
    for (const m of r.matches) {
      const team = m.opponent.replace(/ \d{4}$/, '');
      const row = teams.get(team) || { team, played: 0, won: 0, lost: 0, knockouts: 0 };
      row.played++;
      if (m.winner === 0) row.won++;
      if (m.winner === 1) {
        row.lost++;
        if (m.stage !== 'Group') row.knockouts++;
      }
      teams.set(team, row);
    }
  }
  const all = [...teams.values()];
  const by = (...keys) => (a, b) => {
    for (const k of keys) if (a[k] !== b[k]) return b[k] - a[k];
    return a.team.localeCompare(b.team);
  };
  const bogey = all.filter((t) => t.lost).sort(by('knockouts', 'lost'))[0] || null;
  const favourite = all.filter((t) => t.won).sort(by('won', 'played'))[0] || null;
  return { bogey, favourite, table: all.sort(by('played', 'lost', 'won')) };
}

const SETUPS = {
  formation: (r) => r.formation,
  style: (r) => r.style,
  both: (r) => `${r.formation}, ${r.style}`,
};

/** Runs, World Cups and matches won for each formation, style or pairing of the two, best first. */
export function winRates(history, by) {
  const rows = new Map();
  for (const r of history) {
    const name = SETUPS[by](r);
    const row = rows.get(name) || { name, runs: 0, cups: 0, played: 0, won: 0 };
    row.runs++;
    if (r.champions) row.cups++;
    row.played += r.matches.length;
    row.won += r.matches.filter((m) => m.winner === 0).length;
    rows.set(name, row);
  }
  return [...rows.values()]
    .map((r) => ({ ...r, cupRate: share(r.cups, r.runs), matchRate: share(r.won, r.played) }))
    .sort((a, b) => b.cupRate - a.cupRate || b.matchRate - a.matchRate || b.runs - a.runs || a.name.localeCompare(b.name));
}

export function allTimeStats(history) {
  if (!history.length) return null;
  const players = playerTotals(history);
  return {
    allTime: allTimeXI(history, players),
    charms: luckyCharms(players),
    partnerships: partnerships(history),
    opponents: opponents(history),
  };
}
