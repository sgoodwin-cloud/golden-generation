# Golden Generation — notes for Claude

Read `DESIGN.md` first: milestone status, file map, how ratings and matches work, and the balance figures. The design doc (the single source of truth, with the decisions log) is linked from it.

Before each feature or milestone, check the App Development Best Practice playbook: https://claude.ai/artifact/QLZmKS823gih7q4q2w27Zz

## Rules for this repo

- All randomness goes through `js/rng.js`. Never call `Math.random()` in `js/`; new run and career seeds come from `crypto`.
- Engine files in `js/` have no screen code so they run in Node. Screen code is `js/app.js` and `js/career-app.js` (the game, `index.html`), `js/browse.js` (the squad browser, `browse.html`) and `js/pl-browse.js` (the league player browser, `pl.html`) only.
- `data/squads.json` is built, never edited: change `js/ratings.js` or `data/overrides.json`, then `npm run data`. It is CC BY-SA 4.0 (`data/LICENSE.md`), and any screen showing the data credits Joshua C. Fjelstul, links the database and licence, and says what changed.
- `data/pl-stats.json` and `data/pl.json` are built too (`npm run pl:collect`, then `npm run pl:data`): change `tools/pl/`, `js/pl-ratings.js` or `data/pl-overrides.json`. Same licence and credit rules, adding Wikipedia. The Premier League's name and club badges stay off every screen.
- No official tournament logos, team badges or player photos.
- Run `npm test` before every commit. If an engine or rating change moves the balance, retune (`npm run calibrate`) rather than loosening the tests.
- Saves (from the prototype on) carry a version number and are upgraded, never wiped.
- The service worker (from version 1) caches every file, including the data and fonts, with a test for it.
- After version 1, changes go to a test branch and preview first; Stuart approves before `main`.
- UK spelling. Commits as Stuart: `git -c user.name="Stuart Goodwin" -c user.email="stuartkgoodwin@gmail.com" commit`.
- Update `DESIGN.md` in the same commit as the change.
