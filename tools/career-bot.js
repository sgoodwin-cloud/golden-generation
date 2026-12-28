// A stand-in player for balance checks. 'sharp' drafts and signs the best it can
// every time; 'casual' drafts from the best three and signs only half the time.

import { makeRng, hashSeed } from '../js/rng.js';
import * as career from '../js/career.js';
import { FORMATIONS } from '../js/team.js';

function signBest(c, squads) {
  const offers = career.offered(c, squads).sort((a, b) => b.rating - a.rating);
  for (const p of offers) {
    const mine = career.lineup(c).filter((x) => x.pos === p.pos).sort((a, b) => a.rating - b.rating);
    if (p.rating <= mine[0].rating + 1) continue;
    // Make room by selling the weakest spare players.
    const spare = () => c.squad.filter((x) => !career.lineup(c).includes(x) && career.canRelease(c, x.id))
      .sort((a, b) => a.rating - b.rating)[0];
    let why = career.blocked(c, p);
    while (why && why !== 'Not enough in the bank' && spare()) {
      career.release(c, spare().id);
      why = career.blocked(c, p);
    }
    // Or the man he replaces, if the wage budget is what stops it.
    if (why === 'Over the wage budget'
      && career.wageBill(c) - career.wage(mine[0].rating) + career.wage(p.rating) <= career.wageCap(c)
      && career.feeFor(c, p.rating) <= c.bank + career.salePrice(mine[0].rating)
      && c.squad.length > 11) {
      if (career.canRelease(c, mine[0].id)) career.release(c, mine[0].id);
      why = career.blocked(c, p);
    }
    if (!why) { career.sign(c, squads, p.id); return; }
  }
}

function pickTrainees(c, squads) {
  const room = (p) => career.potential(squads, p) - p.rating;
  c.focus = [...career.lineup(c)].sort((a, b) => room(b) - room(a)).filter((p) => !p.loan).slice(0, career.focusPlaces(c)).map((p) => p.id);
}

export function playCareer(squads, seed, skill, seasons = 30) {
  const rng = makeRng(hashSeed('bot', seed));
  const c = career.newCareer({ name: 'Bot FC', colours: 0, formation: rng.pick(Object.keys(FORMATIONS)), seed });
  career.draftRoll(c, squads);
  while (c.draft) {
    const options = career.draftEligible(c, squads);
    options.sort((a, b) => b.rating - a.rating);
    const choice = skill === 'sharp' ? options[0] : rng.pick(options.slice(0, 3));
    career.draftPick(c, squads, choice.id);
  }
  while (c.history.length < seasons) {
    if (c.phase === 'ended') {
      if (c.history.at(-1).outcome === 'champions') break;
      // Spend on upgrades, keeping enough back to sign somebody.
      if (skill === 'sharp' || rng.chance(0.5)) {
        for (const key of ['ground', 'stadium', 'scouting']) {
          if (career.upgradeCost(c, key) !== null && career.upgradeCost(c, key) <= c.bank - 250) career.buyUpgrade(c, key);
        }
      }
      const options = c.perkOffer.keys;
      const liked = ['loan', 'midfield', 'attack', 'defence', 'wages', 'keeper', 'dressing', 'academy', 'fees'];
      career.choosePerk(c, skill === 'sharp' ? liked.find((k) => options.includes(k)) : rng.pick(options));
      career.nextSeason(c, squads);
      if (skill === 'sharp') pickTrainees(c, squads);
    }
    career.playRound(c, squads);
    if (c.offer && (skill === 'sharp' || rng.chance(0.5))) signBest(c, squads);
  }
  return c;
}

export function simulate(squads, runs, skill) {
  const titles = [];
  const first = { up: 0, down: 0 };
  let downs = 0;
  let total = 0;
  for (let i = 0; i < runs; i++) {
    const c = playCareer(squads, i + 1, skill);
    total += c.history.length;
    downs += c.history.filter((h) => h.outcome === 'down').length;
    if (c.history[0].outcome === 'up') first.up++;
    const t = c.history.findIndex((h) => h.outcome === 'champions');
    titles.push(t < 0 ? Infinity : t + 1);
  }
  titles.sort((a, b) => a - b);
  const at = (q) => titles[Math.floor(q * (runs - 1))];
  return {
    median: at(0.5), quick: at(0.1), slow: at(0.9),
    wonBy30: titles.filter(Number.isFinite).length / runs,
    upFirstSeason: first.up / runs,
    relegationsPerCareer: downs / runs,
    seasons: total / runs,
  };
}
