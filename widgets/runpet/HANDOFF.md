# runpet v2: handoff (how to test it, how to move computers, what was decided)

Read this first when you open a new chat or a new computer. Then read `CLAUDE.md` (project rules) and, if you need the long reasoning,
`DESIGN-v2.md`. Everything here was verified with real data on the owner's account unless marked **(not verified)**.

## 1. What this is
A pet that evolves with ALL your Garmin sports. v1 (`runpet.js`, runners and gym only) still works untouched. v2 is `runpet2.js`:
procedural creature from a per-user seed, 6 stats, glory at level 50 or death, a hall of fame, sleep as a small cosmetic effect.
Status: **works end to end on the computer with real data**. The iPhone widget (`runpet2.js`) was only tested with a Scriptable mock
**(not verified on a real iPhone)**.

## 2. Move to another computer
Needs Node 18 or newer (developed with Node 22). No `npm install`: there are no dependencies.

```powershell
git clone <your repo url> sportwidgets
cd sportwidgets\widgets\runpet
node test-engine2.js; node test-sync2.js; node test-effort.js; node test-limiter.js; node test-ui.js
node runpet-run.js --demo --birth=first --reset      # made-up data, no key, no network
```

What is NOT in git (personal data, covered by `.gitignore`) and what to do about it:

| File | What it is | On a new computer |
|---|---|---|
| `runpet2-checkpoint.json` | simulated life of your pet | copy it if you want to skip the load, or let it rebuild (about 35 requests, 1-2 minutes) |
| `runpet2-requests.json` | request log used by the limiter | do NOT copy it; a new log is fine (just do not run many loads in the same hour on two computers) |
| `hall-of-fame.html`, `preview2-*.svg`, `activities.json` | outputs and downloads | regenerated |
| Garmin key | personal secret | never in the repo. Get it from https://connect.garmin.com/app/settings/personalApiToken. The key is typed hidden or read from `GARMIN_API_KEY`; on the iPhone it is in the Keychain (`garmin_personal_api_key`) |

Copying the checkpoint is safe only if the code is the same version: when `CFG` or the schema changes the checkpoint is rebuilt automatically.

## 3. How to test with REAL data (computer)
```powershell
cd widgets\runpet
$k = Read-Host "Garmin key" -AsSecureString
$env:GARMIN_API_KEY = [System.Net.NetworkCredential]::new("", $k).Password
node runpet-run.js --birth=first --reset      # first time (or after a rules change): rebuilds everything
node runpet-run.js --birth=first              # later: continues / refreshes
node runpet-run.js --birth=first --loop=5     # keep going by itself every 5 minutes until the history is loaded
Remove-Item Env:GARMIN_API_KEY
```
Output: a state table, the hall of fame table (newest first) and the files `preview2-small|medium-a|medium-b|large.svg` and
`hall-of-fame.html` (open in a browser). `--birth=YYYY-MM-DD` starts on a given day, no `--birth` starts today. `--lang=en|es`.
`--max-requests`, `--max-hour`, `--gap` tune the limiter (see section 5). `--demo` uses made-up data.

Expected cost with the owner's account (about 10 years of history): the whole history in about 35-40 requests. If the screen says
`Paused: ... budget ...` nothing is wrong: it is our own limiter, repeat the command or use `--loop`. `Pending true` means history is still loading.

Automatic tests (all must print "passed"): `test-engine2.js`, `test-sync2.js`, `test-effort.js`, `test-limiter.js`, `test-ui.js`,
plus older `test-engine.js`, `test-sync.js`, `test-incremental.js`, `proto/test-proto.js`.

## 4. How to test on the iPhone (not verified yet)
1. `node tools/build-runpet.js --v2` regenerates `runpet2.js` (single file). Commit it with the sources.
2. Copy its content into a new Scriptable script. Run it once inside the app: it asks for the Garmin key and stores it in the Keychain.
3. Add a Scriptable widget (small, medium or large) and set the Parameter `layout,palette,birth`, for example `b,arcade,first`.
   `layout` = `a` or `b`; `palette` = `arcade` or `paper`; `birth` = `YYYY-MM-DD` or `first` (first Garmin activity).
4. The widget loads history little by little (14 requests per run, shows LOADING). Running the script inside Scriptable allows more (40).
5. Things to look at: run time of the widget, the look of the large size, `GYM` type keys, and that the checkpoint `runpet2-checkpoint.json`
   appears in Scriptable documents. Do not run `runpet.js` (v1) and `runpet2.js` with the same Parameter expecting shared state: they have separate checkpoints.

## 5. Garmin API: what we know and how we behave
- Base `https://personal.connectapi.garmin.com`. Token: `POST /personalapitoken-service/personal-api/personal-api-key/token` with `Authorization: ApiKey <key>`,
  returns a plain JWT valid about 24 h, no refresh.
- Activities: `GET /activitylist-service/activities/search/activities?startDate=&endDate=&limit=99`. Per the swagger there is also
  `sortOrder=asc`, `start` and `startDate` without `endDate`. We read history by ascending pages (`startDate=<day>&sortOrder=asc&limit=99`) and validate
  the first page; if it fails with a 4xx or is not sorted we fall back to 28-day windows and remember it (`noAsc` in the checkpoint).
- Sleep: `GET /sleep-service/sleep/dailySleepSummariesByDate?startDate=&endDate=` (max 31 days). Zones: `GET /biometric-service/heartRateZones/v2`.
- **Rate limits are not published** (terms say Garmin may limit, delay, reject, suspend and even revoke the key without notice).
  Observed: about 150 requests in a few minutes at roughly 8 per second gave HTTP 429. About 40 per minute for several minutes did not.
  A forum user reports the token endpoint answering `{"limit":100,"retryInSeconds":-1}` (a block); unconfirmed.
- Our behavior (`runpet-limiter.js`, used by the computer runner and the widget): one request at a time with a 1.5 s gap (40 per minute, steady, same everywhere),
  no budget per run in Scriptable or on the computer (the widget does at most 12 per run) and a safety cap of 300 per hour (shared by all runs through `runpet2-requests.json`), and after any 429 a pause of at least one hour
  with NO retries. The token is requested once per run (lazily) and cached 24 h on the iPhone.
- Day to day (history loaded): 1 activity request per refresh, at most every 15 minutes (a cached answer in between; a new day always refreshes);
  sleep once on a new day and then every 6 hours, in the same refresh. The checkpoint keeps only the last 28 per-day rows, the last 14 days of
  POOR nights, 60 weeks and at most 300 hall of fame entries.
- Never print or commit the key or token. Never retry after a 429. Personal use of your own data only.

## 6. Decisions (so a new chat does not reopen them)
**Identity and language**
- Seed id = the activity `ownerId` (equal to `userProfilePK`, stable). Generation 1 seed = user + birth date; heirs use the parent's end marker and stats.
- The data layer uses only Garmin English keys (`typeKey`, `qualifierKey`); UI texts come from our own es/en table. Code, comments, files, Parameters in English.

**Activity and XP** (`runpet-effort.js`, `runpet-engine2.js`)
- Effort of an activity = max(Garmin load, minutes x sport family x heart-rate factor). Heart rate is relative to YOUR zones (resting/max per sport: DEFAULT, RUNNING, CYCLING).
  Breath sports (apnea, diving), strength and mind-body ignore heart rate. If the strap was forgotten, minutes still count. Running trusts Garmin load; minutes over 120 count 40%.
- Active day = the day's total effort >= 20 (`activeFloor`) or a short real peak. Non-sports (`fall_detected`, `steps`, `casual_walking`...) are ignored.
- Points feed 6 stats: strength, speed, endurance, agility, aqua, mind.
- Level curve ("intermediate"): weekly volume compressed (^0.7), a personal soft cap from the 52-week baseline (so nobody is rewarded for dangerous jumps), constancy
  and progress bonuses, deload weeks tolerated. `xpScale` 0.65: 30/50/70/100/160 km per week reach level 50 in about 33/23/18/15/11 months.
- XP is paid per day at a smooth rate and settled when the week closes, so chunked loading equals one full run.

**Health, death, glory** (changed in the last session)
- An idle day is free; from the 2nd idle day health drops `100/(D-1)` per day, dying on idle day `D` = 10 at level 1 (+4 at level 50).
- An active day restores 40 to 60 health according to its effort (`healthGainMin/Max/FullAt`). One decent session a week keeps the pet alive;
  one walk a week lasts about 5 weeks. Rationale: a lazy person should not die every week, but a pandemic or a 10 day flu may cost a life, and that is the game.
- After a death the pet stays dead until you are active on **3 days within 7** (`reviveDays`, `reviveWindow`); the heir keeps 10% of stats and XP.
- Glory = level 50 only: shown that day, the heir is born the next day with 25% of the stats, 0 XP.
- Sleepy state only when Garmin rates the night `POOR` (`sleepScores.overall.qualifierKey`). Small effect: XP x0.9 that day and `tiredDays` -> look.
- Mutation (look) = sick days only: `1 - exp(-(sick + 2 critical)/25)`.

**Look** (`creature-gen.js`, `runpet-creature.js`, `runpet-ui.js`): 32x32 procedural creature, z-ordered parts, no stray pixels, faces per mood. Layouts small / medium A and B / large,
palettes arcade and paper, es/en. Hall of fame page: `runpet-hall.js`, newest first.

## 7. Where things are
| File | Role |
|---|---|
| `runpet-effort.js` | effort, day info, weekly XP, sport families |
| `runpet-engine.js` | v1 engine (still used for shared helpers: levels, dates) |
| `runpet-engine2.js` | v2 engine (`initState`, `advance`, `summarize`, `simulate`, `CFG`) |
| `runpet-sync2.js` | checkpoint sync with injected network and storage |
| `runpet-limiter.js` | request queue, budgets, 429 pause |
| `creature-gen.js`, `runpet-creature.js` | procedural generator and the glue |
| `runpet-ui.js`, `svg-context.js`, `runpet-hall.js` | layouts, Node DrawContext stand-in, hall page |
| `runpet2-widget.js` -> `runpet2.js` | Scriptable adapter and the GENERATED single file |
| `runpet-run.js` | computer runner |
| `tools/build-runpet.js` | builds `runpet.js` and, with `--v2`, `runpet2.js` |
| `tools/garmin-probe.js`, `tools/garmin-calibrate.js` | read-only checks against the real API (each requests a token; do not repeat them often) |

## 8. Pending / ideas
- Test `runpet2.js` on a real iPhone (run time, large layout, in-app hall of fame (`runpet2-hall.js`, a separate Scriptable script that opens `buildHallHtml` in a WebView)).
- Evolution stages and archetypes in the drawing (mutant, drowsy, discipline motifs); small creature at low level in the widget slots.
- Review the sport to stats table by family; manual rest mode (`pauses`) as a Parameter; km/miles; more palettes.
- Per-user tuning of the health rules if they feel wrong (everything is in `CFG`; changing it rebuilds the checkpoint).
- Sleep window of 28 days could be 31 to save 2 requests; the 7 day lag could be reduced.
- Keep v1 until v2 is validated on the iPhone, then retire it. Translate `weekly-km` to the English rules (CLAUDE.md pending item 9).

## 9. Prompt to start a new chat
> I am continuing the sportwidgets project. Read `CLAUDE.md` and `widgets/runpet/HANDOFF.md` first. runpet v2 works on the computer with real data;
> the next step is: <what you want>. Reply in Spanish, code in English, never print the Garmin key, and respect the request limits in HANDOFF section 5.
