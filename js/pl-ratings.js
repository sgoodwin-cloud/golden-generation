// Ratings for Premier League players: one number for one player in one season.
// The same shape as ratings.js (a raw score, then a ranking within the position
// read off a curve), with league-season ingredients.

import { curve } from './ratings.js';

const GOALS = { GK: 3, DF: 1.7, MF: 1.5, FW: 1.45 };
const DEFENCE = { GK: 8, DF: 8, MF: 2.5, FW: 0 };
const AWARDS = { 'Player of the Year': 12, 'Top scorer': 5 };

/** line: { pos, starts, subs, goals, games, finish, conceded, awards, others }. */
export function rawScorePL(line) {
  const share = Math.min(1, (line.starts + 0.35 * line.subs) / line.games);
  const playing = 24 * share;
  const goals = Math.min(20, GOALS[line.pos] * line.goals ** 0.8);
  // League position, 1st to 20th or 22nd: the top places are worth most.
  const finish = 12 * Math.max(0, 1 - (line.finish - 1) / 21) ** 2 * (0.3 + 0.7 * share);
  const tight = Math.max(0, Math.min(1, (1.9 - line.conceded) / 1.2));
  const defence = DEFENCE[line.pos] * share * tight;
  const awards = line.awards.reduce((sum, a) => sum + AWARDS[a], 0);
  // A nod to players who were regulars in other seasons too.
  const pedigree = Math.min(4, line.others / 2.5);
  return playing + goals + finish + defence + awards + pedigree;
}

/** Adds raw and rating to every line. */
export function ratePL(lines) {
  const regular = new Map();
  for (const l of lines) if (l.starts >= 20) regular.set(l.title, (regular.get(l.title) || 0) + 1);
  const groups = new Map();
  for (const l of lines) {
    l.others = (regular.get(l.title) || 0) - (l.starts >= 20 ? 1 : 0);
    l.raw = rawScorePL(l);
    if (!groups.has(l.pos)) groups.set(l.pos, []);
    groups.get(l.pos).push(l);
  }
  for (const group of groups.values()) {
    group.sort((a, b) => a.raw - b.raw);
    for (let lo = 0; lo < group.length; ) {
      let hi = lo;
      while (hi + 1 < group.length && group[hi + 1].raw === group[lo].raw) hi++;
      const q = group.length > 1 ? (lo + hi) / 2 / (group.length - 1) : 1;
      for (let k = lo; k <= hi; k++) group[k].rating = Math.round(curve(q));
      lo = hi + 1;
    }
  }
  return lines;
}
