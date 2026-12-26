import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSquads } from '../js/squads.js';
import { bestXI, FORMATIONS } from '../js/team.js';

const json = JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url)));
const squads = loadSquads(json);
const overrides = JSON.parse(readFileSync(new URL('../data/overrides.json', import.meta.url))).players;

test('18 tournaments, 432 squads, 9,785 places', () => {
  assert.equal(new Set(squads.map((s) => s.year)).size, 18);
  assert.equal(squads.length, 432);
  assert.equal(squads.reduce((n, s) => n + s.players.length, 0), 9785);
});

test('every player has a name, a position and a rating from 50 to 99', () => {
  for (const s of squads) {
    for (const p of s.players) {
      assert.ok(p.name && !p.name.includes('not applicable'), `${s.team} ${s.year}`);
      assert.ok(['GK', 'DF', 'MF', 'FW'].includes(p.pos));
      assert.ok(Number.isInteger(p.rating) && p.rating >= 50 && p.rating <= 99, p.name);
    }
  }
});

test('nobody appears twice in one squad', () => {
  for (const s of squads) assert.equal(new Set(s.players.map((p) => p.id)).size, s.players.length, `${s.team} ${s.year}`);
});

test('hand corrections are applied', () => {
  for (const [year, code, name, rating] of overrides) {
    const player = squads.find((s) => s.year === year && s.code === code).players.find((p) => p.name === name);
    assert.equal(player.rating, rating, `${name} ${year}`);
    assert.notEqual(player.formula, undefined);
  }
});

test('every squad can field a team in at least one formation', () => {
  for (const s of squads) assert.ok(Object.keys(FORMATIONS).some((f) => bestXI(s, f)), `${s.team} ${s.year}`);
});

test('the data file credits its source and licence', () => {
  assert.match(json.source, /Fjelstul/);
  assert.match(json.licence, /CC BY-SA 4\.0/);
  assert.ok(json.changes);
});
