// Just enough HTML reading for Wikipedia tables and lists, with no dependencies.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', minus: '−' };

export const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return ENTITIES[e] ?? all;
});

/** Visible text of a fragment: no references, styles or hidden sort keys. */
export function text(html) {
  return decode(html
    .replace(/<(style|script)[\s\S]*?<\/\1>/g, '')
    .replace(/<sup[^>]*class="[^"]*reference[\s\S]*?<\/sup>/g, '')
    .replace(/<span[^>]*(display:\s*none|class="sortkey")[^>]*>[\s\S]*?<\/span>/g, '')
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Article links in a fragment: [{ title, name }]. */
export function links(html) {
  const out = [];
  for (const m of html.matchAll(/<a\s([^>]*)>([\s\S]*?)<\/a>/g)) {
    const href = m[1].match(/href="(?:https:\/\/en\.wikipedia\.org)?\/wiki\/([^"#?]+)/) || m[1].match(/href="(?:https:\/\/en\.wikipedia\.org)?\/w\/index\.php\?title=([^&"]+)[^"]*redlink=1/);
    if (!href) continue;
    let title;
    try { title = decodeURIComponent(decode(href[1])).replace(/_/g, ' '); } catch { continue; }
    if (/^(File|Category|Help|Wikipedia|Template|Special|Portal):/.test(title)) continue;
    out.push({ title, name: text(m[2]), red: /redlink=1/.test(m[1]) });
  }
  return out;
}

/**
 * Every table as a full grid (row and column spans filled out), with the
 * section heading it sits under. Nested tables are lifted out of their parents.
 */
export function tables(html) {
  const found = [];
  const stack = [];
  let heading = '';
  const re = /<(\/?)(table|tr|td|th|h2|h3|h4)\b([^>]*)>/g;
  let m;
  const closeCell = (t, end) => {
    if (!t.cell) return;
    t.cell.html += html.slice(t.cell.from, end);
    t.row.push(t.cell);
    t.cell = null;
  };
  const closeRow = (t, end) => {
    closeCell(t, end);
    if (t.row) t.rows.push(t.row);
    t.row = null;
  };
  while ((m = re.exec(html))) {
    const [tag, slash, name, attrs] = m;
    const top = stack[stack.length - 1];
    if (name[0] === 'h') {
      if (!slash) heading = text(html.slice(re.lastIndex, html.indexOf(`</${name}>`, re.lastIndex)));
    } else if (name === 'table') {
      if (!slash) {
        if (top?.cell) top.cell.html += html.slice(top.cell.from, m.index);
        stack.push({ rows: [], row: null, cell: null, heading });
      } else if (top) {
        closeRow(top, m.index);
        stack.pop();
        found.push({ heading: top.heading, grid: grid(top.rows) });
        const parent = stack[stack.length - 1];
        if (parent?.cell) parent.cell.from = re.lastIndex;
      }
    } else if (!top) {
      continue;
    } else if (name === 'tr') {
      closeRow(top, m.index);
      if (!slash) top.row = [];
    } else if (!slash) {
      closeCell(top, m.index);
      top.row ??= [];
      const span = (key) => Math.max(1, Math.min(60, Number(attrs.match(new RegExp(`${key}="?(\\d+)`))?.[1] || 1)));
      top.cell = { head: name === 'th', html: '', from: m.index + tag.length, cols: span('colspan'), rows: span('rowspan') };
    } else {
      closeCell(top, m.index);
    }
  }
  return found.filter((t) => t.grid.length);
}

function grid(rows) {
  const out = [];
  rows.forEach((cells, r) => {
    out[r] ??= [];
    let c = 0;
    for (const cell of cells) {
      while (out[r][c]) c++;
      const value = { head: cell.head, html: cell.html, text: text(cell.html) };
      for (let dr = 0; dr < cell.rows && r + dr < rows.length; dr++) {
        out[r + dr] ??= [];
        for (let dc = 0; dc < cell.cols; dc++) out[r + dr][c + dc] = value;
      }
      c += cell.cols;
    }
  });
  const blank = { head: false, html: '', text: '' };
  return out.filter((r) => r.length).map((r) => Array.from(r, (c) => c || blank));
}
