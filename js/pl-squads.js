// Turns data/pl.json into player and club season objects.

export function loadPl(data) {
  return data.squads.map((s) => ({
    year: s.year,
    team: s.team,
    finish: s.finish,
    games: s.games,
    players: s.players.map(([id, name, pos, starts, subs, goals, rating]) => ({ id, name, pos, starts, subs, goals, rating })),
  }));
}
