// Figures about a finished run, for the end screen. Your side is side 0.
// Runs saved before shots and assists were recorded give null for those.

const sum = (list, f) => list.reduce((total, x) => total + f(x), 0);

export function runStats(matches, xi) {
  const detailed = matches.every((m) => m.shots);
  const players = xi.map((p) => ({ id: p.id, name: p.name, pos: p.pos, goals: 0, assists: detailed ? 0 : null }));
  const byId = new Map(players.map((p) => [p.id, p]));
  const yours = matches.flatMap((m) => m.goals.filter((g) => g.side === 0).map((g) => ({ ...g, opponent: m.opponent })));
  let hatTricks = 0;
  for (const m of matches) {
    const inMatch = new Map();
    for (const g of m.goals.filter((x) => x.side === 0)) {
      byId.get(g.id).goals++;
      if (detailed && g.assist !== null) byId.get(g.assist).assists++;
      inMatch.set(g.id, (inMatch.get(g.id) || 0) + 1);
    }
    hatTricks += [...inMatch.values()].filter((n) => n >= 3).length;
  }
  players.sort((a, b) => b.goals - a.goals || (b.assists || 0) - (a.assists || 0));

  const scored = sum(matches, (m) => m.score[0]);
  const shots = detailed ? sum(matches, (m) => m.shots[0]) : null;
  const margin = (m) => m.score[0] - m.score[1];
  const best = matches.filter((m) => margin(m) > 0)
    .sort((a, b) => margin(b) - margin(a) || b.score[0] - a.score[0])[0] || null;
  const timed = yours.slice().sort((a, b) => a.minute - b.minute);

  return {
    players,
    played: matches.length,
    scored,
    conceded: sum(matches, (m) => m.score[1]),
    cleanSheets: matches.filter((m) => m.score[1] === 0).length,
    hatTricks,
    biggestWin: best,
    fastest: timed[0] || null,
    latest: timed[timed.length - 1] || null,
    shots,
    onTarget: detailed ? sum(matches, (m) => m.onTarget[0]) : null,
    shotsFaced: detailed ? sum(matches, (m) => m.shots[1]) : null,
    saves: detailed ? sum(matches, (m) => m.onTarget[1] - m.score[1]) : null,
    possession: detailed ? Math.round((100 * sum(matches, (m) => m.minutes[0])) / sum(matches, (m) => m.minutes[0] + m.minutes[1])) : null,
    conversion: shots ? Math.round((100 * scored) / shots) : null,
  };
}
