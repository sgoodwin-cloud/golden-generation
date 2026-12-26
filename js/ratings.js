// Player ratings: one number from 50 to 99 for one player at one World Cup.
//
// Step 1 gives each squad place a raw score from starts, goals, awards, the
// team's finish and (for the back line) goals conceded. Step 2 ranks that score
// against everyone in the same position and era and reads the rating off a
// curve. Hand corrections (data/overrides.json) are applied by the build tool.

export const ERAS = [
  { from: 1954, to: 1966 },
  { from: 1970, to: 1982 },
  { from: 1986, to: 1998 },
  { from: 2002, to: 2022 },
];

export const eraOf = (year) => ERAS.findIndex((e) => year >= e.from && year <= e.to);

// Team finish is deliberately small (10 at most, against 22 for playing time),
// so a star in a side that went out early is not buried.
export const FINISH_POINTS = { W: 10, RU: 8, 3: 7, 4: 6, QF: 4, R2: 2.5, G: 0 };

export const AWARD_POINTS = {
  'Golden Ball': 14,
  'Silver Ball': 11,
  'Bronze Ball': 9,
  'Golden Glove': 10,
  'Golden Boot': 6,
  'Silver Boot': 3,
  'Bronze Boot': 2,
  'Best Young Player': 4,
};

const GOAL_POINTS = { GK: 5, DF: 4.5, MF: 4, FW: 3.6 };
const CONCEDED_WEIGHT = { GK: 6, DF: 6, MF: 2, FW: 0 };

/**
 * How much of the tournament the player played, 0 to 1. Line-ups are only known
 * from 1970; before that it is guessed from the shirt number and goals.
 */
export function playingShare({ pos, shirt, starts, subs, goals, games }) {
  if (starts !== null) return Math.min(1, (starts + 0.35 * subs) / games);
  let share = pos === 'GK' ? (shirt === 1 ? 0.8 : 0.15) : shirt >= 1 && shirt <= 11 ? 0.7 : 0.25;
  if (goals > 0) share = Math.max(share, 0.75);
  return share;
}

/**
 * line: { pos, shirt, starts, subs, goals, games, finish, conceded, awards,
 * otherStarts }. conceded is the team's goals against per match.
 */
export function rawScore(line) {
  const share = playingShare(line);
  const playing = 22 * share;
  const goals = Math.min(18, GOAL_POINTS[line.pos] * line.goals ** 0.85);
  const finish = FINISH_POINTS[line.finish] * (0.35 + 0.65 * share);
  const awards = line.awards.reduce((sum, a) => sum + AWARD_POINTS[a], 0);
  const tight = Math.max(0, Math.min(1, (2 - line.conceded) / 1.6));
  const defence = CONCEDED_WEIGHT[line.pos] * share * tight;
  // A small nod to players who also started at other World Cups.
  const pedigree = Math.min(3, line.otherStarts / 4);
  return playing + goals + finish + awards + defence + pedigree;
}

// Position in the ranking (0 = worst, 1 = best) against rating.
export const CURVE = [
  [0, 50], [0.2, 56], [0.5, 65], [0.7, 72], [0.85, 79], [0.95, 85], [0.99, 90], [1, 94],
];

export function curve(q) {
  for (let i = 1; i < CURVE.length; i++) {
    const [q1, r1] = CURVE[i];
    const [q0, r0] = CURVE[i - 1];
    if (q <= q1) return r0 + ((q - q0) / (q1 - q0)) * (r1 - r0);
  }
  return CURVE[CURVE.length - 1][1];
}

/** items: [{ pos, year, raw }]. Returns a rating for each, in the same order. */
export function rate(items) {
  const groups = new Map();
  items.forEach((item, i) => {
    const key = `${item.pos}:${eraOf(item.year)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  const out = new Array(items.length);
  for (const members of groups.values()) {
    members.sort((a, b) => items[a].raw - items[b].raw);
    for (let lo = 0; lo < members.length; ) {
      let hi = lo;
      while (hi + 1 < members.length && items[members[hi + 1]].raw === items[members[lo]].raw) hi++;
      // Equal scores share the middle of their ranks.
      const q = members.length > 1 ? (lo + hi) / 2 / (members.length - 1) : 1;
      for (let k = lo; k <= hi; k++) out[members[k]] = Math.round(curve(q));
      lo = hi + 1;
    }
  }
  return out;
}
