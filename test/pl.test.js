import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bestXI, FORMATIONS } from '../js/team.js';

const json = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url)));
const data = json('pl.json');
const hand = json('pl-overrides.json');
const squads = data.squads.map((s) => ({
  ...s,
  players: s.players.map(([id, name, pos, starts, subs, goals, rating, from, formula]) => ({ id, name, pos, starts, subs, goals, rating, from, formula })),
}));
const find = (year, team) => squads.find((s) => s.year === year && s.team === team);
const player = (year, team, name) => find(year, team).players.find((p) => p.name === name);

test('34 seasons and 686 club seasons', () => {
  assert.equal(new Set(squads.map((s) => s.year)).size, 34);
  assert.equal(squads.length, 686);
});

test('every player has a name, a position, a rating and a known source', () => {
  for (const s of squads) {
    for (const p of s.players) {
      assert.ok(p.name && ['GK', 'DF', 'MF', 'FW'].includes(p.pos), `${s.team} ${s.year}`);
      assert.ok(Number.isInteger(p.rating) && p.rating >= 50 && p.rating <= 99, p.name);
      assert.ok(['t', 'c', 'e'].includes(p.from), p.name);
      assert.ok(p.starts + p.subs >= 1 && p.starts + p.subs <= 42, `${p.name} ${s.year}`);
    }
  }
});

test('every squad is big enough, has nobody twice and can field a team', () => {
  for (const s of squads) {
    assert.ok(s.players.length >= 18, `${s.team} ${s.year}: ${s.players.length}`);
    assert.equal(new Set(s.players.map((p) => p.id)).size, s.players.length, `${s.team} ${s.year}`);
    assert.ok(Object.keys(FORMATIONS).some((f) => bestXI(s, f)), `${s.team} ${s.year}`);
  }
});

test('well-known seasons read correctly', () => {
  assert.equal(player(2003, 'Arsenal', 'Thierry Henry').goals, 30);
  assert.equal(player(2017, 'Liverpool', 'Mohamed Salah').goals, 32);
  assert.equal(player(1994, 'Blackburn Rovers', 'Alan Shearer').goals, 34);
  assert.equal(player(2007, 'Chelsea', 'Ashley Cole').goals, 1);
  assert.equal(player(2015, 'Leicester City', 'Kasper Schmeichel').starts, 38);
  for (const [year, team, name] of [[2003, 'Arsenal', 'Thierry Henry'], [1992, 'Aston Villa', 'Paul McGrath'], [2015, 'Leicester City', 'Riyad Mahrez']]) {
    assert.ok(player(year, team, name).rating >= 90, name);
  }
});

test('nobody has goals that are really their appearances', () => {
  for (const s of squads) {
    for (const p of s.players) {
      const where = `${p.name}, ${s.team} ${s.year}`;
      if (p.pos === 'GK') assert.ok(p.goals <= 1, where);
      else if (p.pos !== 'FW' && p.goals >= 6) assert.ok(p.goals < p.starts + p.subs, where);
    }
  }
  const newcastle = (name) => player(2023, 'Newcastle United', name).goals;
  assert.deepEqual(['Nick Pope', 'Fabian Schär', 'Bruno Guimarães', 'Alexander Isak'].map(newcastle), [0, 4, 7, 21]);
});

test('substitute appearances are counted', () => {
  const games = (year, team, name) => {
    const p = player(year, team, name);
    return [p.starts, p.subs];
  };
  assert.deepEqual(games(2022, 'Liverpool', 'James Milner'), [7, 24]);
  assert.deepEqual(games(2011, 'Liverpool', 'Steven Gerrard'), [12, 6]);
  assert.deepEqual(games(2024, 'Aston Villa', 'Ross Barkley'), [3, 17]);
});

test('hand entries are applied', () => {
  for (const [year, name, rating] of hand.players) {
    const found = squads.filter((s) => s.year === year).flatMap((s) => s.players).find((p) => p.name === name);
    assert.equal(found.rating, rating, name);
  }
});

test('the data file credits its sources and licence', () => {
  assert.match(data.source, /Wikipedia/);
  assert.match(data.source, /Fjelstul/);
  assert.match(data.licence, /CC BY-SA 4\.0/);
  assert.ok(data.changes);
});
