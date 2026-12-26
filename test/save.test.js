import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSave, writeSave, emptySave, SAVE_KEY } from '../js/save.js';
import { shortName } from '../js/labels.js';
import { partialHeadline, headline, strength } from '../js/team.js';
import { draftXI } from '../js/calibrate.js';
import { playTournament } from '../js/tournament.js';
import { runStats } from '../js/stats.js';
import { loadSquads } from '../js/squads.js';

const store = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
};

test('a save comes back as it was written', () => {
  const s = store();
  const save = emptySave();
  save.setup.formation = '3-5-2';
  writeSave(s, save);
  assert.deepEqual(loadSave(s), save);
});

test('a save that cannot be read is kept, not written over', () => {
  for (const text of ['{broken', '{"v":99,"setup":{}}']) {
    const s = store();
    s.setItem(SAVE_KEY, text);
    assert.deepEqual(loadSave(s), emptySave());
    if (text.includes('99')) assert.equal(s.getItem(`${SAVE_KEY}-unread`), text);
  }
});

test('no storage still gives a game', () => {
  assert.deepEqual(loadSave(null), emptySave());
  writeSave(null, emptySave());
});

test('short names fit under a counter', () => {
  assert.equal(shortName('Pelé'), 'Pelé');
  assert.equal(shortName('Franz Beckenbauer'), 'Beckenbauer');
  assert.equal(shortName('Alfredo Di Stéfano'), 'Di Stéfano');
  assert.equal(shortName('Kim Min-jae'), 'Kim');
  assert.equal(shortName('Hyung-il Kim'), 'Kim');
});

test('the running attack and defence end on the real figures', () => {
  const squads = loadSquads(JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url))));
  const { xi } = draftXI(squads, 'random', 'partial', '4-3-3', 'attacking');
  assert.equal(partialHeadline([], '4-3-3', 'attacking'), null);
  assert.ok(partialHeadline(xi.slice(0, 3), '4-3-3', 'attacking').attack > 40);
  assert.deepEqual(partialHeadline(xi, '4-3-3', 'attacking'), headline(strength(xi, '4-3-3', 'attacking')));
});

test('run stats add up to the matches, and cope with a run saved without them', () => {
  const squads = loadSquads(JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url))));
  for (let i = 0; i < 100; i++) {
    const you = draftXI(squads, 'best', `stats:${i}`);
    const { matches } = playTournament(squads, you, i);
    const s = runStats(matches, you.xi);
    assert.equal(s.players.reduce((a, p) => a + p.goals, 0), s.scored);
    assert.ok(s.players.reduce((a, p) => a + p.assists, 0) <= s.scored);
    assert.ok(s.scored <= s.onTarget && s.onTarget <= s.shots);
    assert.ok(s.saves >= 0);
    for (const m of matches) for (const g of m.goals) assert.notEqual(g.assist, g.id);
    const old = matches.map(({ shots, onTarget, minutes, ...m }) => m);
    const before = runStats(old, you.xi);
    assert.equal(before.scored, s.scored);
    assert.equal(before.shots, null);
    assert.equal(before.players[0].assists, null);
  }
});
