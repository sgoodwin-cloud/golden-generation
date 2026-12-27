// Achievements, worked out from the stored runs and never stored themselves, so
// runs played before this page existed count too. No screen code.

import { newDraft, roll, reroll, pick, REROLLS } from './draft.js';
import { FORMATIONS, STYLES } from './team.js';
import { squadRating, goalsScored } from './history.js';
import { shortName, resultTitle } from './labels.js';

export const UNDERDOG_BELOW = 78;
export const DEMOLITION_BY = 7;
export const TIER_NAMES = ['Bronze', 'Silver', 'Gold'];
export const TIERS = {
  runs: { title: 'Regular', unit: 'runs played', at: [10, 50, 100], of: () => 1 },
  cups: { title: 'Silverware', unit: 'World Cups won', at: [1, 10, 25], of: (r) => (r.champions ? 1 : 0) },
  goals: { title: 'Goal machine', unit: 'goals scored', at: [100, 500, 1000], of: goalsScored },
};

/**
 * Extra rolls used in a run. Runs now record it. Older ones are replayed from
 * the seed: the squads come out in the same order, and any passed over before the
 * next player's squad was a reroll. Null if the replay doesn't fit.
 */
export function rerollsUsed(record, squads) {
  if (record.rerolls !== undefined) return record.rerolls;
  try {
    let d = roll(newDraft(record.formation, record.style, record.seed), squads);
    for (const p of record.xi) {
      while (squads[d.current].code !== p.code || squads[d.current].year !== p.year) d = reroll(d, squads);
      d = roll(pick(d, squads, p.id), squads);
    }
    return REROLLS - d.rerolls;
  } catch { return null; }
}

/** Every country in the data by code, under its most recent name. */
function countries(squads) {
  const map = new Map();
  for (const s of [...squads].sort((a, b) => a.year - b.year)) {
    const c = map.get(s.code) || { code: s.code, names: new Set(), years: [] };
    c.name = s.team;
    c.names.add(s.team);
    c.years.push(s.year);
    map.set(s.code, c);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The most of the XI sharing one value of f. */
function mostAlike(xi, f) {
  const n = new Map();
  for (const p of xi) n.set(f(p), (n.get(f(p)) || 0) + 1);
  return Math.max(...n.values());
}

/** The most goals one of your players scored in one match, and who. */
function topHaul(r) {
  let best = { goals: 0 };
  for (const m of r.matches) {
    const n = new Map();
    for (const [id] of m.goals) {
      n.set(id, (n.get(id) || 0) + 1);
      if (n.get(id) > best.goals) best = { goals: n.get(id), id, opponent: m.opponent };
    }
  }
  if (best.goals) best.name = r.xi.find((p) => p.id === best.id).name;
  return best;
}

/** A match won in normal or extra time with the deciding goal at 90 minutes or later. */
function lateWinner(r) {
  return r.matches.some((m) => {
    if (m.winner !== 0 || m.pens) return false;
    // The winner is the goal that took you past everything they scored.
    const minutes = m.goals.map((g) => g[1]).sort((a, b) => a - b);
    return minutes[m.score[1]] >= 90;
  });
}

// One-run achievements. `test` says whether a run earns it. `near` measures how
// close a run came (higher is closer), with words for the best so far.
const SINGLE = [
  { id: 'golden', group: 'challenge', title: 'Golden Generation', how: 'A perfect run: seven wins with nothing let in.',
    test: (r) => r.perfect,
    near: (r) => (r.champions ? { score: -r.conceded, text: `Closest: won the cup letting in ${r.conceded}` } : null) },
  { id: 'underdogs', group: 'challenge', title: 'Underdogs', how: `Win the World Cup with a squad rated under ${UNDERDOG_BELOW}.`,
    test: (r) => r.champions && squadRating(r.xi) < UNDERDOG_BELOW,
    near: (r) => (r.champions ? { score: -squadRating(r.xi), text: `Lowest rated winners so far: ${squadRating(r.xi).toFixed(1)}` } : null) },
  { id: 'norerolls', group: 'challenge', title: 'No second chances', how: 'Win the World Cup without using a reroll.',
    test: (r, squads) => r.champions && rerollsUsed(r, squads) === 0,
    near: (r, squads) => {
      const n = r.champions ? rerollsUsed(r, squads) : null;
      return n === null ? null : { score: -n, text: `Closest: won using ${n} ${n === 1 ? 'reroll' : 'rerolls'}` };
    } },
  { id: 'byheart', group: 'challenge', title: 'By heart', how: 'Win the World Cup in From memory mode.',
    test: (r) => r.champions && r.mode === 'memory' },
  { id: 'oneera', group: 'challenge', title: 'One era', how: 'Win the World Cup with all eleven from the same decade.',
    test: (r) => r.champions && mostAlike(r.xi, (p) => Math.floor(p.year / 10)) === 11,
    near: (r) => {
      if (!r.champions) return null;
      const n = mostAlike(r.xi, (p) => Math.floor(p.year / 10));
      return { score: n, text: `Closest: ${n} of 11 from one decade` };
    } },
  { id: 'united', group: 'challenge', title: 'United nations', how: 'Win the World Cup with players from eleven different countries.',
    test: (r) => r.champions && new Set(r.xi.map((p) => p.code)).size === 11,
    near: (r) => {
      if (!r.champions) return null;
      const n = new Set(r.xi.map((p) => p.code)).size;
      return { score: n, text: `Closest: ${n} countries in a winning XI` };
    } },
  { id: 'nerves', group: 'challenge', title: 'Nerves of steel', how: 'Win two shoot-outs on the way to winning the World Cup.',
    test: (r) => r.champions && r.matches.filter((m) => m.pens).length >= 2,
    near: (r) => (r.champions && r.matches.some((m) => m.pens) ? { score: 1, text: 'Closest: one shoot-out in a winning run' } : null) },

  { id: 'matchball', group: 'moment', title: 'Match ball', how: 'One of your players scores a hat-trick.',
    test: (r) => topHaul(r).goals >= 3,
    who: (r) => { const h = topHaul(r); return `${shortName(h.name)}, ${h.goals} v ${h.opponent}`; },
    near: (r) => { const h = topHaul(r); return h.goals ? { score: h.goals, text: `Best so far: ${h.goals} in a match` } : null; } },
  { id: 'demolition', group: 'moment', title: 'Demolition', how: `Win a match by ${DEMOLITION_BY} goals or more.`,
    test: (r) => r.matches.some((m) => m.score[0] - m.score[1] >= DEMOLITION_BY),
    near: (r) => {
      const n = Math.max(...r.matches.map((m) => m.score[0] - m.score[1]));
      return n > 0 ? { score: n, text: `Biggest win so far: by ${n}` } : null;
    } },
  { id: 'five', group: 'moment', secret: true, title: 'Five-star show', how: 'One of your players scores five in a match.',
    test: (r) => topHaul(r).goals >= 5,
    who: (r) => { const h = topHaul(r); return `${shortName(h.name)}, ${h.goals} v ${h.opponent}`; } },
  { id: 'death', group: 'moment', secret: true, title: 'At the death', how: 'Win a match with a goal in the 90th minute or later.',
    test: lateWinner },
  { id: 'heartbreak', group: 'moment', secret: true, title: 'Heartbreak', how: 'Lose a World Cup final on penalties.',
    test: (r) => r.out === 'Final' && !!r.matches[r.matches.length - 1].pens },
];

/**
 * Every achievement as it stands after `history`. `earned` is the run that
 * unlocked it ({ at, index }), or null.
 */
export function achievements(history, squads) {
  const nations = countries(squads);
  const byName = new Map(nations.flatMap((c) => [...c.names].map((n) => [n, c.code])));
  const years = [...new Set(squads.map((s) => s.year))].sort((a, b) => a - b);

  // What has been ticked off so far, for the collections.
  const won = { formations: new Set(), styles: new Set() };
  const picked = new Set();
  const cupsPicked = new Set();
  const beaten = new Set();
  const totals = { runs: 0, cups: 0, goals: 0 };

  const collections = [
    { id: 'tactician', title: 'Tactician', how: 'Win the World Cup with all seven formations and all three styles.',
      parts: () => [
        { label: 'Formations', all: Object.keys(FORMATIONS).map((f) => ({ key: f, name: f })), have: won.formations },
        { label: 'Styles', all: Object.keys(STYLES).map((s) => ({ key: s, name: s[0].toUpperCase() + s.slice(1) })), have: won.styles },
      ] },
    { id: 'globetrotter', title: 'Globetrotter', how: 'Pick a player from every country.',
      parts: () => [{ label: 'Countries', have: picked,
        all: nations.map((c) => ({ key: c.code, name: c.name, hint: c.years.length <= 2 ? c.years.join(', ') : '' })) }] },
    { id: 'traveller', title: 'Time traveller', how: `Pick a player from all ${years.length} World Cups, ${years[0]} to ${years[years.length - 1]}.`,
      parts: () => [{ label: 'World Cups', have: cupsPicked, all: years.map((y) => ({ key: y, name: String(y) })) }] },
    { id: 'giantkiller', title: 'Giant killer', how: 'Beat every country at least once. A shoot-out win counts.',
      parts: () => [{ label: 'Countries', have: beaten, all: nations.map((c) => ({ key: c.code, name: c.name })) }] },
  ];

  const earned = new Map();
  const best = new Map();
  const whose = new Map();

  history.forEach((r, index) => {
    const run = { at: r.at, index };
    totals.runs++;
    for (const [key, tier] of Object.entries(TIERS)) {
      if (key !== 'runs') totals[key] += tier.of(r);
      tier.at.forEach((n, i) => { if (totals[key] >= n && !earned.has(`${key}-${i}`)) earned.set(`${key}-${i}`, run); });
    }
    if (r.champions) {
      won.formations.add(r.formation);
      won.styles.add(r.style);
    }
    for (const p of r.xi) {
      picked.add(p.code);
      cupsPicked.add(p.year);
    }
    for (const m of r.matches) {
      // Opponents are stored as "Brazil 1970".
      const code = m.winner === 0 && byName.get(m.opponent.replace(/ \d{4}$/, ''));
      if (code) beaten.add(code);
    }
    for (const c of collections) {
      if (!earned.has(c.id) && c.parts().every((p) => p.all.every((x) => p.have.has(x.key)))) earned.set(c.id, run);
    }
    for (const a of SINGLE) {
      if (earned.has(a.id)) continue;
      if (a.test(r, squads)) {
        earned.set(a.id, run);
        if (a.who) whose.set(a.id, a.who(r));
        continue;
      }
      const near = a.near?.(r, squads);
      if (near && (!best.has(a.id) || near.score > best.get(a.id).score)) best.set(a.id, near);
    }
  });

  const list = collections.map((c) => {
    const parts = c.parts().map((p) => ({
      label: p.label,
      done: p.all.filter((x) => p.have.has(x.key)),
      missing: p.all.filter((x) => !p.have.has(x.key)),
    }));
    return {
      id: c.id, group: 'collection', title: c.title, how: c.how, parts,
      have: parts.reduce((n, p) => n + p.done.length, 0),
      total: parts.reduce((n, p) => n + p.done.length + p.missing.length, 0),
      earned: earned.get(c.id) || null,
    };
  });

  for (const a of SINGLE) {
    list.push({
      id: a.id, group: a.group, title: a.title, how: a.how, secret: !!a.secret,
      earned: earned.get(a.id) || null,
      note: earned.has(a.id) ? whose.get(a.id) || '' : best.get(a.id)?.text || '',
    });
  }

  // One achievement per medal, so bronze can be unlocked while gold waits.
  for (const [key, tier] of Object.entries(TIERS)) {
    tier.at.forEach((n, i) => list.push({
      id: `${key}-${i}`, group: 'milestone', title: `${tier.title}: ${TIER_NAMES[i]}`, how: `${n} ${tier.unit}.`,
      tier: key, level: i, have: Math.min(totals[key], n), total: n, earned: earned.get(`${key}-${i}`) || null,
    }));
  }
  return list;
}

/** Those unlocked by the latest run. */
export const justEarned = (list, history) => list.filter((a) => a.earned?.index === history.length - 1);

/** A line about the run that unlocked one. */
export const earnedIn = (history, a) => resultTitle(history[a.earned.index]);
