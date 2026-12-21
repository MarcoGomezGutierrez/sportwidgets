// runpet sync v2: checkpoint logic for the v2 engine, with injected network and storage (testable in Node).
// NOT wired into the widget yet (runpet.js still uses runpet-sync.js and the v1 engine).
//
// Differences from runpet-sync.js:
// - Every sport is downloaded (no gym/run filter) and mapped to the generic activity format of the effort module.
// - Heart rate zones (per sport) are read once and refreshed every 30 days.
// - Sleep: nights Garmin rates as POOR feed the `sleepy` state. If the sleep request fails or there is no data, nothing happens.
// - Prior weeks: the PET is born on `birth`, but the weekly effort of the 26 weeks BEFORE it is read (without feeding the pet),
//   so the personal baseline and soft cap of someone who already trains are known from the first day.
// - The user key (seed id) is the activity ownerId, read once and kept in the checkpoint.
// - History is read in 28-day chunks (one activity request + one sleep request each) to stay under the API rate limit.
// - If the network or the API fails while the history is loading (for example HTTP 429), the progress already saved is kept and the
//   result is returned as pending; the next run continues from the checkpoint.
// - Sleep is only requested for the last ~400 days: it only gives a small effect (tired days) and old history would double the
//   number of requests. Older nights simply count as no data.
// - A range that comes back with 99 activities (the API limit) is split in halves until nothing is cut.
// - Fewer requests (Garmin publishes no limits, see runpet-limiter.js):
//   * History is read by PAGES in ascending order (`fetchAsc(fromDate, limit)`: activities from a date on, oldest first). A long
//     break costs nothing (the page jumps to the next activity) and the first activity ever is found with 1 request instead of ~30.
//     The first page is validated (sorted, not before the start date); if the API does not behave, it falls back to date windows.
//   * Day to day (history loaded) a refresh is ONE activity request for the active week plus the closing days, no more than once
//     every 15 minutes (a cached answer is returned in between; a new day always refreshes). Several sessions a day are fine.
//   * Sleep (health data) is refreshed once on a new day and then every 6 hours, in the same refresh as the activities.
//   * The last 28 days (small per-day rows) are kept in the checkpoint for display; nothing else grows (weeks and graveyard are capped).
const E = require('./runpet-engine.js');
const E2 = require('./runpet-engine2.js');
const F = require('./runpet-effort.js');
const I = require('./runpet-icons.js');
const S1 = require('./runpet-sync.js');
const SCHEMA = 2, LAG_DAYS = 7, CHUNK_DAYS = 28, PRIOR_WEEKS = 26, PRIOR_CHUNK_DAYS = 28, ACT_LIMIT = 99, PROFILE_DAYS = 30, SLEEP_DAYS = 400;
const MIN_REFRESH_MS = 15 * 60000, SLEEP_REFRESH_MS = 6 * 3600000, RECENT_DAYS = 28, POOR_DAYS = 14, ASC_PROBE_FROM = '1990-01-01';
const isLimit = e => !!e && (e.name === 'RateLimitError' || e.status === 429);
class AscError extends Error {}
const { isValidDate, mondayOf } = S1;

function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return String(h >>> 0) }
const cfgSignature = cfg => hash(JSON.stringify([cfg || E2.CFG, F.CFG]));

// Garmin activity list -> generic activities. Only English keys and numbers are read, never names or places.
function mapGarmin(list, from, to) {
  const out = [];
  (list || []).forEach(x => {
    const start = String(x.startTimeLocal || '');
    const date = start.slice(0, 10);
    if (!isValidDate(date) || date < from || date > to) return;
    const num = v => typeof v === 'number' && !Number.isNaN(v) ? v : null;
    out.push({ date, start, typeKey: (x.activityType && x.activityType.typeKey) || 'other',
      minutes: (num(x.duration) != null ? x.duration : num(x.movingDuration) != null ? x.movingDuration : num(x.elapsedDuration) || 0) / 60,
      km: (num(x.distance) || 0) / 1000, load: num(x.activityTrainingLoad), avgHR: num(x.averageHR), maxHR: num(x.maxHR), anaerobic: num(x.anaerobicTrainingEffect) });
  });
  return out;
}
// The same owner id on every activity: the stable seed id (decision in DESIGN-v2.md section 2).
const pickUserKey = list => { const a = (list || []).find(x => x && x.ownerId != null); return a ? String(a.ownerId) : null };

// Sleep summaries -> dates (calendarDate = the day you wake up) after a night Garmin rates as POOR.
function mapSleep(body, from, to) {
  const list = Array.isArray(body) ? body : body && Array.isArray(body.dailySleepDTOs) ? body.dailySleepDTOs : body ? [body] : [];
  const out = [];
  list.forEach(x => {
    const q = x && x.sleepScores && x.sleepScores.overall && x.sleepScores.overall.qualifierKey;
    const d = x && x.calendarDate;
    if (q === 'POOR' && isValidDate(d) && d >= from && d <= to) out.push(d);
  });
  return out;
}

// Finds the date of your first activity: scans back year by year until 3 empty years, then month by month in the oldest year.
// It is RESUMABLE: `scan` is saved after every request (save()), so if the request budget runs out the next run continues
// from the same point instead of starting again.
function newScan(today) { return { phase: 1, y0: Number(today.slice(0, 4)), y: Number(today.slice(0, 4)), empty: 0, oldest: null, m: 1 } }
async function discoverFirst(fetchRange, today, scan, save) {
  scan = scan || newScan(today);
  const keep = () => { if (save) save() };
  while (scan.phase === 1) {
    if (scan.empty >= 3 || scan.y < scan.y0 - 30) { scan.phase = scan.oldest == null ? 3 : 2; keep(); break }
    const list = (await fetchRange(scan.y + '-01-01', scan.y === scan.y0 ? today : scan.y + '-12-31')) || [];
    if (list.length) { scan.oldest = scan.y; scan.empty = 0 } else scan.empty++;
    scan.y--; keep();
  }
  while (scan.phase === 2 && scan.m <= 12) {
    const a = scan.oldest + '-' + String(scan.m).padStart(2, '0') + '-01';
    const b = E.addDays(scan.m === 12 ? (scan.oldest + 1) + '-01-01' : scan.oldest + '-' + String(scan.m + 1).padStart(2, '0') + '-01', -1);
    if (a > today) { scan.phase = 3; break }
    const dates = mapGarmin(await fetchAll(fetchRange, a, b > today ? today : b), a, b).map(x => x.date).sort();
    if (dates.length) return dates[0];
    scan.m++; keep();
  }
  return null;
}

// One page of activities from `from` on, oldest first. Returns { list, knownTo }: every day up to knownTo is complete (null = up to now).
async function pageFrom(fetchAsc, from) {
  const list = (await fetchAsc(from, ACT_LIMIT)) || [];
  const dates = list.map(x => String((x && x.startTimeLocal) || '').slice(0, 10)).filter(isValidDate);
  if (dates.some((d, i) => d < from || (i > 0 && d < dates[i - 1]))) throw new AscError('the activity list is not in ascending order');
  if (list.length < ACT_LIMIT || !dates.length) return { list, knownTo: null };
  const first = dates[0], last = dates[dates.length - 1];
  return { list, knownTo: last > first ? E.addDays(last, -1) : last }; // the last day may be cut by the page size
}
// The date of the first activity with ONE request (+1 to check it). undefined = this API does not support it (use the year scan).
async function discoverFirstAsc(fetchAsc, fetchRange, today) {
  let list;
  try { list = (await fetchAsc(ASC_PROBE_FROM, 1)) || [] } catch (e) { if (isLimit(e)) throw e; return undefined }
  if (!list.length) return null;
  const d = String(list[0].startTimeLocal || '').slice(0, 10);
  if (!isValidDate(d) || d > today) return undefined;
  try { if (((await fetchRange(ASC_PROBE_FROM, E.addDays(d, -1))) || []).length) return undefined } catch (e) { if (isLimit(e)) throw e; return undefined } // something older exists: not really ascending
  return d;
}

// Per-day row kept for display (km, effort, active, gym).
// icons: the sports of the day in the order they started (each once, at most 3), for the weekly chart
function dayRow(list, prof) {
  const info = F.dayInfo(list, prof);
  return { km: Math.round(list.filter(a => F.family(a.typeKey)).reduce((t, a) => t + a.km, 0) * 10) / 10, effort: Math.round(info.effort), active: info.active,
    gym: list.some(a => { const f = F.family(a.typeKey); return f && f.name === 'strength' }), sports: I.dayIcons(list, 3) };
}
function recentOf(today, days) {
  const out = [];
  for (let i = RECENT_DAYS - 1; i >= 0; i--) { const d = E.addDays(today, -i), r = (days || {})[d]; out.push(Object.assign({ date: d, km: 0, effort: 0, active: false, gym: false }, r || {})) }
  return out;
}

async function fetchAll(fn, a, b) {
  const list = (await fn(a, b)) || [];
  if (list.length >= ACT_LIMIT && a < b) { // the API cut the answer: ask again in two halves
    const m = E.addDays(a, Math.floor(E.diffDays(a, b) / 2));
    return (await fetchAll(fn, a, m)).concat(await fetchAll(fn, E.addDays(m, 1), b));
  }
  return list;
}

// The 7 days of the current week for the bars of layout B.
function weekOf(today, acts, prof) {
  const monday = mondayOf(today);
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = E.addDays(monday, i); return { date: d, km: 0, effort: 0, active: false, gym: false, sports: [], future: d > today } });
  const by = {};
  acts.forEach(a => { const i = E.diffDays(monday, a.date); if (i >= 0 && i <= 6) (by[i] = by[i] || []).push(a) });
  Object.entries(by).forEach(([i, list]) => { Object.assign(days[i], dayRow(list, prof)) });
  return days;
}

// o: { today, birth?, userKey?, fetchRange(from,to)->raw Garmin list, fetchAsc?(from,limit)->raw list oldest first, fetchSleep?(from,to), fetchZones?(),
//      store:{load,save}, budget, priorWeeks?, cfg?, now?()->ms, minRefreshMs? }
// Returns { pet, week, recent, weekTotal, birth, userKey, pending, offline, cached }
async function sync(o) {
  const budget = o.budget == null ? Infinity : o.budget;
  const sig = cfgSignature(o.cfg), today = o.today;
  const now = () => (o.now ? o.now() : Date.now());
  const minRefresh = o.minRefreshMs == null ? MIN_REFRESH_MS : o.minRefreshMs;
  let cp = o.store.load();
  let noAsc = !!(cp && cp.noAsc); // the ascending list did not work on this account: use date windows
  // The result stored in the checkpoint does not repeat the hall of fame already stored in the state.
  const restore = c => { const r = JSON.parse(JSON.stringify(c.last.res)); const have = c.state ? c.state.graveyard : []; const seen = new Set(have.map(g => g.gen + g.kind));
    r.pet.graveyard = have.concat((r.pet.graveyardExtra || []).filter(g => !seen.has(g.gen + g.kind))); delete r.pet.graveyardExtra; return r };
  // When the request budget runs out (or the network fails) the last result is shown; with nothing saved yet, a newborn marked pending.
  const fallback = e => {
    if (cp && cp.last) return Object.assign(restore(cp), { offline: true });
    if (isLimit(e)) { const b0 = (cp && cp.birth) || today; return { error: e.message, pet: E2.summarize(E2.initState(b0)), week: weekOf(today, [], null), recent: recentOf(today, {}), weekTotal: 0, birth: b0, userKey: null, pending: true, offline: false } }
    throw e;
  };
  const firstMode = o.birth === 'first';
  let firstDate = (cp && cp.firstDate) || null;
  if (firstMode && !firstDate) {
    // The search can take many requests, so its progress is saved in the checkpoint and resumed by the next run.
    const usable = cp && cp.schema === SCHEMA && cp.sig === sig;
    const scan = (usable && cp.scan) || newScan(today);
    const keep = () => o.store.save({ schema: SCHEMA, sig, birth: null, firstDate: null, scan, noAsc, userKey: (usable && cp.userKey) || null, state: null, last: null });
    keep();
    try {
      let f;
      if (o.fetchAsc && !noAsc) { f = await discoverFirstAsc(o.fetchAsc, o.fetchRange, today); if (f === undefined) { noAsc = true; keep() } }
      firstDate = f !== undefined ? (f || today) : ((await discoverFirst(o.fetchRange, today, scan, keep)) || today);
    } catch (e) { cp = null; return fallback(e) }
    cp = null; // the real checkpoint is created below with the date found
  }
  const priorWeeks = firstMode ? 0 : (o.priorWeeks == null ? PRIOR_WEEKS : o.priorWeeks);
  const wanted = firstMode ? firstDate : (isValidDate(o.birth) && o.birth <= today ? o.birth : null);
  const birth = wanted || (cp && cp.birth) || today;
  if (cp && (cp.schema !== SCHEMA || cp.sig !== sig || cp.birth !== birth)) cp = null;
  // Same day and refreshed a moment ago (and nothing left to load): answer from the checkpoint, no request at all.
  if (cp && cp.last && cp.last.today === today && cp.last.at != null && now() - cp.last.at >= 0 && now() - cp.last.at < minRefresh && !cp.last.res.pending && !cp.last.res.error)
    return Object.assign(restore(cp), { cached: true });
  if (!cp) {
    const priorEnd = mondayOf(birth);
    cp = { schema: SCHEMA, sig, birth, firstDate: firstMode ? firstDate : null, noAsc, userKey: o.userKey ? String(o.userKey) : null, profile: null, profileAt: null,
      prior: { from: E.addDays(priorEnd, -7 * priorWeeks), next: E.addDays(priorEnd, -7 * priorWeeks), map: {} }, state: null, last: null, days: {}, poor: [], poorFrom: null, sleepAt: null, sleepDay: null };
    o.store.save(cp);
  }
  const grab = async (a, b) => { const list = await fetchAll(o.fetchRange, a, b); if (!cp.userKey) cp.userKey = pickUserKey(list); return mapGarmin(list, a, b) };
  const sleepOf = async (a, b) => { if (!o.fetchSleep || b < E.addDays(today, -SLEEP_DAYS)) return []; try { return mapSleep(await o.fetchSleep(a, b), a, b) } catch (e) { if (isLimit(e)) throw e; return [] } };

  // Activities of [a, b'] with b' <= bMax and every day complete. At most `days` days. Ascending pages when possible, else date windows.
  let buf = null;
  async function segment(a, bMax, days) {
    if (o.fetchAsc && !noAsc) {
      try {
        if (!buf || a < buf.from || (buf.knownTo !== null && a > buf.knownTo)) { const p = await pageFrom(o.fetchAsc, a); buf = { from: a, list: p.list, knownTo: p.knownTo } }
        if (!cp.userKey) cp.userKey = pickUserKey(buf.list);
        let b = buf.knownTo === null || buf.knownTo > bMax ? bMax : buf.knownTo;
        if (Number.isFinite(days) && E.addDays(a, days - 1) < b) b = E.addDays(a, days - 1);
        return { acts: mapGarmin(buf.list, a, b), b };
      } catch (e) {
        if (isLimit(e) || !(e instanceof AscError || (e && e.status >= 400 && e.status < 500))) throw e;
        noAsc = true; cp.noAsc = true; buf = null; o.store.save(cp); // not usable here: date windows from now on
      }
    }
    const b = Number.isFinite(days) && E.addDays(a, days - 1) < bMax ? E.addDays(a, days - 1) : bMax;
    return { acts: await grab(a, b), b };
  }
  async function range(a, b) { let out = [], cur = a; while (cur <= b) { const g = await segment(cur, b, Infinity); out = out.concat(g.acts); cur = E.addDays(g.b, 1) } return out }
  // Sleep of the last POOR_DAYS days: once on a new day, then every 6 hours (or when closing days older than what is stored).
  async function refreshPoor(from) {
    if (!o.fetchSleep) return;
    const start = from < E.addDays(today, -POOR_DAYS + 1) ? from : E.addDays(today, -POOR_DAYS + 1);
    if (cp.sleepDay === today && cp.sleepAt != null && now() - cp.sleepAt < SLEEP_REFRESH_MS && cp.poorFrom != null && cp.poorFrom <= from) return;
    const got = await sleepOf(start, today);
    cp.poor = (cp.poor || []).filter(d => d < start && d >= E.addDays(today, -60)).concat(got).sort();
    cp.poorFrom = start; cp.sleepAt = now(); cp.sleepDay = today; o.store.save(cp);
  }

  try {
    // Heart rate zones: read once, refreshed every PROFILE_DAYS. A failure here is not fatal (default intensity is used).
    if (o.fetchZones && (!cp.profile || E.diffDays(cp.profileAt, today) >= PROFILE_DAYS)) {
      try { const p = F.profileFromZones(await o.fetchZones()); if (p.maxHr) { cp.profile = p; cp.profileAt = today; o.store.save(cp) } } catch (e) { if (isLimit(e)) throw e }
    }
    const prof = cp.profile;
    let chunks = 0, loadError = null;

    // Weeks before birth: only their weekly effort is kept (the baseline), the pet ignores them.
    const priorEnd = mondayOf(birth);
    while (!cp.state && cp.prior.next < priorEnd && chunks < budget) {
      try {
        const a = cp.prior.next, g = await segment(a, E.addDays(priorEnd, -1), PRIOR_CHUNK_DAYS);
        const t = F.weeklyTotals(g.acts, prof);
        Object.entries(t).forEach(([k, v]) => { cp.prior.map[k] = (cp.prior.map[k] || 0) + v });
        cp.prior.next = E.addDays(g.b, 1); o.store.save(cp); chunks++;
      } catch (e) { loadError = e; break }
    }
    if (loadError && chunks === 0) throw loadError; // nothing was read at all: offline (last result) or an error
    if (!cp.state && cp.prior.next >= priorEnd) {
      const arr = []; for (let w = cp.prior.from; w < priorEnd; w = E.addDays(w, 7)) arr.push(Math.round((cp.prior.map[w] || 0) * 10) / 10);
      cp.state = E2.initState(birth, arr); cp.prior = { done: true }; o.store.save(cp);
    }

    const monday = mondayOf(today);
    if (!cp.state) { // still reading the weeks before birth: show the newborn and the week bars only
      const acts = loadError ? [] : await range(monday, today);
      return finish(cp, E2.summarize(E2.initState(birth)), weekOf(today, acts, prof), birth, true, today, o, loadError, now());
    }

    // Closed days: history in segments up to `closeTo`; the last ~4 weeks are done together with the active week (one request).
    const target = E.addDays(today, -LAG_DAYS), closeTo = E.addDays(today, -(LAG_DAYS + 21)), zone = E.addDays(today, -SLEEP_DAYS);
    while (cp.state.next <= closeTo && chunks < budget) {
      const a = cp.state.next, inZone = a >= zone;
      const bMax = inZone || closeTo < E.addDays(zone, -1) ? closeTo : E.addDays(zone, -1); // a segment never straddles the sleep zone
      try {
        const g = await segment(a, bMax, inZone || noAsc || !o.fetchAsc ? CHUNK_DAYS : Infinity);
        const poor = inZone ? await sleepOf(a, g.b) : [];
        cp.state = E2.advance(cp.state, g.acts, g.b, { profile: prof, sleepPoor: poor, cfg: o.cfg });
        o.store.save(cp); chunks++;
      } catch (e) { loadError = e; break } // keep what is already saved
    }
    if (loadError && chunks === 0) throw loadError;
    const pending = cp.state.next <= closeTo;
    let state = cp.state, acts = [];
    if (pending) { if (!loadError) acts = await range(monday, today) } // after an error the pet shown is the last checkpoint
    else {
      await refreshPoor(cp.state.next);
      const from = cp.state.next < monday ? cp.state.next : monday;
      acts = await range(from, today);
      if (cp.state.next <= target) cp.state = E2.advance(cp.state, acts.filter(a => a.date <= target), target, { profile: prof, sleepPoor: cp.poor, cfg: o.cfg }); // closes the days older than a week
      state = E2.advance(cp.state, acts, today, { profile: prof, sleepPoor: cp.poor, cfg: o.cfg }); // a copy: the checkpoint is not modified
      // per-day rows of the last 28 days, for display (nothing older is kept)
      const by = {}; acts.forEach(a => { (by[a.date] = by[a.date] || []).push(a) });
      cp.days = cp.days || {};
      for (let d = from; d <= today; d = E.addDays(d, 1)) { if (by[d]) cp.days[d] = dayRow(by[d], prof); else delete cp.days[d] }
      Object.keys(cp.days).forEach(d => { if (d < E.addDays(today, -RECENT_DAYS + 1)) delete cp.days[d] });
    }
    return finish(cp, E2.summarize(state), weekOf(today, acts, prof), birth, pending, today, o, loadError, now());
  } catch (e) {
    return fallback(e);
  }
}

function finish(cp, pet, week, birth, pending, today, o, loadError, at) {
  const res = { error: loadError ? String(loadError.message || loadError) : null, pet, week, recent: recentOf(today, cp.days), weekTotal: Math.round(week.reduce((t, d) => t + d.km, 0) * 10) / 10, birth, userKey: cp.userKey, pending, offline: false };
  // stored without the hall of fame already kept in the state (only the entries that are not there yet)
  const stored = JSON.parse(JSON.stringify(res)), have = cp.state ? cp.state.graveyard.length : 0;
  stored.pet.graveyardExtra = pet.graveyard.slice(have); stored.pet.graveyard = [];
  cp.last = { today, at, res: stored }; o.store.save(cp);
  return res;
}
if (typeof module !== 'undefined') module.exports = { sync, discoverFirst, discoverFirstAsc, pageFrom, dayRow, recentOf, MIN_REFRESH_MS, SLEEP_REFRESH_MS, RECENT_DAYS, isValidDate, mapGarmin, mapSleep, pickUserKey, fetchAll, weekOf, SCHEMA, LAG_DAYS, CHUNK_DAYS, PRIOR_WEEKS, ACT_LIMIT, SLEEP_DAYS };
