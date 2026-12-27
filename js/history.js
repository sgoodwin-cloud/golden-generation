// Finished runs, kept in the save, and the records worked out from them.
// No screen code. A record holds only what can't be worked out again: your XI,
// each scoreline and your goals.

import { REROLLS } from './draft.js';

/** A run that has been kicked off, as a compact record. */
export function toRecord(run, at) {
  const d = run.draft;
  const res = run.result;
  return {
    at,
    seed: run.seed,
    mode: run.mode,
    formation: d.formation,
    style: d.style,
    // Extra rolls used. Older records don't have it; see rerollsUsed().
    ...(d.rerolls !== undefined && { rerolls: REROLLS - d.rerolls }),
    xi: d.picks.map(({ id, name, pos, shirt, rating, code, team, year }) => ({ id, name, pos, shirt, rating, code, team, year })),
    matches: res.matches.map((m) => ({
      stage: m.stage,
      opponent: m.opponent,
      score: m.score,
      pens: m.pens,
      extraTime: m.extraTime,
      winner: m.winner,
      shots: m.shots,
      onTarget: m.onTarget,
      minutes: m.minutes,
      // Yours only: the score already says how many the other side got.
      goals: m.goals.filter((g) => g.side === 0).map((g) => [g.id, g.minute, g.assist ?? null]),
    })),
    champions: res.champions,
    out: res.out,
    wins: res.wins,
    conceded: res.conceded,
    perfect: res.perfect,
  };
}

/** A record's matches in the shape the engine gave them. */
export function matchesOf(record) {
  const names = new Map(record.xi.map((p) => [p.id, p.name]));
  return record.matches.map((m) => ({
    ...m,
    goals: m.goals.map(([id, minute, assist]) => ({ side: 0, id, minute, assist, name: names.get(id) })),
  }));
}

/**
 * Close the run in progress and add it to the history. Does nothing if it was
 * never kicked off or has been added already.
 */
export function finishRun(save, at = new Date().toISOString()) {
  const run = save.run;
  if (!run || !run.result || run.done) return false;
  run.done = true;
  save.history.push(toRecord(run, at));
  return true;
}

// Further is better.
const REACHED = { Group: 0, 'Last 16': 1, 'Quarter-final': 2, 'Semi-final': 3, Final: 4 };
export const finishRank = (r) => (r.perfect ? 6 : r.champions ? 5 : REACHED[r.out]);

export const goalsScored = (r) => r.matches.reduce((total, m) => total + m.score[0], 0);

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** The average rating of the XI drafted. */
export const squadRating = (xi) => mean(xi.map((p) => p.rating));

/** Squad ratings over every finished run. Level squads: the earlier run keeps the spot. */
function ratingRecords(history) {
  let highest = null;
  let lowest = null;
  const all = history.map((r) => {
    const rating = squadRating(r.xi);
    if (!highest || rating > squadRating(highest.xi)) highest = r;
    if (!lowest || rating < squadRating(lowest.xi)) lowest = r;
    return rating;
  });
  const of = (won) => mean(all.filter((_, i) => history[i].champions === won));
  return { average: mean(all), highest, lowest, winners: of(true), others: of(false) };
}

/** Personal records over every finished run. */
export function records(history) {
  const players = new Map();
  let best = null;
  let mostGoals = null;
  let biggestWin = null;
  for (const r of history) {
    if (!best || finishRank(r) > finishRank(best)) best = r;
    if (!mostGoals || goalsScored(r) > goalsScored(mostGoals)) mostGoals = r;
    const inRun = new Map(r.xi.map((p) => [p.id, { goals: 0, assists: 0, name: p.name }]));
    for (const m of r.matches) {
      for (const [id, , assist] of m.goals) {
        inRun.get(id).goals++;
        if (assist !== null) inRun.get(assist).assists++;
      }
      const margin = m.score[0] - m.score[1];
      if (margin > 0 && (!biggestWin || margin > biggestWin.margin || (margin === biggestWin.margin && m.score[0] > biggestWin.score[0]))) {
        biggestWin = { margin, score: m.score, opponent: m.opponent };
      }
    }
    // The same footballer counts as one, whichever World Cup he came from.
    for (const [id, p] of inRun) {
      const row = players.get(id) || { id, name: p.name, goals: 0, assists: 0, runs: 0 };
      row.goals += p.goals;
      row.assists += p.assists;
      row.runs++;
      players.set(id, row);
    }
  }
  return {
    runs: history.length,
    cups: history.filter((r) => r.champions).length,
    perfect: history.filter((r) => r.perfect).length,
    best,
    mostGoals,
    biggestWin,
    rating: ratingRecords(history),
    players: [...players.values()],
  };
}

// What each player table is ranked by, then what splits a tie.
const ORDER = {
  goals: ['goals', 'assists'],
  assists: ['assists', 'goals'],
  runs: ['runs', 'goals', 'assists'],
};

/**
 * The top players by goals, assists or runs (times picked). Players level on
 * that figure share a rank. Anyone on none of it is left out.
 */
export function ranking(players, by, limit = 20) {
  const keys = ORDER[by];
  const sorted = players.filter((p) => p[by] > 0).sort((a, b) => {
    for (const k of keys) if (a[k] !== b[k]) return b[k] - a[k];
    return a.name.localeCompare(b.name);
  });
  let rank = 0;
  return sorted.slice(0, limit).map((p, i) => {
    if (!i || p[by] !== sorted[i - 1][by]) rank = i + 1;
    return { ...p, rank };
  });
}
