// The browser for checking Premier League ratings. Not the game.

const data = globalThis.PL_DATA || (await (await fetch('data/pl.json')).json());
const squads = data.squads.map((s) => ({
  ...s,
  players: s.players.map(([id, name, pos, starts, subs, goals, rating, from, formula]) => ({ id, name, pos, starts, subs, goals, rating, from, formula, squad: s })),
}));
const everyone = squads.flatMap((s) => s.players);

const POS = { GK: 'Goalkeepers', DF: 'Defenders', MF: 'Midfielders', FW: 'Forwards' };
const ORDER = ['GK', 'DF', 'MF', 'FW'];

const $ = (id) => document.getElementById(id);
const option = (value, label) => new Option(label, value);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const season = (y) => `${y}–${String(y + 1).slice(2)}`;
const ordinal = (n) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

const years = [...new Set(squads.map((s) => s.year))].sort((a, b) => b - a);
$('when').append(
  option('all', `All, ${season(years.at(-1))} on`), option('1992-1999', '1992 to 2000'), option('2000-2009', '2000 to 2010'),
  option('2010-2019', '2010 to 2020'), option('2020-2025', '2020 to 2026'), ...years.map((y) => option(`${y}-${y}`, season(y))),
);
$('pos').append(option('all', 'Everyone'), ...ORDER.map((p) => option(p, POS[p])));
$('year').append(...years.map((y) => option(y, season(y))));

function fillTeams() {
  const keep = $('team').value;
  const names = squads.filter((s) => s.year === Number($('year').value)).map((s) => s.team).sort();
  $('team').replaceChildren(...names.map((n) => option(n, n)));
  $('team').value = names.includes(keep) ? keep : names[0];
}

function row(p, detail) {
  const marks = [p.from === 'e' ? 'estimated' : '', p.formula === undefined ? '' : `hand-set, formula said ${p.formula}`].filter(Boolean);
  const extra = marks.length ? ` · ${marks.join(' · ')}` : '';
  return `<li><span class="pos">${p.pos}</span><span class="who"><b>${esc(p.name)}</b><span>${esc(detail)}${extra}</span></span><span class="rating${p.formula === undefined ? '' : ' fixed'}">${p.rating}</span></li>`;
}

const record = (p) => `${p.starts}${p.subs ? ` + ${p.subs} sub` : ''} game${p.starts === 1 && !p.subs ? '' : 's'}${p.goals ? `, ${p.goals} goal${p.goals > 1 ? 's' : ''}` : ''}`;
const context = (p) => `${p.squad.team} ${season(p.squad.year)} · ${record(p)}`;
const best = (a, b) => b.rating - a.rating || b.goals - a.goals || a.name.localeCompare(b.name);

let view = 'top';
function draw() {
  let html = '';
  let note = 'Estimated means shared out from the player’s totals for that spell at the club.';
  if (view === 'top') {
    const [from, to] = $('when').value === 'all' ? [0, 9999] : $('when').value.split('-').map(Number);
    html = everyone
      .filter((p) => p.squad.year >= from && p.squad.year <= to && ($('pos').value === 'all' || p.pos === $('pos').value))
      .sort(best).slice(0, 100).map((p) => row(p, context(p))).join('');
    note = `Top 100. ${note}`;
  } else if (view === 'squad') {
    const squad = squads.find((s) => s.year === Number($('year').value) && s.team === $('team').value);
    html = squad.players.slice()
      .sort((a, b) => ORDER.indexOf(a.pos) - ORDER.indexOf(b.pos) || best(a, b))
      .map((p) => row(p, record(p))).join('');
    const link = squad.page ? ` <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(squad.page.replace(/ /g, '_'))}">Wikipedia page</a>` : '';
    note = `Finished ${ordinal(squad.finish)}. ${squad.source === 'table' ? 'Figures from the season’s own table.' : 'No table on the season page: figures from players’ pages.'}`;
    $('note').innerHTML = `${esc(note)}${link}`;
    $('list').innerHTML = html;
    return;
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
