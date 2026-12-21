// Runs the v2 widget on the computer: reads your Garmin data (or made-up data with --demo), plays the pet's whole life and writes
// the widget images and the hall of fame page. It uses the same sync, engine and drawing code as the iPhone widget.
//
// Usage:  node runpet-run.js [--birth=first|YYYY-MM-DD] [--lang=es|en] [--demo] [--reset] [--today=YYYY-MM-DD]
//                            [--max-requests=0 (no limit)] [--max-hour=300] [--gap=1500] [--loop[=10]]
//   --birth=first  the pet is born on the day of your first Garmin activity (found automatically). Default: today.
//   --reset        deletes the checkpoint first (rebuilds everything)
//
// Garmin publishes no request limits, so every request goes through a queue (runpet-limiter.js): one at a time with a gap, a budget
// per run and per hour shared by all runs (runpet2-requests.json), and after an HTTP 429 everything pauses for at least an hour.
// A long history therefore loads over several runs. --loop[=minutes] keeps going by itself, waiting between batches (default 10 min).
//
// Files written here: runpet2-checkpoint.json, runpet2-requests.json, preview2-*.svg, hall-of-fame.html (personal, ignored by git).
// The Garmin key comes from the GARMIN_API_KEY env var or is typed hidden. It is never written to disk.
const fs = require('fs');
const path = require('path');
require('./svg-context.js').install();
const { createLimiter, RateLimitError, stamp } = require('./runpet-limiter.js');
const sync2 = require('./runpet-sync2.js');
const ui = require('./runpet-ui.js');
const hall = require('./runpet-hall.js');
const { addDays } = require('./runpet-engine.js');

const arg = n => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.split('=')[1] : null };
const has = n => process.argv.includes('--' + n);
const lang = arg('lang') || 'es';
const today = arg('today') || new Date().toISOString().slice(0, 10);
const birthArg = arg('birth');
const CHECKPOINT = path.join(__dirname, has('demo') ? 'runpet2-checkpoint-demo.json' : 'runpet2-checkpoint.json');
const REQUEST_LOG = path.join(__dirname, 'runpet2-requests.json');
const BASE = 'https://personal.connectapi.garmin.com';
const logStore = {
  load: () => fs.existsSync(REQUEST_LOG) ? JSON.parse(fs.readFileSync(REQUEST_LOG, 'utf8')) : null,
  save: s => fs.writeFileSync(REQUEST_LOG, JSON.stringify(s))
};
const sleepMs = ms => new Promise(res => setTimeout(res, ms));

function askKey() {
  return new Promise(resolve => {
    if (process.env.GARMIN_API_KEY) return resolve(process.env.GARMIN_API_KEY.trim());
    if (!process.stdin.isTTY) return resolve('');
    process.stdout.write('Paste your Garmin key (hidden) and press Enter: ');
    let buf = '';
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
    const onData = chunk => { for (const c of chunk) {
      if (c === '\r' || c === '\n') { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener('data', onData); process.stdout.write('\n'); return resolve(buf.replace(/\[20[01]~/g, '').trim()) }
      if (c === '\u0003') process.exit(1);
      if (c === '\u007f' || c === '\b') { buf = buf.slice(0, -1); continue }
      if (c >= ' ') buf += c } };
    process.stdin.on('data', onData);
  });
}

// ---- Garmin on the computer ----
// One token per run (valid 24 h). Every request goes through the limiter; an HTTP error is reported as it is, never retried.
async function realApi(key) {
  const lim = createLimiter({ log: logStore, maxPerRun: Number(arg('max-requests')) || Infinity, maxPerHour: Number(arg('max-hour')) || 300, minGapMs: Number(arg('gap')) || 1500 });
  const httpError = (r, p) => { const e = new Error('HTTP ' + r.status + ' ' + p.split('?')[0]); e.status = r.status; e.retryAfter = Number(r.headers.get('retry-after')) || 0; return e };
  const token = lim.wrap(async () => {
    const tr = await fetch(BASE + '/personalapitoken-service/personal-api/personal-api-key/token', { method: 'POST', headers: { Authorization: 'ApiKey ' + key } });
    if (!tr.ok) throw httpError(tr, '/personalapitoken-service');
    return (await tr.text()).trim();
  });
  let jwtP = null, n = 0; // the token is requested with the first data request (a fully cached run makes no request at all)
  const get = lim.wrap(async p => {
    n++;
    const jwt = await (jwtP = jwtP || token().then(t => { n++; return t }, e => { jwtP = null; throw e }));
    const r = await fetch(BASE + p, { headers: { Authorization: 'Bearer ' + jwt, Accept: 'application/json' } });
    if (!r.ok) throw httpError(r, p);
    return r.json();
  });
  return { count: () => n, limiter: lim,
    fetchRange: (a, b) => get('/activitylist-service/activities/search/activities?startDate=' + a + '&endDate=' + b + '&limit=99'),
    fetchAsc: (a, limit) => get('/activitylist-service/activities/search/activities?startDate=' + a + '&sortOrder=asc&limit=' + limit),
    fetchSleep: (a, b) => get('/sleep-service/sleep/dailySleepSummariesByDate?startDate=' + a + '&endDate=' + b),
    fetchZones: () => get('/biometric-service/heartRateZones/v2') };
}

// ---- made-up data: three and a half years of a strong runner with a long break, so deaths and glory appear ----
function demoApi() {
  const hist = []; let seed = 99; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const start = addDays(today, -1300);
  const raw = (date, key, km, min, o) => Object.assign({ ownerId: 424242, startTimeLocal: date + ' 07:00:00', activityType: { typeKey: key }, distance: km * 1000, duration: min * 60, activityTrainingLoad: key === 'running' ? km * 11.6 : 3, averageHR: 146, maxHR: 170 }, o || {});
  for (let i = 0; i < 1300; i++) {
    const d = addDays(start, i), brk = i > 640 && i < 780, week = Math.floor(i / 7);
    if (brk) continue;
    if (i % 7 !== 6 && rnd() < 0.9) { const km = (8 + (week % 4) * 2 + Math.floor(rnd() * 8)); hist.push(raw(d, 'running', km, km * 5.6)) }
    if (i % 4 === 0) hist.push(raw(d, 'strength_training', 0, 24, { averageHR: 90, maxHR: 120 }));
    if (i % 23 === 0) hist.push(raw(d, 'lap_swimming', 2, 45, { averageHR: 135, activityTrainingLoad: 40 }));
    if (i % 31 === 0) hist.push(raw(d, 'apnea_diving', 0, 50, { averageHR: 62, activityTrainingLoad: 2 }));
  }
  let n = 0;
  return { count: () => n, limiter: null,
    fetchRange: async (a, b) => { n++; return hist.filter(x => { const d = x.startTimeLocal.slice(0, 10); return d >= a && d <= b }).slice(0, 99) },
    fetchAsc: async (a, limit) => { n++; return hist.filter(x => x.startTimeLocal.slice(0, 10) >= a).sort((p, q) => p.startTimeLocal < q.startTimeLocal ? -1 : 1).slice(0, limit) },
    fetchSleep: async (a, b) => { n++; const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push({ calendarDate: d, sleepScores: { overall: { qualifierKey: (Date.parse(d) / 864e5) % 23 === 0 ? 'POOR' : 'GOOD' } } }); return out },
    fetchZones: async () => { n++; return [{ sport: 'DEFAULT', restingHeartRateUsed: 50, maxHeartRateUsed: 204 }, { sport: 'CYCLING', restingHeartRateUsed: 50, maxHeartRateUsed: 195 }] } };
}

// One batch. Returns { pending, wait } where wait = milliseconds that make sense to wait before the next batch.
async function once(key) {
  const api = has('demo') ? demoApi() : await realApi(key);
  const store = {
    load: () => fs.existsSync(CHECKPOINT) ? JSON.parse(fs.readFileSync(CHECKPOINT, 'utf8')) : null,
    save: o => { fs.writeFileSync(CHECKPOINT, JSON.stringify(o)); if (o.state && process.stdout.isTTY) process.stdout.write('\r  history played up to ' + o.state.next + '   ') }
  };
  const t0 = Date.now();
  const data = await sync2.sync({ today, birth: birthArg, fetchRange: api.fetchRange, fetchAsc: api.fetchAsc, fetchSleep: api.fetchSleep, fetchZones: api.fetchZones, store, budget: Infinity });
  if (process.stdout.isTTY) process.stdout.write('\n');
  const pet = data.pet;
  const cfgs = [['small', { layout: 'a', palette: 'arcade' }, 'small'], ['medium', { layout: 'a', palette: 'arcade' }, 'medium-a'], ['medium', { layout: 'b', palette: 'arcade' }, 'medium-b'], ['large', { layout: 'a', palette: 'arcade' }, 'large']];
  cfgs.forEach(([kind, cfg, name]) => fs.writeFileSync(path.join(__dirname, 'preview2-' + name + '.svg'), ui.render(kind, cfg, data, lang).svg));
  fs.writeFileSync(path.join(__dirname, 'hall-of-fame.html'), hall.buildHallHtml(data, lang));

  console.log('\nPet state (born ' + data.birth + ', today ' + today + ')  [' + api.count() + ' API requests, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s]');
  console.table({ Generation: pet.generation, 'Creatures so far': pet.creatures, Level: pet.level, XP: pet.xp, Mood: pet.mood, Health: pet.health, Streak: pet.streak, 'Active days': pet.activeDays,
    Km: pet.km, 'Sick days': pet.sickDays, 'Critical days': pet.criticalDays, 'Tired days': pet.tiredDays, Mutation: pet.mutation, Weary: pet.weary, Dominant: pet.dominant, Pending: data.pending });
  console.log('Stats:', JSON.stringify(pet.stats));
  if (pet.graveyard.length) { console.log('\nHall of fame:'); console.table(pet.graveyard.slice().reverse().map(g => ({ gen: g.gen, kind: g.kind, level: g.level, born: g.born, ended: g.ended, days: g.days, km: g.km, top: (g.topDisciplines || []).join(' / ') }))) }
  console.log('\nWritten here: preview2-small.svg, preview2-medium-a.svg, preview2-medium-b.svg, preview2-large.svg, hall-of-fame.html (open them in the browser).');
  let wait = 0;
  if (data.error) console.log('\nPaused: ' + data.error + ' Nothing was lost; the progress is saved.');
  if (data.pending) { console.log('\nThe history is not fully loaded yet. Run the same command again later (it continues where it stopped), or use --loop.'); wait = 0 }
  const st = api.limiter && api.limiter.status();
  if (st) console.log('Requests: ' + st.usedThisRun + ' this run, ' + st.usedLastHour + ' in the last hour' + (st.blockedUntil ? ', paused until ' + stamp(st.blockedUntil) : ''));
  if (st && st.blockedUntil) wait = Math.max(wait, st.blockedUntil - Date.now() + 60000);
  return { pending: data.pending, wait };
}

(async () => {
  if (has('reset') && fs.existsSync(CHECKPOINT)) { fs.unlinkSync(CHECKPOINT); console.log('Checkpoint deleted.') }
  const key = has('demo') ? '' : await askKey();
  if (!has('demo') && !key) { console.error('Set GARMIN_API_KEY or run in an interactive terminal.'); process.exit(1) }
  const loop = process.argv.find(x => x === '--loop' || x.startsWith('--loop='));
  const minutes = loop && loop.includes('=') ? Number(loop.split('=')[1]) || 10 : 10;
  for (;;) {
    let res;
    try { res = await once(key) } catch (e0) {
      let e = e0;
      if (e.status === 429 && !(e instanceof RateLimitError)) e = new RateLimitError('Garmin answered HTTP 429 (too many requests). Pausing for at least an hour; the progress is saved.', Date.now() + 3600000);
      if (e instanceof RateLimitError) { console.log('\nPaused: ' + e.message); res = { pending: true, wait: Math.max(minutes * 60000, e.until ? e.until - Date.now() + 60000 : 0) } }
      else throw e;
    }
    if (!loop || !res.pending) break;
    const wait = Math.max(res.wait, minutes * 60000);
    console.log('\nWaiting ' + Math.round(wait / 60000) + ' minutes before the next batch (Ctrl+C to stop; the progress is saved)...');
    await sleepMs(wait);
  }
})().catch(e => { console.error('\nError:', e.message); process.exit(1) });
