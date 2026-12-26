// Run with: npm run calibrate [runs]
import { readFileSync } from 'node:fs';
import { loadSquads } from '../js/squads.js';
import { FORMATIONS, STYLES } from '../js/team.js';
import { measure } from '../js/calibrate.js';

const squads = loadSquads(JSON.parse(readFileSync(new URL('../data/squads.json', import.meta.url))));
const runs = Number(process.argv[2] || 10000);
const pc = (v) => `${(v * 100).toFixed(1)}%`;
const show = (label, m) => console.log(
  `${label.padEnd(12)} cup ${pc(m.cup).padStart(6)}  perfect ${pc(m.perfect).padStart(5)}  out in group ${pc(m.groupExit).padStart(6)}  goals ${m.goalsPerGame.toFixed(2)}  XI ${m.overall.toFixed(1)}`,
);
for (const kind of ['random', 'sensible', 'best']) show(kind, measure(squads, kind, runs));
console.log('\nSensible picks by formation and style:');
for (const formation of Object.keys(FORMATIONS)) show(formation, measure(squads, 'sensible', runs, { formation, style: 'balanced' }));
for (const style of Object.keys(STYLES)) show(style, measure(squads, 'sensible', runs, { style }));
