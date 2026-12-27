// What a footballer's own page tells us: the infobox (position, birth year and
// the league totals for each spell) and, on some pages, a season by season table.

import { label as seasonLabel } from './common.js';
import { tables } from './html.js';
import { appearances, position } from './season.js';

/** Plain text of one infobox value in wikitext. */
function plain(v) {
  return v
    .replace(/<!--[\s\S]*?-->|<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{0\}\}/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .trim();
}

export function infobox(wikitext) {
  const field = (name) => {
    const m = wikitext.match(new RegExp(`\\|[ \\t]*${name}[ \\t]*=[ \\t]*((?:\\{\\{[^{}]*\\}\\}|\\[\\[[^\\]]*\\]\\]|[^|\\n{}\\[\\]]|<!--[\\s\\S]*?-->|[\\[\\]{}])*)`));
    return m ? m[1].trim() : '';
  };
  const spells = [];
  for (let i = 1; i <= 40; i++) {
    const years = plain(field(`years${i}`));
    const club = field(`clubs${i}`);
    if (!years && !club) continue;
    const span = years.match(/(\d{4})\s*(?:([–—-]|&ndash;|\{\{ndash\}\})\s*(\d{4}|\d{2})?)?/);
    if (!span) continue;
    const from = Number(span[1]);
    const to = !span[2] ? from : !span[3] ? 2026 : span[3].length === 2 ? Math.floor(from / 100) * 100 + Number(span[3]) : Number(span[3]);
    const count = (s) => { const m = plain(s).replace(/[(),+]/g, '').match(/^\d+/); return m ? Number(m[0]) : null; };
    spells.push({
      from, to,
      club: (club.match(/\[\[([^|\]]+)/)?.[1] || plain(club)).trim(),
      loan: /loan/i.test(club),
      apps: count(field(`caps${i}`)),
      goals: count(field(`goals${i}`)),
    });
  }
  const born = wikitext.match(/birth[ _]date[^}]*?\|\s*(19\d\d|20[01]\d)\s*\|/i)?.[1]
    || field('birth_date').match(/19\d\d|20[01]\d/)?.[0];
  const pos = plain(field('position')).split(/[,/;•]|<br|\{\{/i)[0];
  return { born: born ? Number(born) : null, position: broad(pos), spells };
}

export function broad(text) {
  const t = text.toLowerCase();
  return /keeper/.test(t) ? 'GK'
    : /back|defen|sweeper|centre[- ]half/.test(t) ? 'DF'
      : /midfield|winger|wing half|playmaker/.test(t) ? 'MF'
        : /forward|strik|attack/.test(t) ? 'FW'
          : position(text);
}

const club = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/\b(a\.?f\.?c\.?|f\.c\.)(?=\W|$)/g, '').replace(/[^a-z]/g, '');
export const sameClub = (a, b) => club(a) === club(b);

/** League starts and subs for one club season from the career table, or null. */
export function careerSeason(html, clubName, year) {
  const season = seasonLabel(year).replace('–', '[–-](?:19|20)?');
  const wanted = new RegExp(`^${season}`);
  for (const { grid } of tables(html)) {
    const first = grid.findIndex((r) => r.some((c) => /^(19|20)\d\d[–-]\d\d/.test(c.text)));
    if (first < 1) continue;
    const head = grid.slice(0, first);
    const labels = grid[first].map((_, c) => [...new Set(head.map((r) => r[c]?.text || ''))].join(' / '));
    const apps = labels.findIndex((l) => /(^| \/ )league( \/ |$)/i.test(l) && /app/i.test(l));
    const goals = labels.findIndex((l, i) => i > apps && /(^| \/ )league( \/ |$)/i.test(l) && /goal/i.test(l));
    if (apps < 0) continue;
    let starts = 0, subs = 0, scored = 0, seen = false;
    for (const row of grid.slice(first)) {
      if (!row.some((c) => wanted.test(c.text))) continue;
      if (!row.slice(0, apps).some((c) => sameClub(c.text.replace(/\s*\(.*\)$/, ''), clubName))) continue;
      const v = appearances(row[apps]?.text || '');
      if (!v) continue;
      seen = true;
      starts += v.starts;
      subs += v.subs;
      scored += Number(row[goals]?.text.match(/^\d+/)?.[0] || 0);
    }
    if (seen) return { starts, subs, goals: scored };
  }
  return null;
}

/** An estimate from the infobox: the spell's totals shared evenly over its seasons. */
export function spellSeason(box, clubName, year) {
  // A spell written 1992–1996 covers seasons 1992-93 to 1995-96.
  const hits = box.spells.filter((s) => sameClub(s.club, clubName) && s.apps !== null
    && (year >= s.from && year < Math.max(s.to, s.from + 1)));
  const near = hits.length ? hits : box.spells.filter((s) => sameClub(s.club, clubName) && s.apps !== null
    && year >= s.from - 1 && year <= s.to);
  if (!near.length) return null;
  const s = near[0];
  const seasons = Math.max(1, s.to - s.from);
  return { starts: Math.min(38, Math.round(s.apps / seasons)), subs: 0, goals: Math.round((s.goals || 0) / seasons) };
}
