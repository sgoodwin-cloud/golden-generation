// Match engine, adapted from Grassroots Manager: one tick per minute.
//
// Each minute one side has the ball (midfield against midfield). That side may
// shoot (attack against defence), the shot may be on target, and it may go in
// (attack against keeper). One seeded stream decides the score and another
// picks the scorers, so changing who gets the goals never changes a result.

import { hashSeed, makeRng } from './rng.js';

export const TUNING = {
  possessionK: 0.028,
  shotBase: 0.196, // chance of a shot per minute on the ball, even teams
  shotK: 0.059,
  onTargetBase: 0.36,
  onTargetK: 0.017,
  goalBase: 0.24, // chance an on-target shot beats the keeper, even teams
  goalK: 0.046,
  penaltyBase: 0.76,
  penaltyK: 0.004,
};

const SCORER_WEIGHT = { GK: 0, DF: 0.3, MF: 1, FW: 3 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const chance = (base, k, gap, lo, hi) => clamp(base * Math.exp(k * gap), lo, hi);
const scorerWeight = (p) => SCORER_WEIGHT[p.pos] * (p.rating - 40) ** 2;

function play(teams, from, to, rng, credit, score, goals) {
  const [a, b] = teams;
  const ball = 1 / (1 + Math.exp(-TUNING.possessionK * (a.strength.mid - b.strength.mid)));
  for (let minute = from; minute <= to; minute++) {
    const side = rng.next() < ball ? 0 : 1;
    const us = teams[side].strength;
    const them = teams[1 - side].strength;
    if (rng.next() >= chance(TUNING.shotBase, TUNING.shotK, us.att - them.def, 0.02, 0.7)) continue;
    if (rng.next() >= chance(TUNING.onTargetBase, TUNING.onTargetK, us.att - them.def, 0.08, 0.75)) continue;
    if (rng.next() >= chance(TUNING.goalBase, TUNING.goalK, us.att - them.gk, 0.04, 0.75)) continue;
    score[side]++;
    const scorer = credit.weighted(teams[side].xi, teams[side].xi.map(scorerWeight));
    goals.push({ minute, side, id: scorer.id, name: scorer.name });
  }
}

// Best takers first, keeper last. Five kicks each, then sudden death.
function shootout(teams, rng) {
  const takers = teams.map((t) =>
    t.xi.slice().sort((x, y) => scorerWeight(y) - scorerWeight(x) || y.rating - x.rating));
  const pens = [0, 0];
  const kick = (side, i) => {
    const taker = takers[side][i % takers[side].length];
    const p = chance(TUNING.penaltyBase, TUNING.penaltyK, taker.rating - teams[1 - side].strength.gk, 0.5, 0.92);
    if (rng.next() < p) pens[side]++;
  };
  for (let i = 0; i < 5; i++) {
    for (const side of [0, 1]) {
      kick(side, i);
      const left = [5 - i - 1, 5 - i - (side === 1 ? 1 : 0)];
      if (pens[0] > pens[1] + left[1] || pens[1] > pens[0] + left[0]) return pens;
    }
  }
  for (let i = 5; pens[0] === pens[1]; i++) {
    kick(0, i);
    kick(1, i);
  }
  return pens;
}

/**
 * teams: two of { name, xi, strength }. A knockout match that is level goes to
 * extra time and then penalties.
 */
export function playMatch(teams, seed, { knockout = false } = {}) {
  const rng = makeRng(hashSeed('match', seed));
  const credit = makeRng(hashSeed('credit', seed));
  const score = [0, 0];
  const goals = [];
  play(teams, 1, 90, rng, credit, score, goals);
  let extraTime = false;
  let pens = null;
  if (knockout && score[0] === score[1]) {
    extraTime = true;
    play(teams, 91, 120, rng, credit, score, goals);
    if (score[0] === score[1]) pens = shootout(teams, rng);
  }
  const winner = score[0] !== score[1] ? (score[0] > score[1] ? 0 : 1)
    : pens ? (pens[0] > pens[1] ? 0 : 1) : null;
  return { score, goals, extraTime, pens, winner };
}
