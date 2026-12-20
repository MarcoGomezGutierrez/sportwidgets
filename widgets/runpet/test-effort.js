// Tests for runpet-effort.js with made-up data: beginner, bread trip, 100 m sprint, gym, pro weeks, deload, unknown sport.
const E = require('./runpet-effort.js');
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };
const prof = { restHr: 50, maxHr: 190 };
const A = o => Object.assign({ date: '2026-12-01', typeKey: 'running', minutes: 0, load: null, avgHR: null, maxHR: null, anaerobic: null }, o);

// --- active day ---
ok('beginner: 10 min jog without watch heart rate is active', E.dayInfo([A({ minutes: 10 })], prof).active);
ok('beginner: 10 min run+walk at low heart rate is active', E.dayInfo([A({ minutes: 10, avgHR: 125 })], prof).active);
ok('bread trip: 15 min casual_walking never counts', !E.dayInfo([A({ typeKey: 'casual_walking', minutes: 15, avgHR: 110 })], prof).active);
ok('bread trip: 5 min of walking is not active', !E.dayInfo([A({ typeKey: 'walking', minutes: 5, avgHR: 100 })], prof).active);
ok('watch on, nothing done (fall_detected, steps) is not active', !E.dayInfo([A({ typeKey: 'fall_detected', minutes: 60 }), A({ typeKey: 'steps', minutes: 600 })], prof).active);
ok('100 m sprint of 11 s counts through the peak', E.dayInfo([A({ minutes: 0.2, avgHR: 150, maxHR: 188, anaerobic: 1.4 })], prof).active);
ok('11 s of casual walking with a high max HR still does not count', !E.dayInfo([A({ typeKey: 'casual_walking', minutes: 0.2, maxHR: 188 })], prof).active);
const gym = A({ typeKey: 'strength_training', minutes: 22, load: 3.5, avgHR: 125 });
ok('gym 22 min (Garmin load only 3.5) is active', E.dayInfo([gym], prof).active, 'effort ' + E.effort(gym, prof).toFixed(0));
ok('gym 8 min is not active', !E.dayInfo([A({ typeKey: 'strength_training', minutes: 8, load: 1, avgHR: 120 })], prof).active);
const warm = A({ minutes: 1.2, avgHR: 120 });
ok('1 km warm-up alone is not active, but adds up with gym', !E.dayInfo([warm], prof).active && E.dayInfo([warm, gym], prof).effort > E.dayInfo([gym], prof).effort);
ok('low-effort sport (golf 2 h) counts little', E.effort(A({ typeKey: 'golf', minutes: 120, avgHR: 95 }), prof) < E.effort(A({ minutes: 120, avgHR: 150 }), prof) / 4);
['sky_diving','motorcycling_v2','snowmobiling_ws','wingsuit_flying'].forEach(k => ok(k + ' counts as low-effort', E.family(k).name === 'low-effort'));
ok('multi_sport and indoor_rowing resolve to a family', E.family('multi_sport') && E.family('indoor_rowing').name === 'water');
ok('unknown sport falls back and still works', E.effort(A({ typeKey: 'some_new_sport_2027', minutes: 30, avgHR: 130 }), prof) > 0);
ok('Garmin load wins when higher (hard run)', E.effort(A({ minutes: 60, load: 300, avgHR: 160 }), prof) === 300);
ok('swimming goes to aqua', E.statPoints(A({ typeKey: 'lap_swimming', minutes: 40, avgHR: 140 }), prof).aqua > 0);
const sp = E.statPoints(A({ minutes: 30, avgHR: 150 }), prof);
ok('stat points add up to the effort', Math.abs(Object.values(sp).reduce((x, y) => x + y, 0) - E.effort(A({ minutes: 30, avgHR: 150 }), prof)) < 1e-6);
const frozen = JSON.stringify(gym); E.dayInfo([gym], prof); ok('input is not mutated', JSON.stringify(gym) === frozen);

// --- heart rate depends on the sport ---
const ride = A({ typeKey: 'road_biking', minutes: 150, avgHR: 128 });
const runnerOnly = { restHr: 48, maxHr: 205 };
const both = { restHr: 48, maxHr: 205, bySport: { running: { restHr: 48, maxHr: 205 }, cycling: { restHr: 48, maxHr: 182 } } };
ok('long ride: cycling zones give more effort than running-only zones for the same heart rate', E.effort(ride, both) > E.effort(ride, { restHr: 48, maxHr: 205, bySport: {} }) * 0.99);
ok('long ride (2.5 h, low HR) is a big day, above a median run', E.effort(ride, both) > 86 * 1.5, 'effort ' + E.effort(ride, both).toFixed(0));
ok('without cycling zones the max HR is scaled down for the bike', E.profileFor(runnerOnly, 'cycling').maxHr < 205);
const z = E.profileFromZones([{ sport: 'DEFAULT', restingHeartRateUsed: 48, maxHeartRateUsed: 205 }, { sport: 'RUNNING', restingHeartRateUsed: 48, maxHeartRateUsed: 207 }, { sport: 'CYCLING', restingHeartRateUsed: 48, maxHeartRateUsed: 185 }]);
ok('profile is read from the zones endpoint', z.maxHr === 205 && z.bySport.running.maxHr === 207 && z.bySport.cycling.maxHr === 185);
ok('empty or odd zones do not crash', E.profileFromZones(null).maxHr === null && E.profileFromZones([{ sport: 'X' }]).maxHr === null);
const apnea = A({ typeKey: 'apnea_diving', minutes: 60, avgHR: 62 });
ok('apnea: a very low heart rate does not reduce the effort', E.effort(apnea, z) === 60 * 1.2);
ok('apnea scores mind and aqua, not running stats', E.statPoints(apnea, z).mind > E.statPoints(apnea, z).endurance && E.statPoints(apnea, z).aqua > 0);
ok('scuba diving is also breath family', E.family('multi_gas_diving').name === 'breath' && E.family('open_water_swimming').name === 'water');
ok('a 1 h apnea session is an active day even with a resting heart rate', E.dayInfo([apnea], z).active);

// --- zones exactly as Garmin returned them for one real account (sport labels DEFAULT, RUNNING, CYCLING) ---
const realZones = E.profileFromZones([{ sport: 'DEFAULT', restingHeartRateUsed: 50, maxHeartRateUsed: 204, lactateThresholdHeartRateUsed: 175 }, { sport: 'RUNNING', restingHeartRateUsed: 50, maxHeartRateUsed: 204, lactateThresholdHeartRateUsed: 188 }, { sport: 'CYCLING', restingHeartRateUsed: 50, maxHeartRateUsed: 195, lactateThresholdHeartRateUsed: null }]);
ok('real zones: running 204, cycling 195', realZones.bySport.running.maxHr === 204 && realZones.bySport.cycling.maxHr === 195 && realZones.maxHr === 204);
ok('real zones: the same 140 bpm is harder on the bike than the run', E.hrFactor(A({ typeKey: 'road_biking', avgHR: 140 }), realZones) > E.hrFactor(A({ typeKey: 'running', avgHR: 140 }), realZones));
ok('fallback ratio matches the real one (195/204)', Math.abs(E.CFG.cyclingMaxScale - 195 / 204) < 0.01);

// --- regression with real aggregated numbers (52 weeks of one account) ---
const real = { restHr: 48, maxHr: 205 };
const gymReal = A({ typeKey: 'strength_training', minutes: 22.7, load: 3.5, avgHR: 91 });
ok('real gym (22.7 min, average HR 91) is active', E.dayInfo([gymReal], real).active, 'effort ' + E.effort(gymReal, real).toFixed(0));
ok('real shortest gym (18.5 min, HR 82) is active', E.dayInfo([A({ typeKey: 'strength_training', minutes: 18.5, load: 1.6, avgHR: 82 })], real).active);
const rideNoHr = A({ typeKey: 'road_biking', minutes: 124, load: 1.4 });
ok('real ride without heart rate (load 1.4) still counts as a big effort', E.effort(rideNoHr, real) > 150, 'effort ' + E.effort(rideNoHr, real).toFixed(0));
const trail = A({ typeKey: 'trail_running', minutes: 404, load: 208.4, avgHR: 132 });
ok('6.7 h trail run uses Garmin load, not the minutes floor', E.effort(trail, real) === 208.4);
const row = A({ typeKey: 'rowing_v2', minutes: 270, load: 82.8, avgHR: 115 });
ok('4.5 h rowing is a big day but not more than 1.6x the trail run', E.effort(row, real) > 150 && E.effort(row, real) < 208.4 * 1.6, 'effort ' + E.effort(row, real).toFixed(0));
ok('2 h surf at average HR 86 is a solid session', E.effort(A({ typeKey: 'surfing_v2', minutes: 126, load: 3.7, avgHR: 86 }), real) > 60);
ok('median real run keeps its Garmin load', E.effort(A({ minutes: 35, load: 86.3, avgHR: 146 }), real) === 86.3);

// --- weekly XP ---
const year = n => Array.from({ length: 52 }, () => n);
const base = 1800;                                   // about your 123 km week in effort points (made up)
const h = year(base);
const w = p => E.weekXp(p, h);
ok('more points always give at least as much XP', [0.5, 0.8, 1, 1.2, 1.5, 2].every((m, i, a) => i === 0 || w(base * m).xp >= w(base * a[i - 1]).xp));
const step = (a, b) => w(base * b).xp - w(base * a).xp;
ok('soft cap: pushing from 1.5x to 1.9x baseline pays much less than 1.1x to 1.5x', step(1.5, 1.9) < step(1.1, 1.5) / 2, step(1.5, 1.9).toFixed(1) + ' vs ' + step(1.1, 1.5).toFixed(1));
ok('never zero above the cap', w(base * 2.5).xp > w(base * 1.9).xp);
ok('pro does more XP than a beginner week', w(base * 1.2).xp > E.weekXp(600, year(600)).xp);
const beginner = E.weekXp(400, []);
ok('beginner with empty history gets XP and room (cap >= minCap)', beginner.xp > 0 && beginner.cap >= E.CFG.minCap);
ok('constancy bonus grows with consecutive weeks', E.weekXp(base, year(base)).constancyBonus > E.weekXp(base, [base, base, base]).constancyBonus);
const withDeload = year(base).slice(0, 48).concat([base, base, base * 0.55, base]);
ok('one deload week does not break the chain', E.constancy(withDeload, base).chain >= 50);
const twoDeloads = year(base).slice(0, 48).concat([base, base * 0.55, base * 0.55, base]);
ok('two deload weeks in a row break the chain', E.constancy(twoDeloads, base).chain < 3);
ok('deload week is flagged and gets the recovery bonus', E.weekXp(base * 0.6, year(base)).deload);
const rise = year(base).slice(0, 40).concat(Array(12).fill(base * 1.3));
ok('progress bonus appears when the recent 4 weeks beat the year', E.weekXp(base * 1.3, rise).progressBonus > 0);
const wk = E.weeklyTotals([A({ date: '2026-12-07', minutes: 10 }), A({ date: '2026-12-13', minutes: 10 }), A({ date: '2026-12-14', minutes: 10 })], prof);
ok('weeks start on Monday', Object.keys(wk).length === 2 && wk['2026-12-07'] > 0 && wk['2026-12-14'] > 0);
console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
