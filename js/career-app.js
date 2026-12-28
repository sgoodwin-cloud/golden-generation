// Career mode's screens. The rules are in career.js; this draws them and turns
// taps into moves. app.js owns the page and hands over the pieces both share.

import * as career from './career.js';
import { DIVISION_NAMES, RULES, UPGRADES, PERKS, seasonName, wage, wageOf, salePrice } from './career.js';
import { loadCareers, writeCareers } from './career-save.js';
import { achievements, leaders, TIERS, TIER_NAMES } from './career-record.js';
import { loadPl } from './pl-squads.js';
import { FORMATIONS, STYLES, POSITIONS, headline } from './team.js';
import { shortName, POSITION_NAMES, POSITION_NAME } from './labels.js';

// Two-colour club kits: [fill, ring, text on fill].
const W = '#FFFFFF';
const INK = '#0F211A';
export const COLOURS = [
  ['#C8102E', W, W], ['#1C3F94', W, W], ['#FFDD2E', INK, INK], ['#111111', W, W],
  ['#FF7A2F', INK, INK], ['#9DCBF0', '#7A1F3D', INK], ['#7A1F3D', '#9DCBF0', W], ['#127A3D', W, W],
];
const paint = (i) => {
  const [fill, ring, on] = COLOURS[i] || COLOURS[0];
  return `--fill:${fill};--ring:${ring};--edge:${ring === W ? fill : ring};--on:${on}`;
};

const CREDIT = '<p class="credit">Data: <a href="https://en.wikipedia.org/">Wikipedia</a> contributors and the <a href="https://github.com/jfjelstul/englishfootball">Fjelstul English Football Database</a>, © 2023 Joshua C. Fjelstul, Ph.D., <a href="https://creativecommons.org/licenses/by-sa/4.0/legalcode">CC BY-SA 4.0</a>. Changed for this game: seasons 1992–93 to 2025–26, reduced to games, goals and positions, gaps estimated, ratings added.</p>';

const money = (k) => (k >= 1000 ? `£${(k / 1000).toFixed(k % 1000 ? 1 : 0)}m` : `£${k}k`);
const ordinal = (n) => `${n}${[, 'st', 'nd', 'rd'][n] || 'th'}`;
const OUTCOMES = { champions: 'Champions', up: 'Promoted', down: 'Relegated', stay: 'Stayed' };

export function careerMode({ app, storage, esc, button, pitch, go, render, still, keepFailed }) {
  const save = loadCareers(storage);
  let squads = null;
  let slot = 0;
  let setup = null; // the club being created
  let selected = null; // a player tapped but not yet acted on
  let confirm = null; // the second tap a destructive button is waiting for
  let failed = false;
  let ticking = 0;
  let tab = 'stats'; // which half of the honours screen is showing
  const expanded = new Set(); // achievement lists left open
  let finishNow = null;

  const c = () => save.slots[slot];
  const keep = () => { failed = !writeCareers(storage, save); };
  const to = (screen) => { selected = null; confirm = null; go(screen); app.querySelector('.scroll').scrollTop = 0; };

  const bar = (backAct, backLabel, right = '') =>
    `<div class="bar"><button type="button" class="link" data-act="${backAct}">${backLabel}</button><span>${right}</span></div>`;
  const head = (backAct, backLabel, title, right = '', extra = '') =>
    `<header class="turf head">${bar(backAct, backLabel, right)}<h1 class="big page-title">${title}</h1>${extra}</header>`;

  const row = (p, { act = '', on = false, off = false, note = '', sub = '', right = p.rating } = {}) =>
    `<button type="button" class="row${on ? ' on' : ''}" ${act ? `data-act="${act}" data-id="${p.id}" aria-pressed="${on}"` : ''} ${off ? 'disabled' : ''}>
      <span class="num" style="${paint(c().colours)}">${p.pos}</span><span class="name">${esc(p.name)}${sub ? `<small>${sub}</small>` : ''}</span>
      <span class="note">${note}</span><span class="rating">${right}</span></button>`;
  const from = (p) => `${esc(p.team)} ${seasonName(p.year)}`;

  const canReach = (p) => {
    const top = career.potential(squads, p);
    return top > p.rating ? `can reach ${top}` : 'at his best';
  };

  const loanLine = (p) => `${esc(p.name)}, ${p.rating} ${POSITION_NAME[p.pos].toLowerCase()}, ${from(p)}`;

  /** This summer's three, or what was picked. */
  function perkChoice() {
    const x = c();
    if (!x.perkOffer) return x.loan ? `<p class="hint">Coming on loan: ${loanLine(x.loan)}.</p>` : '';
    const cards = x.perkOffer.keys.map((key) => `<div class="upgrade"><span><b>${PERKS[key].name}</b><small>${key === 'loan' ? `${loanLine(x.perkOffer.loan)}. One season, no fee or wage.` : PERKS[key].gives}</small></span>
      <button type="button" class="chip" data-act="c-perk" data-key="${key}">${confirm === `perk${key}` ? 'Tap again' : 'Pick'}</button></div>`);
    return `<h2 class="group">Pick one perk</h2>${cards.join('')}`;
  }

  function perkList() {
    const x = c();
    const rows = Object.keys(PERKS).filter((k) => career.perkCount(x, k)).map((k) => `<tr><td>${PERKS[k].name}${career.perkCount(x, k) > 1 ? ' ×2' : ''}</td><td>${PERKS[k].gives}</td></tr>`);
    return rows.length ? `<table><tr><th>Your perks</th><th></th></tr>${rows.join('')}</table>` : '';
  }

  /** What training did over the summer, and what to spend the money on. */
  function summer() {
    const x = c();
    const gains = x.trained.length
      ? `<table><tr><th>Better after training</th><th>Was</th><th>Now</th></tr>${x.trained.map((t) => `<tr><td>${esc(t.name)}</td><td>${t.from}</td><td><b>${t.to}</b></td></tr>`).join('')}</table>`
      : '<p class="hint">Nobody improved in training this time.</p>';
    const shop = Object.entries(UPGRADES).map(([key, u]) => {
      const level = x.upgrades[key];
      const cost = career.upgradeCost(x, key);
      return `<div class="upgrade"><span><b>${u.name}</b><small>${u.gives}</small><span class="pips" aria-label="Level ${level} of ${RULES.upgradeCosts.length}">${RULES.upgradeCosts.map((_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span></span>
        <button type="button" class="chip" data-act="c-buy" data-key="${key}" ${cost === null || cost > x.bank ? 'disabled' : ''}>${cost === null ? 'Full' : confirm === `buy${key}` ? 'Tap again' : money(cost)}</button></div>`;
    });
    return `${perkChoice()}${gains}<h2 class="group">Upgrades</h2>${shop.join('')}`;
  }

  const table = (heading, rows) => `<table><tr><th>${heading}</th><th></th></tr>${rows.map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('')}</table>`;

  function statsHtml() {
    const x = c();
    const r = x.record;
    if (!r.played) return '<p class="empty-note">Nothing yet. Play a match and it shows up here.</p>';
    const count = (outcome) => x.history.filter((h) => h.outcome === outcome).length;
    const best = [...x.history].sort((a, b) => a.division - b.division || a.pos - b.pos)[0];
    const deal = (d) => (d ? `${esc(d.name)}, ${money(d.fee)}` : '–');
    const ranking = (heading, key) => {
      const list = leaders(x, key);
      return list.length ? `<table><tr><th>${heading}</th><th></th></tr>${list.map((p) => `<tr><td>${esc(p.name)}</td><td><b>${p[key]}</b></td></tr>`).join('')}</table>` : '';
    };
    return `${r.partial ? '<p class="hint">This club started before figures were kept, so players already sold, streaks and biggest wins count from version 10.</p>' : ''}
      ${table('Honours', [['Titles', count('champions')], ['Promotions', count('up')], ['Relegations', count('down')], ['Best finish', best ? `${ordinal(best.pos)}, ${DIVISION_NAMES[best.division].toLowerCase()}` : '–']])}
      ${table('Matches', [['Played', r.played], ['Won, drawn, lost', `${r.won}, ${r.drawn}, ${r.lost}`], ['Won', `${Math.round((100 * r.won) / r.played)}%`], ['Goals scored', r.gf], ['Goals let in', r.ga], ['Clean sheets', r.cleanSheets],
        ['Longest winning run', r.bestWinRun], ['Longest unbeaten run', r.bestUnbeatenRun], ['Biggest win', r.biggestWin ? `${r.biggestWin.score[0]}–${r.biggestWin.score[1]} v ${esc(r.biggestWin.opponent)}` : '–'], ['Different clubs beaten', r.beaten.length]])}
      ${ranking('Top scorers', 'goals')}${ranking('Most assists', 'assists')}${ranking('Most games', 'apps')}
      ${table('Money', [['Prize money', money(r.prizes)], ['Spent on signings', money(r.spent)], ['Raised from sales', money(r.sales)], ['Record signing', deal(r.recordSigning)], ['Record sale', deal(r.recordSale)]])}`;
  }

  const meter = (have, total) => `<span class="meter" aria-hidden="true"><i style="width:${(100 * have) / total}%"></i></span>`;

  function awardCard(a) {
    const got = a.season !== null;
    const head = `<span class="mark" aria-hidden="true">${got ? '✓' : ''}</span>
      <span class="what"><b>${a.title}</b><small>${a.how}</small>
        ${got ? `<small class="when">Unlocked in season ${a.season}</small>` : ''}
        ${a.parts ? `${meter(a.have, a.total)}<small class="when">${a.have} of ${a.total} · ${expanded.has(a.id) ? 'Hide the list' : got ? 'Show the list' : 'Show what’s missing'}</small>` : ''}</span>`;
    const cls = `award${got ? ' got' : ''}`;
    if (!a.parts) return `<div class="${cls}">${head}<span class="sr">${got ? 'Unlocked' : 'Locked'}</span></div>`;
    const open = expanded.has(a.id);
    const names = (items, ticked) => `<ul class="names${ticked ? ' ticked' : ''}">${items.map((i) => `<li>${ticked ? '✓ ' : ''}${i.name}</li>`).join('')}</ul>`;
    return `<button type="button" class="${cls}" data-act="c-expand" data-id="${a.id}" aria-expanded="${open}">${head}</button>${open ? `<div class="pad detail">${a.parts.map((p) => `
      <h3>${p.label}: still needed (${p.missing.length})</h3>${p.missing.length ? names(p.missing, false) : '<p class="hint">None. All done.</p>'}
      ${p.done.length ? `<h3>Done (${p.done.length})</h3>${names(p.done, true)}` : ''}`).join('')}</div>` : ''}`;
  }

  function tierCard(key, list) {
    const medals = list.filter((a) => a.tier === key);
    const next = medals.find((a) => a.season === null);
    const aim = next || medals[medals.length - 1];
    return `<div class="award${next ? '' : ' got'}"><span class="mark" aria-hidden="true">${next ? '' : '✓'}</span>
      <span class="what"><b>${TIERS[key].title}</b>
        <span class="medals">${medals.map((a, i) => `<span class="medal m${i}${a.season !== null ? ' on' : ''}">${a.season !== null ? '✓ ' : ''}${TIER_NAMES[i]} ${a.total}</span>`).join('')}</span>
        ${meter(aim.have, aim.total)}
        <small class="when">${aim.have} of ${aim.total} ${TIERS[key].unit}</small></span></div>`;
  }

  /** What the last move unlocked, as a line that opens the list. */
  function news() {
    const x = c();
    if (!x.news.length) return '';
    const fresh = achievements(x, career.CONTEXT).filter((a) => x.news.includes(a.id));
    return `<button type="button" class="unlocked" data-act="c-awards"><b>${fresh.length === 1 ? 'Achievement' : `${fresh.length} achievements`} unlocked</b> ${fresh.map((a) => a.title).join(', ')}</button>`;
  }

  function tableHtml() {
    const up = c().division > 1;
    const rows = career.table(c(), squads).map((t, i) => {
      const mark = i < 2 && up ? 'zone-up' : i > RULES.teams - 3 && c().division < 4 ? 'zone-down' : i === 0 && !up ? 'zone-up' : '';
      return `<tr class="${t.n === 0 ? 'you ' : ''}${mark}"><td>${i + 1}. ${esc(t.name)}</td><td>${t.p}</td><td>${t.gf - t.ga > 0 ? '+' : ''}${t.gf - t.ga}</td><td>${t.pts}</td></tr>`;
    });
    const key = up ? (c().division < 4 ? 'Top two go up, bottom two go down.' : 'Top two go up.') : 'Win this division to take the title. Bottom two go down.';
    return `<table class="league"><tr><th>${DIVISION_NAMES[c().division]}</th><th>P</th><th>+/−</th><th>Pts</th></tr>${rows.join('')}</table><p class="hint">${key}</p>`;
  }

  const versus = (them) => {
    const a = headline(career.yourStrength(c()));
    const b = headline(them.strength);
    return `<table><tr><th></th><th>Attack</th><th>Defence</th></tr><tr class="you"><td>${esc(c().name)}</td><td>${a.attack}</td><td>${a.defence}</td></tr><tr><td>${esc(them.label)}</td><td>${b.attack}</td><td>${b.defence}</td></tr></table>`;
  };

  const screens = {
    careers() {
      const slots = save.slots.map((s, i) => (s ? `<div class="slot"><button type="button" class="row" data-act="c-open" data-i="${i}">
          <span class="num" style="${paint(s.colours)}">${i + 1}</span><span class="name">${esc(s.name)}<small>Season ${s.season}, ${DIVISION_NAMES[s.division].toLowerCase()}${s.history.some((h) => h.outcome === 'champions') ? ', title won' : ''}</small></span></button>
          <button type="button" class="link" data-act="c-delete" data-i="${i}">${confirm === `delete${i}` ? 'Tap again to delete' : 'Delete'}</button></div>`
        : `<div class="slot"><button type="button" class="row" data-act="c-new" data-i="${i}"><span class="num">${i + 1}</span><span class="name">Start a new club<small>Empty slot</small></span></button></div>`));
      return `${head('home', 'Menu', 'Career')}
        <div class="scroll">${slots.join('')}<div class="pad words">
          <p>Start your own club with a modest first eleven and take it from the fourth division to the title.</p>
          <p>A season is seven matches. The top two go up and the bottom two go down, and going down just means another go. Beat a side and you can sign one of their players, if you can afford the fee and the wages. Players who play get better each summer, and you can spend prize money on your training ground, scouting and stadium. Each summer you also pick a perk. Team-mates from the same club play better together.</p>
          ${failed || keepFailed() ? '<p class="warn">This phone isn’t saving. Check that private browsing is off.</p>' : ''}
        </div>${CREDIT}</div>`;
    },

    'c-setup'() {
      const s = setup;
      const swatch = (_, i) => `<button type="button" class="swatch${s.colours === i ? ' on' : ''}" data-act="c-colour" data-i="${i}" aria-label="Colours ${i + 1}" aria-pressed="${s.colours === i}" style="${paint(i)}"></button>`;
      return `${head('career', 'Back', 'New club')}
        <div class="scroll">
          <section class="choose"><h2><label for="club-name">Club name</label></h2><input id="club-name" class="field" maxlength="20" autocomplete="off" placeholder="Brighton Rovers" value="${esc(s.name)}"></section>
          <section class="choose"><h2>Colours</h2><div class="swatches">${COLOURS.map(swatch).join('')}</div></section>
          <section class="choose"><h2>Starting formation</h2><div class="chips">${Object.keys(FORMATIONS).map((f) => `<button type="button" class="chip${s.formation === f ? ' on' : ''}" data-act="c-shape" data-value="${f}" aria-pressed="${s.formation === f}">${f}</button>`).join('')}</div>
          <p class="hint">Next you’ll pick eleven players rated ${RULES.draftLimit} or lower.</p></section>
        </div>
        <div class="actions">${button('c-create', 'Pick your first XI', 'go')}</div>`;
    },

    'c-draft'() {
      const x = c();
      const options = career.draftEligible(x, squads).sort((a, b) => POSITIONS.indexOf(b.pos) - POSITIONS.indexOf(a.pos) || b.rating - a.rating || a.id - b.id);
      const chosen = options.find((p) => p.id === selected);
      const [year, team] = x.draft.current.split('|');
      const rows = [...POSITIONS].reverse().flatMap((pos) => {
        const list = options.filter((p) => p.pos === pos);
        return list.length ? [`<h2 class="group">${POSITION_NAMES[pos]}</h2>`, ...list.map((p) => row(p, { act: 'c-choose', on: p.id === selected, note: `${p.starts + p.subs} games, ${p.goals} goals` }))] : [];
      });
      return `<div class="turf board"><div class="plainhead">${bar('career', 'Menu', `Pick ${x.squad.length + 1} of 11`)}<h1 class="wide" style="font-size:18px">${esc(team)} ${seasonName(Number(year))}</h1></div>
          ${pitch(x.tactics.formation, x.squad, { target: chosen, paint: () => paint(x.colours) })}</div>
        <div class="scroll">${rows.join('')}${CREDIT}</div>
        <div class="actions two">${button('c-reroll', `Roll again (${x.draft.rerolls} left)`, '', x.draft.rerolls ? '' : 'disabled')}
          ${button('c-add', chosen ? `Add ${esc(shortName(chosen.name))}` : 'Choose a player', 'go', chosen ? '' : 'disabled')}</div>`;
    },

    'c-club'() {
      const x = c();
      const ended = x.phase === 'ended';
      if (ended) career.offerPerks(x, squads); // a career saved before perks
      const choosing = ended && x.perkSeason !== x.season;
      const last = ended ? x.history[x.history.length - 1] : null;
      const next = ended ? null : career.nextRival(x, squads);
      const offers = career.offered(x, squads);
      const result = x.last ? `<p class="hint">Last match: ${x.last.score[0]}–${x.last.score[1]} v ${esc(x.last.opponent)}${x.last.earned ? `, ${money(x.last.earned)} prize` : ''}.</p>` : '';
      const summary = ended ? `<div class="season-end"><h2 class="big result-title">${last.outcome === 'champions' ? 'Champions' : last.outcome === 'stay' ? `Finished ${ordinal(last.pos)}` : OUTCOMES[last.outcome]}</h2>
          <p class="summary">${ordinal(last.pos)} in the ${DIVISION_NAMES[last.division].toLowerCase()}: ${last.w} won, ${last.d} drawn, ${last.l} lost. Prize money ${money(last.prize)}.${last.top ? ` Top scorer ${esc(shortName(last.top.name))}, ${last.top.goals}.` : ''}</p></div>` : '';
      const past = x.history.length ? `<table><tr><th>Season</th><th>Division</th><th>Place</th><th></th></tr>${[...x.history].reverse().map((h) => `<tr><td>${h.season}</td><td>${h.division}</td><td>${ordinal(h.pos)}</td><td>${h.outcome === 'stay' ? '' : OUTCOMES[h.outcome]}</td></tr>`).join('')}</table>` : '';
      return `<header class="turf head">${bar('career', 'Menu', `Season ${x.season}`)}
          <h1 class="big page-title club-name">${esc(x.name)}</h1>
          <div class="purse"><span>Bank <b>${money(x.bank)}</b></span><span>Wages <b>${money(career.wageBill(x))}</b> of ${money(career.wageCap(x))} a week</span></div></header>
        <div class="scroll"><div class="pad">
          ${news()}
          ${summary}
          ${ended ? summer() : ''}
          ${offers.length ? `<button type="button" class="btn offer-note" data-act="c-offer">You can sign a player</button>` : ''}
          ${next ? `<h2 class="group">Match ${x.league.round + 1} of ${RULES.teams - 1}</h2>${versus(next)}${result}` : result}
          ${tableHtml()}${perkList()}${past}
        </div>${CREDIT}</div>
        <div class="actions">
          ${ended ? button('c-season', choosing ? 'Pick a perk first' : `Start season ${x.season + 1}`, 'go', choosing ? 'disabled' : '') : button('c-play', `Play ${esc(next.name)}`, 'go')}
          <div class="pair three">${button('c-team', 'Pick team', 'small', ended ? 'disabled' : '')}${button('c-squad', 'Squad', 'small')}${button('c-honours', 'Honours', 'small')}</div>
        </div>`;
    },

    'c-honours'() {
      const x = c();
      const list = achievements(x, career.CONTEXT);
      const got = list.filter((a) => a.season !== null).length;
      const section = (group, title) => `<h2 class="group">${title}</h2>${list.filter((a) => a.group === group).map(awardCard).join('')}`;
      const half = (key, label) => `<button type="button" class="chip${tab === key ? ' on' : ''}" data-act="c-tab" data-tab="${key}" aria-pressed="${tab === key}">${label}</button>`;
      return `${head('c-club', 'Back', 'Honours', `${got} of ${list.length} unlocked`)}
        <div class="tabs honours">${half('stats', 'Stats')}${half('awards', 'Achievements')}</div>
        <div class="scroll">${tab === 'stats' ? `<div class="pad">${statsHtml()}</div>`
          : `${section('collection', 'Collections')}${section('feat', 'Feats')}<h2 class="group">Milestones</h2>${Object.keys(TIERS).map((k) => tierCard(k, list)).join('')}`}${CREDIT}</div>
        <div class="actions">${button('c-club', 'Back to the club', 'go')}</div>`;
    },

    'c-team'() {
      const x = c();
      const xi = career.lineup(x);
      const links = career.linkBonus(x, xi);
      const inXI = new Set(xi.map((p) => p.id));
      const out = xi.find((p) => p.id === selected);
      const can = new Set(career.formationsFor(x.squad));
      const h = headline(career.yourStrength(x));
      const chip = (act, value, on, off = false) => `<button type="button" class="chip${on ? ' on' : ''}" data-act="${act}" data-value="${value}" aria-pressed="${on}" ${off ? 'disabled' : ''}>${value[0].toUpperCase() + value.slice(1)}</button>`;
      const rows = [...POSITIONS].reverse().map((pos) => {
        const list = x.squad.filter((p) => p.pos === pos).sort((a, b) => inXI.has(b.id) - inXI.has(a.id) || b.rating - a.rating);
        return `<h2 class="group">${POSITION_NAMES[pos]}</h2>${list.map((p) => row(p, {
          act: 'c-pick', on: p.id === selected, sub: from(p), note: inXI.has(p.id) ? (links.get(p.id) ? `Playing<br><b class="link-up">+${links.get(p.id)} links</b>` : 'Playing') : 'Bench', off: out && !inXI.has(p.id) && p.pos !== out.pos,
        })).join('')}`;
      });
      return `<div class="turf board"><div class="plainhead">${bar('c-club', 'Done', `Attack ${h.attack}, defence ${h.defence}`)}</div>
          ${pitch(x.tactics.formation, xi, { paint: () => paint(x.colours), value: (p) => p.rating + links.get(p.id) })}</div>
        <div class="scroll">
          <section class="choose"><div class="chips">${Object.keys(FORMATIONS).map((f) => chip('c-formation', f, x.tactics.formation === f, !can.has(f))).join('')}</div></section>
          <section class="choose"><div class="chips three">${Object.keys(STYLES).map((k) => chip('c-style', k, x.tactics.style === k)).join('')}</div>
          <p class="hint">${out ? `Now tap who comes in for ${esc(shortName(out.name))}.` : 'To change a player, tap him, then tap who comes in.'}</p>
          <p class="hint">Links: a team-mate from the same club adds ${RULES.links.club} to a rating, or ${RULES.links.season} if from the same season, up to ${RULES.links.max}${career.perkCount(x, 'dressing') ? ', doubled' : ''}. The pitch shows ratings with links.</p></section>
          ${rows.join('')}${CREDIT}</div>
        <div class="actions two">${button('c-best', 'Pick best XI')}${button('c-club', 'Done', 'go')}</div>`;
    },

    'c-squad'() {
      const x = c();
      const chosen = x.squad.find((p) => p.id === selected);
      const rows = [...POSITIONS].reverse().flatMap((pos) => {
        const list = x.squad.filter((p) => p.pos === pos).sort((a, b) => b.rating - a.rating);
        return [`<h2 class="group">${POSITION_NAMES[pos]}</h2>`, ...list.map((p) => row(p, {
          act: 'c-mark', on: p.id === selected, sub: `${from(p)} · ${money(wageOf(p))} a week<br>${p.loan ? '<b>on loan this season</b>' : canReach(p)}${x.focus.includes(p.id) ? ' · <b>extra training</b>' : ''}`, note: `${p.apps} games<br>${p.goals} goals, ${p.assists} assists`,
        }))];
      });
      const sellable = chosen && career.canRelease(x, chosen.id);
      const label = !chosen ? 'Tap a player to sell him' : chosen.loan ? 'He goes back in the summer' : !sellable ? 'You need him to field a team'
        : `${confirm === `sell${chosen.id}` ? 'Tap again to sell' : `Sell ${esc(shortName(chosen.name))}`} for ${money(salePrice(chosen.rating))}`;
      const training = chosen && x.focus.includes(chosen.id);
      const places = career.focusPlaces(x);
      const full = x.focus.length >= places;
      const extra = !chosen ? `Extra training (${x.focus.length} of ${places})`
        : training ? 'Stop extra training' : full ? `All ${places} places taken` : 'Give extra training';
      return `${head('c-club', 'Back', 'Squad', `${x.squad.length} of ${RULES.squadMax}`, `<p class="tagline">Each summer, anyone who played ${RULES.train.games} or more matches improves, up to the best season he ever had. Pick ${career.focusPlaces(x)} for extra training.</p>`)}
        <div class="scroll">${rows.join('')}${CREDIT}</div>
        <div class="actions">${button('c-focus', extra, training || !chosen || chosen.loan || full ? '' : 'go', chosen && !chosen.loan && (training || !full) ? '' : 'disabled')}
          ${button('c-sell', label, '', sellable ? '' : 'disabled')}</div>`;
    },

    'c-offer'() {
      const x = c();
      const offers = career.offered(x, squads);
      const chosen = offers.find((p) => p.id === selected);
      const why = chosen ? career.blocked(x, chosen) : null;
      const [, team] = x.offer.squad.split('|');
      const rows = offers.map((p) => {
        const mine = career.lineup(x).filter((q) => q.pos === p.pos).map((q) => q.rating);
        const mates = x.squad.filter((q) => q.team === p.team).length;
        return row(p, { act: 'c-mark', on: p.id === selected, note: `Fee ${money(career.feeFor(x, p.rating))}<br>${money(wage(p.rating))} a week`,
          sub: `${POSITION_NAME[p.pos]} · ${canReach(p)}<br>Yours are rated ${Math.min(...mine)}–${Math.max(...mine)}${mates ? ` · links with ${mates}` : ''}` });
      });
      const label = !chosen ? 'Choose a player' : why || `Sign ${esc(shortName(chosen.name))}`;
      return `${head('c-club', 'Back', 'Sign one', '', `<p class="tagline">You beat ${esc(team)}, so one of these ${offers.length} can join you.</p>`)}
        <div class="scroll">${rows.join('')}<div class="pad">
          <table><tr><td>Bank</td><td><b>${money(x.bank)}</b></td></tr><tr><td>Weekly wages</td><td><b>${money(career.wageBill(x))} of ${money(career.wageCap(x))}</b></td></tr><tr><td>Squad</td><td><b>${x.squad.length} of ${RULES.squadMax}</b></td></tr></table>
          <p class="hint">Short of room or wages? Go to your squad and sell someone first. The offer stays open until your next match.</p></div>${CREDIT}</div>
        <div class="actions">${button('c-sign', label, 'go', chosen && !why ? '' : 'disabled')}
          <div class="pair">${button('c-squad', 'Squad', 'small')}${button('c-pass', 'Sign nobody', 'small')}</div></div>`;
    },

    'c-match'() {
      const m = c().last;
      return `<header class="turf head">${bar('c-club', 'Club', `Season ${m.season}, match ${m.round + 1}`)}
          <div class="score"><span class="team">${esc(c().name)}</span><span class="goals" id="c-score">0–0</span><span class="team">${esc(m.opponent)}</span></div>
          <div class="clock" id="c-clock"></div></header>
        <div class="scroll" data-act="c-finish"><div id="c-goals"></div><p class="verdict" id="c-verdict"></p><div id="c-news" class="pad"></div>${CREDIT}</div>
        <div class="actions">${button('c-on', 'Full time', 'go', 'id="c-on"')}</div>`;
    },
  };

  /** The clock runs and goals arrive at their minute. */
  function kick() {
    cancelAnimationFrame(ticking);
    const m = c().last;
    const goals = m.goals.slice().sort((a, b) => a.minute - b.minute);
    const el = (id) => document.getElementById(id);
    const score = [0, 0];
    let next = 0;
    const upTo = (minute) => {
      for (; next < goals.length && goals[next].minute <= minute; next++) {
        const g = goals[next];
        score[g.side]++;
        const who = esc(shortName(g.name));
        el('c-goals').insertAdjacentHTML('beforeend', `<div class="goal"><span class="home">${g.side ? '' : who}</span><span class="min">${g.minute}’</span><span>${g.side ? who : ''}</span></div>`);
      }
      el('c-score').textContent = `${score[0]}–${score[1]}`;
      el('c-clock').textContent = `${minute}’`;
    };
    finishNow = () => {
      finishNow = null;
      cancelAnimationFrame(ticking);
      upTo(90);
      el('c-clock').textContent = 'Full time';
      const [us, them] = m.score;
      el('c-verdict').textContent = `${us > them ? 'Won' : us < them ? 'Lost' : 'Drawn'}${m.earned ? `. ${money(m.earned)} prize money` : ''}`;
      el('c-news').innerHTML = news();
      el('c-on').textContent = c().offer ? 'Sign a player' : c().phase === 'ended' ? 'See how you finished' : 'Continue';
    };
    if (still) return finishNow();
    const start = performance.now();
    const step = (now) => {
      if (!el('c-clock')) return; // left the screen
      const minute = Math.max(0, Math.min(90, Math.floor((now - start) / 30)));
      upTo(minute);
      if (minute >= 90) finishNow();
      else ticking = requestAnimationFrame(step);
    };
    ticking = requestAnimationFrame(step);
  }

  async function open() {
    if (!squads) {
      try {
        const data = globalThis.PL_DATA || (await (await fetch('data/pl.json')).json());
        squads = loadPl(data);
      } catch {
        return false;
      }
    }
    return true;
  }

  const readName = () => { setup.name = document.getElementById('club-name')?.value ?? setup.name; };
  const change = (move) => { move(); keep(); render(); };
  const resume = () => to(c().draft ? 'c-draft' : 'c-club');

  const actions = {
    async career() { if (await open()) to('careers'); },
    'c-open': ({ i }) => { slot = Number(i); resume(); },
    'c-new': ({ i }) => { slot = Number(i); setup = { name: '', colours: slot, formation: '4-4-2' }; to('c-setup'); },
    'c-delete': ({ i }) => {
      if (confirm !== `delete${i}`) { confirm = `delete${i}`; render(); return; }
      confirm = null;
      change(() => { save.slots[Number(i)] = null; });
    },
    'c-colour': ({ i }) => { readName(); setup.colours = Number(i); render(); },
    'c-shape': ({ value }) => { readName(); setup.formation = value; render(); },
    'c-create': () => {
      readName();
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      save.slots[slot] = career.newCareer({ ...setup, name: setup.name.trim() || 'Brighton Rovers', seed });
      career.draftRoll(c(), squads);
      keep();
      to('c-draft');
    },
    'c-choose': ({ id }) => { selected = Number(id); render(); },
    'c-mark': ({ id }) => { selected = selected === Number(id) ? null : Number(id); confirm = null; render(); },
    'c-reroll': () => { career.draftReroll(c(), squads); keep(); to('c-draft'); },
    'c-add': () => { career.draftPick(c(), squads, selected); keep(); resume(); },
    'c-club': () => to('c-club'),
    'c-team': () => to('c-team'),
    'c-honours': () => { tab = 'stats'; to('c-honours'); },
    'c-awards': () => { tab = 'awards'; to('c-honours'); },
    'c-tab': (data) => { tab = data.tab; render(); app.querySelector('.scroll').scrollTop = 0; },
    'c-expand': ({ id }) => { if (!expanded.delete(id)) expanded.add(id); render(); },
    'c-squad': () => to('c-squad'),
    'c-offer': () => to('c-offer'),
    'c-pick': ({ id }) => {
      const x = c();
      const xi = career.lineup(x);
      const tapped = x.squad.find((p) => p.id === Number(id));
      const playing = xi.some((p) => p.id === tapped.id);
      const out = xi.find((p) => p.id === selected);
      if (playing) { selected = selected === tapped.id ? null : tapped.id; render(); return; }
      // A bench player: swap for the one tapped, or else the weakest in his position.
      const leaving = out || xi.filter((p) => p.pos === tapped.pos).sort((a, b) => a.rating - b.rating)[0];
      if (!leaving) return;
      selected = null;
      change(() => career.swap(x, leaving.id, tapped.id));
    },
    'c-formation': ({ value }) => { selected = null; change(() => career.setFormation(c(), value)); },
    'c-style': ({ value }) => change(() => { c().tactics.style = value; }),
    'c-best': () => { selected = null; change(() => career.pickBest(c())); },
    'c-focus': () => change(() => career.toggleFocus(c(), selected)),
    'c-perk': ({ key }) => {
      if (confirm !== `perk${key}`) { confirm = `perk${key}`; render(); return; }
      confirm = null;
      change(() => career.choosePerk(c(), key));
    },
    'c-buy': ({ key }) => {
      if (confirm !== `buy${key}`) { confirm = `buy${key}`; render(); return; }
      confirm = null;
      change(() => career.buyUpgrade(c(), key));
    },
    'c-sell': () => {
      if (confirm !== `sell${selected}`) { confirm = `sell${selected}`; render(); return; }
      const id = selected;
      selected = null;
      confirm = null;
      change(() => career.release(c(), id));
    },
    'c-sign': () => { career.sign(c(), squads, selected); keep(); to('c-club'); },
    'c-pass': () => { c().offer = null; keep(); to('c-club'); },
    'c-play': () => { career.playRound(c(), squads); keep(); to('c-match'); kick(); },
    'c-finish': () => { finishNow?.(); },
    'c-on': () => {
      if (finishNow) { finishNow(); return; }
      to(c().offer ? 'c-offer' : 'c-club');
    },
    'c-season': () => { career.nextSeason(c(), squads); keep(); to('c-club'); },
  };

  return { screens, actions };
}
