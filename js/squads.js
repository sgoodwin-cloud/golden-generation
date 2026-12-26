// Turns data/squads.json into player and squad objects.

export function loadSquads(data) {
  return data.squads.map((s, index) => ({
    index,
    year: s.year,
    code: s.code,
    team: s.team,
    finish: s.finish,
    games: s.games,
    players: s.players.map(([id, name, pos, shirt, starts, subs, goals, rating, formula]) => ({
      id, name, pos, shirt, starts, subs, goals, rating, formula,
    })),
  }));
}
