// Tests for runpet-sync2.js with a fake Garmin API (no network). Run: node test-sync2.js
const assert = require('assert');
const S = require('./runpet-sync2.js');
const E2 = require('./runpet-engine2.js');
const F = require('./runpet-effort.js');
const { addDays } = require('./runpet-engine.js');
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };

const OWNER = 424242;
const raw = (date, key, km, min, extra) => Object.assign({ activityId: Math.floor(Math.random() * 1e9), activityName: 'Secret name', locationName: 'Secret place', ownerId: OWNER,
  startTimeLocal: date + ' 07:00:00', activityType: { typeKey: key, typeId: 1, parentTypeId: 17 }, distance: km * 1000, duration: min * 60,
  activityTrainingLoad: key === 'running' ? km * 11.6 : 3, averageHR: 146, maxHR: 170 }, extra || {});
const ZONES = [{ sport: 'DEFAULT', restingHeartRateUsed: 50, maxHeartRateUsed: 204 }, { sport: 'RUNNING', restingHeartRateUsed: 50, maxHeartRateUsed: 204 }, { sport: 'CYCLING', restingHeartRateUsed: 50, maxHeartRateUsed: 195 }];

// The whole made-up history, from 2025-06-02 on: runs most days, gym now and then, a ride, bad nights
const HIST = [], POOR = [];
for (let i = 0; i < 500; i++) {
  const d = addDays('2025-06-02', i);
  if (i % 7 !== 6) HIST.push(raw(d, 'running', 8 + (i % 5), (8 + (i % 5)) * 6));
  if (i % 9 === 0) HIST.push(raw(d, 'strength_training', 0, 22, { averageHR: 91, maxHR: 124 }));
  if (i % 20 === 0) HIST.push(raw(d, 'road_biking', 60, 150, { averageHR: null, activityTrainingLoad: 1.4 }));
  if (i % 17 === 3) POOR.push(d);
}
function api(over) {
  const calls = { range: [], sleep: 0, zones: 0 };
  const a = Object.assign({
    calls,
    fetchRange: async (from, to) => { calls.range.push([from, to]); return HIST.filter(x => x.startTimeLocal.slice(0, 10) >= from && x.startTimeLocal.slice(0, 10) <= to).slice(0, 99) },
    fetchSleep: async (from, to) => { calls.sleep++; const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push({ calendarDate: d, sleepScores: { overall: { qualifierKey: POOR.includes(d) ? 'POOR' : 'GOOD', value: 80 } } }); return days },
    fetchZones: async () => { calls.zones++; return ZONES },
  }, over || {});
  return a;
}
const memStore = () => { let v = null; return { load: () => v ? JSON.parse(v) : null, save: x => { v = JSON.stringify(x) }, raw: () => v } };
const TODAY = '2026-06-01';

(async () => {
  // ---- what the widget adapter needs from this module ----
  ok('exports what the Scriptable adapter calls (sync, isValidDate)', typeof S.sync === 'function' && S.isValidDate('2026-01-31') && !S.isValidDate('2026-02-31'));

  // ---- mapping ----
  const mapped = S.mapGarmin([raw('2026-01-05', 'running', 10, 60), { startTimeLocal: 'bad' }, raw('2027-01-01', 'running', 5, 30)], '2026-01-01', '2026-01-31');
  ok('mapGarmin keeps valid dates in range and reads only numbers and keys', mapped.length === 1 && mapped[0].typeKey === 'running' && mapped[0].km === 10 && mapped[0].minutes === 60 && !JSON.stringify(mapped).includes('Secret'));
  ok('mapSleep flags only POOR nights inside the range', S.mapSleep([{ calendarDate: '2026-01-02', sleepScores: { overall: { qualifierKey: 'POOR' } } }, { calendarDate: '2026-01-03', sleepScores: { overall: { qualifierKey: 'FAIR' } } }, { calendarDate: '2026-02-03', sleepScores: { overall: { qualifierKey: 'POOR' } } }, {}], '2026-01-01', '2026-01-31').join() === '2026-01-02');
  ok('mapSleep survives odd answers', S.mapSleep(null, 'a', 'b').length === 0 && S.mapSleep({}, '2026-01-01', '2026-01-31').length === 0);
  ok('pickUserKey reads ownerId', S.pickUserKey([{}, { ownerId: 7 }]) === '7' && S.pickUserKey([]) === null);

  // ---- API limit: a range cut at 99 is split ----
  const big = []; for (let i = 0; i < 150; i++) big.push(raw(addDays('2026-03-01', i % 10), 'running', 5, 30));
  const calls2 = []; const got = await S.fetchAll(async (a, b) => { calls2.push([a, b]); return big.filter(x => x.startTimeLocal.slice(0, 10) >= a && x.startTimeLocal.slice(0, 10) <= b).slice(0, 99) }, '2026-03-01', '2026-03-10');
  ok('a range cut at 99 activities is split until all 150 arrive', got.length === 150 && calls2.length > 1, calls2.length + ' calls');

  // ---- default: born today, with the weeks before birth read for the baseline ----
  {
    const st = memStore(), A = api();
    const r = await S.sync({ today: TODAY, fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity });
    ok("born today by default: generation 1, level 1-2, not pending", r.birth === TODAY && r.pet.generation === 1 && r.pet.level <= 2 && !r.pending, JSON.stringify({ b: r.birth, g: r.pet.generation, l: r.pet.level, p: r.pending }));
    const cp = JSON.parse(st.raw());
    ok('checkpoint keeps the profile, the user key and a state that starts today', cp.profile.bySport.cycling.maxHr === 195 && cp.userKey === String(OWNER) && cp.state.next === TODAY);
    const weeks = cp.state.weeks.map(w => w.pts);
    ok('26 weeks before birth were read into the baseline', weeks.length >= 26 && weeks.slice(0, 26).filter(p => p > 0).length >= 25, weeks.length + ' weeks');
    ok('the pet ignores those older activities (stats start at zero)', r.pet.km < 200);
    ok('the checkpoint holds no names, places or key', !st.raw().includes('Secret') && !st.raw().includes('ApiKey') && !st.raw().includes('Bearer'));
    ok('the week bars list 7 days with effort and active flags', r.week.length === 7 && r.week.every(d => 'effort' in d && 'active' in d));
  }

  // ---- explicit birth: loads the history, equals one direct simulation ----
  {
    const BIRTH = '2025-12-01', st = memStore(), A = api();
    const r = await S.sync({ today: TODAY, birth: BIRTH, fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity });
    const all = S.mapGarmin(HIST, '2020-01-01', TODAY);
    const priorFrom = addDays(require('./runpet-sync.js').mondayOf(BIRTH), -7 * 26), priorEnd = require('./runpet-sync.js').mondayOf(BIRTH);
    const tot = F.weeklyTotals(all.filter(a => a.date >= priorFrom && a.date < priorEnd), F.profileFromZones(ZONES));
    const prior = []; for (let w = priorFrom; w < priorEnd; w = addDays(w, 7)) prior.push(Math.round((tot[w] || 0) * 10) / 10);
    const direct = E2.simulate(all.filter(a => a.date >= BIRTH), { birth: BIRTH, today: TODAY, prior, profile: F.profileFromZones(ZONES), sleepPoor: POOR.filter(d => d >= BIRTH && d <= TODAY) });
    let same = true; try { assert.deepStrictEqual(r.pet, direct) } catch (e) { same = false; console.log(JSON.stringify(r.pet).slice(0, 300), '\n', JSON.stringify(direct).slice(0, 300)) }
    ok('sync result equals one direct simulation (chunks, sleep, prior and replay window)', same);
    ok('bad nights reached the pet', r.pet.tiredDays > 0, r.pet.tiredDays + ' tired days');
    // second run later: only new days are requested
    const A2 = api(); const callsBefore = A2.calls.range.length;
    await S.sync({ today: TODAY, birth: BIRTH, fetchRange: A2.fetchRange, fetchSleep: A2.fetchSleep, fetchZones: A2.fetchZones, store: st, budget: Infinity });
    ok('next run asks for about one week of activities, not the whole history', A2.calls.range.length - callsBefore <= 2 && A2.calls.zones === 0, A2.calls.range.length + ' range calls, ' + A2.calls.zones + ' zones calls');
  }

  // ---- budget: old history loads over several runs ----
  {
    const st = memStore(); let runs = 0, r;
    do { const A = api(); r = await S.sync({ today: TODAY, birth: '2025-06-02', fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: 6 }); runs++ } while (r.pending && runs < 30);
    ok('with budget 6 the history loads over several runs and ends not pending', !r.pending && runs > 1 && r.pet.level > 1, runs + ' runs');
    const cp = JSON.parse(st.raw()); ok('first runs show pending while loading', runs > 1);
  }

  // ---- the API fails in the middle of a long history (HTTP 429): progress is kept, no crash, next run continues ----
  {
    const st = memStore(); let calls = 0; const A = api();
    const flaky = async (a, b) => { if (++calls > 12) throw new Error('HTTP 429 /activitylist-service'); return A.fetchRange(a, b) };
    const r1 = await S.sync({ today: TODAY, birth: '2025-06-02', fetchRange: flaky, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity });
    ok('a 429 in the middle returns a pending result with the error, not an exception', r1.pending === true && /429/.test(r1.error || ''), r1.error);
    const saved = JSON.parse(st.raw()).state.next;
    ok('the progress made before the error is saved', saved > '2025-06-02', 'up to ' + saved);
    const r2 = await S.sync({ today: TODAY, birth: '2025-06-02', fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity });
    ok('the next run continues and finishes', !r2.pending && !r2.error && r2.pet.km > 500);
    const full = memStore(), r3 = await S.sync({ today: TODAY, birth: '2025-06-02', fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: full, budget: Infinity });
    let same = true; try { assert.deepStrictEqual(r2.pet, r3.pet) } catch (e) { same = false }
    ok('an interrupted load gives the same pet as an uninterrupted one', same);
  }

  // the same while the weeks before birth are being read
  {
    const st = memStore(); let calls = 0; const A = api();
    const flaky = async (a, b) => { if (++calls > 3) throw new Error('HTTP 429'); return A.fetchRange(a, b) };
    const r1 = await S.sync({ today: TODAY, birth: '2025-06-02', fetchRange: flaky, fetchZones: A.fetchZones, store: st, budget: Infinity });
    ok('a 429 while reading the weeks before birth also returns pending, not an exception', r1.pending === true && /429/.test(r1.error || '') && r1.pet.generation === 1);
    const r2 = await S.sync({ today: TODAY, birth: '2025-06-02', fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity });
    ok('and the next run finishes', !r2.pending && r2.pet.km > 500);
  }

  // ---- sleep is only requested for recent history (fewer requests) ----
  {
    const A = api(); let sleepCalls = 0, oldSleep = 0;
    const fs2 = async (a, b) => { sleepCalls++; if (b < addDays(TODAY, -S.SLEEP_DAYS)) oldSleep++; return A.fetchSleep(a, b) };
    await S.sync({ today: TODAY, birth: '2024-01-01', fetchRange: async (a, b) => [], fetchSleep: fs2, fetchZones: A.fetchZones, store: memStore(), budget: Infinity, priorWeeks: 0 });
    ok('no sleep request is made for history older than 400 days', oldSleep === 0 && sleepCalls > 0, sleepCalls + ' sleep calls, ' + oldSleep + ' old');
  }

  // ---- ascending pages: fewer requests, same result ----
  {
    const ascApi = (over) => { const A = api(); A.calls.asc = 0; A.fetchAsc = async (from, limit) => { A.calls.asc++; return HIST.filter(x => x.startTimeLocal.slice(0, 10) >= from).slice().sort((p, q) => p.startTimeLocal < q.startTimeLocal ? -1 : p.startTimeLocal > q.startTimeLocal ? 1 : 0).slice(0, limit) }; return Object.assign(A, over || {}) };
    const BIRTH = '2025-06-02';
    const run1 = async (A, extra) => { const st = memStore(); const r = await S.sync(Object.assign({ today: TODAY, birth: BIRTH, priorWeeks: 0, fetchRange: A.fetchRange, fetchAsc: A.fetchAsc, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity }, extra || {})); return { r, st } };
    const W = api(), A = ascApi();
    const w = await run1(W), a = await run1(A);
    let same = true; try { assert.deepStrictEqual(a.r.pet, w.r.pet) } catch (e) { same = false }
    ok('ascending pages give exactly the same pet as date windows', same, 'level ' + a.r.pet.level + ' / ' + w.r.pet.level);
    ok('and use fewer activity requests', A.calls.asc < W.calls.range.length, A.calls.asc + ' pages vs ' + W.calls.range.length + ' windows');

    // first activity ever: 1 request (+1 check) instead of a year scan
    const A2 = ascApi(); let rangeCalls = 0; const fr = A2.fetchRange; A2.fetchRange = async (x, y) => { rangeCalls++; return fr(x, y) };
    const f = await S.sync({ today: TODAY, birth: 'first', fetchRange: A2.fetchRange, fetchAsc: A2.fetchAsc, fetchSleep: A2.fetchSleep, fetchZones: A2.fetchZones, store: memStore(), budget: 0 });
    ok('birth=first finds the first day with 1 ascending request + 1 check (then the week)', f.birth === '2025-06-02' && A2.calls.asc <= 2 && rangeCalls === 1, 'asc ' + A2.calls.asc + ', range ' + rangeCalls);

    // an API that ignores the order (returns newest first) is detected: windows are used and the result is still right
    const B = ascApi({ fetchAsc: async (from, limit) => HIST.filter(x => x.startTimeLocal.slice(0, 10) >= from).slice().reverse().slice(0, limit) });
    const b = await run1(B);
    let same2 = true; try { assert.deepStrictEqual(b.r.pet, w.r.pet) } catch (e) { same2 = false }
    ok('an API that does not sort ascending is detected and date windows give the right pet', same2 && JSON.parse(b.st.raw()).noAsc === true);
    const fB = await S.sync({ today: TODAY, birth: 'first', fetchRange: B.fetchRange, fetchAsc: B.fetchAsc, fetchSleep: B.fetchSleep, fetchZones: B.fetchZones, store: memStore(), budget: 0 });
    ok('birth=first with a wrong ascending answer falls back to the year scan and still finds 2025-06-02', fB.birth === '2025-06-02');
    // a server error 400 on the ascending request also falls back
    const C = ascApi({ fetchAsc: async () => { const e = new Error('HTTP 400'); e.status = 400; throw e } });
    const c = await run1(C); let same3 = true; try { assert.deepStrictEqual(c.r.pet, w.r.pet) } catch (e) { same3 = false }
    ok('HTTP 400 on the ascending request falls back to date windows', same3);
    // a 429 is never turned into a fallback
    const D = ascApi({ fetchAsc: async () => { const e = new Error('HTTP 429'); e.status = 429; throw e } });
    const d = await run1(D);
    ok('HTTP 429 is not hidden by the fallback (nothing else was requested)', d.r.pending && JSON.parse(d.st.raw()).noAsc !== true && D.calls.range.length === 0);

    // a page of exactly 99 activities: the last day is re-read, nothing is lost or counted twice
    const P = ascApi(), pg = await S.pageFrom(P.fetchAsc, '2025-06-02');
    ok('a full page only trusts the days before its last day', pg.list.length === 99 && pg.knownTo < pg.list[98].startTimeLocal.slice(0, 10), 'known to ' + pg.knownTo);
  }

  // ---- day to day: few requests ----
  {
    const A = api(); A.fetchAsc = async (from, limit) => { A.calls.asc = (A.calls.asc || 0) + 1; return HIST.filter(x => x.startTimeLocal.slice(0, 10) >= from).slice(0, limit) };
    const st = memStore(); let t = Date.parse(TODAY + 'T08:00:00Z');
    const go = (today, dt) => { t += dt; return S.sync({ today, birth: '2025-12-01', fetchRange: A.fetchRange, fetchAsc: A.fetchAsc, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity, now: () => t }) };
    await go(TODAY, 0);
    const reqs = () => (A.calls.asc || 0) + A.calls.range.length + A.calls.sleep + A.calls.zones;
    let n0 = reqs(); const again = await go(TODAY, 5 * 60000);
    ok('opening the widget again 5 minutes later makes NO request', reqs() === n0 && again.cached === true);
    n0 = reqs(); await go(TODAY, 20 * 60000);
    ok('20 minutes later (another session today?) it asks for activities only: 1 request, no sleep', reqs() - n0 === 1, (reqs() - n0) + ' requests');
    n0 = reqs(); const s0 = A.calls.sleep; await go(TODAY, 7 * 3600000);
    ok('after 6+ hours it also refreshes sleep: 2 requests', reqs() - n0 === 2 && A.calls.sleep === s0 + 1, (reqs() - n0) + ' requests');
    n0 = reqs(); const s1 = A.calls.sleep; await go(addDays(TODAY, 1), 12 * 3600000);
    ok('a new day: 1 activity request + 1 sleep request (new night), nothing else', reqs() - n0 === 2 && A.calls.sleep === s1 + 1, (reqs() - n0) + ' requests');
    n0 = reqs(); await go(addDays(TODAY, 1), 20 * 60000);
    ok('and a refresh on that same day costs 1 request', reqs() - n0 === 1);
    const cp = JSON.parse(st.raw());
    ok('the checkpoint keeps exactly the last 28 days of rows, small', Object.keys(cp.days).length <= S.RECENT_DAYS && cp.poor.length <= 20, Object.keys(cp.days).length + ' days, ' + st.raw().length + ' bytes');
    const last = await go(addDays(TODAY, 1), 20 * 60000);
    ok('the result carries the last 28 days to display', last.recent.length === 28 && last.recent[27].date === addDays(TODAY, 1));
    ok('the hall of fame is not stored twice in the checkpoint', JSON.stringify(cp.last.res.pet.graveyard) === '[]');
  }

  // ---- failures ----
  {
    const st = memStore(), A = api();
    await S.sync({ today: TODAY, birth: '2026-04-01', fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st });
    const off = await S.sync({ today: addDays(TODAY, 1), birth: '2026-04-01', fetchRange: async () => { throw new Error('offline') }, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st });
    ok('offline: the last result is returned with the offline flag', off.offline === true && off.pet.generation >= 1);
    const noSleep = await S.sync({ today: TODAY, birth: '2026-04-01', fetchRange: A.fetchRange, fetchSleep: async () => { throw new Error('404') }, fetchZones: async () => { throw new Error('404') }, store: memStore() });
    ok('failing sleep and zones endpoints do not break the sync (no data, no effect)', !noSleep.offline && noSleep.pet.tiredDays === 0);
    let threw = false; try { await S.sync({ today: TODAY, fetchRange: async () => { throw new Error('offline') }, store: memStore() }) } catch (e) { threw = true }
    ok('first run without network and no saved result throws (the widget shows an error)', threw);
  }

  // ---- rebuild rules ----
  {
    const st = memStore(), A = api();
    const args = b => ({ today: TODAY, birth: b, fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st });
    await S.sync(args('2026-03-01'));
    const k1 = JSON.parse(st.raw()).userKey;
    const r2 = await S.sync(args('2026-03-15'));
    ok('changing the birth date rebuilds the pet', r2.birth === '2026-03-15' && r2.pet.born === '2026-03-15');
    ok('the user key stays the same', JSON.parse(st.raw()).userKey === k1 && k1 === String(OWNER));
    const r3 = await S.sync({ today: TODAY, fetchRange: A.fetchRange, store: st });
    ok('removing the Parameter keeps the stored birth', r3.birth === '2026-03-15');
    const r4 = await S.sync({ today: TODAY, birth: '2999-01-01', fetchRange: A.fetchRange, store: st });
    ok('a future birth date is ignored', r4.birth === '2026-03-15');
    const cpTamper = JSON.parse(st.raw()); cpTamper.sig = 'old'; st.save(cpTamper);
    const r5 = await S.sync({ today: TODAY, fetchRange: A.fetchRange, store: st });
    ok('a changed rule signature rebuilds but keeps the birth date', r5.birth === '2026-03-15');
  }

  // ---- birth = first: born on the day of the first Garmin activity ----
  {
    const st = memStore(), A = api();
    const r = await S.sync({ today: TODAY, birth: 'first', fetchRange: A.fetchRange, fetchSleep: A.fetchSleep, fetchZones: A.fetchZones, store: st, budget: Infinity });
    ok('birth=first is the date of the oldest activity', r.birth === '2025-06-02', r.birth);
    ok('week rows carry the sports of the day (for the chart icons)', r.week.every(d => Array.isArray(d.sports)) && r.week.some(d => d.sports.length > 0), JSON.stringify(r.week.map(d => d.sports)));
    ok('the first day is kept in the checkpoint', JSON.parse(st.raw()).firstDate === '2025-06-02');
    ok('the whole history was played: generations and a hall of fame exist', r.pet.generation >= 1 && r.pet.creatures >= 1 && r.pet.km > 500, 'gen ' + r.pet.generation + ', km ' + r.pet.km);
    const A2 = api(); await S.sync({ today: TODAY, birth: 'first', fetchRange: A2.fetchRange, store: st });
    ok('next runs do not scan the years again', A2.calls.range.length <= 2, A2.calls.range.length + ' calls');
    // a pet that was born today (no history chosen) is rebuilt from the Garmin history when birth=first is asked later
    {
      const st3 = memStore(), A4 = api();
      const young = await S.sync({ today: TODAY, fetchRange: A4.fetchRange, fetchSleep: A4.fetchSleep, fetchZones: A4.fetchZones, store: st3, budget: Infinity });
      const up = await S.sync({ today: TODAY, birth: 'first', fetchRange: A4.fetchRange, fetchSleep: A4.fetchSleep, fetchZones: A4.fetchZones, store: st3, budget: Infinity });
      ok('a newborn pet becomes the full-history pet with birth=first', young.birth === TODAY && up.birth === '2025-06-02' && up.pet.level > young.pet.level, 'level ' + young.pet.level + ' -> ' + up.pet.level);
      const kept = await S.sync({ today: TODAY, fetchRange: A4.fetchRange, store: st3 });
      ok('afterwards a run without Parameter keeps that history', kept.birth === '2025-06-02' && kept.pet.level === up.pet.level);
    }
    // the search for the first day survives a tiny request budget: every run advances, none starts again
    {
      const st2 = memStore(); let runs = 0, calls = 0, r2 = null, errors = 0;
      const A3 = api(), tight = async (a, b) => { if (++calls > 3) throw new Error('HTTP 429 budget'); return A3.fetchRange(a, b) };
      while (!r2 && runs < 80) { runs++; calls = 0; try { r2 = await S.sync({ today: TODAY, birth: 'first', fetchRange: tight, fetchSleep: A3.fetchSleep, fetchZones: A3.fetchZones, store: st2, budget: Infinity }); if (r2.pending) r2 = null } catch (e) { errors++ } }
      ok('with only 3 requests per run the first day is still found and the history loads', !!r2 && r2.birth === '2025-06-02' && errors >= 1, runs + ' runs, ' + errors + ' interrupted');
    }
    {
      const e = new Error('Request budget of this run reached'); e.name = 'RateLimitError';
      const r0 = await S.sync({ today: TODAY, birth: 'first', fetchRange: async () => { throw e }, store: memStore() });
      ok('budget exhausted before anything is saved: a newborn marked pending (not an error widget)', r0.pending === true && r0.pet.generation === 1 && /budget/.test(r0.error));
    }
    const none = await S.sync({ today: TODAY, birth: 'first', fetchRange: async () => [], store: memStore() });
    ok('an account without activities is born today', none.birth === TODAY);
  }

  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll sync2 tests passed.'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
