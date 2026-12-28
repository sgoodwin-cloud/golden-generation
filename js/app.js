// The game's screens. Everything that decides anything is in the engine files;
// this draws the state in `save` and turns taps into changes to it.

import { loadSquads } from './squads.js';
import { FORMATIONS, STYLES, POSITIONS, partialHeadline } from './team.js';
import { newDraft, roll, reroll, pick, eligible, openSlots } from './draft.js';
import { playTournament, opponentPool } from './tournament.js';
import { loadSave, writeSave } from './save.js';
import { runStats } from './stats.js';
import { finishRun, matchesOf, records, ranking, goalsScored, squadRating } from './history.js';
import { shareText } from './share.js';
import { careerMode } from './career-app.js';
import { allTimeStats, winRates, POINTS, CHARM_RUNS } from './alltime.js';
import { achievements, justEarned, earnedIn, TIERS, TIER_NAMES } from './achievements.js';
import { shortName, kit, resultTitle, scorers, POSITION_NAMES, POSITION_NAME } from './labels.js';

// Bump together with VERSION in sw.js on every release.
const APP_VERSION = '10';

const app = document.getElementById('app');
const storage = (() => { try { return window.localStorage; } catch { return null; } })();
const data = globalThis.SQUAD_DATA || (await (await fetch('data/squads.json')).json());
const squads = loadSquads(data);
const save = loadSave(storage);
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let screen = 'home';
let selected = null; // player id chosen but not yet added
let confirmNew = false;
let tab = 'team'; // which half of the end screen is showing
let viewing = 0; // which past run is open
let ranked = 'goals'; // which player table the records show
let compared = 'formation'; // what the win rates are split by
const expanded = new Set(); // achievements opened to show their lists
let backTo = 'home'; // where the rules screen returns to
let notice = ''; // one line of feedback under a button
let copyText = ''; // shown to copy by hand when the phone won't share
let ticking = 0; // animation frame of a roll or a match
let shownScreen = '';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const run = () => save.run;
const hidden = () => run().mode === 'memory' && run().draft.picks.length < 11;
let saveFailed = false;
const keep = () => { saveFailed = !writeSave(storage, save); };

const button = (act, label, cls = '', extra = '') =>
  `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${label}</button>`;
const CREDIT = `<p class="credit">Data: <a href="https://www.github.com/jfjelstul/worldcup">Fjelstul World Cup Database</a>, © 2023 Joshua C. Fjelstul, Ph.D., <a href="https://creativecommons.org/licenses/by-sa/4.0/legalcode">CC BY-SA 4.0</a>. Changed for this game: men's squads 1954–2022, ratings added, some positions corrected.</p>`;

const LINES = '<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><path fill="none" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke" d="M1 1H99V99H1Z M1 50H99 M22 1V16H78V1 M22 99V84H78V99 M37 1V6H63V1 M37 99V94H63V99"/><ellipse fill="none" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke" cx="50" cy="50" rx="13" ry="10"/></svg>';
const DEPTH = { GK: 90, DF: 70, MF: 44, FW: 16 };

/** The formation on a pitch: picks as magnets, the rest as dashed rings. */
function pitch(formation, picks, { target = null, ratings = true, paint = (p) => kit(p.code), value = (p) => (ratings ? p.rating : p.shirt) } = {}) {
  let html = `<div class="pitch">${LINES}`;
  for (const pos of POSITIONS) {
    const n = FORMATIONS[formation][pos];
    const have = picks.filter((p) => p.pos === pos);
    for (let i = 0; i < n; i++) {
      // Spread the line, with the wide players a little deeper or higher.
      const x = n === 1 ? 50 : n === 2 ? 35 + i * 30 : 10 + (i * 80) / (n - 1);
      const y = DEPTH[pos] + (n > 2 && (i === 0 || i === n - 1) ? (pos === 'FW' ? 4 : -3) : 0);
      const at = `style="left:${x}%;top:${y}%${have[i] ? `;${paint(have[i])}` : ''}"`;
      if (have[i]) {
        const p = have[i];
        html += `<div class="spot" ${at}><div class="magnet">${value(p)}</div><span>${esc(shortName(p.name))}</span></div>`;
      } else {
        const next = target && target.pos === pos && i === have.length;
        html += `<div class="spot${next ? ' target' : ''}" ${at}><div class="empty"></div><span>${next ? `${esc(shortName(target.name))}?` : pos}</span></div>`;
      }
    }
  }
  return `${html}</div>`;
}

function strengthBar(picks) {
  const d = run().draft;
  const h = hidden() ? null : partialHeadline(picks, d.formation, d.style);
  const show = (v) => (h ? v : '–');
  return `<div class="scores"><span>Attack<b>${show(h?.attack)}</b></span><span>Defence<b>${show(h?.defence)}</b></span><span>${d.formation}, ${d.style}</span></div>`;
}

function playerRow(p, code, { open = true, on = false, note = '' } = {}) {
  return `<button type="button" class="row${on ? ' on' : ''}" data-act="choose" data-id="${p.id}" aria-pressed="${on}" ${open ? '' : 'disabled'}>
    <span class="num" style="${kit(code)}">${p.shirt}</span><span class="name">${esc(p.name)}</span>
    <span class="note">${note}</span>${hidden() ? '' : `<span class="rating">${p.rating}</span>`}</button>`;
}

const bySquadOrder = (a, b) => (hidden() ? a.shirt - b.shirt : b.rating - a.rating || a.shirt - b.shirt);

const SCREENS = {
  home() {
    const s = save.setup;
    const going = run() && !run().done;
    const chip = (key, value, label) =>
      `<button type="button" class="chip${s[key] === value ? ' on' : ''}" data-act="set" data-key="${key}" data-value="${value}" aria-pressed="${s[key] === value}">${label}</button>`;
    const cap = (w) => w[0].toUpperCase() + w.slice(1);
    return `<header class="turf head"><h1 class="big title">Golden<br>Generation</h1>
      <p class="tagline">Draft an XI from 70 years of World Cup squads, then try to win all seven matches without letting a goal in.</p></header>
      <div class="scroll">
        <section class="choose"><h2>Formation</h2><div class="chips">${Object.keys(FORMATIONS).map((f) => chip('formation', f, f)).join('')}</div></section>
        <section class="choose"><h2>Style</h2><div class="chips three">${Object.keys(STYLES).map((k) => chip('style', k, cap(k))).join('')}</div></section>
        <section class="choose"><h2>Mode</h2><div class="chips two">${chip('mode', 'classic', 'Classic')}${chip('mode', 'memory', 'From memory')}</div>
          <p class="hint">${s.mode === 'classic' ? 'Every rating is on show.' : 'Ratings stay hidden until your XI is picked.'}</p></section>
        ${saveFailed ? '<p class="warn">This phone isn’t saving. Check that private browsing is off.</p>' : ''}
        ${CREDIT}<p class="credit">Version ${APP_VERSION}</p>
      </div>
      <div class="actions">
        ${going ? button('resume', `Carry on (${run().draft.picks.length === 11 ? 'tournament' : `pick ${run().draft.picks.length + 1} of 11`})`, 'go') : ''}
        ${button('start', going ? (confirmNew ? (run().result ? 'Tap again to end that run' : 'Tap again to bin that run') : 'New draft') : 'Start draft', going ? '' : 'go')}
        ${button('career', 'Career mode')}
        <div class="pair">${button('records', 'Records', 'small')}${button('stats', 'Stats', 'small')}${button('awards', 'Achievements', 'small')}${button('rules', 'How to play', 'small')}</div>
      </div>`;
  },

  roll() {
    const d = run().draft;
    const squad = squads[d.current];
    const can = new Set(eligible(d, squads).map((p) => p.id));
    const taken = new Set(d.picks.map((p) => p.id));
    const open = openSlots(d);
    // Full positions drop to the bottom of the list.
    const groups = [...POSITIONS].reverse().sort((a, b) => (open[a] === 0) - (open[b] === 0)).map((pos) => {
      const rows = squad.players.filter((p) => p.pos === pos).sort(bySquadOrder)
        .map((p) => playerRow(p, squad.code, { open: can.has(p.id), note: taken.has(p.id) ? 'In your XI' : '' }));
      const full = open[pos] === 0;
      return rows.length ? `<h2 class="group">${POSITION_NAMES[pos]}${full ? ' (full)' : ''}</h2>${rows.join('')}` : '';
    });
    return `<header class="turf head"><div class="bar"><button type="button" class="link" data-act="home">Menu</button><span>Pick ${d.picks.length + 1} of 11</span><span>${d.formation}, ${d.style}</span></div>
      <h1 class="big" id="team">${esc(squad.team)}</h1><div class="wide year" id="year">${squad.year}</div></header>
      <div class="scroll">${groups.join('')}${CREDIT}</div>
      <div class="actions two">
        ${button('topitch', 'See my pitch')}
        ${button('reroll', `Roll again (${d.rerolls} left)`, '', d.rerolls ? '' : 'disabled')}
      </div>`;
  },

  pick() {
    const d = run().draft;
    const squad = squads[d.current];
    const options = eligible(d, squads).sort((a, b) =>
      POSITIONS.indexOf(b.pos) - POSITIONS.indexOf(a.pos) || bySquadOrder(a, b));
    const chosen = options.find((p) => p.id === selected);
    const after = chosen ? [...d.picks, { ...chosen, code: squad.code }] : d.picks;
    return `<div class="turf board"><div class="plainhead" style="padding-left:4px;padding-right:4px"><div class="bar"><h1 class="wide" style="font-size:18px">${esc(squad.team)} ${squad.year}</h1><span>Pick ${d.picks.length + 1} of 11</span></div></div>
        ${pitch(d.formation, d.picks, { target: chosen, ratings: !hidden() })}</div>
      ${strengthBar(after)}
      <div class="scroll">${options.map((p) => playerRow(p, squad.code, { on: p.id === selected, note: POSITION_NAME[p.pos] })).join('')}${CREDIT}</div>
      <div class="actions" style="grid-template-columns:1fr 2fr;display:grid">
        ${button('toroll', 'Squad')}
        ${button('add', chosen ? `Add ${esc(shortName(chosen.name))}` : 'Choose a player', 'go', chosen ? '' : 'disabled')}
      </div>`;
  },

  ready() {
    const d = run().draft;
    const rows = POSITIONS.flatMap((pos) => d.picks.filter((p) => p.pos === pos)).map((p) =>
      `<div class="row"><span class="num" style="${kit(p.code)}">${p.shirt}</span><span class="name">${esc(p.name)}</span><span class="note">${esc(p.team)} ${p.year}</span><span class="rating">${p.rating}</span></div>`);
    return `<div class="turf board"><div class="plainhead" style="padding-left:4px;padding-right:4px"><div class="bar"><h1 class="wide" style="font-size:18px">Your XI</h1><button type="button" class="link" data-act="home">Menu</button></div></div>
        ${pitch(d.formation, d.picks)}</div>
      ${strengthBar(d.picks)}
      <div class="scroll">${rows.join('')}${CREDIT}</div>
      <div class="actions">${button('kickoff', 'Kick off', 'go')}</div>`;
  },

  match() {
    const r = run();
    const m = r.result.matches[r.match];
    const n = r.match + 1;
    const stage = m.stage === 'Group' ? `Group match ${n} of 3` : m.stage;
    const them = opponentPool(squads).find((t) => t.name === m.opponent);
    const rival = r.mode === 'classic' && them ? partialHeadline(them.xi, '4-4-2', 'balanced') : null;
    return `<header class="turf head"><div class="bar"><button type="button" class="link" data-act="home">Menu</button><span>${stage}</span></div>
        <div class="score"><span class="team">Your XI</span><span class="goals" id="score">0–0</span><span class="team">${esc(m.opponent)}</span></div>
        <div class="clock" id="clock"></div>
        ${rival ? `<p class="opp">${esc(m.opponent)}: attack ${rival.attack}, defence ${rival.defence}</p>` : ''}</header>
      <div class="scroll" data-act="finish"><div id="goals"></div><p class="verdict" id="verdict"></p><div id="after"></div>${CREDIT}</div>
      <div class="actions">
        ${button('next', 'Full time', 'go', 'id="next"')}
        ${button('skip', 'Skip to the end', '', 'id="skip"')}
      </div>`;
  },

  result() {
    const r = run();
    return endScreen(r.result, r.draft, `
      <div class="actions two">${button('share', 'Share', '', 'data-of="live"')}${button('again', 'Play again', 'go')}</div>`, 'Menu', 'home', '', unlocked());
  },

  past() {
    const r = save.history[viewing];
    const d = { picks: r.xi, formation: r.formation, style: r.style };
    return endScreen({ ...r, matches: matchesOf(r) }, d, `
      <div class="actions">${button('share', 'Share', 'go', 'data-of="past"')}</div>`, 'Records', 'records', `${date(r.at)} · ${r.formation}, ${r.style}`);
  },

  records() {
    const h = save.history;
    const x = records(h);
    const top = `<header class="turf head"><div class="bar"><button type="button" class="link" data-act="home">Menu</button></div><h1 class="big page-title">Records</h1></header>`;
    if (!x.runs) {
      return `${top}<div class="scroll"><p class="empty-note">Nothing yet. Finish a run and it shows up here.</p></div>
        <div class="actions">${button('home', 'Back to the menu', 'go')}</div>`;
    }
    const facts = [
      ['Runs finished', x.runs], ['World Cups won', x.cups], ['Perfect runs', x.perfect],
      ['Best finish', resultTitle(x.best)], ['Most goals in a run', goalsScored(x.mostGoals)],
      ['Biggest win', x.biggestWin ? `${x.biggestWin.score[0]}–${x.biggestWin.score[1]} v ${esc(x.biggestWin.opponent)}` : '–'],
    ];
    const runs = h.map((r, i) => `<button type="button" class="row" data-act="open" data-i="${i}">
      <span class="name">${resultTitle(r)}<small>${date(r.at)} · ${r.formation}, ${r.style}${r.mode === 'memory' ? ', from memory' : ''}</small></span>
      <span class="note">${goalsScored(r)} scored, ${r.conceded} let in</span><span class="rating">${rated(squadRating(r.xi))}</span></button>`).slice(-RUNS_SHOWN).reverse();
    return `${top}<div class="scroll"><div class="pad">
        <table>${facts.map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('')}</table>
      </div>
      <h2 class="group">Squad ratings</h2>${ratingPanel(h, x.rating)}
      <h2 class="group">Players, all runs</h2>${playerTable(x.players)}
      <h2 class="group">${h.length > RUNS_SHOWN ? `Last ${RUNS_SHOWN} runs` : 'Every run'}</h2>${runs.join('')}${CREDIT}</div>`;
  },

  stats() {
    const x = allTimeStats(save.history);
    const top = `<header class="turf head"><div class="bar"><button type="button" class="link" data-act="home">Menu</button></div><h1 class="big page-title">Stats</h1></header>`;
    if (!x) {
      return `${top}<div class="scroll"><p class="empty-note">Nothing yet. Finish a run and it shows up here.</p></div>
        <div class="actions">${button('home', 'Back to the menu', 'go')}</div>`;
    }
    return `${top}<div class="scroll">
      <h2 class="group">Your all-time XI</h2>${allTimePanel(x.allTime)}
      <h2 class="group">Lucky charms</h2>${charmPanel(x.charms)}
      <h2 class="group">Best partnerships</h2>${partnerPanel(x.partnerships)}
      <h2 class="group">Bogey team</h2>${opponentPanel(x.opponents)}
      <h2 class="group">Formations and styles</h2>${setupPanel(save.history)}${CREDIT}</div>`;
  },

  awards() {
    const h = save.history;
    const list = achievements(h, squads);
    const got = list.filter((a) => a.earned).length;
    const section = (group, title) => `<h2 class="group">${title}</h2>${list.filter((a) => a.group === group).map((a) => awardCard(a, h)).join('')}`;
    return `<header class="turf head"><div class="bar"><button type="button" class="link" data-act="home">Menu</button><span>${got} of ${list.length} unlocked</span></div><h1 class="big page-title">Achievements</h1></header>
      <div class="scroll">
        ${section('collection', 'Collections')}${section('challenge', 'Single-run challenges')}${section('moment', 'Moments')}
        <h2 class="group">Milestones</h2>${Object.keys(TIERS).map((k) => tierCard(k, list)).join('')}${CREDIT}</div>`;
  },

  rules() {
    const shown = copyText ? `<textarea class="copy" readonly rows="8">${esc(copyText)}</textarea>` : '';
    return `<header class="turf head"><div class="bar"><button type="button" class="link" data-act="back">Back</button></div><h1 class="big page-title">How to play</h1></header>
      <div class="scroll"><div class="pad words">
        <p>Each roll gives you a real squad from a men’s World Cup between 1954 and 2022. Take one player for an empty place in your formation, then roll again, until you have eleven. You can’t pick the same footballer twice.</p>
        <p>You get three extra rolls per run for squads you don’t fancy.</p>
        <p>Your XI then plays three group matches. The top two go through to the last 16, quarter-final, semi-final and final. A level knockout match goes to extra time, then penalties.</p>
        <p><b>The target is a perfect run:</b> seven wins without letting in a goal. A shoot-out win doesn’t count.</p>
        <h2>Ratings, style and mode</h2>
        <p>A rating is for one player at one World Cup, so the same footballer can be rated very differently four years apart. We work them out from starts, goals, awards and how far the team got, then correct some by hand.</p>
        <p>Attacking style scores more and lets in more; defensive does the opposite. <b>Classic</b> shows every rating. <b>From memory</b> hides them until your XI is picked.</p>
        <h2>Put it on your home screen</h2>
        <p><b>iPhone:</b> open the game in Safari, tap Share, then Add to Home Screen.</p>
        <p><b>Android:</b> open it in Chrome, tap the three dots, then Add to Home screen or Install app.</p>
        <p>Once it has opened from the home screen it works with no signal. The home screen copy keeps its own records, so add it before you start playing.</p>
        ${button('share', 'Share the game', '', 'data-of="game"')}
        ${button('checkupdate', 'Check for update')}
        <p class="notice" role="status">${notice}</p>${shown}
        <h2>About</h2>
        <p>Version ${APP_VERSION}. Golden Generation is a fan-made game. It has no link with FIFA, any football association or any player.</p>
        <p>Typeface: Archivo, under the SIL Open Font License.</p>
      </div>${CREDIT}</div>`;
  },
};

const date = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const rated = (v) => (v === null ? '–' : v.toFixed(1));

/** Average XI ratings, and the strongest and weakest drafted, which open their runs. */
function ratingPanel(history, s) {
  const facts = [['Average XI', s.average], ['Average when you win the World Cup', s.winners], ['Average when you don’t', s.others]];
  const squad = (label, r) => `<button type="button" class="row" data-act="open" data-i="${history.indexOf(r)}">
    <span class="name">${label}<small>${resultTitle(r)} · ${date(r.at)}</small></span><span class="rating">${rated(squadRating(r.xi))}</span></button>`;
  return `<div class="pad"><table>${facts.map(([k, v]) => `<tr><td>${k}</td><td><b>${rated(v)}</b></td></tr>`).join('')}</table></div>
    ${squad('Highest rated XI', s.highest)}${squad('Lowest rated XI', s.lowest)}`;
}

/** One achievement. Collections open to show what's ticked off and what's missing. */
function awardCard(a, history) {
  const hidden = a.secret && !a.earned;
  const when = a.earned ? `Unlocked ${date(a.earned.at)} · ${a.note || earnedIn(history, a)}` : hidden ? '' : a.note;
  const head = `<span class="mark" aria-hidden="true">${a.earned ? '✓' : hidden ? '?' : ''}</span>
    <span class="what"><b>${hidden ? 'Secret achievement' : a.title}</b>
      <small>${hidden ? 'Unlock it to find out what it is.' : a.how}</small>
      ${when ? `<small class="when">${esc(when)}</small>` : ''}
      ${a.parts ? `${meter(a.have, a.total)}<small class="when">${a.have} of ${a.total} · ${expanded.has(a.id) ? 'Hide the list' : a.earned ? 'Show the list' : 'Show what’s missing'}</small>` : ''}</span>`;
  const cls = `award${a.earned ? ' got' : ''}`;
  if (!a.parts) return `<div class="${cls}">${head}<span class="sr">${a.earned ? 'Unlocked' : 'Locked'}</span></div>`;
  const open = expanded.has(a.id);
  const names = (items, ticked) => `<ul class="names${ticked ? ' ticked' : ''}">${items.map((x) =>
    `<li>${ticked ? '✓ ' : ''}${esc(x.name)}${x.hint && !ticked ? ` <small>${x.hint}</small>` : ''}</li>`).join('')}</ul>`;
  return `<button type="button" class="${cls}" data-act="expand" data-id="${a.id}" aria-expanded="${open}">${head}</button>${open ? `<div class="pad detail">${a.parts.map((p) => `
    <h3>${p.label}: still needed (${p.missing.length})</h3>${p.missing.length ? names(p.missing, false) : '<p class="hint">None. All done.</p>'}
    ${p.done.length ? `<h3>Done (${p.done.length})</h3>${names(p.done, true)}` : ''}`).join('')}</div>` : ''}`;
}

const meter = (have, total) => `<span class="meter" aria-hidden="true"><i style="width:${(100 * have) / total}%"></i></span>`;

/** Bronze, silver and gold for one count, with the bar aimed at the next medal. */
function tierCard(key, list) {
  const medals = list.filter((a) => a.tier === key);
  const next = medals.find((a) => !a.earned);
  const last = medals[medals.length - 1];
  const aim = next || last;
  return `<div class="award${next ? '' : ' got'}"><span class="mark" aria-hidden="true">${next ? '' : '✓'}</span>
    <span class="what"><b>${TIERS[key].title}</b>
      <span class="medals">${medals.map((a, i) => `<span class="medal m${i}${a.earned ? ' on' : ''}">${a.earned ? '✓ ' : ''}${TIER_NAMES[i]} ${a.total}</span>`).join('')}</span>
      ${meter(aim.have, aim.total)}
      <small class="when">${aim.have} of ${aim.total} ${TIERS[key].unit}</small></span></div>`;
}

/** What the run just finished has unlocked. */
function unlocked() {
  const fresh = justEarned(achievements(save.history, squads), save.history);
  if (!fresh.length) return '';
  return `<button type="button" class="unlocked" data-act="awards"><b>${fresh.length === 1 ? 'Achievement' : `${fresh.length} achievements`} unlocked</b> ${fresh.map((a) => a.title).join(', ')}</button>`;
}

const percent = (v) => `${Math.round(100 * v)}%`;
const table = (head, rows) => `<table class="stats"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</table>`;
const headline = (label, name, note) => `<div class="fact"><span>${label}</span><b>${name}</b><small>${note}</small></div>`;

/** The XI on the pitch, showing points, with what earned them underneath. */
function allTimePanel({ formation, xi }) {
  const rows = [...xi].sort((a, b) => b.points - a.points).map((p) => [
    `${esc(p.name)} <small>${p.pos}</small>`, p.runs, p.goals, p.assists, `<b>${p.points}</b>`]);
  return `<div class="turf board">${pitch(formation, xi, { value: (p) => p.points })}</div>
    <div class="pad"><p class="hint">Points from all your runs: ${POINTS.goal} a goal, ${POINTS.assist} an assist, ${POINTS.win} a win. A clean sheet is worth ${POINTS.cleanSheet.GK} to keepers and defenders and ${POINTS.cleanSheet.MF} to midfielders. Shown in ${formation}, the formation you use most.</p>
    ${table(['Player', 'Picks', 'Goals', 'Assists', 'Points'], rows)}</div>`;
}

function charmPanel(charms) {
  if (!charms.length) return `<div class="pad"><p class="hint">No lucky charm yet. It takes a player picked in at least ${CHARM_RUNS} runs who has won a World Cup with you.</p></div>`;
  return `<div class="pad"><p class="hint">How often you win the World Cup with them in the XI. Players picked ${CHARM_RUNS} times or more.</p>
    ${table(['Player', 'Picks', 'Cups', 'Win rate'], charms.map((c) => [esc(c.name), c.runs, c.cups, `<b>${percent(c.rate)}</b>`]))}</div>`;
}

function partnerPanel(pairs) {
  if (!pairs.length) return '<div class="pad"><p class="hint">No assisted goals yet.</p></div>';
  return `<div class="pad">${table(['Set up by → scored by', 'Goals'], pairs.map((p) => [`${esc(shortName(p.from))} → ${esc(shortName(p.to))}`, `<b>${p.goals}</b>`]))}</div>`;
}

function opponentPanel({ bogey, favourite, table: teams }) {
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const bogeyNote = bogey && (bogey.knockouts ? `Knocked you out ${times(bogey.knockouts)}` : `Beaten you ${times(bogey.lost)}`);
  const rows = teams.slice(0, OPPONENTS_SHOWN).map((t) => [esc(t.team), t.played, t.won, t.lost, t.knockouts]);
  return `<div class="pad">${bogey ? headline('Your bogey team', esc(bogey.team), bogeyNote) : headline('Your bogey team', 'Nobody yet', 'You haven’t lost a match')}
    ${favourite ? headline('You beat them most', esc(favourite.team), `Beaten ${times(favourite.won)}`) : ''}
    ${table(['Met most', 'P', 'Won', 'Lost', 'Put you out'], rows)}</div>`;
}

const SPLITS = { formation: 'Formation', style: 'Style', both: 'Both' };

function setupPanel(history) {
  const tabs = Object.entries(SPLITS).map(([k, label]) =>
    `<button type="button" class="chip${compared === k ? ' on' : ''}" data-act="compare" data-by="${k}" aria-pressed="${compared === k}">${label}</button>`);
  const cap = (w) => w[0].toUpperCase() + w.slice(1);
  const rows = winRates(history, compared).map((r) => [
    compared === 'style' ? cap(r.name) : r.name, r.runs, r.cups, percent(r.cupRate), percent(r.matchRate)]);
  return `<div class="tabs three">${tabs.join('')}</div><div class="pad">
    ${table([SPLITS[compared === 'both' ? 'formation' : compared], 'Runs', 'Cups', 'Cup rate', 'Matches won'], rows)}
    <p class="hint">Best cup rate first. A handful of runs can flatter a setup.</p></div>`;
}

const OPPONENTS_SHOWN = 10;
const RUNS_SHOWN = 20;
const RANKINGS = { goals: 'Goals', assists: 'Assists', runs: 'Most picked' };
const COLUMNS = { goals: 'Goals', assists: 'Assists', runs: 'Picks' };

/** The top 20 by the chosen figure, which is the first column. */
function playerTable(players) {
  const keys = [ranked, ...Object.keys(COLUMNS).filter((k) => k !== ranked)];
  const tabs = Object.entries(RANKINGS).map(([k, label]) =>
    `<button type="button" class="chip${ranked === k ? ' on' : ''}" data-act="rank" data-by="${k}" aria-pressed="${ranked === k}">${label}</button>`);
  const rows = ranking(players, ranked).map((p) =>
    `<tr><td>${p.rank}</td><td>${esc(p.name)}</td>${keys.map((k) => `<td>${p[k]}</td>`).join('')}</tr>`);
  return `<div class="tabs three">${tabs.join('')}</div><div class="pad">${rows.length
    ? `<table class="ranking"><tr><th></th><th>Player</th>${keys.map((k) => `<th>${COLUMNS[k]}</th>`).join('')}</tr>${rows.join('')}</table>`
    : `<p class="hint">No ${ranked} yet.</p>`}</div>`;
}

/** The end of a run, whether it has just finished or is being looked back at. */
function endScreen(res, d, actions, backLabel, backAct, when = '', banner = '') {
  const goals = res.matches.reduce((sum, m) => sum + m.score[0], 0);
  const top = scorers(res.matches)[0];
  const fixtures = res.matches.map((m) => `<div class="fixture"><span class="stage">${m.stage}</span><span class="vs">${esc(m.opponent)}</span><span class="res wide">${m.score[0]}–${m.score[1]}${m.pens ? `<small>${m.pens[0]}–${m.pens[1]} pens</small>` : m.extraTime ? '<small>after extra time</small>' : ''}</span></div>`);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const shootouts = res.matches.filter((m) => m.pens && m.winner === 0).length;
  return `<header class="plainhead"><div class="bar"><button type="button" class="link" data-act="${backAct}">${backLabel}</button><span>${when}</span></div>
      <h1 class="big result-title">${resultTitle(res)}</h1>
      <p class="summary">${count(res.wins, 'win', 'wins')}, ${shootouts ? `${count(shootouts, 'shoot-out win', 'shoot-out wins')}, ` : ''}${goals} scored, ${res.conceded} let in.${top ? ` Top scorer ${esc(shortName(top.name))}, ${top.goals}.` : ''}</p>
      <p class="notice" role="status">${notice}</p>${banner}</header>
    <div class="tabs">${['team', 'stats'].map((t) => `<button type="button" class="chip${tab === t ? ' on' : ''}" data-act="tab" data-tab="${t}" aria-pressed="${tab === t}">${t === 'team' ? 'Matches' : 'Stats'}</button>`).join('')}</div>
    <div class="scroll flush">${copyText ? `<textarea class="copy" readonly rows="8">${esc(copyText)}</textarea>` : ''}${tab === 'team' ? `<div class="turf board">${pitch(d.formation, d.picks)}</div>
      <div class="pad">${fixtures.join('')}${CREDIT}</div>` : `<div class="pad">${statsPanel(res, d)}${CREDIT}</div>`}</div>
    ${actions}`;
}

function statsPanel(res, d) {
  const s = runStats(res.matches, d.picks);
  const goal = (g) => (g ? `${g.minute}’, ${esc(shortName(g.name))}` : null);
  const win = s.biggestWin;
  const facts = [
    ['Squad rating', rated(squadRating(d.picks))], ['Matches played', s.played], ['Goals scored', s.scored], ['Goals let in', s.conceded],
    ['Clean sheets', s.cleanSheets], ['Shots', s.shots], ['Shots on target', s.onTarget],
    ['Shots that went in', s.conversion === null ? null : `${s.conversion}%`],
    ['Average possession', s.possession === null ? null : `${s.possession}%`],
    ['Shots faced', s.shotsFaced], ['Saves', s.saves], ['Hat-tricks', s.hatTricks],
    ['Biggest win', win ? `${win.score[0]}–${win.score[1]} v ${esc(win.opponent)}` : null],
    ['Fastest goal', goal(s.fastest)], ['Latest goal', goal(s.latest)],
  ].filter(([, v]) => v !== null);
  const assists = s.players[0].assists !== null;
  const rows = s.players.map((p) => `<tr><td>${esc(p.name)} <small>${p.pos}</small></td><td>${p.goals}</td>${assists ? `<td>${p.assists}</td>` : ''}</tr>`);
  return `<table><tr><th>Player</th><th>Goals</th>${assists ? '<th>Assists</th>' : ''}</tr>${rows.join('')}</table>
    <table><tr><th>Your run</th><th></th></tr>${facts.map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('')}</table>`;
}

function render() {
  cancelAnimationFrame(ticking);
  app.classList.remove('spinning');
  const scroll = app.querySelector('.scroll');
  const top = screen === shownScreen && scroll ? scroll.scrollTop : 0;
  app.innerHTML = SCREENS[screen]();
  app.querySelector('.scroll').scrollTop = top;
  if (screen === 'roll') fit(document.getElementById('team'));
  shownScreen = screen;
}

/** Size a country name so no word of it breaks or runs off the screen. */
function fit(el) {
  let size = el.textContent.length > 11 ? 64 : 96;
  el.style.fontSize = `${size}px`;
  while (size > 36 && el.scrollWidth > el.clientWidth) el.style.fontSize = `${size -= 4}px`;
}

const go = (to) => { screen = to; render(); };

/** Draw the next squad and flick through a few names before landing on it. */
function showRoll(animate) {
  go('roll');
  if (!animate) return;
  app.querySelector('.scroll').scrollTop = 0;
  if (still) return;
  app.classList.add('spinning');
  const team = document.getElementById('team');
  const year = document.getElementById('year');
  const final = [team.textContent, year.textContent];
  const start = performance.now();
  let last = 0;
  let i = run().draft.current;
  const step = (now) => {
    if (now - start > 550) {
      [team.textContent, year.textContent] = final;
      fit(team);
      app.classList.remove('spinning');
      return;
    }
    if (now - last > 70) {
      last = now;
      i = (i + 137) % squads.length;
      team.textContent = squads[i].team;
      year.textContent = squads[i].year;
      fit(team);
    }
    ticking = requestAnimationFrame(step);
  };
  ticking = requestAnimationFrame(step);
}

/** Where a run in progress picks up. */
function resume() {
  const r = run();
  if (r.done) go('result');
  else if (r.result) { go('match'); kickMatch(); }
  else if (r.draft.picks.length === 11) go('ready');
  else showRoll(false);
}

function startDraft() {
  // A tournament already played counts, even if it wasn't watched to the end.
  finishRun(save);
  tab = 'team';
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const { formation, style, mode } = save.setup;
  save.run = { seed, mode, draft: roll(newDraft(formation, style, seed), squads), result: null, match: 0, done: false };
  selected = null;
  keep();
  showRoll(true);
}

// The match on screen: the clock runs, goals arrive at their minute.
let finishNow = null;

function kickMatch() {
  const r = run();
  const m = r.result.matches[r.match];
  const end = m.extraTime ? 120 : 90;
  const el = (id) => document.getElementById(id);
  const goals = m.goals.slice().sort((a, b) => a.minute - b.minute);
  let next = 0;
  const score = [0, 0];
  const upTo = (minute) => {
    for (; next < goals.length && goals[next].minute <= minute; next++) {
      const g = goals[next];
      score[g.side]++;
      const who = esc(shortName(g.name));
      el('goals').insertAdjacentHTML('beforeend', `<div class="goal"><span class="home">${g.side ? '' : who}</span><span class="min">${g.minute}’</span><span>${g.side ? who : ''}</span></div>`);
    }
    el('score').textContent = `${score[0]}–${score[1]}`;
    el('clock').textContent = `${minute}’`;
  };
  finishNow = () => {
    finishNow = null;
    cancelAnimationFrame(ticking);
    upTo(end);
    el('clock').textContent = m.pens ? `Penalties ${m.pens[0]}–${m.pens[1]}` : m.extraTime ? 'After extra time' : 'Full time';
    const last = r.match === r.result.matches.length - 1;
    const verdict = m.winner === 0 ? (m.pens ? 'Through on penalties' : 'Won') : m.winner === 1 ? (m.pens ? 'Out on penalties' : 'Lost') : 'Drawn';
    el('verdict').textContent = verdict;
    if (r.match === 2) el('after').innerHTML = groupTable(r.result);
    el('next').textContent = last ? 'See how you did' : 'Next match';
    el('skip').hidden = last;
  };
  if (still) return finishNow();
  const start = performance.now();
  const length = end * 35;
  const step = (now) => {
    const minute = Math.min(end, Math.floor(((now - start) / length) * end));
    upTo(Math.max(0, minute));
    if (minute >= end) finishNow();
    else ticking = requestAnimationFrame(step);
  };
  ticking = requestAnimationFrame(step);
}

function groupTable(res) {
  const rows = res.table.map((t) => `<tr class="${t.team === 'Your XI' ? 'you' : ''}"><td>${esc(t.team)}</td><td>${t.p}</td><td>${t.gf}</td><td>${t.ga}</td><td>${t.pts}</td></tr>`);
  return `<table><tr><th>Group</th><th>P</th><th>For</th><th>Ag</th><th>Pts</th></tr>${rows.join('')}</table>
    <p class="hint">Top two go through${res.out === 'Group' ? '. You’re out.' : '.'}</p>`;
}

function clearNotes() { notice = ''; copyText = ''; }

const ACTIONS = {
  set({ key, value }) { save.setup[key] = value; keep(); render(); },
  start() {
    if (run() && !run().done && !confirmNew) { confirmNew = true; render(); return; }
    confirmNew = false;
    startDraft();
  },
  resume,
  tab(data) { tab = data.tab; render(); app.querySelector('.scroll').scrollTop = 0; },
  home() { confirmNew = false; selected = null; clearNotes(); go('home'); },
  records() { clearNotes(); go('records'); },
  rank({ by }) { ranked = by; render(); },
  stats() { clearNotes(); go('stats'); },
  compare({ by }) { compared = by; render(); },
  awards() { clearNotes(); go('awards'); },
  expand({ id }) {
    if (!expanded.delete(id)) expanded.add(id);
    render();
  },
  open({ i }) { viewing = Number(i); tab = 'team'; clearNotes(); go('past'); },
  rules() { backTo = screen; clearNotes(); go('rules'); },
  back() { clearNotes(); go(backTo); },
  async share({ of }) {
    const r = of === 'live' ? { ...run().result, xi: run().draft.picks, formation: run().draft.formation, style: run().draft.style }
      : of === 'past' ? { ...save.history[viewing], matches: matchesOf(save.history[viewing]) }
        : null;
    const text = shareText(r);
    clearNotes();
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      notice = 'Copied. Paste it into a message.';
    } catch (err) {
      if (err?.name === 'AbortError') return; // closed the share sheet
      notice = 'Press and hold to copy this:';
      copyText = text;
    }
    render();
  },
  checkupdate() { checkForUpdate(); },
  choose({ id }) {
    selected = Number(id);
    go('pick');
    app.querySelector('.row.on')?.scrollIntoView({ block: 'nearest' });
  },
  topitch() { go('pick'); },
  toroll() { go('roll'); },
  reroll() {
    run().draft = reroll(run().draft, squads);
    selected = null;
    keep();
    showRoll(true);
  },
  add() {
    const r = run();
    r.draft = pick(r.draft, squads, selected);
    selected = null;
    if (r.draft.picks.length === 11) { keep(); go('ready'); return; }
    r.draft = roll(r.draft, squads);
    keep();
    showRoll(true);
  },
  kickoff() {
    const r = run();
    const d = r.draft;
    // Kept in the save, so a later change to the engine can't rewrite this run.
    r.result = playTournament(squads, { xi: d.picks, formation: d.formation, style: d.style }, r.seed);
    r.match = 0;
    keep();
    go('match');
    kickMatch();
  },
  finish() { finishNow?.(); },
  next() {
    if (finishNow) { finishNow(); return; }
    const r = run();
    if (r.match === r.result.matches.length - 1) { ACTIONS.skip(); return; }
    r.match++;
    keep();
    go('match');
    kickMatch();
  },
  skip() { tab = 'team'; finishNow = null; clearNotes(); finishRun(save); keep(); go('result'); },
  again() {
    Object.assign(save.setup, { formation: run().draft.formation, style: run().draft.style, mode: run().mode });
    startDraft();
  },
};

const mode = careerMode({ app, storage, esc, button, pitch, go, render, still, keepFailed: () => saveFailed });
Object.assign(SCREENS, mode.screens);
Object.assign(ACTIONS, mode.actions);

app.addEventListener('click', (e) => {
  const target = e.target.closest('[data-act]');
  if (!target || target.disabled || e.target.closest('a')) return;
  ACTIONS[target.dataset.act](target.dataset);
});

render();

// ---------- Offline support and updates (pattern from Grassroots Manager and Qwixx Score) ----------

let registration = null;
const updateBar = document.getElementById('update');

function offerUpdate(worker) {
  updateBar.hidden = false;
  document.body.classList.add('has-update');
  updateBar.onclick = () => worker.postMessage('skipWaiting');
}

async function startServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // Only reload on a change of worker if one was already running, never on a first install.
  const hadController = !!navigator.serviceWorker.controller;
  registration = await navigator.serviceWorker.register('sw.js');
  // Catch an update whatever stage it's at: already waiting, mid-download, or found later.
  const track = (worker) => {
    if (!worker) return;
    const check = () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker); };
    worker.addEventListener('statechange', check);
    check();
  };
  track(registration.waiting);
  track(registration.installing);
  registration.addEventListener('updatefound', () => track(registration.installing));
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloading) { reloading = true; location.reload(); }
  });
  const look = () => registration.update().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); });
  look();
  // Put back anything missing from the offline copy.
  navigator.serviceWorker.ready.then((ready) => ready.active?.postMessage('repair'));
}

/** Ask the server which version is out, past its own caching. */
async function checkForUpdate() {
  const say = (text) => { notice = text; if (screen === 'rules') render(); };
  say('Checking…');
  try {
    const text = await (await fetch(`sw.js?check=${Date.now()}`, { cache: 'no-store' })).text();
    const latest = Number(text.match(/golden-generation-v(\d+)/)[1]);
    if (latest <= Number(APP_VERSION)) return say(`You’re up to date (version ${APP_VERSION}).`);
    await registration?.update();
    say(`Version ${latest} is out. An “Update ready” bar appears at the top once it has downloaded; try again in a few minutes if it doesn’t.`);
  } catch {
    say('Couldn’t check. Are you online?');
  }
}

startServiceWorker().catch(() => {});
// Ask the phone not to clear the records if it runs short of space.
navigator.storage?.persist?.().catch(() => {});
