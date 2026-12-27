import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadSquads } from '../js/squads.js';
import { newDraft, roll, reroll, pick, eligible } from '../js/draft.js';
import { playMatch, TUNING } from '../js/match.js';
import { playTournament, STAGES } from '../js/tournament.js';
import { draftXI } from '../js/calibrate.js';
import { strength, FORMATIONS } from '../js/team.js';

const squads = loadSquads(JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url))));
const side = (name, seed) => {
  const you = draftXI(squads, 'sensible', seed, '4-4-2', 'balanced');
  return { name, xi: you.xi, strength: strength(you.xi, '4-4-2') };
};

test('a draft fills the formation with eleven different players', () => {
  for (const formation of Object.keys(FORMATIONS)) {
    const { xi } = draftXI(squads, 'random', `f:${formation}`, formation, 'balanced');
    assert.equal(new Set(xi.map((p) => p.id)).size, 11);
    for (const pos of ['GK', 'DF', 'MF', 'FW']) {
      assert.equal(xi.filter((p) => p.pos === pos).length, FORMATIONS[formation][pos]);
    }
  }
});

test('a saved draft resumes with the same rolls', () => {
  const start = roll(newDraft('4-3-3', 'balanced', 'abc'), squads);
  const saved = JSON.parse(JSON.stringify(start));
  const step = (d) => roll(pick(reroll(d, squads), squads, eligible(reroll(d, squads), squads)[0].id), squads);
  assert.deepEqual(step(saved), step(start));
});

test('rerolls run out after three', () => {
  let draft = roll(newDraft('4-4-2', 'balanced', 1), squads);
  for (let i = 0; i < 3; i++) draft = reroll(draft, squads);
  assert.throws(() => reroll(draft, squads), /No rerolls/);
});

test('a match replays exactly from its seed, and level knockouts are settled', () => {
  const teams = [side('A', 'a'), side('B', 'b')];
  assert.deepEqual(playMatch(teams, 'x'), playMatch(teams, 'x'));
  let shootouts = 0;
  for (let i = 0; i < 500; i++) {
    const m = playMatch(teams, i, { knockout: true });
    assert.notEqual(m.winner, null);
    if (m.pens) {
      shootouts++;
      assert.equal(m.score[0], m.score[1]);
      assert.notEqual(m.pens[0], m.pens[1]);
    }
  }
  assert.ok(shootouts > 0);
});

test('who scores never changes the score', () => {
  const teams = [side('A', 'a'), side('B', 'b')];
  const swapped = teams.map((t) => ({ ...t, xi: t.xi.slice().reverse() }));
  for (let i = 0; i < 100; i++) assert.deepEqual(playMatch(teams, i).score, playMatch(swapped, i).score);
});

test('a run is three group games then knockouts until the first defeat', () => {
  for (let i = 0; i < 200; i++) {
    const you = draftXI(squads, 'best', `run:${i}`);
    const run = playTournament(squads, you, i);
    assert.deepEqual(run, playTournament(squads, you, i));
    assert.ok(run.matches.length >= 3 && run.matches.length <= 7);
    run.matches.forEach((m, n) => assert.equal(m.stage, STAGES[n]));
    run.matches.slice(3, -1).forEach((m) => assert.equal(m.winner, 0));
    assert.equal(run.table.length, 4);
    if (run.champions) assert.equal(run.matches.length, 7);
    if (run.perfect) assert.ok(run.matches.every((m) => m.winner === 0 && !m.pens && m.score[1] === 0));
  }
});

test('engine code never calls Math.random', () => {
  const dir = new URL('../js/', import.meta.url);
  for (const file of readdirSync(dir)) {
    assert.ok(!readFileSync(new URL(file, dir), 'utf8').includes('Math.random()'), file);
  }
  assert.ok(TUNING.shotBase > 0);
});

test('a shoot-out is 50/50 even between very unequal teams, and each score goes both ways', () => {
  const weak = side('A', 'a');
  const strong = { ...side('B', 'b'), strength: { gk: 99, def: 99, mid: 75, att: 75 } };
  weak.strength = { gk: 60, def: 75, mid: 75, att: 75 };
  let n = 0;
  let wins = 0;
  const scores = {};
  for (let i = 0; n < 20000; i++) {
    const m = playMatch([weak, strong], i, { knockout: true });
    if (!m.pens) continue;
    n++;
    wins += m.winner === 0;
    scores[m.pens.join('-')] = (scores[m.pens.join('-')] || 0) + 1;
  }
  assert.ok(Math.abs(wins / n - 0.5) < 0.015, `won ${wins / n}`);
  for (const score of ['5-4', '5-3', '4-3', '4-2']) {
    const mirror = score.split('-').reverse().join('-');
    assert.ok(Math.abs(scores[score] - scores[mirror]) / n < 0.01, `${score} ${scores[score]} v ${scores[mirror]}`);
  }
});
