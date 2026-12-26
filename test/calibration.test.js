// The balance targets. Ranges are set around what the engine measured when it
// was tuned; see DESIGN.md for how they compare with the design doc's targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadSquads } from '../js/squads.js';
import { measure } from '../js/calibrate.js';
import { FORMATIONS } from '../js/team.js';

const squads = loadSquads(JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url))));
const within = (value, lo, hi, what) => assert.ok(value >= lo && value <= hi, `${what}: ${value} not in ${lo}-${hi}`);
const RUNS = 6000;

test('random picks almost never win', () => {
  const m = measure(squads, 'random', RUNS);
  within(m.cup, 0.001, 0.04, 'cup');
  within(m.perfect, 0, 0.001, 'perfect');
});

test('sensible picks win now and then', () => {
  const m = measure(squads, 'sensible', RUNS);
  within(m.cup, 0.09, 0.18, 'cup');
  within(m.perfect, 0.001, 0.015, 'perfect');
  within(m.goalsPerGame, 2.3, 3.1, 'goals per game');
});

test('the best pick every time wins about a third', () => {
  const m = measure(squads, 'best', RUNS);
  within(m.cup, 0.29, 0.40, 'cup');
  within(m.perfect, 0.015, 0.045, 'perfect');
});

test('no formation dominates', () => {
  const cups = Object.keys(FORMATIONS).map((formation) => measure(squads, 'sensible', RUNS, { formation, style: 'balanced' }).cup);
  within(Math.max(...cups) - Math.min(...cups), 0, 0.035, 'spread of cup wins');
});
