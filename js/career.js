// Career mode: start a club, draft a modest first XI, then climb four divisions.
// No screen code. A career is plain data, so it can be saved, and everything
// random follows from its seed, so reloading can't change a result or an offer.
// Money is in thousands of pounds.

import { hashSeed, makeRng } from './rng.js';
import { FORMATIONS, POSITIONS, bestXI, strength } from './team.js';
import { playMatch } from './match.js';
import {
  newRecord, recordMatch, recordSigning, recordSale, recordPerk, recordSummer, unlock,
} from './career-record.js';

export const RULES = {
  draftLimit: 72, // the first XI comes from players rated this or lower
  draftRerolls: 5,
  squadMax: 16,
  teams: 8,
  bank: 400,
  // Each division, 4 the bottom: the slice of all club seasons its rivals come
  // from (0 weakest, 1 best), the wage cap, and the money on offer.
  divisions: {
    4: { band: [0, 0.08], cap: 170, win: 100, season: 200 },
    3: { band: [0.15, 0.45], cap: 300, win: 160, season: 400 },
    2: { band: [0.5, 0.85], cap: 500, win: 300, season: 800 },
    1: { band: [0.86, 1], cap: 800, win: 500, season: 1600 },
  },
  feePerWage: 25,
  // Training, at the end of each season. A player never goes past his best
  // season in the data.
  train: { played: 1, spare: 0, games: 4, focus: 1, focusPlayers: 3 },
  // Upgrades, bought between seasons: the price of each level in turn.
  upgradeCosts: [300, 900, 2000],
  stadiumBoost: 0.2, // more prize money per stadium level
  // Links: what a team-mate in the XI adds to a player's rating, and the most
  // one player can gain from them.
  links: { season: 2, club: 1, max: 3 },
  // The loan perk brings someone this much better than your best player.
  loan: { from: 3, to: 8, ceiling: 92 },
};

// One is picked each summer, from three. They last for the rest of the career,
// except the loan. `most` is how many times one can be taken.
export const PERKS = {
  attack: { name: 'Shooting coach', gives: '+1 attack.', most: 2 },
  defence: { name: 'Back-line coach', gives: '+1 defence.', most: 2 },
  keeper: { name: 'Keeper coach', gives: '+2 in goal.', most: 2 },
  midfield: { name: 'Engine room', gives: '+1 midfield.', most: 2 },
  wages: { name: 'Bigger budget', gives: 'Wage budget 10% higher.', most: 2 },
  fees: { name: 'Shrewd chairman', gives: 'Transfer fees 20% lower.', most: 2 },
  academy: { name: 'Academy coach', gives: 'One more extra-training place.', most: 2 },
  dressing: { name: 'Tight dressing room', gives: 'Links count double.', most: 1 },
  loan: { name: 'Season-long loan', gives: 'A better player for one season, with no fee or wage.', most: Infinity },
};

export const UPGRADES = {
  ground: { name: 'Training ground', gives: 'Everyone who trains gains 1 more a level.' },
  scouting: { name: 'Scouting', gives: 'One more player to choose from after a win, each level.' },
  stadium: { name: 'Stadium', gives: '20% more prize money a level.' },
};
const noUpgrades = () => ({ ground: 0, scouting: 0, stadium: 0 });

// Career mode counts every rating point in full (quick play softens the low
// end), so that a better signing is felt even in the bottom division.
const worth = (r) => r;

/** What the achievements need to know about the rules. */
export const CONTEXT = { get perks() { return PERKS; } };

export const DIVISION_NAMES = { 1: 'Top division', 2: 'Second division', 3: 'Third division', 4: 'Fourth division' };

/** Weekly wage for a rating: each step up costs more than the last. */
export const wage = (rating) => Math.max(2, Math.round(1.5 * 1.1 ** (rating - 50)));
export const fee = (rating) => wage(rating) * RULES.feePerWage;
export const salePrice = (rating) => Math.round(fee(rating) / 2);

export const squadKey = (s) => `${s.year}|${s.team}`;
export const seasonName = (year) => `${year}–${String(year + 1).slice(2)}`;

const indexes = new WeakMap();

/** Club seasons by key, and ranked weakest first by their best eleven. */
function index(squads) {
  if (!indexes.has(squads)) {
    const byKey = new Map(squads.map((s) => [squadKey(s), s]));
    const ranked = squads
      .map((s) => ({ s, xi: bestXI(s, '4-4-2') }))
      .filter((t) => t.xi)
      .map((t) => ({ key: squadKey(t.s), team: t.s.team, overall: t.xi.reduce((a, p) => a + p.rating, 0) / 11, players: t.s.players }))
      .sort((a, b) => a.overall - b.overall || (a.key < b.key ? -1 : 1));
    const best = new Map();
    for (const s of squads) for (const p of s.players) if (!(best.get(p.id) >= p.rating)) best.set(p.id, p.rating);
    indexes.set(squads, { byKey, ranked, best });
  }
  return indexes.get(squads);
}

const signed = (player, s) => ({
  id: player.id, name: player.name, pos: player.pos, rating: player.rating,
  team: s.team, year: s.year, apps: 0, goals: 0, assists: 0, signedAt: player.rating, seasonApps: 0,
});

/** The rating training can take a player to: his best season. */
export const potential = (squads, p) => Math.max(p.rating, index(squads).best.get(p.id) || 0);

/** What training would add to a player if the season ended now. */
export function trainingGain(c, squads, p) {
  const { played, spare, games, focus } = RULES.train;
  const gain = (p.seasonApps >= games ? played : spare) + c.upgrades.ground + (c.focus.includes(p.id) ? focus : 0);
  return Math.min(gain, potential(squads, p) - p.rating);
}

/** Choose, or drop, a player for extra training. */
export function toggleFocus(c, id) {
  if (c.focus.includes(id)) c.focus = c.focus.filter((x) => x !== id);
  else if (c.focus.length < focusPlaces(c) && c.squad.some((p) => p.id === id && !p.loan)) c.focus.push(id);
  else throw new Error('No extra training places left');
  return c;
}

export function newCareer({ name, colours, formation, seed }) {
  return {
    name, colours, seed, season: 1, division: 4, bank: RULES.bank, phase: 'draft',
    squad: [],
    tactics: { formation, style: 'balanced', xi: [] },
    draft: { current: null, rerolls: RULES.draftRerolls, rngState: hashSeed('career-draft', seed) },
    league: null, last: null, offer: null, history: [],
    upgrades: noUpgrades(), focus: [], trained: [],
    perks: [], perkOffer: null, perkSeason: 0, loan: null,
    record: newRecord(), awards: {}, news: [],
  };
}

// ---------- The first XI ----------

export function openSlots(c) {
  const open = { ...FORMATIONS[c.tactics.formation] };
  for (const p of c.squad) open[p.pos]--;
  return open;
}

/** Players in the rolled club season who can be taken now. */
export function draftEligible(c, squads) {
  const s = index(squads).byKey.get(c.draft.current);
  if (!s) return [];
  const open = openSlots(c);
  const taken = new Set(c.squad.map((p) => p.id));
  return s.players.filter((p) => open[p.pos] > 0 && !taken.has(p.id) && p.rating <= RULES.draftLimit);
}

export function draftRoll(c, squads) {
  const rng = makeRng(c.draft.rngState);
  // At least three to choose from, so a roll is never a formality.
  do c.draft.current = squadKey(squads[rng.int(0, squads.length - 1)]);
  while (draftEligible(c, squads).length < 3);
  c.draft.rngState = rng.state;
  return c;
}

export function draftReroll(c, squads) {
  if (c.draft.rerolls < 1) throw new Error('No rerolls left');
  c.draft.rerolls--;
  return draftRoll(c, squads);
}

export function draftPick(c, squads, id) {
  const player = draftEligible(c, squads).find((p) => p.id === id);
  if (!player) throw new Error(`Player ${id} can't be picked`);
  c.squad.push(signed(player, index(squads).byKey.get(c.draft.current)));
  if (c.squad.length < 11) return draftRoll(c, squads);
  c.draft = null;
  c.record.original = c.squad.map((p) => p.id);
  return startSeason(c, squads);
}

// ---------- Picking the team ----------

/** Formations the squad has the players for. */
export const formationsFor = (squad) => Object.keys(FORMATIONS).filter((f) => bestXI({ players: squad }, f));

/** The eleven who will play: the chosen ones, with any gap filled by the best left. */
export function lineup(c) {
  const { formation, xi } = c.tactics;
  const chosen = new Set(xi);
  return POSITIONS.flatMap((pos) => c.squad
    .filter((p) => p.pos === pos)
    .sort((a, b) => chosen.has(b.id) - chosen.has(a.id) || b.rating - a.rating || a.id - b.id)
    .slice(0, FORMATIONS[formation][pos]));
}

export function setFormation(c, formation) {
  if (!formationsFor(c.squad).includes(formation)) throw new Error(`Not enough players for ${formation}`);
  c.tactics.formation = formation;
  c.tactics.xi = bestXI({ players: c.squad }, formation).map((p) => p.id);
  return c;
}

export const pickBest = (c) => setFormation(c, c.tactics.formation);

/** Bring one player on for a team-mate in the same position. */
export function swap(c, outId, inId) {
  const xi = lineup(c);
  const out = xi.find((p) => p.id === outId);
  const on = c.squad.find((p) => p.id === inId);
  if (!out || !on || out.pos !== on.pos || xi.includes(on)) throw new Error('Those two can’t swap');
  c.tactics.xi = xi.map((p) => (p === out ? inId : p.id));
  return c;
}

// ---------- The season ----------

function drawRivals(c, squads) {
  const { ranked } = index(squads);
  const [lo, hi] = RULES.divisions[c.division].band;
  const slice = ranked.slice(Math.floor(lo * ranked.length), Math.ceil(hi * ranked.length));
  const rng = makeRng(hashSeed('career-rivals', c.seed, c.season));
  const yours = new Set(c.squad.map((p) => p.id));
  const clubs = new Set([c.name]);
  const picked = [];
  // One season of any club, and nobody who would be playing against himself.
  for (const t of rng.shuffle(slice)) {
    if (picked.length === RULES.teams - 1) break;
    if (clubs.has(t.team) || t.players.some((p) => yours.has(p.id))) continue;
    clubs.add(t.team);
    picked.push(t.key);
  }
  for (const t of rng.shuffle(slice)) {
    if (picked.length === RULES.teams - 1) break;
    if (!clubs.has(t.team)) { clubs.add(t.team); picked.push(t.key); }
  }
  return picked;
}

export function startSeason(c, squads) {
  c.league = { teams: drawRivals(c, squads), round: 0, results: [] };
  c.phase = 'season';
  c.last = null;
  c.offer = null;
  c.tactics.xi = lineup(c).map((p) => p.id);
  return c;
}

/** Who meets whom each round, by team number (you are 0): everyone plays everyone once. */
export function fixtures(round) {
  const n = RULES.teams;
  const circle = [0, ...Array.from({ length: n - 1 }, (_, i) => 1 + ((i + round) % (n - 1)))];
  return Array.from({ length: n / 2 }, (_, i) => [circle[i], circle[n - 1 - i]]);
}

/** A rival in the league, by team number 1 to 7. */
export function rival(c, squads, n) {
  const s = index(squads).byKey.get(c.league.teams[n - 1]);
  const xi = bestXI(s, '4-4-2');
  return { n, name: s.team, year: s.year, label: `${s.team} ${seasonName(s.year)}`, squad: s, xi, strength: strength(xi, '4-4-2', 'balanced', worth) };
}

export function nextRival(c, squads) {
  const [a, b] = fixtures(c.league.round).find((f) => f.includes(0));
  return rival(c, squads, a === 0 ? b : a);
}

/** What each player in the XI gains from team-mates alongside him. */
export function linkBonus(c, xi = lineup(c)) {
  const { season, club, max } = RULES.links;
  const double = perkCount(c, 'dressing') ? 2 : 1;
  return new Map(xi.map((p) => {
    const sum = xi.reduce((n, q) => n + (q === p || q.team !== p.team ? 0 : q.year === p.year ? season : club), 0);
    return [p.id, Math.min(max, sum) * double];
  }));
}

/** The XI as it plays: ratings with links added. */
function playing(c) {
  const xi = lineup(c);
  const bonus = linkBonus(c, xi);
  return xi.map((p) => ({ ...p, rating: p.rating + bonus.get(p.id) }));
}

export function yourStrength(c, xi = playing(c)) {
  const s = strength(xi, c.tactics.formation, c.tactics.style, worth);
  return {
    gk: s.gk + 2 * perkCount(c, 'keeper'),
    def: s.def + perkCount(c, 'defence'),
    mid: s.mid + perkCount(c, 'midfield'),
    att: s.att + perkCount(c, 'attack'),
  };
}

export function table(c, squads) {
  const rows = Array.from({ length: RULES.teams }, (_, n) => ({
    n, name: n ? rival(c, squads, n).label : c.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0,
    lot: hashSeed('lots', c.seed, c.season, n),
  }));
  for (const [a, b, ga, gb] of c.league.results) {
    for (const [row, f, ag] of [[rows[a], ga, gb], [rows[b], gb, ga]]) {
      row.p++;
      row.gf += f;
      row.ga += ag;
      row.pts += f > ag ? 3 : f === ag ? 1 : 0;
      row[f > ag ? 'w' : f === ag ? 'd' : 'l']++;
    }
  }
  return rows.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.lot - y.lot);
}

/** Players (three, more with scouting) from the side just beaten, mostly their regulars. */
function makeOffer(c, them) {
  const yours = new Set(c.squad.map((p) => p.id));
  const pool = them.squad.players.filter((p) => !yours.has(p.id))
    .sort((a, b) => b.rating - a.rating || a.id - b.id)
    .slice(0, 14);
  const rng = makeRng(hashSeed('offer', c.seed, c.season, c.league.round));
  return { squad: squadKey(them.squad), ids: rng.shuffle(pool).slice(0, 3 + c.upgrades.scouting).map((p) => p.id) };
}

export function offered(c, squads) {
  if (!c.offer) return [];
  const s = index(squads).byKey.get(c.offer.squad);
  return c.offer.ids.map((id) => s && s.players.find((p) => p.id === id)).filter(Boolean)
    .map((p) => ({ ...p, team: s.team, year: s.year }));
}

/** Play your next match, and the rest of the round with it. */
export function playRound(c, squads) {
  if (c.phase !== 'season') throw new Error('No match to play');
  const round = c.league.round;
  const xi = lineup(c);
  const on = playing(c);
  const linked = [...linkBonus(c, xi).values()].filter(Boolean).length;
  c.news = [];
  const me = { name: c.name, xi: on, strength: yourStrength(c, on) };
  let mine = null;
  fixtures(round).forEach(([a, b], i) => {
    const sides = [a, b].map((n) => (n ? rival(c, squads, n) : me));
    // You are always shown first, wherever the fixture list puts you.
    if (b === 0) sides.reverse();
    const [x, y] = b === 0 ? [b, a] : [a, b];
    const m = playMatch(sides, `${c.seed}:${c.season}:${round}:${i}`);
    c.league.results.push([x, y, ...m.score]);
    if (x === 0) mine = { ...m, opponent: sides[1], n: y };
  });

  for (const p of xi) { p.apps++; p.seasonApps++; }
  for (const g of mine.goals) {
    if (g.side !== 0) continue;
    xi.find((p) => p.id === g.id).goals++;
    const helper = xi.find((p) => p.id === g.assist);
    if (helper) helper.assists++;
  }

  recordMatch(c, mine, xi, linked);
  const win = prizeMoney(c, RULES.divisions[c.division].win);
  const earned = mine.winner === 0 ? win : mine.winner === null ? Math.round(win / 3) : 0;
  c.bank += earned;
  c.record.prizes += earned;
  c.offer = mine.winner === 0 ? makeOffer(c, mine.opponent) : null;
  c.last = {
    season: c.season, round, opponent: mine.opponent.label, score: mine.score, earned,
    goals: mine.goals.map(({ minute, side, name }) => ({ minute, side, name })),
  };
  c.league.round++;
  if (c.league.round === RULES.teams - 1) endSeason(c, squads);
  unlock(c, CONTEXT);
  return c;
}

function endSeason(c, squads) {
  const rows = table(c, squads);
  const pos = rows.findIndex((r) => r.n === 0) + 1;
  const you = rows[pos - 1];
  const champions = c.division === 1 && pos === 1;
  const up = c.division > 1 && pos <= 2;
  const down = c.division < 4 && pos > RULES.teams - 2;
  const prize = prizeMoney(c, RULES.divisions[c.division].season * (RULES.teams + 1 - pos) / RULES.teams);
  c.bank += prize;
  c.record.prizes += prize;
  const top = [...c.squad].sort((a, b) => b.goals - a.goals)[0];
  c.history.push({
    season: c.season, division: c.division, pos, w: you.w, d: you.d, l: you.l, gf: you.gf, ga: you.ga, prize,
    outcome: champions ? 'champions' : up ? 'up' : down ? 'down' : 'stay',
    top: top?.goals ? { name: top.name, goals: top.goals } : null,
  });
  c.phase = 'ended';
  sendLoanBack(c);
  train(c, squads);
  recordSummer(c);
  offerPerks(c, squads);
}

function sendLoanBack(c) {
  if (!c.squad.some((p) => p.loan)) return;
  c.squad = c.squad.filter((p) => !p.loan);
  c.tactics.xi = c.tactics.xi.filter((id) => c.squad.some((p) => p.id === id));
  const can = formationsFor(c.squad);
  if (!can.includes(c.tactics.formation)) setFormation(c, can[0]);
}

/** Someone a step better than anyone you have, borrowed for a season. */
function loanCandidate(c, squads, rng) {
  const { from, to, ceiling } = RULES.loan;
  const best = Math.max(...c.squad.map((p) => p.rating));
  const low = Math.min(best + from, ceiling - 2);
  const high = Math.min(best + to, ceiling);
  // Nobody you have, or can still sign from the season’s last win.
  const yours = new Set([...c.squad.map((p) => p.id), ...(c.offer?.ids || [])]);
  const pool = squads.flatMap((s) => s.players
    .filter((p) => p.rating >= low && p.rating <= high && !yours.has(p.id))
    .map((p) => signed(p, s)));
  return pool.length ? rng.pick(pool) : null;
}

/** Three perks to choose between, fixed once a season has ended. */
export function offerPerks(c, squads) {
  if (c.phase !== 'ended' || c.perkSeason === c.season || c.perkOffer) return c;
  const rng = makeRng(hashSeed('career-perks', c.seed, c.season));
  const loan = loanCandidate(c, squads, rng);
  const keys = Object.keys(PERKS).filter((k) => perkCount(c, k) < PERKS[k].most && (k !== 'loan' || loan));
  const three = rng.shuffle(keys).slice(0, 3);
  c.perkOffer = { keys: three, loan: three.includes('loan') ? loan : null };
  return c;
}

export function choosePerk(c, key) {
  if (!c.perkOffer?.keys.includes(key)) throw new Error('That perk isn’t on offer');
  if (key === 'loan') c.loan = { ...c.perkOffer.loan, loan: true };
  else c.perks.push(key);
  c.perkOffer = null;
  c.perkSeason = c.season;
  recordPerk(c, key);
  unlock(c, CONTEXT);
  return c;
}

const prizeMoney = (c, base) => Math.round(base * (1 + RULES.stadiumBoost * c.upgrades.stadium));

/** The summer: everyone moves towards his best season. */
function train(c, squads) {
  c.trained = [];
  for (const p of c.squad) {
    const gain = trainingGain(c, squads, p);
    if (gain > 0) c.trained.push({ id: p.id, name: p.name, from: p.rating, to: p.rating + gain });
    p.rating += gain;
    p.seasonApps = 0;
  }
  c.trained.sort((a, b) => b.to - a.to);
}

/** The price of the next level, or null at the top. */
export const upgradeCost = (c, key) => RULES.upgradeCosts[c.upgrades[key]] ?? null;

export function buyUpgrade(c, key) {
  const cost = upgradeCost(c, key);
  if (c.phase !== 'ended' || cost === null || cost > c.bank) throw new Error('That upgrade can’t be bought now');
  c.bank -= cost;
  c.upgrades[key]++;
  unlock(c, CONTEXT);
  return c;
}

export function nextSeason(c, squads) {
  if (c.phase !== 'ended') throw new Error('The season isn’t over');
  if (c.perkSeason !== c.season) throw new Error('Pick a perk first');
  const { outcome } = c.history[c.history.length - 1];
  if (outcome === 'up') c.division--;
  if (outcome === 'down') c.division++;
  c.season++;
  if (c.loan) {
    join(c, c.loan);
    c.loan = null;
  }
  // Last season's offer doesn't carry over, and nor does the old table.
  return startSeason(c, squads);
}

// ---------- Signing and selling ----------

/** A player keeps the wage he signed for, however good training makes him. */
export const wageOf = (p) => (p.loan ? 0 : wage(p.signedAt));
export const wageBill = (c) => c.squad.reduce((sum, p) => sum + wageOf(p), 0);
export const wageCap = (c) => Math.round(RULES.divisions[c.division].cap * (1 + 0.1 * perkCount(c, 'wages')));
export const feeFor = (c, rating) => Math.round(fee(rating) * (1 - 0.2 * perkCount(c, 'fees')));
export const perkCount = (c, key) => c.perks.filter((k) => k === key).length;
export const focusPlaces = (c) => RULES.train.focusPlayers + perkCount(c, 'academy');

/** Why a player can't be signed, or null if he can. */
export function blocked(c, player) {
  if (c.squad.some((p) => p.id === player.id)) return 'Already yours';
  if (c.squad.filter((p) => !p.loan).length >= RULES.squadMax) return 'Squad is full';
  if (feeFor(c, player.rating) > c.bank) return 'Not enough in the bank';
  if (wageBill(c) + wage(player.rating) > wageCap(c)) return 'Over the wage budget';
  return null;
}

/** A new player goes straight into the team if he's better than whoever he would replace. */
function join(c, player) {
  // Settle the XI first, so the newcomer can't slip into a gap before the swap.
  c.tactics.xi = lineup(c).map((p) => p.id);
  const weakest = lineup(c).filter((p) => p.pos === player.pos).sort((a, b) => a.rating - b.rating)[0];
  c.squad.push(player);
  if (weakest && player.rating > weakest.rating) swap(c, weakest.id, player.id);
}

export function sign(c, squads, id) {
  const player = offered(c, squads).find((p) => p.id === id);
  if (!player || blocked(c, player)) throw new Error('That player can’t be signed');
  const cost = feeFor(c, player.rating);
  c.bank -= cost;
  join(c, signed(player, player));
  recordSigning(c, player, cost);
  c.offer = null;
  return c;
}

export function canRelease(c, id) {
  // A loan player goes back, so he can't be what keeps the side together.
  if (c.squad.some((p) => p.id === id && p.loan)) return false;
  const left = c.squad.filter((p) => p.id !== id && !p.loan);
  return left.length >= 11 && formationsFor(left).length > 0;
}

export function release(c, id) {
  if (!canRelease(c, id)) throw new Error('You need him to field a team');
  const player = c.squad.find((p) => p.id === id);
  c.bank += salePrice(player.rating);
  recordSale(c, player, salePrice(player.rating));
  c.squad = c.squad.filter((p) => p !== player);
  c.focus = c.focus.filter((x) => x !== id);
  c.tactics.xi = c.tactics.xi.filter((x) => x !== id);
  // Keep a shape the squad can still fill.
  const can = formationsFor(c.squad);
  if (!can.includes(c.tactics.formation)) setFormation(c, can[0]);
  return c;
}
