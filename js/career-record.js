// A career's running figures and achievements. No screen code. The figures are
// kept as the career goes, because sold players and old results are not.
// `c.awards` notes the season each achievement was unlocked in.

import { FORMATIONS, STYLES } from './team.js';

export const DIVISIONS = [4, 3, 2, 1];
const DECADES = ['1990s', '2000s', '2010s', '2020s'];
const decadeOf = (year) => `${Math.floor(year / 10) * 10}s`;

export const newRecord = () => ({
  played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, cleanSheets: 0,
  biggestWin: null, // { score, opponent, season }
  winRun: 0, bestWinRun: 0, unbeatenRun: 0, bestUnbeatenRun: 0,
  players: {}, // by id: { name, apps, goals, assists }
  beaten: [], // club names
  winShapes: [], // formations and styles won with
  perks: [], decades: [], original: [],
  hatTrick: null, mostLinked: 0, bestGain: 0,
  signings: 0, spent: 0, sales: 0, sold: 0, prizes: 0,
  recordSigning: null, recordSale: null, // { name, fee }
});

const add = (list, value) => { if (!list.includes(value)) list.push(value); };
const player = (r, p) => (r.players[p.id] ||= { name: p.name, apps: 0, goals: 0, assists: 0 });

/** After your match. `xi` played it; `linked` is how many of them had a link. */
export function recordMatch(c, { score, goals, winner, opponent }, xi, linked) {
  const r = c.record;
  const [us, them] = score;
  r.played++;
  r[winner === 0 ? 'won' : winner === null ? 'drawn' : 'lost']++;
  r.gf += us;
  r.ga += them;
  if (them === 0) r.cleanSheets++;
  r.winRun = winner === 0 ? r.winRun + 1 : 0;
  r.unbeatenRun = winner === 1 ? 0 : r.unbeatenRun + 1;
  r.bestWinRun = Math.max(r.bestWinRun, r.winRun);
  r.bestUnbeatenRun = Math.max(r.bestUnbeatenRun, r.unbeatenRun);
  r.mostLinked = Math.max(r.mostLinked, linked);
  for (const p of xi) {
    player(r, p).apps++;
    add(r.decades, decadeOf(p.year));
  }
  const tally = new Map();
  for (const g of goals) {
    if (g.side !== 0) continue;
    const scorer = xi.find((p) => p.id === g.id);
    player(r, scorer).goals++;
    tally.set(scorer, (tally.get(scorer) || 0) + 1);
    const helper = xi.find((p) => p.id === g.assist);
    if (helper) player(r, helper).assists++;
  }
  for (const [p, n] of tally) if (n >= 3 && !r.hatTrick) r.hatTrick = { name: p.name, goals: n };
  if (winner !== 0) return;
  add(r.beaten, opponent.name);
  add(r.winShapes, c.tactics.formation);
  add(r.winShapes, c.tactics.style);
  if (!r.biggestWin || us - them > r.biggestWin.score[0] - r.biggestWin.score[1]) {
    r.biggestWin = { score: [us, them], opponent: opponent.label, season: c.season };
  }
}

export function recordSigning(c, p, cost) {
  const r = c.record;
  r.signings++;
  r.spent += cost;
  if (!r.recordSigning || cost > r.recordSigning.fee) r.recordSigning = { name: p.name, fee: cost };
}

export function recordSale(c, p, price) {
  const r = c.record;
  r.sold++;
  r.sales += price;
  if (!r.recordSale || price > r.recordSale.fee) r.recordSale = { name: p.name, fee: price };
}

export function recordPerk(c, key) { add(c.record.perks, key); }

export function recordSummer(c) {
  for (const t of c.trained) {
    const p = c.squad.find((q) => q.id === t.id);
    c.record.bestGain = Math.max(c.record.bestGain, t.to - p.signedAt);
  }
}

/** A career saved before there were figures: rebuild what its history still holds. */
export function recordFromOld(c) {
  const r = newRecord();
  for (const h of c.history) {
    r.played += h.w + h.d + h.l;
    r.won += h.w;
    r.drawn += h.d;
    r.lost += h.l;
    r.gf += h.gf;
    r.ga += h.ga;
    r.prizes += h.prize;
  }
  if (c.phase === 'season') {
    for (const [a, , us, them] of c.league.results) {
      if (a !== 0) continue;
      r.played++;
      r[us > them ? 'won' : us < them ? 'lost' : 'drawn']++;
      r.gf += us;
      r.ga += them;
      if (them === 0) r.cleanSheets++;
    }
  }
  for (const p of c.squad) {
    if (p.apps) Object.assign(player(r, p), { apps: p.apps, goals: p.goals, assists: p.assists });
    if (p.apps) add(r.decades, decadeOf(p.year));
  }
  // The first XI came first into the squad.
  r.original = c.squad.slice(0, 11).filter((p) => p.signedAt <= 72).map((p) => p.id);
  r.perks = [...new Set(c.perks || [])];
  r.partial = r.played > 0;
  return r;
}

// ---------- Achievements ----------

const titles = (c) => c.history.filter((h) => h.outcome === 'champions').length;
const some = (c, test) => c.history.some(test);
const inRow = (c, test) => c.history.some((h, i) => i > 0 && test(c.history[i - 1], h));

// Those with several requirements. Each part lists everything needed, and which
// of them have been met.
const COLLECTIONS = [
  { id: 'ladder', title: 'Every rung', how: 'Finish top of all four divisions.',
    parts: (c) => [{ label: 'Divisions', all: DIVISIONS.map((d) => ({ key: d, name: ['', 'Top', 'Second', 'Third', 'Fourth'][d] })),
      have: c.history.filter((h) => h.pos === 1).map((h) => h.division) }] },
  { id: 'facilities', title: 'Built to last', how: 'Take all three upgrades to the top level.',
    parts: (c) => [{ label: 'Upgrades', all: [['ground', 'Training ground'], ['scouting', 'Scouting'], ['stadium', 'Stadium']].map(([key, name]) => ({ key, name })),
      have: Object.keys(c.upgrades).filter((k) => c.upgrades[k] >= 3) }] },
  { id: 'staff', title: 'Full backroom', how: 'Pick every kind of perk at least once.',
    parts: (c, { perks }) => [{ label: 'Perks', all: Object.entries(perks).map(([key, p]) => ({ key, name: p.name })), have: c.record.perks }] },
  { id: 'shapes', title: 'Any way you like', how: 'Win a match with all seven formations and all three styles.',
    parts: (c) => [
      { label: 'Formations', all: Object.keys(FORMATIONS).map((f) => ({ key: f, name: f })), have: c.record.winShapes },
      { label: 'Styles', all: Object.keys(STYLES).map((s) => ({ key: s, name: s[0].toUpperCase() + s.slice(1) })), have: c.record.winShapes },
    ] },
  { id: 'decades', title: 'Through the years', how: 'Field players from all four decades.',
    parts: (c) => [{ label: 'Decades', all: DECADES.map((d) => ({ key: d, name: d })), have: c.record.decades }] },
];

const SINGLE = [
  { id: 'champions', title: 'Champions', how: 'Win the top division.', test: (c) => titles(c) > 0 },
  { id: 'backtoback', title: 'Back to back', how: 'Win the title two seasons running.', test: (c) => inRow(c, (a, b) => a.outcome === 'champions' && b.outcome === 'champions') },
  { id: 'fast', title: 'Overnight success', how: 'Win the title within eight seasons.', test: (c) => some(c, (h) => h.outcome === 'champions' && h.season <= 8) },
  { id: 'unbeaten', title: 'Unbeaten', how: 'Go a whole season without losing.', test: (c) => some(c, (h) => h.l === 0) },
  { id: 'invincibles', title: 'Invincibles', how: 'Go a whole season in the top division without losing.', test: (c) => some(c, (h) => h.l === 0 && h.division === 1) },
  { id: 'perfect', title: 'Seven from seven', how: 'Win every match in a season.', test: (c) => some(c, (h) => h.w === 7) },
  { id: 'wall', title: 'Brick wall', how: 'Let in three goals or fewer in a season.', test: (c) => some(c, (h) => h.ga <= 3) },
  { id: 'bounce', title: 'Straight back', how: 'Go up the season after going down.', test: (c) => inRow(c, (a, b) => a.outcome === 'down' && b.outcome === 'up') },
  { id: 'matchball', title: 'Match ball', how: 'One of your players scores a hat-trick.', test: (c) => !!c.record.hatTrick },
  { id: 'demolition', title: 'Demolition', how: 'Win a match by five goals or more.', test: (c) => !!c.record.biggestWin && c.record.biggestWin.score[0] - c.record.biggestWin.score[1] >= 5 },
  { id: 'gem', title: 'Rough diamond', how: 'Train a player eight points above the rating you signed.', test: (c) => c.record.bestGain >= 8 },
  { id: 'chemistry', title: 'Old friends', how: 'Field an XI with eight or more linked players.', test: (c) => c.record.mostLinked >= 8 },
  { id: 'loyal', title: 'One of our own', how: 'Win the title with one of your first XI still at the club.',
    test: (c) => c.history.at(-1)?.outcome === 'champions' && c.squad.some((p) => c.record.original.includes(p.id)) },
];

export const TIERS = {
  wins: { title: 'Winners', unit: 'matches won', at: [25, 100, 250], of: (c) => c.record.won },
  goals: { title: 'Goal machine', unit: 'goals scored', at: [50, 250, 500], of: (c) => c.record.gf },
  clubs: { title: 'Giant killers', unit: 'different clubs beaten', at: [10, 25, 40], of: (c) => c.record.beaten.length },
  titles: { title: 'Silverware', unit: 'titles', at: [1, 3, 5], of: titles },
};
export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'];

/** Every achievement as the career stands. `season` is when it was unlocked, or null. */
export function achievements(c, context) {
  const list = COLLECTIONS.map((a) => {
    const parts = a.parts(c, context).map((p) => ({
      label: p.label,
      done: p.all.filter((x) => p.have.includes(x.key)),
      missing: p.all.filter((x) => !p.have.includes(x.key)),
    }));
    return {
      id: a.id, group: 'collection', title: a.title, how: a.how, parts,
      have: parts.reduce((n, p) => n + p.done.length, 0),
      total: parts.reduce((n, p) => n + p.done.length + p.missing.length, 0),
      met: parts.every((p) => !p.missing.length),
    };
  });
  for (const a of SINGLE) list.push({ id: a.id, group: 'feat', title: a.title, how: a.how, met: a.test(c) });
  for (const [key, tier] of Object.entries(TIERS)) {
    const now = tier.of(c);
    tier.at.forEach((n, i) => list.push({
      id: `${key}-${i}`, group: 'milestone', title: `${tier.title}: ${TIER_NAMES[i]}`, how: `${n} ${tier.unit}.`,
      tier: key, level: i, have: Math.min(now, n), total: n, met: now >= n,
    }));
  }
  // Once unlocked it stays, whatever happens to the squad afterwards.
  return list.map((a) => ({ ...a, season: c.awards[a.id] ?? null }));
}

/** Note anything newly unlocked, in `c.awards` and `c.news`. */
export function unlock(c, context) {
  for (const a of achievements(c, context)) {
    if (!a.met || a.season !== null) continue;
    c.awards[a.id] = c.season;
    c.news.push(a.id);
  }
}

/** Best first by one figure, leaving out noughts. */
export const leaders = (c, key, top = 10) => Object.values(c.record.players)
  .filter((p) => p[key] > 0)
  .sort((a, b) => b[key] - a[key] || a.apps - b.apps || (a.name < b.name ? -1 : 1))
  .slice(0, top);
