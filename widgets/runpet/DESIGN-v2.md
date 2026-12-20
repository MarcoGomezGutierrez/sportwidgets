# runpet v2: procedural creatures for every sport

Status: **proposal, not implemented**. Only the creature renderer has a working prototype (`proto/`). The Garmin data in
section 3 was checked with `node tools/garmin-probe.js` on a real account; what is still marked **(verify)** has not been seen yet.

## 1. What changes from v1

| | v1 (today) | v2 (this proposal) |
|---|---|---|
| Who it is for | runners and gym | any sport Garmin records |
| Creature | one hand-drawn species (Beast) | unique per person, generated from a seed |
| Progress | XP from km and gym, 3 branches | points per activity feed 6 stats; stats pick the evolution branch |
| End of life | death only | death (failure) **or glory** at level 50 (success, goes to the hall of fame, has an heir) |
| Extra data | none | sleep decides a new "sleepy" state and a small XP modifier; nothing else about you changes the pet |
| Overview | widget only | widget + a Scriptable script that prints the hall of fame |

What stays: the engine is pure and incremental (`advance`), the checkpoint, the `birth` Parameter, health/idle/death rules,
retro arcade look, single-file widget built by `tools/build-runpet.js`.

## 2. Seed: unique per person, reproducible

Goal: the same person always gets the same pets when the history is simulated again, and two people never share a pet.

**Hard rule: every input of the seed must come from data, never from "now".** If the seed used the current time, a rebuild
of the checkpoint (new `CFG`, new schema, new phone) would create a different pet.

```
userKey     = stable id of the person (see below)
seed(gen 1) = hash(userKey | birth date)
seed(gen N) = hash(userKey | N | start timestamp of the activity that ended generation N-1 | parent stats digest)
```
- **Day and hour**: for generation 2 and later we use the exact `startTimeLocal` of the activity that completed level 50 (or,
  for a death, the last activity before it). That is data, so a replay gives the same seed. Generation 1 has no such
  activity, so it uses only the birth date. (Using the hour of the first run would not be reproducible after a rebuild.)
- The seed feeds one **random stream per trait** (`hash(seed | "plan")`, `hash(seed | "eyes")`...). Adding a trait in a later
  version does not change the look of existing pets.

**Where does `userKey` come from?** The Personal API key and the JWT are no good as a seed: a key expires and is replaced
(even a one-year key), and the token changes every ~24 h. Findings from the official swagger (27 endpoints) and the probe:

- The swagger has **no "who am I" endpoint**. The only personal one is `/userprofile-service/userprofile/settings`, and it
  returns display name, language, formats and time zone: **no immutable id** (a display name can be changed).
- The stable id is therefore read from fields that other responses repeat:

| Where | Field | Notes |
|---|---|---|
| every activity | `ownerId` (number) | owner of the activity |
| sleep, heart rate, HRV, daily summaries | `userProfilePK` / `userProfilePk` (number) | "PK" = primary key of the Garmin profile |
| the JWT | `garmin_guid` (36-char UUID) | already in the token we download every time |

**Verified with the probe on a real account**: `ownerId` is **the same number** as `userProfilePK` in the four endpoints that carry
it (sleep, heart rate, HRV, daily summaries), and `garmin_guid` is **the same in two different tokens**.

**Rule (decided)**: `userKey = ownerId` (fallback: `userProfilePK`, then `garmin_guid`, then a random id kept in the Keychain).
It is read once and stored in the checkpoint, so it never changes afterwards. A new phone derives the same value from Garmin
again. The id belongs to the **account**, not to the key, so renewing the key does not change the pet.

The id is only hash input on the device. It is never printed, never put in hall of fame cards and never sent anywhere.

## 3. What Garmin can give us

Sources: the official Personal API client and endpoint list
([garmin/connect-personal-api-python](https://github.com/garmin/connect-personal-api-python)), the swagger page on the
[Garmin developer site](https://developer.garmin.com/gc-developer-program/personal/personal-api), and the probe output.
All endpoints are `GET` on `personal.connectapi.garmin.com`.

| Need | Endpoint | State |
|---|---|---|
| Every sport | `/activity-service/activity/activityTypes/simple` returns 156 types, each with a `key` field. Each activity has `activityType{typeId,typeKey,parentTypeId}` and `sportTypeId` | **verified** (`parentTypeId` lets unknown sports fall back to their family) |
| Activities | `/activitylist-service/activities/search/activities` (`start`, `limit`, dates, type) | **verified** |
| Intensity of an activity | same list: `averageHR`, `maxHR`, `calories`, `elevationGain`, `aerobicTrainingEffect`, `anaerobicTrainingEffect`, `activityTrainingLoad`, `steps`, `vO2MaxValue` | **verified**. Not seen in the sample: average speed, power, pool length, sets/reps (they may exist only for some sports) |
| Sleep | `/sleep-service/sleep/dailySleepSummariesByDate` (max 31 days per call), `/sleep-service/sleep/dailySleep` | **verified, with stages**: deep, light, REM and awake seconds, sleep scores, average sleep stress, sleep window, naps |
| Body Battery | `/wellness-service/wellness/bodyBattery/reports/daily` | **verified** (charged, drained, activity events) |
| HRV | `/hrv-service/hrv/daily/{from}/{to}` | **verified** (weekly average, last night, baseline, status) |
| Stress, resting heart rate | `/usersummary-service/stats/stress/daily/...`, `/wellness-service/wellness/dailyHeartRate` | **verified** (resting HR and 7-day average) |
| VO2 max, fitness age | `/metrics-service/metrics/maxmet/daily/...`, `/fitnessage-service/fitnessage/v2/{date}` | **verified** |
| SpO2 | `/wellness-service/wellness/daily/spo2acclimation/{date}` | structure present but values were null on this account: do not rely on it |
| Profile | `/userprofile-service/userprofile/settings` | **verified**, but it has no immutable id |

Health data rules (as you asked):
- **No data means no effect.** A day without sleep data (watch not worn) is simply skipped: no penalty, no bonus.
- Health data is sensitive: it is read on the device, reduced to a few daily numbers inside the checkpoint, and never
  exported (hall of fame cards only show pet stats).
- Reported by community sources: the Personal API key expires (30, 90, 180 days or 1 year, chosen at creation) and only one
  key can exist at a time **(verify)**. The widget must show a clear "key expired" state instead of failing silently.

## 4. Stats and sports

Every activity gives **points** to one or more stats. The 6 stats are confirmed:

| Stat | Grows with | Look it pushes |
|---|---|---|
| **Strength** | gym, strength, climbing, rowing, CrossFit | thick limbs, big arms, wide body, horns, claws |
| **Speed** | running pace, cycling speed, sprints, skating | long legs, stripes, swept ears and fins, sleek body |
| **Endurance** | long duration and distance in any sport | slim body, long tail, long limbs |
| **Agility** | team and racket sports, dance, martial arts, trail, bouldering | extra limbs, tentacles, tail, light build |
| **Aqua** | swimming, open water, paddling, surf, sailing | fins, tentacles, cool colors, gills |
| **Mind** | yoga, pilates, breathwork, meditation, walking, golf | big head, big eyes, antennae, third eye |

### Points: every activity counts, in proportion to its effort
Nothing is thrown away and nothing is all-or-nothing. Each activity gives points in proportion to its **effort**, so 200 m of
walking gives almost nothing and a hard session gives a lot:
```
effort = max( Garmin activityTrainingLoad,              (good for running; reflects intensity and your own fitness)
              minutes x sportFloorFactor x hrFactor )   (a floor for sports where Garmin load is tiny, see below)
         where hrFactor = average HR relative to YOUR resting HR and max HR (heart rate zones endpoint);
         no heart rate: factor by sport type (run 1.0, walk 0.35, casual walk 0, low-effort sports 0.2)
points = effort split among the 6 stats by the sport table
```
- A **sport table** maps each Garmin `typeKey` (or its `parentTypeId`) to stat weights. Unknown sports fall back to their parent
  family, then to a neutral split, so any new Garmin sport works on day one.
- Low-effort sports (golf, fishing, hunting, archery, driving, e-sports) count, but little, because their effort is low by itself.
- **Not sports, never count**: fall detected, incident detected, safety, assistance, track me, stop watch, steps. Everyday
  `casual_walking` never counts alone either. (More odd types can be added to this list when the table is reviewed.)
- Total points drive XP and level. The stat percentages (what share each stat has) are what matter for evolution.

### What is an active day (streak and health)
Separate from points: points are continuous, "active" is a threshold on the **whole day**.

A day is active if, after the type filter above, **any** of these holds:
1. the **sum of the effort of all the day's activities** reaches a floor (about 10 minutes of moderate effort *for you*);
2. a **short but real peak**: an activity with anaerobic training effect >= 1.0, or max heart rate near your own maximum
   (this is the 100 m sprint that took 11 seconds).

Why it works:
- It is **summed over the day**: a 1 km warm-up, a gym session and an 18 km run all add up, and each one also gives its own points.
- It is **personal**: effort is measured against your own heart rate and Garmin's own training effect, which adapts to your
  fitness. Ten minutes of jogging is a real effort for a beginner and clears the floor; for a trained runner the same 10 easy
  minutes may not, which is fine.
- It resists cheating: switching the watch on to buy bread is casual walking at low heart rate, far below the floor. A real
  sprint is real effort, so it counts.
- **Calibrated with 52 weeks of real data** (647 activities):
  - Garmin load for running: p10 = 29, p50 = 86, p90 = 242 (a 10-minute run is about 29). But for **strength it is 1.6-3.8**
    (20-25 min), road biking 1.4 (2 h), surfing 3.7. Garmin load is built from aerobic effect, so it badly underrates non-running
    sports. Hence the `minutes x sportFloorFactor x hrFactor` floor in the effort formula, with a factor tuned per sport family
    (strength 20-25 min must clear the active-day floor, as you asked).
  - **Active-day floor: effort 20** (about a beginner's 7-10 minutes of jogging). A real athlete almost never sits near the
    floor (you: 348 active days of 364 with floor 20, 330 with floor 80), so the floor is decided by the beginner end, not by you.
    Casual walking is excluded by type and has a load of ~1-2, so buying bread cannot reach it.
  - **Short peak exception**: 78 of your 353 active days had a peak (anaerobic effect >= 1 or max HR >= 95% of max). It only
    matters on days below the floor (about 5 of yours), so it stays as a safety net for the 100 m sprint case.
  - Weekly km (52 weeks): average 123, median 132, p90 153, max 186; last 4 weeks 153. The proposed soft cap is **169 km**
    (below the 180 you do not want to be pushed to), and you sit at 91% of it.
  - Constancy: only 37 of 52 weeks reached 80% of your average, so the constancy bonus must **forgive deload and recovery weeks**
    (a week at >= 50% of your chronic load does not break the chain) or it would punish normal training.

### Personal calibration (level speed, injury-aware)
Decided with you: the level is the **middle option** (volume counts, compressed), always rewarding consistency, with a personal
reference so that a professional is rewarded for a huge load but is never pushed to train more than is healthy.

```
baseline  = your average weekly points over the last 52 weeks            (your "normal", e.g. ~100 km)
chronic   = your average of the last 4 weeks                              (what you are doing now, e.g. 140-160 km)
softCap   = max(1.25 x baseline, 1.10 x best 4-week average of the last 12 months)
weekXp    = K x pointsCounted ^ 0.7                                       (volume compressed: double load ~ 1.6x XP)
pointsCounted = points up to softCap, then only 20% of the excess        (never zero, never a reason to chase more)
```
- **Constancy bonus**: up to +25% XP after many consecutive weeks at >= 80% of your baseline. This is the main reward.
- **Progress bonus**: up to +15% when your chronic average is above your 52-week baseline (you are really improving), but the
  bonus does not grow past the soft cap, so there is never an incentive to jump from 150 to 180 km.
- **Deload weeks are safe**: after a hard block, a week at 50-60% of the chronic load keeps the streak and pays a minimum XP
  floor, plus a small "recovery" bonus. An injury or a rest period is handled by rest mode, not by punishment.
- **Why you level faster than a casual runner**: 150 km/week is above any sensible soft cap of a beginner, but for you the cap is
  relative to *your* year, so almost all of your volume counts, and volume (compressed) still pays far more than 20 km/week.
  Next year the baseline rises with you, so the soft cap rises gradually (about 10-25% per year), never suddenly.
- **Race / competition phases** are not read from Garmin's `eventType` (in your account all 99 activities are `uncategorized`).
  They are inferred: a day whose effort is far above your recent typical peak is a "big day", used only for flavor and a mark
  in the hall of fame. No penalty ever.
- The Personal API does not expose Garmin's training status or readiness, so we use what it does give: training load, training
  effect, intensity minutes, heart rate zones, VO2 max, HRV status, Body Battery.

## 5. Evolution tree (procedural, with fixed rules)

Fixed rules (never random): a stat always pushes the same body parts (table above). The seed only decides *how* (shapes,
colors, number of eyes, plan) inside those rules.

- **Stages** (example): baby, child, teen, adult, elite, legend. A stage change happens at fixed levels (like the v1 forms).
- At each stage change `chooseBranch` looks at the stat shares of that period and picks an **archetype**:
  - dominant stat (6), dominant + secondary (15 pairs), balanced, **mutant**, **drowsy**;
  - this gives ~24 archetypes per stage, not hand-drawn: each one is a small table of trait deltas applied to the genome.
- The archetype chosen at each stage is stored, so the final creature carries its whole path (a swimmer who became a
  weightlifter keeps traces of both).
- Beyond the archetypes, the traits are continuous (limb thickness, leg length...), so two people with the same archetype
  still differ.

### Disciplines: the same sport, different evolution
A sport family has variants, and the variants change the creature too. Running is not one thing: `street_running`,
`track_running`, `trail_running`, `treadmill_running`, `indoor_running`, `ultra_run`, `obstacle_run`, `virtual_run`.
- Each `typeKey` has **stat weights** (as before) plus **motifs**: small visual themes.
- The pet keeps a **discipline profile**: its share of effort per `typeKey` over its life. The top disciplines choose motifs,
  decorations and palette accents, so two runners with different habits evolve differently.

| Variant | Example motif (idea) |
|---|---|
| track running | racing stripes, sleek head, long legs |
| trail running | moss tint, ridged back, sturdy feet |
| treadmill / virtual | gear or wheel details, metallic accents |
| ultra running | very slim, long tail, tired but tough eyes |
| lap swimming / open water | pool-blue fins / sea-green tentacles |
| indoor / road / mountain cycling | wheels, mud, speed lines |

This multiplies the combinations: stats choose the body, disciplines choose the details, the seed makes it unique.

### Illness and tiredness (decided with you)
Two different things with two different counters. Neither is one of the 6 stats: they are separate numbers kept in the pet
state. Both are computed inside `advance` (the engine already knows the health phase of every day), so they are deterministic
and work with the incremental checkpoint.

**Mutation: only about the pet, never about you.**
- Every day the pet ends in the *sick* phase (health 34-66) adds 1 to `sickDays`; every day in the *critical* phase (< 34) adds 1
  to `criticalDays`. The counters never go down (they record what the pet survived).
- `mutation = 1 - exp(-(sickDays + 2 x criticalDays) / 25)`, from 0 to 1. Examples: 5 sick days = 0.18, 25 = 0.63, 60 = 0.91.
- Effect: extra eyes, extra limbs, asymmetry, spots, odd colors (the "alien" look). At a stage change, if `mutation >= 0.45`
  the archetype is **mutant** instead of the dominant-stat one.

**Tiredness: your sleep data affects only the pet's tiredness.**
- A pet is **sleepy** only on days when last night has sleep data and **Garmin itself rated it as bad**. We do not invent
  our own threshold: we use Garmin's labels (the sleep score class such as poor, the sleep feedback, and how the night compares
  with your own sleep need, which Garmin personalizes). Fields from probe [8]: `sleepScores.overall.qualifierKey`, `sleepScores.totalDuration.qualifierKey`, `sleepScoreFeedback` (see decision 14).
  If you did not wear the watch there is no data, so nothing happens: no penalty, no bonus, and the counter is untouched.
- It is a **new state, different from worried and sick**: half-closed eyes, a yawn, heavy posture and floating Zzz.
  It never takes health away.
- `tiredDays` counts days flagged sleepy. `weary = 1 - exp(-tiredDays / 20)`. At a stage change, if `weary >= 0.45` (and the pet
  is not mutant) the archetype is **drowsy**: round soft body, short legs, heavy eyelids, eye bags.
- Small gameplay effect: XP gained on a sleepy day is x0.9 (never zero), as you wanted "less level when very tired".
- Other data (good nights, high HRV, Body Battery) could later give a small energy look or bonus; not decided.

**State precedence** when several apply: dead > critical > sick > worried > sleepy > happy. Glory only happens at the ceremony.

## 6. Procedural image generation

Proven by the prototype in `proto/` (run `node proto/proto-sheet.js` and open `proto/proto-sheet.html`, or `node proto/test-proto.js`).

Pipeline:
```
seed -> birth genome (plan, colors, base eyes, ears, tail, wings...)  [never changes]
stats + level + mutation + fatigue -> traits (thickness, lengths, extra eyes/limbs...)
traits -> parts, each on its own layer with a z value
layers -> cleanup -> shading -> per-part outline -> composite back to front
state (happy/worried/sick/critical/sleepy/dead/glory) -> face layer + palette + scenes
```
- **Parts as puzzle pieces with z-order**: tail, wings, back legs, legs, body, ears and horns, head, arms, wheels, face, decoration.
  Each part draws its outline just before it is painted, so a part in front always covers the outline of what is behind it
  and there are no stray lines. Part joints are hidden by overlap.
- **Body plans** (decided by the seed): biped, quad, multi-leg, serpent, floater with tentacles, wheeled, blob. Limbs can be
  legs, tentacles or wheels.
- **No stray pixels**: after drawing, anything not 8-connected to the body is deleted, one-pixel holes are filled, and if a
  long part would touch the border the creature is rebuilt with shorter reach. `test-proto.js` checks this on 1500 random
  creatures (all sports, levels, mutations, states): 0 problems, all distinct, deterministic.
- **Retro arcade**: 32x32 grid, rectangles only, 4 tones per color (light, mid, dark, outline), 1-pixel shading, curated
  palettes. At 4 px per cell it is 128 px, which fits every widget size.
- **Faces** adapt to any eye count and size (1-6 eyes). Each state changes eyes, mouth, palette and scenery:
  - **worried**: a sweat drop painted **last**, always inside the head silhouette near the top, never over the eyes.
  - **sick**: pale green tint, heavy lids, wavy mouth and snot hanging from the nose (in front). Behind the creature, painted
    first: a green slime puddle on the floor (bubbles, wider than the feet) and sweat and snot drops flying around the face.
  - **critical**: grey-blue, closed eyes, gasp, sweat.
  - **sleepy**: half-closed eyes with bags, yawn, head lowered, floating Zzz (only where there is free space).
  - **dead**: grey, X eyes, tongue. **glory**: gold eyes, halo, sparkles.
  - Scenes that go *behind* the creature are painted only on empty cells, which is the same as drawing them first.
- Rendering is cheap: no network, a few hundred rectangles, same primitives already used in the widget.

Known weaknesses of the prototype (to improve before it replaces the Beast):
- Sport differences are subtle except strength; speed, aqua and mind need stronger visual levers.
- Only 7 body plans and a few ear/tail types; more parts (shells, crests, extra heads, fins) will add variety.
- Faces are tiny at widget size; the states are readable mostly through color and scenery.
- Fatigue posture is barely visible (a 1-2 px droop).
- The mutation "alien" look so far is extra eyes, spots and spikes; it needs stranger anatomy.

## 7. Lifecycle: death versus glory

- **Death** (as v1): health reaches 0. Grey creature, dead face. Saved in the hall of fame marked as dead.
- **Glory** (decided): only **level 50**, nothing else is required (nobody is forced to do several sports; the reward is
  training). The day the activity takes the pet to level 50, **that whole day** the widget shows the pet in glory (gold, halo).
  When the **day changes** (local date of the activity), the pet is saved in the hall of fame as a success and the **heir is
  born**. The activity that completed level 50 is recorded: its start timestamp feeds the heir's seed.
- Edge cases (proposal): activities done later that same day still count for the parent's totals (km, activities) but cannot
  give more XP; the heir is born at the day change, not at the moment of the level-up.
- The heir is **different** from its parent because its seed uses the parent's final activity timestamp and stats digest.
- **Inheritance rule (decided)**: the heir receives **25%** of the parent's stats after glory and **10%** after death, which
  bends its early evolution. This is a fixed rule, not random.

## 8. Hall of fame (Scriptable script, not a widget)

A second script (for example `runpet-hall.js`) run from the Scriptable app. A widget cannot scroll, so a list uses `UITable`:
one row per creature with a small picture and a line of numbers, and tapping a row opens a detail page.

- **Row**: picture, generation number, status (glory or dead), level, km, dates.
- **Detail**: bigger picture, level, total km, number of activities per sport, the six stats as bars, archetype path,
  days lived, sick and tired days, cause of the end.
- The list is paged or lazy (only the visible rows are drawn), so many generations never overflow the screen.
- Data comes from the checkpoint (`graveyard` records with seed and stat snapshot), so no extra downloads.
- **Share card** (idea): a short pet code (`seed + stats digest`) plus an image, so friends can compare level and creature
  without exposing any Garmin data.

## 9. Widget

- Add **total creatures generated** (current + hall of fame count). Placement by size: small = a tiny line under the streak
  ("GEN 4"), medium A = next to LV, medium B = under the creature, large = in the header.
- Same layouts as today; the creature drawing is replaced by the generator.

## 10. Technical impact

- `advance` receives richer activities: `{date, start, typeKey, parentTypeId, minutes, km, avgHr, trainingEffect...}` instead of `run|gym`.
- The state gets `stats`, `stage path`, `sickDays`, `criticalDays`, `tiredDays`, `generation`, `seed`, `userKey`, `graveyard`
  with snapshots. `SCHEMA` and the `CFG` signature change, so the checkpoint rebuilds automatically.
- History loading needs one more request kind (sleep: 31 days max per call) and a cheap daily sleep flag in the state.
- The prototype becomes a module of `runpet.js` (the build script already supports more modules).
- Tests: extend the existing ones (incremental equals full, no stray pixels, determinism) and add: same user + same history =
  same pets; different users = different pets.

## 11. Proposed order

| Phase | What | Needs from you |
|---|---|---|
| 0 | Run `node tools/garmin-probe.js` (done once; run again to confirm the id checks in section [7]) | your key, 2 minutes |
| 1 | Generalize activities and points; stats and sport table; `sickDays`/`tiredDays` counters; tests | decisions in section 12 |
| 2 | Renderer v2 inside `runpet.js` (replaces Beast), stages and archetypes | opinion on the sheet |
| 3 | Glory, heir, generations, seed from `userKey` | confirm the id |
| 4 | Hall of fame script and the widget counter | |
| 5 | Sleep data: sleepy state and XP x0.9 | |
| 6 | More parts, palettes, stronger sport differences, tuning with real data | |

## 12. Decisions

Decided:
1. The **6 stats** are right (strength, speed, endurance, agility, aqua, mind). Illness and tiredness are counted separately (section 5).
2. Mutation is only about the **pet**. Your data only affects tiredness, through the new **sleepy** state.
3. The heir inherits **25%** of the stats after glory and **10%** after death (fixed rule).
4. `userKey = ownerId`, verified (section 2).
5. **Sleepy** uses what **Garmin itself** rates as bad sleep, not our own threshold (fields to be mapped after probe [8]). XP x0.9 on a sleepy day.
6. **Glory** = level 50 only. The day it is reached is shown as glory; at the day change it goes to the hall of fame and the heir is
   born. Activities later that day still count for the parent, not for the heir.
7. Non-sports never count; low-effort sports count little (section 4).
8. **Active day** = a threshold on the effort of the whole day, personal, with an exception for short real peaks; every
   activity gives points in proportion to its effort (section 4). Numbers to calibrate.
9. The weekly cap is **personal** (relative to your recent weeks), not a fixed number of km.
10. **Sport variants** (street, track, trail, treadmill...) shape the evolution too (section 5). The more combinations, the better.
11. "Beast" is no longer a fixed species. Its look survives as one of the body plans.

Still open:
12. **Level speed** (decided): the middle option with a personal soft cap, a constancy bonus and a progress bonus (section 4).
    Numbers (0.7 exponent, 1.25 / 1.10 cap, +25% / +15% bonuses) are a first proposal, to calibrate with your real history.
13. The numbers of the active-day rule (effort floor, peak threshold): to calibrate with your history (see section 4).
14. **Sleepy rule** (decided): only nights that Garmin rates as bad: `sleepScores.overall.qualifierKey == 'POOR'`. Nothing else
    counts (in the last 28 days of the probe account that was 1 night). No data, no effect.
15. **Language** (decided): the data layer only uses Garmin's English **keys** (`typeKey`, `qualifierKey`, feedback labels such as
    `NEGATIVE_*`), never display text. Free-text fields (`activityName`, `locationName`, `displayName`) are never read for logic.
    All text the user sees comes from our own es/en string table chosen with `Device.language()`.
