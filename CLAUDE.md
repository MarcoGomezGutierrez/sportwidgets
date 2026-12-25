# sportwidgets

Sports widgets for iPhone built with **Scriptable** (JavaScript) and Garmin data. No server, no Apple developer account. Each widget is **a single file** pasted into Scriptable.

## Language rules (important)
- **All code is in English**: identifiers, comments, file names, CLI arguments (`--from`, `--born`), JSON fields, widget Parameters and their values, console messages.
- **Talk to the user in Spanish.** When summarizing results, use a table if it fits.
- Widget UI text will be translated (es/en) through a small string table chosen with `Device.language()`.

## Security rules (important)
- **Never** paste, print or commit the Garmin key or token. On iPhone the key lives in the Keychain (`garmin_personal_api_key`); the JWT is cached in the Keychain (`garmin_token_cache`).
- On the computer the key is read from the `GARMIN_API_KEY` env var or typed hidden; it is never written to disk.
- `.gitignore` must exclude `.DS_Store`, `*.key`, `.env`, `secrets*`, `activities*.json`, `preview*.svg|png`, `state-*.svg`.
- Do not use the word "Garmin" in the repo name (trademark). Describe it as "Garmin compatible".
- The Garmin Personal API is for individual use with your own data. Do not turn this into a multi-user server app.

## Garmin data (verified)
- Base: `https://personal.connectapi.garmin.com`.
- Token: `POST /personalapitoken-service/personal-api/personal-api-key/token` with `Authorization: ApiKey <key>`. Returns a **plain-text JWT (not JSON)**, valid ~24 h, no refresh.
- Activities: `GET /activitylist-service/activities/search/activities?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&limit=99` (+ `&activityType=running`) with `Authorization: Bearer <token>`. Fields used: `distance` (meters), `duration` (seconds, to verify), `startTimeLocal`, `activityType.typeKey`.
- To verify with real data: the `typeKey` used for gym (e.g. `strength_training`) and the duration field.

## Garmin rate limits (important)
- Garmin's Personal API FAQ says rate limits exist, "may be adjusted periodically" and clients must "handle rate-limit responses and adjust request frequency accordingly". **No numbers or time window are published.** Tokens last 24 h and have no refresh (get a new one). The key is for personal, non-commercial use of your own data.
- A real run of the v2 runner got HTTP 429 after roughly 150 data requests in a few minutes (not documented, observed). A forum user reports the token endpoint answering `{"limit":100,"retryInSeconds":-1}` (a block); Garmin has not explained the window. So: few requests, spaced out, **never retry after a 429**.
- `runpet-limiter.js` enforces this in the computer runner and in the iPhone widget: one request at a time with a 1.5 s gap (= 40 per minute, steady, never a burst; same on the computer and the iPhone), no budget per run inside Scriptable or on the computer (the whole history loads in one go, about a minute for ten years; a widget run, ~30 s long, does at most 12), and a safety cap of 300 per hour shared by all runs through `runpet2-requests.json`, and after a 429 a pause of at least 1 hour (longer if `Retry-After` says so). History loads little by little over several runs; progress is saved after every chunk; the search for the first activity (`birth=first`) is resumable.
- Fewer requests by design: history is read by ascending PAGES (`startDate=<day>&sortOrder=asc&limit=99`, from the Garmin swagger; validated on the first page, with a fallback to 28-day date windows; the first activity ever costs 1 request + 1 check), sleep only for the last 400 days, one token per run on the computer (requested lazily, so a cached run makes no request) and a 24 h token cache in the Keychain on the iPhone.
- Day to day (history loaded): one activity request per refresh (active week + closing days), at most every 15 min (a new day always refreshes; several sessions a day are fine); sleep once on a new day and then every 6 h, in the same refresh. The checkpoint keeps only per-day rows of the last 28 days (`days`), the last 14 days of POOR nights, 60 weeks and at most 300 hall of fame entries, so it never grows without limit.

## Scriptable limits
- Widgets are static images refreshed by iOS every ~15-30 min. **No continuous animation, no buttons.**
- No custom fonts: text is drawn with a 5x7 pixel font made of rectangles.
- Logical sizes: small 158x158, medium 338x158, large 338x354.
- iPhone only (Scriptable does not exist on Android).

## Structure
```
widgets/weekly-km/   weekly km widget (done and tested on iPhone)
widgets/runpet/      evolving pet (in development)
installer/           installer.js (the only file users download), sha256.js, catalog.json (published widgets and their Parameters)
docs/install/        es.md, en.md (install guide), shots.json (screenshot list), img/
docs/widgets/         es/ and en/: one page per widget (<catalog id>.md) with all its Parameters
docs/release-notes.md  template of the release text
.github/workflows/   ci.yml (tests + dev build), release.yml (publishes on a v* tag)
tools/               garmin-token-test.js, garmin-probe.js, garmin-calibrate.js, build-runpet.js, bundle.js, build-release.js,
                     build-guide-images.js, downloads.js (download counts per release, public GitHub API), png.js, scriptable-mock.js, run-tests.js, test-installer.js
```

## Releases and installer (beta)
- Verified on a real iPhone (2026-12-25, v0.1.0-beta.1): import of the `.scriptable` file through Share > Scriptable, installation of the 3 scripts, menus, pasting and checking a key, and RunPet as a large widget. Not verified yet: self-update, previews, Weekly Km from the installer.
- Garmin allows only ONE Personal API key per account: creating a new one requires deleting the active one, which stops working everywhere.
- Users download **one file**, `SportWidgets.scriptable`. The installer reads `manifest.json` from the latest release, downloads every widget of that same tag, checks its SHA-256 and writes it next to itself. Script names `RunPet` and `RunPet Hall of Fame` are the same as in the older `install-runpet.js`, so it updates those installations (key, pet and placed widgets are kept). It also updates itself, stores and tests the Garmin key (through `runpet-limiter.js`, sharing its request log), builds the Parameter and opens previews (`scriptable:///run/<name>`).
- Publish: `git tag v0.1.0-beta.1 && git push origin v0.1.0-beta.1`. Never publish a tag without Marco's approval.
- While the version is 0.x everything is beta but is published as a **normal** release: `releases/latest/download/...` ignores GitHub pre-releases. From 1.0.0 on, tags with a suffix become pre-releases.
- To publish a new widget add it to `installer/catalog.json`. When a widget or a Parameter is added or changed, also update `docs/widgets/es/<id>.md`, `docs/widgets/en/<id>.md`, the table in "Personalizar"/"Customize" of both guides and the pictures in `build-guide-images.js` (a test fails if a value or a link is missing). v1 `runpet.js` is not published on purpose. Do not change a published `scriptName`: users would keep the old script.
- An incompatible `manifest.json` needs a new `schema` number; old installers then ask to download the installer again.
- Screenshots: replace the placeholder in `docs/install/img/` with the same file name. `build-guide-images.js` never overwrites a real one. No key or personal data may be visible: cover contacts, photos and other files with solid boxes (never blur), crop the status bar (time, battery) and resize to 440 px wide.
- `node tools/run-tests.js` runs all tests in parallel; run it before every commit that touches code. CI fails if `runpet.js`, `runpet2.js` or `runpet2-hall.js` are not rebuilt. `"page": true` in the catalog marks scripts that are opened, not placed as widgets.

## runpet: the evolving pet (in development)
Idea: a pet that evolves with your km, gym sessions, pace and streak. If you stop, it gets worried, sick and dies; then a new one is born. It motivates you to keep training.

Files in `widgets/runpet/`:
- `README.md`: how the pet works, evolution flow diagram, checkpoint, Parameters and the ideas backlog. Update it when rules change.
- `beast-generator.js`: draws the "Beast" species (28x28 grid, rectangles only). `build(form 1-10, {speed,endurance,strength} 0-3, level 1-50)` -> grid; `toSvg(grid, scale)`.
- `runpet-engine.js`: pure engine. `simulate(activities, {birth, today, pauses, cfg})` -> state. Tunables live in `CFG`. Incremental API: `initState(birth)`, `advance(state, activities, toDate)` (returns a new JSON-serializable state, never mutates), `summarize(state)`. `simulate` = `summarize(advance(initState(...)))`.
- `runpet-sync.js`: checkpoint logic with injected network and storage (testable in Node). `sync({today, birth, fetchRange, store, budget, gymKeys})`.
- `runpet-widget.js`: Scriptable adapter (Keychain, Request, DrawContext, layouts, i18n). Only runs inside Scriptable.
- `runpet.js`: **GENERATED** single file to paste into Scriptable. Build with `node tools/build-runpet.js` after editing any module; commit it together with the sources.
- `test-incremental.js`, `test-sync.js`: chunked advance equals full simulation; checkpoint, birth and offline behavior with a fake Garmin API.
- `garmin-fetch.js`: downloads your activities to `activities.json` (key typed hidden or from `GARMIN_API_KEY`).
- `runpet-preview.js`: simulates the pet and draws `preview.svg` (medium A, medium B, small). `--demo` uses made-up data.
- `test-engine.js`, `calibrate.js`: tests and difficulty table with made-up data.
- `HANDOFF.md`: **read first in a new chat or computer**: how to test (computer and iPhone), what is not in git, the Garmin request rules, all v2 decisions and the pending list.
- `DESIGN-v2.md`: **proposal (not decided, not implemented)** for v2: procedural creatures from a per-user seed, all Garmin sports feeding ~6 stats, evolution tree, glory at level 50 vs death, hall of fame script, sleep/health as cosmetic data. Read it before working on v2; the open decisions are in its section 12.
- `runpet-effort.js`, `test-effort.js`: **v2 phase 1** (not wired into `runpet.js` yet). Pure functions: `effort` (max of Garmin load and minutes x sport family x heart rate factor), `dayInfo` (active day = day effort >= `CFG.activeFloor` 20 or a short peak; points split among the 6 stats), `weekXp` (personal soft cap, compressed volume ^0.7, constancy and progress bonuses, deload weeks). Heart rate is read per sport from the zones endpoint (running, cycling); breath sports (apnea, diving) ignore heart rate. Sport families are regexes over Garmin English `typeKey`s; non-sports are ignored. Calibrated with 52 weeks of real data (Garmin load is tiny for gym/bike/surf, hence the minutes floor).
- `runpet-engine2.js`, `test-engine2.js`: **v2 engine** (not wired into the widget or the sync yet; v1 still runs). XP is paid per day at a smooth rate and settled when the week closes. After a death the pet stays dead until the next ACTIVE day (no more flood of deaths during a break). Same API as v1 (`initState(birth, prior)`, `advance`, `summarize`, `simulate`) with generic activities `{date, typeKey, minutes, km, load, avgHR, maxHR, anaerobic, start}`. XP is paid per day as the difference of the weekly curve, so chunked advance equals a full run. State adds 6 stats, discipline profile, `sickDays`/`criticalDays`/`tiredDays` (`opts.sleepPoor` = dates after a POOR night), glory at level 50 (mood `glory` that day, heir at the day change with 25% of the stats) and `creatures` counter. **Health v2** (decided): death after `deathDaysBase` 10 idle days at level 1 (+4 at level 50); an active day restores 40-60 health depending on its effort (a walk 40, effort >= 80 gives 60), so one decent session a week keeps the pet alive and one walk a week lasts about 5 weeks. After a death the heir is born on the 3rd active day within 7 days (`reviveDays`, `reviveWindow`; `reviveCount` in the summary). `xpScale` 0.65 calibrated: 30/50/70/100/160 km/week reach level 50 in about 33/23/18/15/11 months (v1: 36/21/18/14/12). `prior` = weekly effort before birth, so a trained user is not throttled in week 1.
- `runpet-sync2.js`, `test-sync2.js`: **v2 checkpoint sync** (not wired into the widget yet). Same injected `fetchRange`/`store` as v1 plus `fetchSleep` and `fetchZones` (both optional and non-fatal). Downloads every sport, reads heart rate zones per sport (refreshed every 30 days), flags POOR nights (`sleepScores.overall.qualifierKey`, dates = wake-up day), reads 26 weeks BEFORE birth only as the effort baseline (`prior`), keeps the `ownerId` as `userKey` in the checkpoint, and splits any range that comes back with 99 activities (API limit). Checkpoint schema 2, so it never mixes with the v1 checkpoint. Week bars carry `effort`, `active`, `gym`.
- `creature-gen.js`: procedural creature generator (32x32 grid, z-ordered parts, no stray pixels, faces for happy/worried/sick/critical/sleepy/dead/glory). `proto/` keeps its sheet and test (`node proto/test-proto.js`: 1500 random creatures).
- `runpet-creature.js`: glue engine -> generator: `seedFor(userKey, gen, born, graveyard)` (heirs use the parent end marker and stats), `traitStats`, `forPet`.
- `runpet-ui.js` + `svg-context.js` + `test-ui.js`: widget layouts (small, medium A/B, large; es/en; arcade/paper/retro/neon) shared by the iPhone adapter and the computer preview. Every size has three designs (Parameter `a` | `b` | `c`; `c` = `b` with the bars measuring km instead of effort, a day without km has no bar, only its icons). All share one look (cards, 5 hearts = 10 lives, XP bar with the percentage inside, `Nº` counter, streak flame, `retro` uses only greens): small A = everything stacked and centered (streak chip top left, creature number top right on the same line, km of the week at the bottom), small B/C = level top left, number top right, big creature, streak and km in small text on one line over the XP bar, hearts and a mini week chart (effort in B, km in C); medium A = big creature + level, XP, hearts, streak and km; medium B = below; large A = pet card on top and a weekly chart card below, large B = hero creature, a hearts/XP row and the chart. Keep the top right counter 2 px away from the corner (iPhone rounds it) and the day letters 1 px above the bottom. Medium B details: left card with the creature standing on a shadow, `NIV`, an XP bar with the percentage inside (right aligned, text color switches over fill/track) and health as 5 hearts = 10 lives (heart 20 health, half heart 10); right side with km, streak flame and the weekly chart (rounded bars, average line, today highlighted). Palette `retro` = four greens, creature redrawn in the same shades. `design-preview.js` draws the layouts from the saved checkpoint without network or key (`--health`, `--xp`, `--mood`, `--palette`, `--lang`); `svg-context.js` is a Node stand-in for Scriptable DrawContext.
- `runpet-icons.js`, `test-icons.js`, `design-icons.js`: 16 sport icons (9x9 pixels, one color) for the weekly chart. `iconFor(typeKey)` generalizes through the sport families of `runpet-effort.js` (all running = `run`, `trail_running` = `trail`, all swimming = `swim`, hiking and walking = `walk`, every bike = `bike`, strength = dumbbell, unknown = star); `dayIcons(list, 3)` = the sports of a day in start order, each once. `runpet-sync2.js` adds `sports` to every day row. The chart shows the km of the day above each bar; the icons are drawn INSIDE the bar (first activity at the bottom) and the ones that do not fit continue above the km. All bars share one honest scale (the tallest day fills the area), with a faint dotted line for the average of the week (palette specific mood colors: `good`/`warn`/`bad`, retro keeps its four greens). `node design-icons.js` draws `preview-icons.svg`.
- `runpet-icons-catalog.js`, `design-catalog.js`: **prototype, not used by the widget yet**: ~55 original 9x9 icons, one per activity type (running on street/treadmill/track/trail, road/mountain/indoor/e-bike, pool/open water, rowing, kayak, SUP, diving, apnea, tennis, padel, basketball, boxing, ski, snowboard...), drawn from scratch (never copy Garmin artwork). `node design-catalog.js` draws `preview-catalog.svg`. Snow sports use scattered single pixels as snow because 9x9 has no room for a readable snowflake. Weakest: climbing, basketball, e-bike.
- `install-runpet.js` + `test-install.js` + `INSTALL.md`: one-step installer to paste into Scriptable (downloads `runpet2.js` and `runpet2-hall.js` from the repo raw URL, validates both and saves them as the scripts `RunPet` and `RunPet Hall of Fame`; it never runs the download and keeps key and checkpoint) and the end-user guide (Spanish, like the root README). Not verified on a real iPhone yet. If the repo is renamed or moved, update `SOURCE` in the installer and the URLs in the guide.
- `runpet2-widget.js` -> **GENERATED `runpet2.js`** (`node tools/build-runpet.js --v2`): the v2 widget to paste into Scriptable. Parameter `layout,palette,birth` (birth = YYYY-MM-DD or `first`). Running inside Scriptable (no Parameter) it asks ONCE whether to load the whole Garmin history (`birth=first`) when the pet is new (no checkpoint or born in the last 30 days); the answer is kept in `runpet2-settings.json`. Uses its own checkpoint `runpet2-checkpoint.json`, so v1 (`runpet.js`) keeps working side by side.
- `runpet-hall.js` + `runpet2-hall-widget.js` -> **GENERATED `runpet2-hall.js`** (`node tools/build-runpet.js --hall`) + `test-hall.js`: hall of fame HTML page and its Scriptable viewer: a separate script (`RunPet Hall of Fame`) the user taps in Scriptable; it reads `runpet2-checkpoint.json` (`fromCheckpoint`, no network, no key) and opens the page full screen in a WebView. The installer installs it with the widget. Not verified on a real iPhone.
- `runpet-run.js`: the computer runner (`node runpet-run.js --birth=first [--demo] [--reset] [--lang=es]`) that plays the whole life with real Garmin data and writes `preview2-*.svg` and `hall-of-fame.html` (personal files, git-ignored).

Activity format: `{date:'YYYY-MM-DD', type:'run'|'gym', km, minutes}`. Pet state: `{level, form, xp, xpToNext, tiers:{speed,endurance,strength}, health, idleDays, streak, mood, ...}`; moods: `happy|worried|sick|critical|recovering|dead`.

### Decided rules
- **10 forms**, starting at levels 1, 4, 8, 13, 19, 26, 33, 40, 46, 50.
- **XP**: km (weekly cap: up to 50 km counts 100%, 50-100 km 50%, beyond 20%) x pace bonus (up to +25%, compared with YOUR pace of the last 8 weeks) x streak bonus (+5% per day, max +50%). Gym = 6 fixed XP and counts for the streak.
- **Level**: km-equivalents to reach level L = `6 x L^1.8` (`CFG.levelCoef`). Time to level 50: 30 km/week ~36 months, 50 ~21, 70 ~18, 100 ~14, 160 ~12.
- **Branches** (tiers 0-3, earned and never lost): speed = runs 5% faster than your usual pace (5/20/60); endurance = accumulated km (100/400/1200); strength = gym sessions (8/30/90). They combine.
- **Look follows training** (realistic): endurance = thin, narrow torso, long legs, wolf face; speed = powerful sprinter build, tall pointed ears, sharp face, turquoise bands on arms and legs; strength = arms that grow by tier, wide head, round ears, brow and tusks. Mixes blend proportions (speed+endurance = slim but strong, like a 400 m runner). Shirt color = dominant branch (stripes if mixed). The face diverges from form 4.
- **Aura** (Dragon Ball style) by level 1-50: none below level 10; grows with level; drawn **first**, fills the whole background and reaches the ground; the creature is drawn on top. Color = dominant branch (cyan/purple/red, gold if mixed).
- **Mane**: solid hair attached to the head with spikes (from form 4).
- **Health** (0-100 bar, separate from XP): each active day +50. From the **2nd idle day** it drops `100/(D-1)` per day, `D = 7 + round(3*(L-1)/49)` days to death (higher level = more endurance; phases always start on day 2). Phases: >=67 worried, 34-66 sick, <34 critical, 0 dead. XP is lost only while sick/critical (2%/day), floored at the last reached form.
- **Death**: a new pet is born and inherits `CFG.inheritFraction` (10%) of the XP. Dead pets go to a hall of fame (pending).
- Manual rest mode (`pauses`) for injury or holidays (pending: expose as a widget Parameter).
- Widget layouts: A = pet as protagonist (XP, health, streak); B = pet + weekly bars with a dumbbell icon on gym days (medium/large); small is always A. The user picks species, layout and palette by Parameter (e.g. `beast,A,arcade`).
- Species: Beast (done), Cute and Monster (pending, same system).

### Birth, checkpoint and history (decided)
- By default the pet is **born the day it is created** (first run), like a game. It ignores older history.
- The 4th widget Parameter `birth=YYYY-MM-DD` (e.g. `beast,a,arcade,2026-01-01`) overrides it: the pet is born then and the history since that day is loaded. Invalid or future dates are ignored. Removing the Parameter keeps the stored birth; changing it rebuilds the pet.
- The checkpoint (engine state, small JSON) lives in `runpet-checkpoint.json` in Scriptable documents. It covers up to today-7 days; the last days are replayed on a copy every run (today is not finished, the watch may sync late). Each refresh = 1 request of ~7 days.
- Old history loads in 14-day chunks: widget runs do at most 6 chunks per refresh (`pending` shows LOADING); running the script inside Scriptable has no limit.
- The checkpoint is rebuilt (keeping the birth date) when the schema or `CFG` changes. Offline: the last result is drawn with an OFFLINE tag.
- `pauses` are not stored in the checkpoint; if they become a Parameter, a change must trigger a rebuild.

### Pending
0. **v2 concept** (see `DESIGN-v2.md`). Verified with the Garmin probe: all sports (156 types + `parentTypeId`), intensity fields, sleep with stages and Garmin scores, Body Battery, HRV, stress, resting HR. Decided: seed id = `ownerId`; 6 stats; mutation = pet sick days only; bad sleep as rated by Garmin = `sleepy` state; glory = level 50 only, shown that day, heir born at the day change (25% stats after glory, 10% after death); points proportional to effort for every activity; active day = threshold on the day total effort + short-peak exception; personal soft cap (52-week baseline) with compressed volume, constancy and progress bonuses; sport variants shape evolution. Open: calibration numbers, sleepy rule fields (decision 14 of the design).
1. Draw the states: worried, sick, critical, dead (ghost/tombstone) and an evolution effect.
2. Forms 1-3 look too similar; maybe more forms.
3. ~~Scriptable adapter~~ DONE (`runpet-widget.js`, layouts A/B, small/medium/large). To test on a real iPhone: pay attention to widget run time, gym `typeKey` (`GYM_KEYS`) and the look of the large size.
4. ~~Parameter for species/layout/palette/birth and i18n es/en~~ DONE (palettes: arcade, paper, retro, neon). Pending: km/miles option, more palettes.
5. ~~README with the evolution flow diagram and the rules~~ DONE (`widgets/runpet/README.md`). Keep it updated; new ideas go in its backlog.
6. ~~Hall of fame screen~~ DONE (`RunPet Hall of Fame` script); the other two species pending.
7. ~~Rebirth flood~~ DONE in the v2 engine: the pet stays dead until the next active day. The v1 engine still has the problem (v1 is kept only until v2 is validated on the iPhone).
8. Tune thresholds and difficulty (`CFG`) with real Garmin data.
9. ~~Translate the weekly-km widget~~ DONE: English code, es/en texts by `Device.language()`, style `paper` (the old value `papel` still works).
10. ~~Guide screenshots~~ DONE (23, taken on a real iPhone and redacted). Still to verify on the iPhone: self-update, previews and Weekly Km from the installer.

## Test flow with real Garmin data (on the computer)
1. `node garmin-fetch.js --from=2026-09-01` -> creates `activities.json` (date, type, km, seconds; no GPS, no names). Prints the `typeKey`s found so you can decide which ones count as gym.
2. `node runpet-preview.js --born=2026-11-01 --gym=strength_training` -> prints the pet state and writes `preview.svg`.
3. `activities.json` and `preview.svg` are personal data: keep them out of git.
