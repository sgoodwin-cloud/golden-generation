# Golden Generation – DESIGN

Last updated: 28 Dec 2026 (version 10: career stats and achievements, live)

Roll a country and a World Cup, draft one player, repeat to an XI, then try to win all seven matches without conceding.

- Design doc (rules, scope, build rules, decisions log): https://claude.ai/artifact/7mbkgRfhFMWoBCDELEQyNi
- Playbook: https://claude.ai/artifact/QLZmKS823gih7q4q2w27Zz
- Squad browser (private artifact; `npm run build:browse`, publish `dist/browse.html` to the same one): https://claude.ai/artifact/9azu2jjE8WxmY2j4xbX975

## Status

| Milestone | Status |
| --- | --- |
| 1 – Data and engine | Done 26 Dec 2026: Stuart checked the ratings; 1954–1966 stays |
| 2 – Playable prototype | Done 26 Dec 2026: Stuart played it and approved it |
| 3 – Version 1 release | Done 27 Dec 2026: Stuart played a full run in airplane mode |
| Career mode 1 – Player data | Done 27 Dec 2026: Stuart checked the ratings |
| Career mode 2 – Career core (version 7) | Done 27 Dec 2026: Stuart played the preview, difficulty feels right; live |
| Career mode 3 – Growth (version 8) | Done 28 Dec 2026: Stuart approved it; live |
| Career mode 4 – Depth (version 9) | Done 28 Dec 2026: Stuart approved it; live |
| Career mode 5 – Career stats and achievements (version 10) | Done 28 Dec 2026: Stuart approved it; live |

Live address (GitHub Pages, from `main`): https://sgoodwin-cloud.github.io/golden-generation/

Plans after version 10 (Stuart, 28 Dec): no major features; UI fixes and small improvements only until a good idea comes along. The daily challenge is dropped.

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
| `js/save.js` | The saved setup, run and history (version 2, `migrate()`). |
| `js/history.js` | Finished runs as compact records, and the records worked out from them. |
| `js/share.js` | The Share message. |
| `sw.js`, `manifest.json`, `icons/` | Offline copy, updates and home-screen install. |
| `tools/build-icons.mjs` | `npm run icons`. |
| `tools/playtest.mjs`, `tools/update-test.mjs`, `tools/serve.mjs` | Browser checks (`npm run playtest`, `npm run update-test`). |
| `js/stats.js` | Figures for the end screen's Stats tab. |
| `js/alltime.js` | The Stats page's figures, over every finished run. |
| `js/achievements.js` | The achievements, worked out from every finished run. |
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
- Saved in `localStorage`. A finished run is under 4 KB, so there is room for over a thousand. A run counts once it has kicked off, even if the player leaves before the last match.
- Records, run history and past runs are worked out from the stored runs, never stored themselves.
- Records has player tables for goals, assists and most picked (times in a kicked-off XI), top 20 each, level players sharing a rank, and lists the last 20 runs. The limits are on screen only: every run is kept and counted.
- A squad rating is the plain average of the XI's eleven ratings, shown to one decimal. Records has the average over all runs, after winning the World Cup and after not, and the highest and lowest rated XI (each opens its run; level XIs keep the earlier one). Each run in the list and its Stats tab show it too. It is worked out from stored runs, so runs played before version 4 count.
- The Stats page (its own home-screen button) has five things, all worked out from stored runs: an all-time XI, lucky charms, partnerships, bogey team and win rates by formation, style or both. All-time XI points: 4 a goal, 3 an assist, 1 a match won, 4 a clean sheet for keepers and defenders, 1 for midfielders; shown in the most used formation. Lucky charms need 3 runs and a cup. The bogey team is by country across all its squads, most knock-outs first.
- Achievements (its own home-screen button): four collections that open to list what's done and still needed, seven single-run challenges with the closest so far, five moments (three secret until unlocked) and bronze/silver/gold for runs, cups and goals. All worked out from stored runs, so older runs count; the result screen names anything just unlocked. Underdogs means a squad rated under 78 (sensible drafting gives a middle winner of about 80.5). Countries are by database code, so West Germany counts as Germany and East Germany is separate. Runs now record rerolls used; older ones are replayed from the seed, which assumes `squads.json` keeps its squads and positions.
- Preview: publish `index.html`, `css/game.css`, `js/`, `data/squads.json` and `fonts/` as they are; no build step.

## Releases

1. Bump `APP_VERSION` in `js/app.js` and `VERSION` in `sw.js` together, and add any new file to `CORE`.
2. `npm test`, `npm run playtest`, `npm run update-test`.
3. Test branch and preview first; Stuart approves before `main`.
4. Wait for GitHub to report the Pages deployment before telling Stuart to update.

The web address is shared with Stuart's other apps, so the service worker only ever deletes caches starting `golden-generation-v`. Grassroots Manager and Qwixx Score delete every cache but their own when they update, so the game refills its offline copy (`repair` in `sw.js`) when next opened online.

## Data

`squads.json` holds 432 squads: `{year, code, team, finish, games, players}`. A player row is `[id, name, position, shirt, starts, subs, goals, rating, formula rating if hand-set]`. `starts` and `subs` are null before 1970. `id` is the database's player number, so the same footballer matches across tournaments.

## Ratings

1. A raw score per squad place: share of matches started (subs count 0.35), goals, awards, team finish, goals conceded (keepers and defenders, half for midfielders), and a small bonus for starts at other World Cups.
2. Team finish is deliberately small (10 points at most, against 22 for playing time), so stars in sides that went out early are not buried.
3. Ranked against the same position and era (1954–66, 1970–82, 1986–98, 2002–22), then read off a curve from 50 to 94.
4. Hand corrections go on top (up to 99).

**1954–1966** have no line-ups, so starting is guessed: shirt 1–11 (keeper: shirt 1), or scored a goal. On 1970 data that guess picks 80% of the real regular starters. It fails where numbers were handed out oddly (Brazil 1958, England 1962); the famous cases are hand-corrected.

## Matches

Adapted from Grassroots Manager. Four strengths (keeper, defence, midfield, attack); each minute midfield decides the ball, then shot, on target, goal. One random stream decides the score, another the scorers. Below a rating of 76 the gaps count for 40% (`STRENGTH` in `team.js`), so a weak pick hurts but is not fatal. A shoot-out is a pure 50/50: a coin toss for who kicks first and the same chance (76%) for every kick, so neither ratings nor kick order favour anyone (Stuart, 27 Dec). Formation adds or takes strength by the number in each line (`COUNT_BONUS`), styles trade attack for defence.

Opponents are real squads' best elevens, drawn from stronger slices of all 432 as the run goes on (`BANDS`).

## Balance (20,000 runs each)

| Draft | Cup: target | Cup: now | Perfect: target | Perfect: now |
| --- | --- | --- | --- | --- |
| Random picks | 3% | 0.4% | almost never | 0.0% |
| Sensible picks (one of the best three, no rerolls) | 15% | 11% | 1% | 0.3% |
| Best pick every time (rerolls a squad with nobody rated 85+) | 30% | 33% | 3% | 2.1% |

- All seven formations win within 2 points of each other. Attacking style still wins more than defensive with fewer clean sheets to show for it; revisit after real play.
- Goals per game: about 2.4 for a sensible XI, 3.3 for the best. Stuart asked for slightly smaller scores (26 Dec): matches with 7 or more goals went from 6% to 4% (sensible) and 15% to 10% (best).
- Random picks miss their target: 68% go out in the group. Hitting 3% meant making players below 77 nearly identical, which would have made most picks meaningless.

These figures are for the engine's own drafting bots; retune once the prototype has been played.

## Career mode

Three slots. Name a club, draft eleven players rated 72 or lower from rolled club seasons, then play seven-match seasons: eight clubs, everyone once, top two up and bottom two down across four divisions. A win offers one of three of the beaten side's players, for a fee and within a weekly wage budget. Selling returns half the fee. Winning the top division is the title; play carries on.

| Path | What it is |
| --- | --- |
| `js/career.js` | The rules: draft, season, table, offers, wages, promotion. `RULES` holds every number. |
| `js/career-save.js` | The three slots, under their own storage key, so quick play's save and records are untouched. |
| `js/career-record.js` | A club’s running figures and achievements. |
| `js/career-app.js` | The screens. `js/app.js` hands it the shared pieces. |
| `js/pl-squads.js` | Reads `data/pl.json`. |
| `tools/career-bot.js`, `tools/career-sim.js` | `npm run career-sim`: careers played by a bot, to set the numbers. |

- Every random choice follows from the career's seed, so closing the app can't reroll a result or an offer. A match is played and saved before it is shown.
- Rivals are real club seasons drawn from a slice of all 686 by the strength of their best eleven; none shares a player with your squad when the season starts.
- Career mode counts every rating point in full. Quick play softens ratings below 76, which made signings in the lower divisions hard to feel.
- Training happens when a season ends: 1 point for anyone with 4 or more games, plus 1 a training ground level, plus 1 for up to three chosen for extra training. Nobody passes the best rating he has in any season. Wages stay at what he signed for (`signedAt`); fees and sale prices follow his current rating.
- Upgrades (between seasons, three levels each at £300k, £900k, £2m): training ground, scouting (one more signing choice a level) and stadium (20% more prize money a level).
- The career save is version 4; versions 1 to 3 are upgraded. Before version 10 no figures were kept, so an older club’s streaks, biggest win and sold players count from then (the Stats tab says so).
- Honours (per club): a Stats tab (honours, matches, scorers, assists, games, money) and an Achievements tab. Figures are kept in `c.record` as matches are played; achievements are tested against them and `c.awards` notes the season each was unlocked, so a later sale can’t take one away. Those with several parts list what is done and what is missing.
- Links (your side only): each team-mate in the XI from the same club adds 1 to a rating, or 2 from the same season, up to 3. Same season alone, as first designed, almost never happens, so the same club counts too.
- Perks: one of three after every season, needed before the next starts. Nine of them (`PERKS`), lasting, most takeable twice; the loan brings a better player for one season with no fee or wage.
- Balance (200 careers): a bot that always takes the best wins the title in a median of 10 seasons (10th to 90th: 8 to 12); one that drafts loosely and signs half the time, 13. The bottom division is as it was in version 7; the top three were made stronger to make room for growth, links and perks.

## League player data (career mode)

`npm run pl:collect` downloads Wikipedia's club season and player pages into `raw/` (about an hour the first time; it can be stopped and restarted) and writes `data/pl-stats.json`. `npm run pl:data` rates it into `data/pl.json`. The game uses `pl.json` (career mode) and caches it for offline use. Ratings browser: `npm run pl:browse`, then publish `dist/pl.html`.

| Path | What it is |
| --- | --- |
| `tools/pl/clubs.js` | Which clubs played each season, with their league record. |
| `tools/pl/season.js`, `html.js` | Reads a season page. The columns that add up to the club's real league games and goals are the league ones. |
| `tools/pl/player.js` | Infobox (position, birth year, spells) and career tables from a player's page. |
| `tools/pl/collect.js` | Puts it together. Uses the player's career table instead where the season table shows 6 or more games fewer (a table that was never brought up to date). |
| `js/pl-ratings.js` | The rating formula: games, goals, league finish, goals conceded, Player of the Year, top scorer. Ranked within the position, on the World Cup curve. |
| `data/pl-overrides.json` | Player of the Year list and hand-set ratings. |

A row in `pl.json` is `[id, name, position, starts, subs, goals, rating, source, formula rating if hand-set]`. Source is `t` (the season page's table), `c` (the player's career table) or `e` (estimated: the spell's totals shared over its seasons, scaled so a squad fits one season).

Known limits: some season tables count substitute appearances with starts, which flatters squad players a little; estimated seasons know nothing about that particular year; a few season tables give no usable goals, so they come from the player's page.
