// Words and colours for the screens: short names, stage names, country colours.

const PARTICLES = new Set(['van', 'von', 'de', 'da', 'del', 'di', 'le', 'la', 'el', 'ben', 'al', 'dos', 'das']);

/** The name that fits under a counter on the pitch. */
export function shortName(name) {
  const parts = name.split(' ');
  if (parts.length === 1) return name;
  // Family name first, as in "Kim Min-jae".
  if (parts.length === 2 && parts[1].includes('-') && /-[a-z]/.test(parts[1]) && !parts[0].includes('-')) return parts[0];
  const from = parts.findIndex((p, i) => i > 0 && PARTICLES.has(p.toLowerCase()));
  return from > 0 ? parts.slice(from).join(' ') : parts[parts.length - 1];
}

export const POSITION_NAMES = { GK: 'Goalkeepers', DF: 'Defenders', MF: 'Midfielders', FW: 'Forwards' };
export const POSITION_NAME = { GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' };

export function resultTitle(run) {
  if (run.perfect) return 'Perfect run';
  if (run.champions) return 'World champions';
  return {
    Group: 'Out in the group', 'Last 16': 'Out in the last 16', 'Quarter-final': 'Out in the quarter-final',
    'Semi-final': 'Out in the semi-final', Final: 'Runners-up',
  }[run.out];
}

/** Your goals by player, most first. */
export function scorers(matches) {
  const tally = new Map();
  for (const m of matches) {
    for (const g of m.goals) {
      if (g.side !== 0) continue;
      const row = tally.get(g.id) || { name: g.name, goals: 0 };
      row.goals++;
      tally.set(g.id, row);
    }
  }
  return [...tally.values()].sort((a, b) => b.goals - a.goals);
}

// Simple two-colour counters: [fill, ring]. Countries, not badges.
const W = '#FFFFFF';
const RED = '#C8102E';
const BLUE = '#1C3F94';
const NAVY = '#14204A';
const GREEN = '#127A3D';
const YELLOW = '#FFDD2E';
const SKY = '#9DCBF0';
const BLACK = '#111111';
const ORANGE = '#FF7A2F';
const COLOURS = {
  BRA: [YELLOW, GREEN], ENG: [W, RED], SCO: [NAVY, W], WAL: [RED, GREEN], NIR: [GREEN, W], IRL: [GREEN, ORANGE],
  FRA: [BLUE, RED], ITA: [BLUE, W], DEU: [W, BLACK], DDR: [BLUE, W], NLD: [ORANGE, BLACK], ARG: [SKY, W],
  URY: [SKY, BLACK], ESP: [RED, YELLOW], PRT: [RED, GREEN], BEL: [RED, BLACK], SUN: [RED, W], RUS: [W, BLUE],
  HUN: [RED, GREEN], AUT: [W, BLACK], CHE: [RED, W], SWE: [YELLOW, BLUE], DNK: [RED, W], NOR: [RED, BLUE],
  POL: [W, RED], CSK: [RED, BLUE], CZE: [RED, BLUE], SVK: [BLUE, W], YUG: [BLUE, RED], SRB: [RED, BLUE],
  SCG: [BLUE, W], HRV: [W, RED], SVN: [W, GREEN], BIH: [BLUE, YELLOW], BGR: [W, GREEN], ROU: [YELLOW, RED],
  GRC: [W, BLUE], UKR: [YELLOW, BLUE], TUR: [RED, W], ISL: [BLUE, RED], ISR: [W, BLUE], MEX: [GREEN, W],
  USA: [W, NAVY], CAN: [RED, W], CRI: [RED, BLUE], HND: [W, BLUE], SLV: [BLUE, W], PAN: [RED, W],
  HTI: [BLUE, RED], JAM: [YELLOW, GREEN], TTO: [RED, BLACK], CHL: [RED, BLUE], COL: [YELLOW, BLUE],
  PER: [W, RED], PRY: [W, RED], BOL: [GREEN, W], ECU: [YELLOW, NAVY], CMR: [GREEN, RED], NGA: [GREEN, W],
  GHA: [W, BLACK], SEN: [W, GREEN], CIV: [ORANGE, GREEN], TGO: [YELLOW, GREEN], AGO: [RED, BLACK],
  COD: [GREEN, YELLOW], ZAF: [YELLOW, GREEN], EGY: [RED, BLACK], MAR: [RED, GREEN], TUN: [W, RED],
  DZA: [W, GREEN], SAU: [W, GREEN], IRN: [W, RED], IRQ: [GREEN, W], KWT: [BLUE, W], ARE: [W, RED],
  QAT: ['#7A1F3D', W], JPN: [BLUE, W], KOR: [RED, BLUE], PRK: [RED, W], CHN: [RED, YELLOW],
  AUS: [YELLOW, GREEN], NZL: [W, BLACK],
};
const DARK_FILL = new Set([RED, BLUE, NAVY, GREEN, BLACK, '#7A1F3D']);

/** Inline CSS variables for a counter in a country's colours. */
export function kit(code) {
  const [fill, ring] = COLOURS[code] || [W, BLACK];
  // A white ring would vanish on a white magnet, so the pitch uses the other colour.
  return `--fill:${fill};--ring:${ring};--edge:${ring === W ? fill : ring};--on:${DARK_FILL.has(fill) ? W : '#0F211A'}`;
}
