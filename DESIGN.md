# Golden Generation – DESIGN

Last updated: 26 Dec 2026 (milestone 2, prototype 2: Stuart's first feedback)

Roll a country and a World Cup, draft one player, repeat to an XI, then try to win all seven matches without conceding.

- Design doc (rules, scope, build rules, decisions log): https://claude.ai/artifact/7mbkgRfhFMWoBCDELEQyNi
- Playbook: https://claude.ai/artifact/QLZmKS823gih7q4q2w27Zz
- Squad browser (private artifact; `npm run build:browse`, publish `dist/browse.html` to the same one): https://claude.ai/artifact/9azu2jjE8WxmY2j4xbX975

## Status

| Milestone | Status |
| --- | --- |
| 1 – Data and engine | Done 26 Dec 2026: Stuart checked the ratings; 1954–1966 stays |
| 2 – Playable prototype | Built 26 Dec 2026, waiting for Stuart to play it: https://claude.ai/artifact/1FHX7e74VbQZeBLWjBkWzi |
| 3 – Version 1 release | Not started |

## Files

| Path | What it is |
| --- | --- |
| `tools/build-data.js` | `npm run data`: clones the Fjelstul database (pinned commit, into `raw/`) and builds `data/squads.json`. |
| `data/overrides.json` | Hand-set ratings, for Stuart to review. |
| `js/ratings.js` | The rating formula and curve. |
| `js/squads.js` | Reads the data file into objects. |
| `js/team.js` | Formations, styles, team strengths, best XI. |
| `js/match.js` | One match: 90 minutes, extra time, penalties. |
| `js/tournament.js` | Group, knockouts, opponents. |
| `js/draft.js` | Roll, reroll, pick. State is plain data, so it can be saved. |
| `js/calibrate.js`, `tools/calibrate.js` | `npm run calibrate`: balance figures. |
| `js/rng.js` | Seeded random numbers, copied from Grassroots Manager. |
| `index.html`, `css/game.css`, `js/app.js` | The game. |
| `js/save.js` | The saved setup and run (version 1, `migrate()`). |
| `js/stats.js` | Figures for the end screen's Stats tab. |
| `js/labels.js` | Short names, result titles, country colours. |
| `fonts/` | Archivo (SIL Open Font License), bundled. |
| `browse.html`, `css/browse.css`, `js/browse.js` | The plain squad browser. |
| `tools/build-browse.js` | The browser and data as one page. |
| `test/` | `npm test`, no dependencies. |

## The game screens

Look C, "Tactics board". Home (setup) → squad just rolled → pitch and pick → ... → your XI → each match → result.

- A new squad's list stays hidden until the team name stops spinning. Full positions sit at the bottom of it.
- The end screen has Matches and Stats tabs. Assists come from their own random stream, so they never change a result.
- The new run's seed comes from `crypto.getRandomValues`; everything after it follows from the seed.
- The tournament is played in full at kick-off and stored in the save, then revealed match by match, so an engine update can't rewrite a run in progress.
- Saved in `localStorage`. Version 1 may need IndexedDB for history.
- Not in the prototype: history, records, rules, Share, service worker (milestone 3).
- Preview: publish `index.html`, `css/game.css`, `js/`, `data/squads.json` and `fonts/` as they are; no build step.

## Data

`squads.json` holds 432 squads: `{year, code, team, finish, games, players}`. A player row is `[id, name, position, shirt, starts, subs, goals, rating, formula rating if hand-set]`. `starts` and `subs` are null before 1970. `id` is the database's player number, so the same footballer matches across tournaments.

## Ratings

1. A raw score per squad place: share of matches started (subs count 0.35), goals, awards, team finish, goals conceded (keepers and defenders, half for midfielders), and a small bonus for starts at other World Cups.
2. Team finish is deliberately small (10 points at most, against 22 for playing time), so stars in sides that went out early are not buried.
3. Ranked against the same position and era (1954–66, 1970–82, 1986–98, 2002–22), then read off a curve from 50 to 94.
4. Hand corrections go on top (up to 99).

**1954–1966** have no line-ups, so starting is guessed: shirt 1–11 (keeper: shirt 1), or scored a goal. On 1970 data that guess picks 80% of the real regular starters. It fails where numbers were handed out oddly (Brazil 1958, England 1962); the famous cases are hand-corrected.

## Matches

Adapted from Grassroots Manager. Four strengths (keeper, defence, midfield, attack); each minute midfield decides the ball, then shot, on target, goal. One random stream decides the score, another the scorers. Below a rating of 76 the gaps count for 40% (`STRENGTH` in `team.js`), so a weak pick hurts but is not fatal. Formation adds or takes strength by the number in each line (`COUNT_BONUS`), styles trade attack for defence.

Opponents are real squads' best elevens, drawn from stronger slices of all 432 as the run goes on (`BANDS`).

## Balance (20,000 runs each)

| Draft | Cup: target | Cup: now | Perfect: target | Perfect: now |
| --- | --- | --- | --- | --- |
| Random picks | 3% | 0.4% | almost never | 0.0% |
| Sensible picks (one of the best three, no rerolls) | 15% | 11% | 1% | 0.3% |
| Best pick every time (rerolls a squad with nobody rated 85+) | 30% | 34% | 3% | 2.1% |

- All seven formations win within 2 points of each other. Attacking style still wins more than defensive with fewer clean sheets to show for it; revisit after real play.
- Goals per game: about 2.4 for a sensible XI, 3.3 for the best. Stuart asked for slightly smaller scores (26 Dec): matches with 7 or more goals went from 6% to 4% (sensible) and 15% to 10% (best).
- Random picks miss their target: 68% go out in the group. Hitting 3% meant making players below 77 nearly identical, which would have made most picks meaningless.

These figures are for the engine's own drafting bots; retune once the prototype has been played.
