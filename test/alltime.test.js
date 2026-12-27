import test from 'node:test';
import assert from 'node:assert/strict';
import { allTimeStats, winRates, POINTS } from '../js/alltime.js';
import { FORMATIONS } from '../js/team.js';

const SHAPE = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW'];
const xi = (swap = {}) => SHAPE.map((pos, i) => ({ id: swap[i] ?? i, name: `P${swap[i] ?? i}`, pos, code: 'ENG' }));
const match = (stage, opponent, score, goals = [], winner = score[0] > score[1] ? 0 : score[0] < score[1] ? 1 : null) =>
  ({ stage, opponent, score, goals, winner });
const run = (champions, matches, { formation = '4-3-3', style = 'balanced', swap } = {}) =>
  ({ champions, formation, style, xi: xi(swap), matches });

test('nothing to show before the first run', () => {
  assert.equal(allTimeStats([]), null);
});

test('all-time XI: points for goals, assists, wins and clean sheets, in the usual formation', () => {
  const history = [
    run(true, [match('Final', 'Brazil 1970', [2, 0], [[8, 10, 5], [8, 50, null]])]),
    // A second forward in another run, who scores less.
    run(false, [match('Group', 'Italy 1982', [1, 1], [[99, 20, 5]])], { swap: { 8: 99 } }),
  ];
  const { formation, xi: best } = allTimeStats(history).allTime;
  assert.equal(formation, '4-3-3');
  for (const [pos, n] of Object.entries(FORMATIONS[formation])) assert.equal(best.filter((p) => p.pos === pos).length, n);
  const by = new Map(best.map((p) => [p.id, p]));
  assert.equal(by.get(8).points, 2 * POINTS.goal + POINTS.win);
  assert.equal(by.get(5).points, 2 * POINTS.assist + POINTS.win + POINTS.cleanSheet.MF);
  assert.equal(by.get(0).points, POINTS.win + POINTS.cleanSheet.GK);
  assert.ok(!by.has(99) || best.filter((p) => p.pos === 'FW').length === 3);
});

test('lucky charm needs three runs and a cup', () => {
  const m = [match('Group', 'Peru 1978', [0, 0])];
  assert.deepEqual(allTimeStats([run(true, m), run(true, m)]).charms, []);
  const charms = allTimeStats([run(true, m), run(true, m), run(false, m, { swap: { 0: 50 } })]).charms;
  assert.ok(!charms.some((c) => c.name === 'P0' || c.name === 'P50'), 'two runs is not enough');
  const three = allTimeStats([run(true, m), run(true, m), run(false, m)]).charms;
  assert.equal(three[0].runs, 3);
  assert.equal(three[0].cups, 2);
});

test('partnerships count one player setting up another', () => {
  const goals = [[8, 1, 5], [8, 2, 5], [5, 3, 8], [9, 4, null]];
  const p = allTimeStats([run(false, [match('Group', 'Peru 1978', [4, 0], goals)])]).partnerships;
  assert.deepEqual(p, [{ from: 'P5', to: 'P8', goals: 2 }, { from: 'P8', to: 'P5', goals: 1 }]);
});

test('bogey team is the country that puts you out most, whichever year', () => {
  const history = [
    run(false, [match('Group', 'Spain 2010', [0, 1]), match('Group', 'Spain 2010', [0, 1]), match('Group', 'Spain 2010', [0, 1])]),
    run(false, [match('Final', 'West Germany 1974', [0, 1])]),
    run(false, [match('Group', 'Chile 1962', [3, 0]), match('Semi-final', 'West Germany 1990', [1, 1], [], 1)]),
  ];
  const o = allTimeStats(history).opponents;
  assert.equal(o.bogey.team, 'West Germany');
  assert.equal(o.bogey.knockouts, 2);
  assert.equal(o.favourite.team, 'Chile');
  assert.equal(o.table[0].team, 'Spain');
});

test('win rates by formation, style and both', () => {
  const win = [match('Group', 'Peru 1978', [1, 0])];
  const loss = [match('Group', 'Peru 1978', [0, 1])];
  const history = [
    run(true, win, { formation: '4-3-3', style: 'attacking' }),
    run(false, loss, { formation: '4-3-3', style: 'defensive' }),
    run(false, loss, { formation: '5-3-2', style: 'defensive' }),
  ];
  const f = winRates(history, 'formation');
  assert.deepEqual(f.map((r) => [r.name, r.runs, r.cups, r.matchRate]), [['4-3-3', 2, 1, 0.5], ['5-3-2', 1, 0, 0]]);
  assert.equal(winRates(history, 'style')[0].name, 'attacking');
  assert.equal(winRates(history, 'both').length, 3);
});
