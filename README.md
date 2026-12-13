# Overblik

A personal overview: capture box, today's blocks, next-up per block, Tankebænken stones, backlog.
One-page PWA, served from GitHub Pages; all data lives in a private data repo (`overblik-data`).

Since 12 Dec 2026 the source is in parts under `src/` and `node build.js` joins them into `index.html` (plain concatenation,
no dependencies, one script scope). Edit `src/`, run `node build.js`, commit both: Pages serves the built `index.html`, and
`tests/test_build.js` fails when it is not what `src/` makes.

- `src/`: `shell.html` (the page, with an `@@CSS@@` and an `@@JS@@` line), `app.css`, and the scripts in the order listed in `build.js`. `src/03-sync.js` holds the one sync layer: `HUB_FILES` has a row per hub file the app writes.
- `build.js`: builds `index.html`; `node build.js --check` only compares.
- `index.html`: the app, built. Settings (GitHub user, data repo, Tankebænken repo, branch, fine-grained token on both repos) are stored in the browser only.
- `manifest.webmanifest`, `icon-180.png`, `icon-512.png`: home-screen install.
- `sw.js`: service worker. Caches the shell so the app opens offline, and shows the evening push. Bump `CACHE` on every deploy.
- `tests/test_log.js`: block-by-block logging on Today (one tap per block, item by item in Praktisk, Hus and Fremtid, log.json merged per row). Run `node tests/test_log.js`.
- `tests/test_beach.js`: the Beach card from beach.json (7 days, grouping, stale and blocked notes). Run `node tests/test_beach.js`.
- `tests/test_capture.js`: the block guessed while typing (his own past filing first, seed words second; a picked kind wins). Run `node tests/test_capture.js`.
- `tests/test_r2.js`: one capture stream (R2): the guess under the box (to-do, note, event, app idea), the choices behind the label, notes in inbox.json and the Notes list, notes filed from the triage with Undo. `tests/_pick.js` opens the choices and taps one, for the older suites.
- `tests/test_r3.js`: the day record (R3): Days on the Journal page from `days/YYYY-MM.json` with this device's log on top, today built here, journal and reading laid over, a month and a year ago, earlier months on demand; the day's question under Today and its answer in the journal.
- `tests/test_dec13.js`: Log early on rows later today, a to-do edited where a block on Today lists it, and Search to-dos on the phone with Close (13 Dec). Run `node tests/test_dec13.js`.
- `tests/test_tb.js`: Tankebænken folded in (journal, reading and library, ideas) against a mocked tankebaenken-data repo in the old app's format. Run `node tests/test_tb.js`.
- `tests/test_push.js`: the service worker, offline opening and the push opt-in, served over a local http server with the push service stubbed. Run `node tests/test_push.js`.
- `tests/test_build.js`: `index.html` is what `src/` builds. `tests/test_r1.js`: the sync layer writes every hub file as v32 did (`tests/fixtures/r1_golden.json`, recorded by `tests/r1_scenario.js`), a tap during a write, the offline queue, conflicts, and the inbox archive.
- `tests/test_sync.js`: Playwright test against a mocked GitHub API. Covers sync, conflicts, offline queueing and the template week. Run `node tests/test_sync.js`; exit code 0 means every check passed. Needs `npm install playwright` and `npx playwright install chromium` once.

This repo is public, so it holds no personal data. The week shown under Today is read from `template.json` in the data repo and cached in the browser; without it the app shows an empty day. The public VAPID key in `index.html` is public by design; its private half is a secret of the data repo's Action. The contracts for all data files are in `overblik-data/HUB.md`.
