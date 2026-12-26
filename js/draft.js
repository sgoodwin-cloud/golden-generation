// The draft: roll a squad, take one player who fits an empty position, repeat
// until there is an eleven. Plain data in and out, so a draft can be saved and
// resumed with the same rolls to come.

import { hashSeed, makeRng } from './rng.js';
import { FORMATIONS } from './team.js';

export const REROLLS = 3;

export function newDraft(formation, style, seed) {
  return {
    formation, style, rerolls: REROLLS, picks: [], rolled: [],
    rngState: hashSeed('draft', seed), current: null,
  };
}

export function openSlots(draft) {
  const open = { ...FORMATIONS[draft.formation] };
  for (const p of draft.picks) open[p.pos]--;
  return open;
}

/** Players in the rolled squad who can be taken now. */
export function eligible(draft, squads) {
  if (draft.current === null) return [];
  const open = openSlots(draft);
  const taken = new Set(draft.picks.map((p) => p.id));
  return squads[draft.current].players.filter((p) => open[p.pos] > 0 && !taken.has(p.id));
}

/** Draw the next squad. A squad is never drawn twice, or if nobody in it fits. */
export function roll(draft, squads) {
  if (draft.picks.length === 11) return draft;
  const rng = makeRng(draft.rngState);
  let next;
  do {
    do next = rng.int(0, squads.length - 1);
    while (draft.rolled.includes(next));
  } while (!eligible({ ...draft, current: next }, squads).length);
  return { ...draft, current: next, rolled: [...draft.rolled, next], rngState: rng.state };
}

export function reroll(draft, squads) {
  if (draft.rerolls < 1) throw new Error('No rerolls left');
  return roll({ ...draft, rerolls: draft.rerolls - 1 }, squads);
}

export function pick(draft, squads, id) {
  const player = eligible(draft, squads).find((p) => p.id === id);
  if (!player) throw new Error(`Player ${id} can't be picked`);
  const squad = squads[draft.current];
  const taken = { ...player, team: squad.team, code: squad.code, year: squad.year };
  return { ...draft, picks: [...draft.picks, taken], current: null };
}
