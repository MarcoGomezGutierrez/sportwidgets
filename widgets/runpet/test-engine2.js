// Tests for runpet-engine2.js with made-up data. Run: node test-engine2.js
const assert = require('assert');
const E = require('./runpet-engine2.js');
const F = require('./runpet-effort.js');
const { addDays } = require('./runpet-engine.js');
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };
const prof = { restHr: 50, maxHr: 204 };
const run = (date, km, extra) => Object.assign({ date, typeKey: 'running', minutes: km * 6, km, load: km * 11.6, avgHR: 146, maxHR: 170 }, extra || {});
const gym = date => ({ date, typeKey: 'strength_training', minutes: 22, km: 0, load: 3.5, avgHR: 91, maxHR: 124 });

// ---- scenario: a pro trains, then a long break, then trains again (death and rebirth), with gym and bad sleep nights ----
const START = '2025-01-06', DAYS = 1100;
let seed = 777; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const acts = [], sleepPoor = [];
for (let i = 0; i < DAYS; i++) {
  const d = addDays(START, i), phase = i < 560 ? 0 : i < 700 ? 1 : 2;
  if (rnd() < 0.04) sleepPoor.push(d);
  if (phase === 1) continue;
  if (rnd() < 0.85) acts.push(run(d, 8 + Math.floor(rnd() * 14), { start: d + 'T07:00:00' }));
  if (rnd() < 0.3) acts.push(gym(d));
}
const today = addDays(START, DAYS - 1);
const opts = { profile: prof, sleepPoor };
const full = E.simulate(acts, Object.assign({ birth: START, today }, opts));
console.log('Full simulation:', { level: full.level, gen: full.generation, creatures: full.creatures, deaths: full.graveyard.filter(g => g.kind === 'death').length, glories: full.graveyard.filter(g => g.kind === 'glory').length, mood: full.mood });
ok('scenario has a death and a rebirth', full.graveyard.some(g => g.kind === 'death'));
ok('scenario has a glory and an heir', full.graveyard.some(g => g.kind === 'glory'));

for (const chunk of [1, 3, 7, 14, 60, 365]) {
  let st = E.initState(START);
  for (let from = START; from <= today; from = addDays(from, chunk)) {
    const to = addDays(from, chunk - 1) > today ? today : addDays(from, chunk - 1);
    st = JSON.parse(JSON.stringify(E.advance(st, acts, to, opts)));
  }
  let same = true; try { assert.deepStrictEqual(E.summarize(st), full) } catch (e) { same = false }
  ok('chunk ' + chunk + ' equals the full simulation', same);
}
const cp = E.advance(E.initState(START), acts, addDays(START, 100), opts), snap = JSON.stringify(cp);
E.advance(cp, acts, addDays(START, 300), opts);
ok('advance does not modify its input', JSON.stringify(cp) === snap);

// ---- glory: shown that day, ceremony at the day change, heir with 25% of the stats ----
{
  const g = full.graveyard.find(x => x.kind === 'glory');
  let st = E.initState(START), gloryDay = null;
  for (let i = 0; i < DAYS && !gloryDay; i++) { st = E.advance(st, acts, addDays(START, i), opts); if (E.summarize(st).glory) gloryDay = addDays(START, i) }
  ok('the glory day is reported as mood glory', !!gloryDay);
  ok('the hall entry carries level 50 and the glory day', g.level === 50 && g.ended === gloryDay && g.gloryStart);
  const parentBefore = E.summarize(st);
  const next = E.summarize(E.advance(st, acts, addDays(gloryDay, 1), opts));
  ok('next day: a new creature is born (generation +1, level 1-ish)', next.generation === parentBefore.generation + 1 && next.level <= 3, 'level ' + next.level);
  const ratio = next.stats.endurance / g.stats.endurance;
  ok('heir keeps about 25% of the parent stats (plus its first day)', ratio > 0.2 && ratio < 0.4, 'ratio ' + ratio.toFixed(2));
  ok('creature counter counts the hall plus the living one', next.creatures === 2);
}

// ---- rules ----
const sim = (a, o) => E.simulate(a, Object.assign({ birth: START, today: addDays(START, 60), profile: prof }, o));
const trainer = []; for (let i = 0; i <= 60; i++) trainer.push(run(addDays(START, i), 8));
const t = sim(trainer);
ok('an active trainer has no sick, critical or tired days and mutation 0', t.sickDays === 0 && t.criticalDays === 0 && t.tiredDays === 0 && t.mutation === 0);
ok('streak and activeDays follow the active days', t.streak === 61 && t.activeDays === 61);
ok('running feeds endurance and speed, not aqua', t.stats.endurance > t.stats.speed && t.stats.aqua === 0);

const idle = sim([run(START, 8)], { today: addDays(START, 12) });
ok('idle days make the pet sick or critical and count the days', idle.sickDays + idle.criticalDays > 0 && idle.mutation > 0 && idle.health < 67, 'sick ' + idle.sickDays + ' critical ' + idle.criticalDays + ' mutation ' + idle.mutation);

const sleepDays = [addDays(START, 10), addDays(START, 11), addDays(START, 20)];
const withSleep = sim(trainer, { sleepPoor: sleepDays });
ok('POOR nights count tiredDays and lower XP a little, never to zero', withSleep.tiredDays === 3 && withSleep.xp < t.xp && withSleep.xp > t.xp * 0.95, withSleep.xp + ' vs ' + t.xp);
ok('a sleepy last day shows the sleepy mood', sim(trainer, { sleepPoor: [addDays(START, 60)] }).mood === 'sleepy');
ok('no sleep data means no effect at all', sim(trainer, { sleepPoor: [] }).xp === t.xp);

const gymOnly = []; for (let i = 0; i <= 30; i += 2) gymOnly.push(gym(addDays(START, i)));
const g2 = sim(gymOnly, { today: addDays(START, 30) });
ok('gym every other day keeps the pet healthy (strength stat grows, aqua stays 0)', g2.health >= 67 && g2.stats.strength > 0 && g2.stats.aqua === 0, 'health ' + g2.health);

const bread = []; for (let i = 0; i <= 14; i++) bread.push({ date: addDays(START, i), typeKey: 'casual_walking', minutes: 15, km: 1, avgHR: 100 });
const b = sim(bread, { today: addDays(START, 14) });
ok('only buying bread with the watch does not keep the pet alive (it dies in about a week)', b.activeDays === 0 && b.graveyard.some(g => g.kind === 'death'), 'deaths ' + b.graveyard.length);

// a long break: ONE death, the pet stays dead through the break and the heir is born on the first active day
{
  const B = []; for (let i = 0; i <= 20; i++) B.push(run(addDays(START, i), 8));
  const back = addDays(START, 120); for (let i = 0; i < 10; i++) B.push(run(addDays(back, i), 8));
  const during = sim(B, { today: addDays(START, 100) }), after = sim(B, { today: addDays(back, 2) }), one = sim(B, { today: back }), two = sim(B, { today: addDays(back, 1) });
  ok('one or two active days after a death are not enough to be reborn (progress is shown)', one.dead && two.dead && two.reviveCount === 2 && one.reviveCount === 1 && two.reviveNeeded === 3);
  ok('during a 100-day break there is exactly one death and the pet stays dead', during.graveyard.length === 1 && during.mood === 'dead' && during.dead, 'deaths ' + during.graveyard.length);
  ok('the heir is born on the 3rd active day within a week', !after.dead && after.generation === 2 && after.born === addDays(back, 2), 'born ' + after.born);
  // scattered activity (3 days spread over more than a week) does not revive
  const S2 = B.filter(a => a.date <= addDays(START, 20)); [0, 8, 16].forEach(i => S2.push(run(addDays(back, i), 8)));
  ok('three active days spread over 16 days do not revive the pet', sim(S2, { today: addDays(back, 16) }).dead);
}

// ---- health: how long a pet lasts ----
{
  const dies = acts => { const r = sim(acts, { today: addDays(START, 200) }); return r.graveyard.length ? r.graveyard[0].days : null };
  const one = [run(START, 8)];
  const days = dies(one);
  ok('with no activity after a run, a level 1 pet dies after about 10 days', days >= 10 && days <= 12, days + ' days');
  // one decent session a week: survives for months. One short walk a week: slowly loses health but lasts at least 4 weeks.
  const weekly = (mk, n) => { const A = []; for (let w = 0; w < n; w++) A.push(mk(addDays(START, w * 7))); return A };
  const decent = sim(weekly(d => run(d, 8), 20), { today: addDays(START, 20 * 7 - 1) });
  ok('one 8 km run a week keeps the pet alive for 20 weeks', decent.graveyard.length === 0 && !decent.dead, 'health ' + decent.health + ' deaths ' + decent.graveyard.length);
  const walks = sim(weekly(d => ({ date: d, typeKey: 'walking', minutes: 45, km: 4, avgHR: 110 }), 12), { today: addDays(START, 12 * 7 - 1) });
  const firstDeath = walks.graveyard.length ? walks.graveyard[0].days : 999;
  ok('one walk a week: slow decline but it lasts at least 4 weeks', firstDeath >= 28, 'first death after ' + firstDeath + ' days');
  ok('health gain grows with the effort of the day (walk < long run), within 40..60', E.healthGainOf(20, E.CFG) === 40 && E.healthGainOf(200, E.CFG) === 60 && E.healthGainOf(50, E.CFG) > 40 && E.healthGainOf(50, E.CFG) < 60);
  ok('higher level lasts longer without activity (10 days at level 1, 14 at level 50)', E.deathDays(1) === 10 && E.deathDays(50) === 14);
}

const dive = sim([{ date: START, typeKey: 'apnea_diving', minutes: 50, avgHR: 62 }], { today: START });
ok('apnea feeds mind and aqua', dive.stats.mind > 0 && dive.stats.aqua > 0 && dive.activeDays === 1);

const mixed = sim([run(START, 6), gym(START), { date: START, typeKey: 'lap_swimming', minutes: 30, avgHR: 135 }], { today: START });
ok('three sports in one day all add points', mixed.stats.aqua > 0 && mixed.stats.strength > 0 && mixed.stats.endurance > 0);

// a pro whose weeks before birth are known gets the full XP from week one
const proWeek = []; for (let i = 0; i < 7; i++) proWeek.push(run(addDays(START, i), 24));
const noPrior = sim(proWeek, { today: addDays(START, 6) }), prior = sim(proWeek, { today: addDays(START, 6), prior: Array(52).fill(1700) });
ok('known previous weeks (prior) avoid throttling a pro in the first week', prior.xp > noPrior.xp, prior.xp + ' vs ' + noPrior.xp);

// XP per day is smooth inside a week: Monday does not pay much more than Saturday
{
  const MON = '2026-02-02', wk = []; for (let i = 0; i < 6; i++) wk.push(run(addDays(MON, i), 10));
  const hist = Array(26).fill(1100), prior = hist;
  const xpAt = day => E.simulate(wk, { birth: MON, today: addDays(MON, day), prior, profile: prof }).xp;
  const mon = xpAt(0), sat = xpAt(5) - xpAt(4);
  ok('first and last run of the week pay about the same XP (within 30%)', Math.abs(mon - sat) / mon < 0.3, 'Monday ' + mon.toFixed(1) + ' vs Saturday ' + sat.toFixed(1));
}

// ---- calibration table: months to level 50 with a constant weekly volume (v1: 30 km 36, 50 km 21, 70 km 18, 100 km 14, 160 km 12) ----
console.log('\nMonths to level 50 (6 runs a week):');
const months = {};
[30, 50, 70, 100, 160].forEach(K => {
  const A = []; for (let i = 0; i < 365 * 5; i++) if (i % 7 !== 6) A.push(run(addDays(START, i), K / 6));
  let st = E.initState(START), m = null;
  for (let i = 0; i < 365 * 5 && m === null; i += 7) { st = E.advance(st, A, addDays(START, i + 6), { profile: prof }); if (E.summarize(st).glory || st.graveyard.length) m = (i + 7) / 30.4 }
  months[K] = m; console.log('  ' + String(K).padStart(3) + ' km/week: ' + (m ? m.toFixed(0) : '>60') + ' months');
});
ok('more volume reaches level 50 sooner, but with diminishing returns', months[30] > months[50] && months[50] > months[100] && months[100] > months[160] && (months[100] - months[160]) < (months[30] - months[50]));
ok('50 km/week is within 30% of the v1 target (21 months)', months[50] > 21 * 0.7 && months[50] < 21 * 1.3);

console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
