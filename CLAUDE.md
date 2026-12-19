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

## Scriptable limits
- Widgets are static images refreshed by iOS every ~15-30 min. **No continuous animation, no buttons.**
- No custom fonts: text is drawn with a 5x7 pixel font made of rectangles.
- Logical sizes: small 158x158, medium 338x158, large 338x354.
- iPhone only (Scriptable does not exist on Android).

## Structure
```
widgets/weekly-km/   weekly km widget (done and tested on iPhone)
widgets/runpet/      evolving pet (in development)
tools/               garmin-token-test.js
```

## runpet: the evolving pet (in development)
Idea: a pet that evolves with your km, gym sessions, pace and streak. If you stop, it gets worried, sick and dies; then a new one is born. It motivates you to keep training.

Files in `widgets/runpet/`:
- `beast-generator.js`: draws the "Beast" species (28x28 grid, rectangles only). `build(form 1-10, {speed,endurance,strength} 0-3, level 1-50)` -> grid; `toSvg(grid, scale)`.
- `runpet-engine.js`: pure engine. `simulate(activities, {birth, today, pauses, cfg})` -> state. Tunables live in `CFG`.
- `garmin-fetch.js`: downloads your activities to `activities.json` (key typed hidden or from `GARMIN_API_KEY`).
- `runpet-preview.js`: simulates the pet and draws `preview.svg` (medium A, medium B, small). `--demo` uses made-up data.
- `test-engine.js`, `calibrate.js`: tests and difficulty table with made-up data.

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

### Pending
1. Draw the states: worried, sick, critical, dead (ghost/tombstone) and an evolution effect.
2. Forms 1-3 look too similar; maybe more forms.
3. Scriptable adapter: read Garmin, `simulate`, draw the widget (layouts A/B) with the same generator.
4. Pick species/layout/palette by Parameter; i18n es/en (`Device.language()`); km/miles option.
5. README with the evolution flow diagram and the rules above.
6. Hall of fame screen; the other two species.
7. Tune thresholds and difficulty (`CFG`) with real Garmin data.
8. Translate the existing weekly-km widget to the English rules: file `weekly-km.js`, Parameter `style,athlete,pose`, style value `paper` instead of `papel`, English identifiers and messages.

## Test flow with real Garmin data (on the computer)
1. `node garmin-fetch.js --from=2026-09-01` -> creates `activities.json` (date, type, km, seconds; no GPS, no names). Prints the `typeKey`s found so you can decide which ones count as gym.
2. `node runpet-preview.js --born=2026-11-01 --gym=strength_training` -> prints the pet state and writes `preview.svg`.
3. `activities.json` and `preview.svg` are personal data: keep them out of git.
