// The message the Share button sends. No screen code.

import { resultTitle, scorers, shortName } from './labels.js';

export const APP_URL = 'https://sgoodwin-cloud.github.io/golden-generation/';

const INSTALL = `Play: ${APP_URL}
To add it to your home screen
iPhone: open in Safari, tap Share, then Add to Home Screen.
Android: open in Chrome, tap the three dots, then Add to Home screen or Install app.`;

/** run: a finished run with its XI, or null to share the game itself. */
export function shareText(run) {
  if (!run) {
    return `Golden Generation: draft an XI from 70 years of World Cup squads, then try to win all seven matches without letting a goal in.\n\n${INSTALL}`;
  }
  const scored = run.matches.reduce((total, m) => total + m.score[0], 0);
  const top = scorers(run.matches)[0];
  const xi = ['GK', 'DF', 'MF', 'FW']
    .map((pos) => run.xi.filter((p) => p.pos === pos).map((p) => `${shortName(p.name)} ${p.year}`).join(', '));
  return `Golden Generation: ${resultTitle(run)}
${run.wins} ${run.wins === 1 ? 'win' : 'wins'}, ${scored} scored, ${run.conceded} let in (${run.formation}, ${run.style}).${top ? `\nTop scorer: ${shortName(top.name)}, ${top.goals}.` : ''}

My XI
${xi.join('\n')}

${INSTALL}`;
}
