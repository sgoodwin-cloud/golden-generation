// Formations, styles, and the four strengths the match engine runs on.
// All strengths are in rating points (50-99).

export const FORMATIONS = {
  '4-3-3': { GK: 1, DF: 4, MF: 3, FW: 3 },
  '4-4-2': { GK: 1, DF: 4, MF: 4, FW: 2 },
  '4-2-4': { GK: 1, DF: 4, MF: 2, FW: 4 },
  '4-5-1': { GK: 1, DF: 4, MF: 5, FW: 1 },
  '3-5-2': { GK: 1, DF: 3, MF: 5, FW: 2 },
  '3-4-3': { GK: 1, DF: 3, MF: 4, FW: 3 },
  '5-3-2': { GK: 1, DF: 5, MF: 3, FW: 2 },
};

export const POSITIONS = ['GK', 'DF', 'MF', 'FW'];

// What an extra or missing body in a line is worth, in rating points. 4-4-2 is
// the neutral shape. Tuned so no formation dominates (test/calibration).
export const COUNT_BONUS = {
  DF: { 3: -1.9, 4: 0, 5: 2.4 },
  MF: { 2: -6, 3: -3.6, 4: 0, 5: 2.5 },
  FW: { 1: -2.6, 2: 0, 3: 1.6, 4: 3 },
};

export const STYLES = {
  defensive: { att: -2.5, def: 2, gk: 1 },
  balanced: { att: 0, def: 0, gk: 0 },
  attacking: { att: 2.5, def: -2, gk: -1 },
};

// Below the knee, gaps count for less: every World Cup squad man can play a bit.
export const STRENGTH = { knee: 76, slope: 0.4 };
export const effective = (r) => (r >= STRENGTH.knee ? r : STRENGTH.knee - (STRENGTH.knee - r) * STRENGTH.slope);

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/**
 * xi: players who each fill one slot of the formation, matched on p.pos.
 * `rate` says what a rating is worth: career mode counts gaps differently.
 */
export function strength(xi, formation, style = 'balanced', rate = effective) {
  const shape = FORMATIONS[formation];
  const line = {};
  for (const pos of POSITIONS) {
    const players = xi.filter((p) => p.pos === pos);
    if (players.length !== shape[pos]) throw new Error(`${formation} needs ${shape[pos]} ${pos}`);
    line[pos] = mean(players.map((p) => rate(p.rating)));
  }
  const tilt = STYLES[style];
  return {
    gk: line.GK + tilt.gk,
    def: line.DF + COUNT_BONUS.DF[shape.DF] + tilt.def,
    mid: line.MF + COUNT_BONUS.MF[shape.MF],
    att: line.FW + COUNT_BONUS.FW[shape.FW] + tilt.att,
  };
}

/** The two numbers shown on screen while drafting. */
export function headline(s) {
  return {
    attack: Math.round(0.65 * s.att + 0.35 * s.mid),
    defence: Math.round(0.45 * s.def + 0.3 * s.gk + 0.25 * s.mid),
  };
}

/** headline() for a part-filled team: an empty line counts as the average so far. */
export function partialHeadline(picks, formation, style) {
  if (!picks.length) return null;
  const average = { rating: mean(picks.map((p) => p.rating)) };
  const xi = POSITIONS.flatMap((pos) => {
    const have = picks.filter((p) => p.pos === pos);
    const fill = have.length ? mean(have.map((p) => effective(p.rating))) : null;
    return Array.from({ length: FORMATIONS[formation][pos] }, (_, i) =>
      have[i] || { pos, rating: fill === null ? average.rating : unEffective(fill) });
  });
  return headline(strength(xi, formation, style));
}
const unEffective = (e) => (e >= STRENGTH.knee ? e : STRENGTH.knee - (STRENGTH.knee - e) / STRENGTH.slope);

/** A squad's best eleven for a formation, or null if it can't fill it. */
export function bestXI(squad, formation = '4-4-2') {
  const xi = [];
  for (const pos of POSITIONS) {
    const n = FORMATIONS[formation][pos];
    const best = squad.players.filter((p) => p.pos === pos).sort((a, b) => b.rating - a.rating || a.id - b.id);
    if (best.length < n) return null;
    xi.push(...best.slice(0, n));
  }
  return xi;
}
