// Reads one club season page: who was in the squad, and their league
// appearances and goals. Page layouts vary a lot, so every pair of columns is
// a candidate and the one that adds up to the club's real league season wins.

import { links, tables } from './html.js';

const NAME_HEAD = /^(player|name|squad member)/i;
const APPS_HEAD = /apps|appearances|\bapp\b|\bpld\b|\bpl\b|starts|^league$|premier|fapl|\bprem\b/i;
const GOAL_HEAD = /goals?\b|\bgls\b|scored/i;
const SUB_HEAD = /^subs?\b|substitut/i;
const LEAGUE = /premier|league(?! cup)|fapl|\bpl\b|\bprem\b/i;
const OTHER = /cup|total|europe|uefa|champions|shield|friendl|trophy|efl|carabao|coca|rumbelows|worthington|carling/i;
const NOT_APPS = /card|yellow|game|attendance|round|week|red\b|clean|conced|assist|rank|minute|shirt|^no\.?$|number|age|date|pos|nat|fee|from|to\b/i;
const POS = { gk: 'GK', goalkeeper: 'GK', df: 'DF', defender: 'DF', mf: 'MF', midfielder: 'MF', fw: 'FW', forward: 'FW', fwd: 'FW', striker: 'FW', cf: 'FW', lb: 'DF', rb: 'DF', cb: 'DF', cm: 'MF', dm: 'MF', am: 'MF', lm: 'MF', rm: 'MF', lw: 'FW', rw: 'FW' };

const NOT_PLAYER = /F\.C\.|A\.F\.C\.|national|football team|season|\bCup\b|League|List of|Stadium|\(city\)/i;

export function position(text) {
  return /\d/.test(text) ? null : POS[text.toLowerCase().replace(/[^a-z]/g, '')] || null;
}

/** "3 (1)", "3+1", "38" → { starts, subs, split }. Null when there is no number. */
export function appearances(text) {
  const t = text.replace(/[*†‡#^]|\[[^\]]*\]/g, '').trim();
  let m = t.match(/^(\d{1,2})\s*(?:\(\s*\+?\s*(\d{1,2})\s*\)|\+\s*(\d{1,2}))$/);
  if (m) return { starts: Number(m[1]), subs: Number(m[2] ?? m[3]), split: true };
  m = t.match(/^\((\d{1,2})\)$/);
  if (m) return { starts: 0, subs: Number(m[1]), split: true };
  return /^\d{1,2}$/.test(t) ? { starts: Number(t), subs: 0, split: false } : null;
}

const number = (text) => {
  const m = text.replace(/[*†‡#^]|\[[^\]]*\]/g, '').trim().match(/^(\d{1,2})(\s*\(\s*\d+\s*pens?\.?\s*\))?$/i);
  return m ? Number(m[1]) : /^[-–—]?$/.test(text.trim()) ? 0 : null;
};

function playerIn(cell) {
  return links(cell.html).find((l) => !NOT_PLAYER.test(l.title) && /\p{L}{2}/u.test(l.name)) || null;
}

/** Header rows, a label for each column and the player rows of one table. */
function shape(table) {
  const { grid } = table;
  let first = grid.findIndex((r) => !r.every((c) => c.head || !c.text) && r.some((c) => playerIn(c)));
  if (first < 0) return null;
  const width = Math.max(...grid.map((r) => r.length));
  // A "Goalkeepers" band across the table is a divider, not a column heading.
  const head = grid.slice(0, first).filter((r) => !r.every((c) => /^(goalkeeper|defender|midfielder|forward)s?$|^$/i.test(c.text)));
  const label = Array.from({ length: width }, (_, c) => [...new Set(head.map((r) => r[c]?.text || ''))].filter(Boolean).join(' / '));
  const rows = grid.slice(first);
  let nameCol = label.findIndex((l) => l.split(' / ').some((p) => NAME_HEAD.test(p)));
  const count = (c) => rows.filter((r) => r[c] && playerIn(r[c])).length;
  if (nameCol < 0 || count(nameCol) < rows.length / 3) {
    nameCol = [...label.keys()].sort((a, b) => count(b) - count(a))[0];
  }
  if (count(nameCol) < 3) return null;
  const people = [];
  for (const r of rows) {
    const cell = r[nameCol];
    const link = cell && playerIn(cell);
    if (!link) continue;
    const pos = r.map((c, i) => (i !== nameCol && c.text.length <= 12 ? position(c.text) : null)).find(Boolean) || null;
    people.push({ title: link.title, name: link.name, red: link.red, pos, cells: r });
  }
  return { label, people, nameCol };
}

function candidates({ label, people, nameCol }, heading) {
  const out = [];
  const width = label.length;
  // Beside "signed from" or a date of birth, "Apps" means a whole career at the club.
  if (label.some((l) => /signed|date of birth|\bfee\b|joined|contract/i.test(l))) return out;
  for (let c = 0; c < width; c++) {
    const l = label[c];
    if (c === nameCol || NOT_APPS.test(l.split(' / ').pop()) || GOAL_HEAD.test(l.split(' / ').pop())) continue;
    if (!APPS_HEAD.test(l) && !LEAGUE.test(heading)) continue;
    const values = people.map((p) => appearances(p.cells[c]?.text || ''));
    if (values.filter(Boolean).length < 15) continue;
    // "Apps | Starts": every appearance, then how many of them were starts.
    const group = (i) => label[i]?.split(' / ').slice(0, -1).join(' / ');
    const starts = (i) => /^starts?$/i.test(label[i]?.split(' / ').pop() || '');
    if (starts(c) && group(c - 1) === group(c) && /app/i.test(label[c - 1]?.split(' / ').pop() || '')) continue;
    if (starts(c + 1) && group(c + 1) === group(c)) {
      values.forEach((v, i) => {
        const n = number(people[i].cells[c + 1]?.text || '');
        if (v && n !== null && n <= v.starts) values[i] = { starts: n, subs: v.starts - n, split: true };
      });
    }
    // Some pages keep substitute appearances in a column of their own.
    const sub = c + 1 < width && SUB_HEAD.test(label[c + 1].split(' / ').pop()) ? c + 1 : -1;
    if (sub >= 0) {
      values.forEach((v, i) => {
        const n = number(people[i].cells[sub]?.text || '');
        if (v && n) { v.subs += n; v.split = true; }
        else if (!v && n) values[i] = { starts: 0, subs: n, split: true };
        if (values[i]) values[i].split = true;
      });
    }
    let goals = -1;
    for (let g = c + 1; g < Math.min(width, c + 3); g++) {
      if (GOAL_HEAD.test(label[g].split(' / ').pop())) { goals = g; break; }
    }
    out.push({ col: c, goals, label: l, values });
  }
  return out;
}

const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Does this column add up to a league season? Smaller scores are better. */
function fit(values, label, heading, games) {
  const found = values.filter(Boolean);
  const want = games * 11;
  const starts = sum(found.map((v) => v.starts));
  const split = found.filter((v) => v.subs > 0).length >= 3;
  const ratio = starts / want;
  const where = `${heading} / ${label}`;
  const named = LEAGUE.test(label.replace(/league cup/gi, ''));
  if (!named && OTHER.test(label)) return null;
  if (split ? ratio < 0.88 || ratio > 1.04 : ratio < 0.9 || ratio > (named ? 1.32 : 1.2)) return null;
  return Math.abs(1 - ratio) + (named ? 0 : 0.2) + (split ? 0 : 0.1) + (OTHER.test(where) && !named ? 0.3 : 0);
}

/** cs: { games, scored }. Returns { squad: Map(title → player), stats }. */
export function readSeason(html, cs) {
  const squad = new Map();
  let best = null;
  const goalColumns = [];
  for (const table of tables(html)) {
    const s = shape(table);
    if (!s) continue;
    const squadish = s.label.some((l) => l.split(' / ').some((p) => NAME_HEAD.test(p))) || s.people.filter((p) => p.pos).length >= 5;
    if (squadish) {
      for (const p of s.people) {
        const had = squad.get(p.title);
        if (!had) squad.set(p.title, { title: p.title, name: p.name, red: p.red, pos: p.pos });
        else had.pos ||= p.pos;
      }
    }
    for (const cand of candidates(s, table.heading)) {
      const score = fit(cand.values, cand.label, table.heading, cs.games);
      if (score !== null && (!best || score < best.score)) best = { ...cand, score, people: s.people };
    }
    // Goalscorer tables are often separate from appearances.
    s.label.forEach((l, c) => {
      const last = l.split(' / ').pop();
      const about = `${table.heading} / ${l}`;
      if (c === s.nameCol || NOT_APPS.test(last) || !/scor|goal/i.test(about)) return;
      if (/apps|appear|assist/i.test(last) || /champions|europa|conference|uefa/i.test(l)) return;
      if (!LEAGUE.test(l.replace(/league cup/gi, ''))) return;
      goalColumns.push({ people: s.people, col: c });
    });
  }
  if (!best) return { squad, stats: null, goals: null };

  const stats = new Map();
  best.people.forEach((p, i) => {
    const v = best.values[i];
    if (!squad.has(p.title)) squad.set(p.title, { title: p.title, name: p.name, red: p.red, pos: p.pos });
    if (v && !stats.has(p.title)) stats.set(p.title, { starts: v.starts, subs: v.subs, goals: 0 });
  });

  // Goals: the column beside the appearances, or else a goalscorers table,
  // whichever comes closest to what the club really scored.
  const options = [];
  if (best.goals >= 0) options.push({ people: best.people, col: best.goals });
  options.push(...goalColumns);
  let goals = null;
  for (const o of options) {
    const map = new Map();
    for (const p of o.people) {
      const n = number(p.cells[o.col]?.text || '');
      if (n !== null && !map.has(p.title)) map.set(p.title, n);
    }
    const total = sum([...map.values()]);
    if (total > cs.scored || total < cs.scored * 0.75) continue;
    if (!goals || total > goals.total) goals = { map, total };
    // The column beside the appearances belongs to the same competition.
    if (o.col === best.goals && o.people === best.people) break;
  }
  if (goals) for (const [title, s] of stats) s.goals = goals.map.get(title) || 0;
  return { squad, stats, goals: goals && goals.total };
}
