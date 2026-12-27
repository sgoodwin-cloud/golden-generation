import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptySave, loadSave, writeSave, SAVE_KEY } from '../js/save.js';
import { finishRun, matchesOf, records, ranking, goalsScored, squadRating } from '../js/history.js';
import { runStats } from '../js/stats.js';
import { shareText, APP_URL } from '../js/share.js';
import { draftXI } from '../js/calibrate.js';
import { playTournament } from '../js/tournament.js';
import { loadSquads } from '../js/squads.js';

const squads = loadSquads(JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url))));
const store = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
};
const played = (i) => {
  const you = draftXI(squads, 'best', `history:${i}`);
  const picks = you.xi.map((p) => ({ ...p, team: 'Somewhere', code: 'ENG', year: 1966, shirt: 1 }));
  return {
    seed: i, mode: 'classic', match: 0, done: false,
    draft: { formation: you.formation, style: you.style, picks },
    result: playTournament(squads, you, i),
  };
};

test('a finished run goes into the history once, and only after kick-off', () => {
  const save = emptySave();
  assert.equal(finishRun(save), false);
  save.run = { ...played(1), result: null };
  assert.equal(finishRun(save), false);
  save.run = played(1);
  assert.equal(finishRun(save), true);
  assert.equal(finishRun(save), false);
  assert.equal(save.history.length, 1);
});

test('a record shows the same stats as the run did', () => {
  for (let i = 0; i < 50; i++) {
    const save = emptySave();
    save.run = played(i);
    finishRun(save);
    const r = save.history[0];
    const live = runStats(save.run.result.matches, save.run.draft.picks);
    const back = runStats(matchesOf(r), r.xi);
    const { biggestWin: a, fastest: b, latest: c, ...one } = live;
    const { biggestWin: d, fastest: e, latest: f, ...two } = back;
    assert.deepEqual(two, one);
    assert.equal(e?.minute, b?.minute);
    assert.equal(f?.name, c?.name);
    assert.deepEqual(d?.score, a?.score);
    assert.ok(JSON.stringify(r).length < 4000, 'a record stays small');
  }
});

test('records are worked out from every run', () => {
  const save = emptySave();
  for (let i = 0; i < 40; i++) {
    save.run = played(i);
    finishRun(save);
  }
  const x = records(save.history);
  assert.equal(x.runs, 40);
  assert.equal(x.cups, save.history.filter((r) => r.champions).length);
  assert.equal(x.players.reduce((a, p) => a + p.goals, 0), save.history.reduce((a, r) => a + goalsScored(r), 0));
  assert.equal(x.players.reduce((a, p) => a + p.runs, 0), 40 * 11);
  assert.equal(new Set(x.players.map((p) => p.id)).size, x.players.length);
  for (const by of ['goals', 'assists', 'runs']) {
    const top = ranking(x.players, by);
    assert.equal(top.length, 20);
    assert.equal(top[0][by], Math.max(...x.players.map((p) => p[by])));
    assert.ok(top.every((p, i) => !i || top[i - 1][by] >= p[by]));
  }
  assert.equal(records([]).best, null);
});

test('squad ratings: average, highest, lowest and what wins the cup', () => {
  const run = (rating, champions) => ({ xi: Array.from({ length: 11 }, (_, id) => ({ id, name: `${id}`, rating })), matches: [], champions });
  const history = [run(80, false), run(90, true), run(70, false), run(86, true), run(90, false)];
  const s = records(history).rating;
  assert.equal(s.average, 83.2);
  assert.equal(s.winners, 88);
  assert.equal(s.others, 80);
  assert.equal(s.highest, history[1], 'level squads: the earlier one keeps the spot');
  assert.equal(s.lowest, history[2]);
  assert.equal(records([run(80, false)]).rating.winners, null);
  assert.equal(squadRating([{ rating: 80 }, { rating: 85 }]), 82.5);
});

test('level players share a rank, and anyone on nothing is left out', () => {
  const p = (name, goals, assists = 0) => ({ name, goals, assists, runs: 1 });
  const top = ranking([p('D', 0), p('C', 2), p('B', 5), p('A', 2, 1)], 'goals');
  assert.deepEqual(top.map((x) => `${x.rank} ${x.name}`), ['1 B', '2 A', '2 C']);
});

test('a prototype save is upgraded, keeping its finished run', () => {
  const s = store();
  const run = { ...played(3), done: true };
  s.setItem(SAVE_KEY, JSON.stringify({ v: 1, setup: { formation: '3-5-2', style: 'balanced', mode: 'memory' }, run }));
  const save = loadSave(s);
  assert.equal(save.v, 2);
  assert.equal(save.setup.formation, '3-5-2');
  assert.equal(save.history.length, 1);
  assert.equal(save.run.done, true);
  writeSave(s, save);
  assert.equal(loadSave(s).history.length, 1);
});

test('a prototype save with a run in progress keeps it', () => {
  const s = store();
  const run = played(4);
  s.setItem(SAVE_KEY, JSON.stringify({ v: 1, setup: {}, run }));
  const save = loadSave(s);
  assert.deepEqual(save.history, []);
  assert.equal(save.run.done, false);
});

test('the share message has the result, the link and both sets of steps', () => {
  const save = emptySave();
  save.run = played(5);
  finishRun(save);
  const r = save.history[0];
  const text = shareText({ ...r, matches: matchesOf(r) });
  for (const bit of [APP_URL, 'iPhone', 'Android', 'My XI']) assert.ok(text.includes(bit));
  assert.ok(!text.includes('undefined'));
  assert.ok(shareText(null).includes(APP_URL));
});
