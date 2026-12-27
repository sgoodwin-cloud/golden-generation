// npm run career-sim: many careers played by a simple bot, to set the money and
// the divisions. The design asks for the title in about ten seasons.

import { readFileSync } from 'node:fs';
import { loadPl } from '../js/pl-squads.js';
import { simulate } from './career-bot.js';

const squads = loadPl(JSON.parse(readFileSync(new URL('../data/pl.json', import.meta.url))));
const runs = Number(process.argv[2] || 200);
for (const skill of ['sharp', 'casual']) console.log(skill, simulate(squads, runs, skill));
