// The plain squad browser for checking ratings (milestone 1). Not the game.

import { loadSquads } from './squads.js';

const data = globalThis.SQUAD_DATA || (await (await fetch('data/squads.json')).json());
const squads = loadSquads(data);
const everyone = squads.flatMap((s) => s.players.map((p) => ({ ...p, squad: s })));

const POS = { GK: 'Goalkeepers', DF: 'Defenders', MF: 'Midfielders', FW: 'Forwards' };
const FINISH = { W: 'Winners', RU: 'Runners-up', 3: 'Third', 4: 'Fourth', QF: 'Quarter-finals', R2: 'Second round', G: 'Group stage' };
const ORDER = ['GK', 'DF', 'MF', 'FW'];

const $ = (id) => document.getElementById(id);
const option = (value, label) => new Option(label, value);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const years = [...new Set(squads.map((s) => s.year))].sort((a, b) => b - a);
$('when').append(
  option('all', 'All, 1954–2022'), option('1954-1966', '1954–1966'), option('1970-1982', '1970–1982'),
  option('1986-1998', '1986–1998'), option('2002-2022', '2002–2022'), ...years.map((y) => option(`${y}-${y}`, y)),
);
$('pos').append(option('all', 'Everyone'), ...ORDER.map((p) => option(p, POS[p])));
$('year').append(...years.map((y) => option(y, y)));

function fillTeams() {
  const keep = $('team').value;
  const names = squads.filter((s) => s.year === Number($('year').value)).map((s) => s.team).sort();
  $('team').replaceChildren(...names.map((n) => option(n, n)));
  $('team').value = names.includes(keep) ? keep : names.includes('England') ? 'England' : names[0];
}

function row(p, detail) {
  const fixed = p.formula === undefined ? '' : ` · hand-set, formula said ${p.formula}`;
  return `<li><span class="pos">${p.pos}</span><span class="who"><b>${esc(p.name)}</b><span>${esc(detail)}${fixed}</span></span><span class="rating${fixed ? ' fixed' : ''}">${p.rating}</span></li>`;
}

const record = (p) => {
  const parts = [];
  if (p.starts !== null) parts.push(`${p.starts} starts${p.subs ? ` + ${p.subs} sub` : ''}`);
  if (p.goals) parts.push(`${p.goals} goal${p.goals > 1 ? 's' : ''}`);
  return parts.join(', ') || (p.starts === null ? 'line-ups not recorded' : 'did not play');
};
const context = (p) => `${p.squad.team} ${p.squad.year} · ${record(p)}`;
const best = (a, b) => b.rating - a.rating || b.goals - a.goals || a.name.localeCompare(b.name);

let view = 'top';
function draw() {
  let html = '';
  let note = 'Green ratings were set by hand.';
  if (view === 'top') {
    const [from, to] = $('when').value === 'all' ? [1954, 2022] : $('when').value.split('-').map(Number);
    html = everyone
      .filter((p) => p.squad.year >= from && p.squad.year <= to && ($('pos').value === 'all' || p.pos === $('pos').value))
      .sort(best).slice(0, 100).map((p) => row(p, context(p))).join('');
    note = `Top 100. ${note}`;
  } else if (view === 'squad') {
    const squad = squads.find((s) => s.year === Number($('year').value) && s.team === $('team').value);
    html = squad.players.slice()
      .sort((a, b) => ORDER.indexOf(a.pos) - ORDER.indexOf(b.pos) || best(a, b))
      .map((p) => row(p, `No. ${p.shirt} · ${record(p)}`)).join('');
    note = `${FINISH[squad.finish]}, ${squad.games} matches. ${note}`;
  } else {
    const q = plain($('name').value.trim());
    const found = q.length < 2 ? [] : everyone.filter((p) => plain(p.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name) || a.squad.year - b.squad.year).slice(0, 150);
    html = found.map((p) => row(p, context(p))).join('');
    note = q.length < 2 ? 'Type at least two letters.' : found.length ? note : 'No one by that name.';
  }
  $('note').textContent = note;
  $('list').innerHTML = html;
}

document.querySelector('nav').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  view = button.dataset.view;
  for (const b of document.querySelectorAll('nav button')) b.classList.toggle('on', b === button);
  for (const r of document.querySelectorAll('[data-for]')) r.hidden = r.dataset.for !== view;
  draw();
});
$('year').addEventListener('change', () => { fillTeams(); draw(); });
for (const id of ['when', 'pos', 'team']) $(id).addEventListener('change', draw);
$('name').addEventListener('input', draw);
fillTeams();
draw();
