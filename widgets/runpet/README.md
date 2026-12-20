# runpet: an evolving running pet for your iPhone

A pixel pet that lives on your home screen and evolves with your training. Run and go to the gym and it grows,
changes its look and gets an aura. Stop training and it gets worried, sick and eventually dies, then a new one is born.
Built with **Scriptable** (JavaScript) and the Garmin compatible Personal API. No server, no Apple developer account.

> Status: in development. The first species (**Beast**) and the widget are working. This document explains how it works
> and keeps the list of ideas. See [Ideas and roadmap](#ideas-and-roadmap).

## Contents
- [Quick start](#quick-start)
- [Widget Parameter](#widget-parameter)
- [How the pet works](#how-the-pet-works)
- [Evolution flow](#evolution-flow)
- [How the widget stays fast: the checkpoint](#how-the-widget-stays-fast-the-checkpoint)
- [Files](#files)
- [Working on the computer](#working-on-the-computer)
- [Garmin data](#garmin-data)
- [Limits](#limits)
- [Ideas and roadmap](#ideas-and-roadmap)

## Quick start
1. Install **Scriptable** on the iPhone and create a new script.
2. Paste the whole content of [`runpet.js`](runpet.js) (one single file; it already contains the engine and the generator).
3. Run it once **inside Scriptable**. It asks for your Garmin Personal API key and stores it in the iPhone Keychain
   (`garmin_personal_api_key`, the same one used by `weekly-km` and `garmin-token-test.js`). It never leaves the device.
4. Add a Scriptable widget to the home screen, choose the script and, if you want, set a [Parameter](#widget-parameter).

The pet is **born the day you run the script for the first time**, like a game. It does not look at your old history unless
you ask for it with the `birth` Parameter.

## Widget Parameter
Format: `species,layout,palette,birth` (all optional, comma separated, case insensitive).

| Position | Values | Default | Meaning |
|---|---|---|---|
| 1. species | `beast` | `beast` | Which creature is drawn (Cute and Monster are planned) |
| 2. layout | `a`, `b` | `a` | `a`: pet is the protagonist (XP, health, streak). `b`: pet + weekly km bars with a dumbbell on gym days. Small is always `a` |
| 3. palette | `arcade`, `paper` | `arcade` | Colors of the widget UI (the creature has its own colors) |
| 4. birth | `YYYY-MM-DD` | the day it was created | Day the pet is born. Your history since that day is loaded |

Examples: `beast,a,arcade` · `beast,b,paper` · `beast,b,arcade,2026-01-01`

About `birth`:
- Invalid or future dates are ignored.
- If you remove the Parameter later, the stored birth date is kept.
- If you change it, the pet is rebuilt from the new date.

Texts are in Spanish or English depending on the language of the phone (`Device.language()`).

## How the pet works
All numbers live in `CFG` at the top of [`runpet-engine.js`](runpet-engine.js). The engine is pure (no network, no Scriptable APIs).

### What counts as activity
- A **run** counts if it has at least `minKm` (1 km). Several runs in one day are added.
- A **gym** session is any activity whose Garmin `typeKey` is in `GYM_KEYS` (today `strength_training`; to verify with real data).
- A day is **active** if it has a counted run or a gym session.

### XP and level
- **Run XP** = effective km x pace bonus x streak bonus.
  - *Effective km*: a weekly cap protects against overtraining. Per week (Monday to Sunday), the first 50 km count 100%,
    50-100 km count 50% and anything beyond counts 20%.
  - *Pace bonus*: up to +25%, compared with **your own** median pace of the last 8 weeks (not with an absolute pace).
  - *Streak bonus*: +5% per streak day, max +50%.
- **Gym XP**: 6 fixed XP per session (and it counts for the streak).
- **Level** (1-50): the km-equivalents needed to reach level L are `6 x L^1.8` (`CFG.levelCoef`).

Time to reach level 50 at a steady volume (approximate):

| km / week | 30 | 50 | 70 | 100 | 160 |
|---|---|---|---|---|---|
| months | ~36 | ~21 | ~18 | ~14 | ~12 |

(`node calibrate.js` prints this table, also for other difficulty values.)

### Forms
There are **10 forms** per species. They begin at levels 1, 4, 8, 13, 19, 26, 33, 40, 46 and 50.
Forms 1-3 are still too similar to each other (see roadmap).

### Branches (tiers 0-3, earned and never lost)
Your training shapes the look. The three branches combine.

| Branch | How it is earned (tier 1 / 2 / 3) | Look |
|---|---|---|
| **Speed** | runs 5% faster than your usual pace: 5 / 20 / 60 | Powerful sprinter build, tall pointed ears, sharp face, turquoise bands on arms and legs |
| **Endurance** | accumulated km: 100 / 400 / 1200 | Thin and narrow torso, long legs, wolf face, purple shirt |
| **Strength** | gym sessions: 8 / 30 / 90 | Arms that grow by tier, wide head, round ears, brow and tusks, red shirt |

Mixes blend the proportions (speed + endurance = slim but strong, like a 400 m runner). The shirt takes the color of the
dominant branch, with stripes if mixed. The face diverges from form 4.

### Aura and mane
- **Aura** (Dragon Ball style) depends on the level: none below level 10, then it grows with the level. It is drawn first, fills
  the background and reaches the ground. Color = dominant branch (cyan, purple, red; gold if mixed).
- **Mane**: solid hair attached to the head with spikes, from form 4.

### Health, sickness and death
Health is a 0-100 bar, separate from XP.
- Each active day adds **+50** (max 100).
- A single idle day is free. From the **2nd idle day** it drops `100 / (D - 1)` per day, where
  `D = 7 + round(3 x (L - 1) / 49)` is the number of days to death (7 at level 1, 10 at level 50: a higher level has more endurance).
- Phases: **>= 67 worried**, **34-66 sick**, **< 34 critical**, **0 dead**. Coming back from sick shows `recovering`.
- While sick or critical it loses 2% XP per idle day, never going below the start of the last reached form.
- The **streak** survives one idle day; it restarts after two.
- On death a **new pet is born** the next day and inherits 10% of the XP (`CFG.inheritFraction`).

**v2 rules (runpet2.js, supersede the numbers above):** an active day restores **40 to 60** health depending on its effort (a short walk 40, a solid session 60);
death comes after **10 idle days** at level 1 (14 at level 50). One decent session a week keeps the pet alive; one walk a week slowly loses health and lasts about 5 weeks.
After a death the pet stays dead until you are active on **3 days within a week**; then the heir is born (10% of the stats and XP). Missing a few weeks (an injury, a pandemic) costs a life, and that is part of the hall of fame.

## Evolution flow
```mermaid
flowchart TD
    A[Garmin activities] --> B{Active day?}
    B -- "run >= 1 km or gym" --> C[XP = km with weekly cap x pace bonus x streak bonus + gym XP]
    B -- no --> I[Idle day]
    C --> H1[Health +50]
    C --> D[Level 1-50]
    D --> E[Form 1-10 and aura]
    C --> F[Branch counters: fast runs, km, gym sessions]
    F --> G[Tiers 0-3: speed, endurance, strength]
    G --> L[Look: build, ears, face, bands, shirt color]
    E --> L
    I --> J{Idle days}
    J -- "1" --> K[No penalty]
    J -- ">= 2" --> M[Health drops]
    M --> N{Health}
    N -- ">= 67" --> O[Worried]
    N -- "34-66" --> P[Sick: lose 2% XP per day]
    N -- "< 34" --> Q[Critical: lose 2% XP per day]
    N -- "0" --> R[Dead]
    R --> S[New pet is born with 10% of the XP]
    H1 --> N
```

## How the widget stays fast: the checkpoint
Downloading years of activities on every refresh would be slow and a widget only has about 30 seconds. So:

- The engine can advance **by pieces**: `advance(state, activities, toDate)` returns a new state that is plain JSON.
  A test proves that advancing in chunks gives exactly the same result as simulating everything at once.
- The state is stored as a **checkpoint** in `runpet-checkpoint.json` (Scriptable documents folder, a few KB).
- The checkpoint covers up to **today minus 7 days**. The last days are always replayed on a copy, because today is not
  finished and the watch may sync late. In steady state each refresh is **one request of about 7 days**.
- If you use a `birth` date in the past, the old history is loaded in **chunks of 14 days**. A widget refresh does at most 6
  chunks and shows `LOADING` until it catches up. Running the script inside the Scriptable app has no limit and loads it all.
- If the network fails, the last result is drawn with an `OFFLINE` tag. If it fails on the very first run, the birth date is
  still stored, so the pet is not re-born the next day.
- The checkpoint is rebuilt (keeping the birth date) when the schema or `CFG` changes.

To start over, delete `runpet-checkpoint.json` from the Scriptable folder (Files app), or change the `birth` Parameter.

## Files
| File | What it is |
|---|---|
| `runpet.js` | **Generated** single file to paste into Scriptable. Do not edit it by hand |
| `runpet-widget.js` | Scriptable adapter: Keychain, token, requests, drawing, layouts, texts |
| `runpet-sync.js` | Checkpoint logic with injected network and storage (testable in Node) |
| `runpet-engine.js` | Pure engine: `simulate`, `initState`, `advance`, `summarize`, `CFG` |
| `beast-generator.js` | Draws the Beast on a 28x28 grid using only rectangles |
| `garmin-fetch.js` | Downloads your activities to `activities.json` (computer only) |
| `runpet-preview.js` | Simulates the pet and writes `preview.svg` with the layouts |
| `test-engine.js`, `test-incremental.js`, `test-sync.js` | Tests |
| `calibrate.js` | Difficulty table (months to level 50) |
| `beast-v5-forms.png` | Design reference of the forms |
| `DESIGN-v2.md` | **Proposal** for v2: procedural creatures from a seed, every sport, glory and hall of fame |
| `proto/` | Prototype of the procedural creature generator (`node proto/test-proto.js`, `node proto/proto-sheet.js`) |
| `../../tools/garmin-probe.js` | Checks which Garmin data (user id, sleep, sports) your account gives; prints no personal values |
| `../../tools/build-runpet.js` | Builds `runpet.js` from the modules above |

After changing any module, rebuild and commit `runpet.js` together with the sources:
```
node tools/build-runpet.js
```

Activity format used by the engine: `{date:'YYYY-MM-DD', type:'run'|'gym', km, minutes}`.
Pet state: `{level, form, xp, xpToNext, tiers:{speed,endurance,strength}, health, idleDays, streak, mood, ...}`;
moods: `happy | worried | sick | critical | recovering | dead`.

## Working on the computer
Commands from `widgets/runpet` (Node 18+; no dependencies):

```
node runpet-preview.js --demo                      # made-up data -> preview.svg
node test-engine.js; node test-incremental.js; node test-sync.js
node calibrate.js
```

With your real data (the key is never written to disk):
```
node garmin-fetch.js --from=2026-01-01             # reads GARMIN_API_KEY or asks for it hidden -> activities.json
node runpet-preview.js --born=2026-01-01 --gym=strength_training
```
`activities.json`, `preview*.svg|png` and `state-*.svg` are personal or generated files and are ignored by git.

## Garmin data
- Base: `https://personal.connectapi.garmin.com`.
- Token: `POST /personalapitoken-service/personal-api/personal-api-key/token` with `Authorization: ApiKey <key>`.
  Returns a plain-text JWT (not JSON), valid about 24 h. It is cached in the Keychain (`garmin_token_cache`).
- Activities: `GET /activitylist-service/activities/search/activities?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&limit=99`
  with `Authorization: Bearer <token>`. Fields used: `distance` (m), `duration` (s), `startTimeLocal`, `activityType.typeKey`.
- The Personal API is for individual use with your own data. This project is not a multi-user server.
- Never paste, print or commit the key or the token.

## Limits
- Widgets are static images refreshed by iOS every ~15-30 minutes: no continuous animation and no buttons.
- No custom fonts: text uses a 5x7 pixel font drawn with rectangles.
- Logical sizes: small 158x158, medium 338x158, large 338x354.
- iPhone only (Scriptable does not exist on Android).

## Ideas and roadmap
Add new ideas to the backlog below; move them up when they are decided.

### Next steps (already planned)
- [ ] Draw the states: worried, sick, critical, dead (ghost or tombstone) and an evolution effect.
- [ ] Forms 1-3 look too similar; maybe more forms.
- [ ] Decide what happens in a long break: today a reborn pet dies again every ~8 days (42 deaths in a 150-day break in
      `test-incremental.js`). Options: stay dead until the next activity, or cap the rebirths.
- [ ] Hall of fame screen for dead pets.
- [ ] The other two species (Cute and Monster), using the same system.
- [ ] Manual rest mode (`pauses`) for injury or holidays, as a Parameter. Pauses are not stored in the checkpoint, so a
      change must trigger a rebuild.
- [ ] km / miles option and more palettes.
- [ ] Tune `CFG` (thresholds, difficulty) with real Garmin data and verify the gym `typeKey` and duration field.
- [ ] Test on the iPhone: run time of the widget, the large size, history loading with an old `birth` date.

### Idea backlog (not decided)
- **v2: procedural creatures for every sport** (unique seed per person, stats from all Garmin sports, evolution tree,
  glory at level 50 versus death, hall of fame script, sleep and health data as cosmetic effects). Full proposal, feasibility
  and open decisions in [DESIGN-v2.md](DESIGN-v2.md). The renderer prototype already works (`proto/`).
-

## v2 (in test)
A second widget, `runpet2.js`, uses procedural creatures, every Garmin sport, sleep, personal XP caps, glory at level 50 and a hall of fame. It runs side by side with v1 (its own checkpoint). Design: [DESIGN-v2.md](DESIGN-v2.md).

Try it on the computer (PowerShell, from `widgets/runpet`):
```powershell
node runpet-run.js --demo --birth=first          # made-up data, no key needed
$k = Read-Host "Garmin key" -AsSecureString
$env:GARMIN_API_KEY = [System.Net.NetworkCredential]::new("", $k).Password
node runpet-run.js --birth=first                 # your real history since your first activity
Remove-Item Env:GARMIN_API_KEY
```
It writes `preview2-*.svg` and `hall-of-fame.html`. Build the iPhone file with `node tools/build-runpet.js --v2`.
