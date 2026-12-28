import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as career from '../js/career.js';
import { loadCareers, writeCareers, emptyCareers, migrateCareers, CAREER_KEY } from '../js/career-save.js';
import { achievements, unlock, leaders } from '../js/career-record.js';
import { loadPl } from '../js/pl-squads.js';
import { playCareer, simulate } from '../tools/career-bot.js';

const squads = loadPl(JSON.parse(readFileSync(new URL('../data/pl.json', import.meta.url))));

function drafted(seed = 1, formation = '4-4-2') {
  const c = career.newCareer({ name: 'Test FC', colours: 0, formation, seed });
  career.draftRoll(c, squads);
  while (c.draft) {
    const best = career.draftEligible(c, squads).sort((a, b) => b.rating - a.rating)[0];
    career.draftPick(c, squads, best.id);
  }
  return c;
}
const copy = (c) => JSON.parse(JSON.stringify(c));

test('the first XI is eleven modest players in the formation, in the bottom division', () => {
  const c = drafted();
  assert.equal(c.squad.length, 11);
  assert.ok(c.squad.every((p) => p.rating <= career.RULES.draftLimit));
  assert.equal(new Set(c.squad.map((p) => p.id)).size, 11);
  assert.equal(c.division, 4);
  assert.equal(career.lineup(c).length, 11);
  assert.ok(career.wageBill(c) <= career.wageCap(c));
});

test('everyone plays everyone once', () => {
  const met = new Set();
  for (let round = 0; round < 7; round++) {
    const games = career.fixtures(round);
    assert.equal(new Set(games.flat()).size, 8);
    for (const g of games) met.add([...g].sort().join('-'));
  }
  assert.equal(met.size, 28);
});

test('rivals are seven different clubs with none of your players', () => {
  const c = drafted(7);
  const yours = new Set(c.squad.map((p) => p.id));
  const names = new Set();
  for (let n = 1; n <= 7; n++) {
    const r = career.rival(c, squads, n);
    names.add(r.name);
    assert.ok(r.squad.players.every((p) => !yours.has(p.id)));
  }
  assert.equal(names.size, 7);
});

test('a season has seven rounds, a full table and a result', () => {
  const c = drafted(3);
  for (let i = 0; i < 7; i++) career.playRound(c, squads);
  assert.equal(c.phase, 'ended');
  const rows = career.table(c, squads);
  assert.ok(rows.every((r) => r.p === 7));
  assert.equal(c.history.length, 1);
  assert.equal(c.history[0].pos, rows.findIndex((r) => r.n === 0) + 1);
  assert.equal(c.squad.reduce((a, p) => a + p.apps, 0), 77);
  assert.equal(c.squad.reduce((a, p) => a + p.goals, 0), c.history[0].gf);
  assert.throws(() => career.playRound(c, squads));
  assert.throws(() => career.nextSeason(c, squads), /perk/);
  career.choosePerk(c, c.perkOffer.keys[0]);
  career.nextSeason(c, squads);
  assert.equal(c.season, 2);
  assert.equal(c.phase, 'season');
});

test('a career carries on the same after being saved and reloaded', () => {
  const a = drafted(11);
  career.playRound(a, squads);
  const b = copy(a);
  career.playRound(a, squads);
  career.playRound(b, squads);
  assert.deepEqual(a, b);
});

test('signing costs a fee, respects the limits and only follows a win', () => {
  let c = null;
  for (let seed = 1; !c; seed++) {
    const t = drafted(seed);
    career.playRound(t, squads);
    if (t.offer) c = t;
    else assert.ok(t.last.score[0] <= t.last.score[1]);
  }
  const offers = career.offered(c, squads);
  assert.equal(offers.length, 3);
  assert.equal(career.blocked({ ...c, bank: 0 }, offers[0]), 'Not enough in the bank');
  c.bank = 100000;
  c.division = 1;
  const before = c.bank;
  career.sign(c, squads, offers[0].id);
  assert.equal(c.bank, before - career.fee(offers[0].rating));
  assert.equal(c.squad.length, 12);
  assert.equal(c.offer, null);
  assert.equal(career.lineup(c).length, 11);
});

test('you can’t sell a player you need, and selling a spare pays half', () => {
  const c = drafted();
  const keeper = c.squad.find((p) => p.pos === 'GK');
  assert.equal(career.canRelease(c, keeper.id), false);
  c.squad.push({ ...keeper, id: 1, rating: 60 });
  const bank = c.bank;
  career.release(c, keeper.id);
  assert.equal(c.bank, bank + career.salePrice(keeper.rating));
  assert.equal(career.lineup(c).length, 11);
});

test('three slots are saved apart from quick play, and nothing unreadable is lost', () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const save = loadCareers(storage);
  assert.deepEqual(save, emptyCareers());
  save.slots[1] = drafted();
  writeCareers(storage, save);
  assert.deepEqual(loadCareers(storage).slots[1], copy(save.slots[1]));
  assert.deepEqual([...box.keys()], [CAREER_KEY]);
  box.set(CAREER_KEY, '{"v":99}');
  assert.deepEqual(loadCareers(storage), emptyCareers());
  assert.equal(box.get(`${CAREER_KEY}-unread`), '{"v":99}');
});

test('training improves those who played, never past their best season, and wages stay put', () => {
  const c = drafted(3);
  const keen = c.squad.find((p) => career.potential(squads, p) >= p.rating + 2);
  career.toggleFocus(c, keen.id);
  const before = new Map(c.squad.map((p) => [p.id, p.rating]));
  const bill = career.wageBill(c);
  for (let i = 0; i < 7; i++) { c.offer = null; career.playRound(c, squads); }
  for (const p of c.squad) {
    assert.ok(p.rating >= before.get(p.id) && p.rating <= career.potential(squads, p));
    assert.equal(p.seasonApps, 0);
  }
  assert.equal(c.squad.find((p) => p.id === keen.id).rating, before.get(keen.id) + 2);
  assert.equal(career.wageBill(c), bill);
});

test('only three get extra training', () => {
  const c = drafted();
  for (const p of c.squad.slice(0, 3)) career.toggleFocus(c, p.id);
  assert.throws(() => career.toggleFocus(c, c.squad[3].id));
  career.toggleFocus(c, c.squad[0].id);
  assert.equal(c.focus.length, 2);
});

test('upgrades are bought between seasons and do what they say', () => {
  const c = drafted(3);
  c.bank = 100000;
  assert.throws(() => career.buyUpgrade(c, 'ground'));
  for (let i = 0; i < 7; i++) career.playRound(c, squads);
  const bank = c.bank;
  career.buyUpgrade(c, 'scouting');
  assert.equal(c.bank, bank - career.RULES.upgradeCosts[0]);
  for (let i = 0; i < 2; i++) career.buyUpgrade(c, 'scouting');
  assert.equal(career.upgradeCost(c, 'scouting'), null);
  assert.throws(() => career.buyUpgrade(c, 'scouting'));
  career.choosePerk(c, c.perkOffer.keys[0]);
  career.nextSeason(c, squads);
  while (!c.offer && c.phase === 'season') career.playRound(c, squads);
  if (c.offer) assert.equal(career.offered(c, squads).length, 6);
});

test('a version 1 career is upgraded, not wiped', () => {
  const c = drafted(3);
  career.playRound(c, squads);
  career.playRound(c, squads);
  const old = copy(c);
  for (const k of ['upgrades', 'focus', 'trained', 'perks', 'perkOffer', 'perkSeason', 'loan', 'record', 'awards', 'news']) delete old[k];
  for (const p of old.squad) { delete p.signedAt; delete p.seasonApps; }
  const up = migrateCareers({ v: 1, slots: [old, null, null] });
  assert.equal(up.v, 4);
  assert.equal(up.slots[0].squad.find((p) => p.apps === 2).seasonApps, 2);
  assert.equal(career.wageBill(up.slots[0]), career.wageBill(c));
  career.playRound(up.slots[0], squads);
});

test('team-mates link, more from the same season, up to the limit', () => {
  const c = drafted();
  const at = (team, year, i) => Object.assign(c.squad[i], { team, year });
  c.squad.forEach((p, i) => at(`Club ${i}`, 2000, i));
  assert.ok([...career.linkBonus(c).values()].every((v) => v === 0));
  const plain = career.yourStrength(c);
  const [a, b, d] = career.lineup(c).filter((p) => p.pos === 'MF');
  Object.assign(a, { team: 'X', year: 2000 });
  Object.assign(b, { team: 'X', year: 2000 });
  Object.assign(d, { team: 'X', year: 2005 });
  const links = career.linkBonus(c);
  assert.deepEqual([a, b, d].map((p) => links.get(p.id)), [3, 3, 2]);
  assert.ok(career.yourStrength(c).mid > plain.mid);
  c.perks.push('dressing');
  assert.equal(career.linkBonus(c).get(a.id), 6);
});

test('perks last and change what they say they change', () => {
  const c = drafted();
  const before = { s: career.yourStrength(c), cap: career.wageCap(c), fee: career.feeFor(c, 80) };
  c.perks.push('attack', 'wages', 'fees', 'academy');
  assert.equal(career.yourStrength(c).att, before.s.att + 1);
  assert.ok(career.wageCap(c) > before.cap);
  assert.ok(career.feeFor(c, 80) < before.fee);
  assert.ok(career.feeFor(c, 80) > career.salePrice(80));
  assert.equal(career.focusPlaces(c), 4);
});

test('a loan player arrives for one season, costs no wage and goes back', () => {
  let c = null;
  for (let seed = 1; !c; seed++) {
    const t = drafted(seed);
    for (let i = 0; i < 7; i++) career.playRound(t, squads);
    if (t.perkOffer.loan) c = t;
  }
  const star = c.perkOffer.loan;
  assert.ok(star.rating > Math.max(...c.squad.map((p) => p.rating)));
  assert.ok(!c.offer?.ids.includes(star.id));
  const bill = career.wageBill(c);
  career.choosePerk(c, 'loan');
  career.nextSeason(c, squads);
  assert.equal(c.squad.length, 12);
  assert.equal(career.wageBill(c), bill);
  assert.ok(career.lineup(c).some((p) => p.id === star.id));
  assert.equal(career.canRelease(c, star.id), false);
  for (let i = 0; i < 7; i++) { c.offer = null; career.playRound(c, squads); }
  assert.ok(!c.squad.some((p) => p.id === star.id));
  assert.equal(career.lineup(c).length, 11);
});

test('the figures follow the matches and outlast a sale', () => {
  const c = drafted(3);
  for (let i = 0; i < 7; i++) career.playRound(c, squads);
  const [h] = c.history;
  const r = c.record;
  assert.deepEqual([r.played, r.won, r.drawn, r.lost, r.gf, r.ga], [7, h.w, h.d, h.l, h.gf, h.ga]);
  assert.equal(leaders(c, 'goals', 99).reduce((n, p) => n + p.goals, 0), h.gf);
  c.squad.push({ ...c.squad[0], id: 1 });
  c.record.players[c.squad[0].id].goals = 99;
  const gone = c.squad[0];
  if (career.canRelease(c, gone.id)) career.release(c, gone.id);
  assert.equal(leaders(c, 'goals')[0].name, gone.name);
  assert.equal(c.record.sold, 1);
});

test('achievements unlock once, stay, and say what is still missing', () => {
  const c = drafted(3);
  c.record.won = 24;
  c.record.perks.push('attack');
  unlock(c, career.CONTEXT);
  const staff = achievements(c, career.CONTEXT).find((a) => a.id === 'staff');
  assert.equal(staff.have, 1);
  assert.equal(staff.parts[0].missing.length, Object.keys(career.PERKS).length - 1);
  assert.equal(c.awards['wins-0'], undefined);
  c.record.won = 25;
  c.record.mostLinked = 8;
  unlock(c, career.CONTEXT);
  assert.equal(c.awards['wins-0'], 1);
  assert.ok(c.news.includes('chemistry'));
  c.record.mostLinked = 0;
  c.season = 4;
  unlock(c, career.CONTEXT);
  assert.equal(c.awards.chemistry, 1);
  assert.equal(achievements(c, career.CONTEXT).find((a) => a.id === 'chemistry').season, 1);
});

test('a version 3 career gets its figures from what it still holds', () => {
  const c = drafted(3);
  for (let i = 0; i < 7; i++) career.playRound(c, squads);
  career.choosePerk(c, c.perkOffer.keys[0]);
  career.nextSeason(c, squads);
  career.playRound(c, squads);
  const old = copy(c);
  for (const k of ['record', 'awards', 'news']) delete old[k];
  const up = migrateCareers({ v: 3, slots: [null, old, null] }).slots[1];
  assert.equal(up.record.played, 8);
  assert.equal(up.record.gf, c.record.gf);
  assert.ok(up.record.partial);
  career.playRound(up, squads);
});

test('the title takes about ten seasons for a sharp player', () => {
  const r = simulate(squads, 60, 'sharp');
  assert.ok(r.median >= 8 && r.median <= 13, `median ${r.median}`);
  assert.ok(r.wonBy30 > 0.9);
  assert.ok(playCareer(squads, 5, 'casual', 3).history.length <= 3);
});
