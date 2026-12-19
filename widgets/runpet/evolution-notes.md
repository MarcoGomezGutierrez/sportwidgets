# "Beast" pet: design and evolution rules (draft for the README)

## Forms and levels
10 forms. They begin at levels 1, 4, 8, 13, 19, 26, 33, 40, 46 and 50.
Km-equivalents needed to reach level L: `6 x L^1.8` (`CFG.levelCoef`).
Time to level 50: 30 km/week ~36 months, 50 ~21, 70 ~18, 100 ~14, 160 ~12.
XP grows with km, a pace bonus (against YOUR usual pace), a streak bonus and fixed XP per gym session.

## Branches (combinable, tiers 0 to 3, earned and never lost)
- Speed: muscular and powerful (sprinter), sharp face with tall ears, turquoise bands on arms and legs.
- Endurance: the more km, the thinner; narrow torso, long legs, wolf face, purple shirt.
- Strength: arms that keep growing, wide head with round ears, brow and tusks, red shirt.
- Mixes: the build blends (speed + endurance = slim but strong, like a 400 m runner). Striped shirt with the dominant colors.
- The face diverges from form 4 and becomes more obvious as the pet evolves.

## Aura (by level 1-50)
No aura until level 10. Then faint dots, a bright ring (25-35) and a glow with flames and a light core (42-50).
Color follows the dominant branch (turquoise, purple, red); gold if mixed.

## Mane
Solid hair attached to the head, with spikes that grow with the form (from form 4).

## Health
`D(L) = 7 + round(3*(L-1)/49)` days to death (level 1: 7, level 50: 10).
From the 2nd idle day, health drops `100/(D-1)` per day.
Phases: 67+ worried, 34-66 sick, 33 or less critical, 0 dead.
Each active day adds health (+50).
XP is lost only while sick or critical, floored at the last reached form.

## Pending
Visual states (worried, sick, critical, dead), forms 1-3, tail, evolution effect, other species.
