// Plays thousands of runs to check the balance targets in the design doc.

import { hashSeed, makeRng } from './rng.js';
import { FORMATIONS, STYLES } from './team.js';
import { newDraft, roll, reroll, pick, eligible } from './draft.js';
import { playTournament } from './tournament.js';

// How each kind of player drafts.
export const DRAFTERS = {
  // Anyone who fits.
  random: (options, rng) => rng.pick(options),
  // One of the three best on offer; never rerolls.
  sensible: (options, rng) => rng.pick(options.slice(0, 3)),
  // Always the best on offer, rerolling a weak squad.
  best: (options) => options[0],
};
const REROLL_BELOW = 85;

export function draftXI(squads, kind, seed, formation, style) {
  const rng = makeRng(hashSeed('drafter', seed));
  const shape = formation || rng.pick(Object.keys(FORMATIONS));
  const look = style || rng.pick(Object.keys(STYLES));
  let draft = newDraft(shape, look, seed);
  while (draft.picks.length < 11) {
    draft = roll(draft, squads);
    let options = eligible(draft, squads).sort((a, b) => b.rating - a.rating || a.id - b.id);
    while (kind === 'best' && draft.rerolls > 0 && options[0].rating < REROLL_BELOW) {
      draft = reroll(draft, squads);
      options = eligible(draft, squads).sort((a, b) => b.rating - a.rating || a.id - b.id);
    }
    draft = pick(draft, squads, DRAFTERS[kind](options, rng).id);
  }
  return { xi: draft.picks, formation: shape, style: look };
}

export function measure(squads, kind, runs, { formation, style, seed = 'cal' } = {}) {
  const t = { cup: 0, perfect: 0, groupExit: 0, goals: 0, matches: 0, overall: 0, level: 0 };
  for (let i = 0; i < runs; i++) {
    const s = `${seed}:${kind}:${i}`;
    const you = draftXI(squads, kind, s, formation, style);
    const run = playTournament(squads, you, s);
    t.cup += run.champions;
    t.perfect += run.perfect;
    t.groupExit += run.out === 'Group';
    t.overall += you.xi.reduce((a, p) => a + p.rating, 0) / 11;
    for (const m of run.matches) {
      t.matches++;
      t.goals += m.score[0] + m.score[1];
      t.level += m.score[0] === m.score[1];
    }
  }
  return {
    cup: t.cup / runs,
    perfect: t.perfect / runs,
    groupExit: t.groupExit / runs,
    goalsPerGame: t.goals / t.matches,
    levelShare: t.level / t.matches,
    overall: t.overall / runs,
  };
}
