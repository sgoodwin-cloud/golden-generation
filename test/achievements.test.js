import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { achievements, justEarned, rerollsUsed } from '../js/achievements.js';
import { finishRun } from '../js/history.js';
import { emptySave } from '../js/save.js';
import { newDraft, roll, reroll, pick, eligible } from '../js/draft.js';
import { playTournament } from '../js/tournament.js';
import { loadSquads } from '../js/squads.js';
import { makeRng } from '../js/rng.js';

const squads = loadSquads(JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url))));
const find = (list, id) => list.find((a) => a.id === id);

/** A real draft and tournament, taking the best player and rerolling at random. */
function played(seed) {
  const rng = makeRng(seed + 1);
  let d = roll(newDraft('4-4-2', 'balanced', seed), squads);
  while (d.picks.length < 11) {
    if (d.rerolls && rng.chance(0.2)) d = reroll(d, squads);
    else {
      const best = eligible(d, squads).sort((a, b) => b.rating - a.rating)[0];
      d = roll(pick(d, squads, best.id), squads);
    }
  }
  return { seed, mode: 'classic', match: 0, done: false, draft: d,
    result: playTournament(squads, { xi: d.picks, formation: d.formation, style: d.style }, seed) };
}

test('rerolls are recorded, and worked out from the seed for older runs', () => {
  const save = emptySave();
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    save.run = played(i);
    finishRun(save);
    const { rerolls, ...old } = save.history[i];
    assert.equal(rerolls, 3 - save.run.draft.rerolls);
    assert.equal(rerollsUsed(old, squads), rerolls);
    seen.add(rerolls);
  }
  assert.ok(seen.size > 2, 'the test covers several counts');
  assert.equal(rerollsUsed({ ...save.history[0], rerolls: undefined, seed: 12345 }, squads), null);
});

const xi = (more = {}) => Array.from({ length: 11 }, (_, id) =>
  ({ id, name: `Player ${id}`, pos: 'MF', rating: 80, code: 'ENG', year: 1966, ...more }));
const match = (score, more = {}) => ({ stage: 'Group', opponent: 'West Germany 1974', score, pens: null, winner: score[0] > score[1] ? 0 : score[0] < score[1] ? 1 : null,
  goals: Array.from({ length: score[0] }, (_, i) => [i % 11, 10 + i, null]), ...more });
const run = (more = {}) => ({ at: '2026-12-27T12:00:00Z', mode: 'classic', formation: '4-4-2', style: 'balanced', rerolls: 1, seed: 1,
  xi: xi(), matches: [match([1, 0])], champions: false, perfect: false, out: 'Group', conceded: 0, ...more });

test('collections list what is done and what is missing', () => {
  const list = achievements([run({ champions: true, out: null })], squads);
  const tactician = find(list, 'tactician');
  assert.deepEqual(tactician.parts.map((p) => [p.done.length, p.missing.length]), [[1, 6], [1, 2]]);
  assert.equal(tactician.have, 2);
  assert.equal(tactician.total, 10);
  assert.deepEqual(find(list, 'globetrotter').parts[0].done.map((c) => c.name), ['England']);
  assert.deepEqual(find(list, 'traveller').parts[0].done.map((c) => c.name), ['1966']);
  assert.equal(find(list, 'traveller').total, 18);
  // West Germany counts as Germany.
  assert.deepEqual(find(list, 'giantkiller').parts[0].done.map((c) => c.name), ['Germany']);
  assert.equal(find(achievements([], squads), 'globetrotter').have, 0);
});

test('every opponent the game can draw counts towards Giant killer', () => {
  const all = [...new Set(squads.map((s) => `${s.team} ${s.year}`))];
  const list = achievements([run({ matches: all.map((opponent) => match([1, 0], { opponent })) })], squads);
  assert.equal(find(list, 'giantkiller').parts[0].missing.length, 0);
  assert.ok(find(list, 'giantkiller').earned);
});

test('single-run achievements', () => {
  const earned = (r) => achievements([r], squads).filter((a) => a.earned && a.group !== 'milestone').map((a) => a.id);
  assert.deepEqual(earned(run()), []);
  assert.deepEqual(earned(run({ champions: true, perfect: true, mode: 'memory', rerolls: 0, out: null,
    xi: xi({ rating: 70 }).map((p, i) => ({ ...p, code: `C${i}` })),
    matches: [match([1, 1], { pens: [5, 4], winner: 0 }), match([0, 0], { pens: [3, 1], winner: 0 })] })),
  ['golden', 'underdogs', 'norerolls', 'byheart', 'oneera', 'united', 'nerves']);
  const haul = match([8, 0], { goals: Array.from({ length: 8 }, (_, i) => [i < 5 ? 0 : 1, i + 1, null]) });
  assert.deepEqual(earned(run({ matches: [haul] })), ['matchball', 'demolition', 'five']);
  assert.deepEqual(earned(run({ out: 'Final', matches: [match([1, 1], { stage: 'Final', pens: [3, 4], winner: 1 })] })), ['heartbreak']);
  // The deciding goal is the one that passes their total, not just any late one.
  assert.deepEqual(earned(run({ matches: [match([2, 1], { goals: [[0, 20, null], [1, 90, null]] })] })), ['death']);
  assert.deepEqual(earned(run({ matches: [match([3, 1], { goals: [[0, 20, null], [1, 40, null], [2, 93, null]] })] })), []);
});

test('milestones unlock in the run that reaches them', () => {
  const history = Array.from({ length: 10 }, () => run({ champions: true }));
  const list = achievements(history, squads);
  assert.equal(find(list, 'runs-0').earned.index, 9);
  assert.equal(find(list, 'cups-0').earned.index, 0);
  assert.equal(find(list, 'cups-1').earned.index, 9);
  assert.equal(find(list, 'goals-0').have, 10);
  assert.deepEqual(justEarned(list, history).map((a) => a.id), ['runs-0', 'cups-1']);
});
