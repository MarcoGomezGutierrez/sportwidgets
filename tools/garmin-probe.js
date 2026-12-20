// Probes which Garmin Personal API data you can read, to design runpet v2. Computer only (Node 18+).
// Usage: node tools/garmin-probe.js
//
// PRIVACY: it prints only HTTP status codes, counts and FIELD NAMES with their type. It never prints values,
// except the activity typeKeys (a public reference list). The key is read from GARMIN_API_KEY or typed hidden;
// it is never written to disk. Nothing is saved.
//
// What it answers:
//  1. Is there a stable user id we can use as a seed? (JWT claim names, activity owner fields, profile fields)
//  2. Which sports (typeKeys) does Garmin define, and which ones do you actually have?
//  3. Are sleep, Body Battery, HRV, stress, SpO2, VO2 max and resting heart rate available for your account?
const BASE = 'https://personal.connectapi.garmin.com';
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) };
const today = new Date().toISOString().slice(0, 10);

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

// Describes the shape of a JSON value: field names + types, never values.
function shape(v, depth) {
  depth = depth == null ? 2 : depth;
  if (Array.isArray(v)) return v.length ? '[' + v.length + ' x ' + shape(v[0], depth) + ']' : '[]';
  if (v === null) return 'null';
  if (typeof v === 'object') {
    if (depth <= 0) return '{' + Object.keys(v).length + ' fields}';
    return '{' + Object.entries(v).map(([k, x]) => k + ':' + shape(x, depth - 1)).join(', ') + '}';
  }
  return typeof v;
}
const ID_LIKE = /(^|[a-z])(id|ids)$|owner|userprofile|profileid|displayname|uuid|guid|userid|sub$/i;
function idCandidates(v, path, out, depth) {
  if (v === null || typeof v !== 'object' || depth > 3) return out;
  if (Array.isArray(v)) { if (v.length) idCandidates(v[0], path + '[]', out, depth + 1); return out }
  for (const [k, x] of Object.entries(v)) {
    if (ID_LIKE.test(k) && (typeof x === 'number' || typeof x === 'string')) out.push(path + '.' + k + ' (' + typeof x + ')');
    else if (x && typeof x === 'object') idCandidates(x, path + '.' + k, out, depth + 1);
  }
  return out;
}
function jwtClaims(token) {
  try { const p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(Buffer.from(p, 'base64').toString('utf8')) } catch (e) { return null }
}

async function main() {
  const key = await askKey();
  if (!key) throw new Error('No key. In PowerShell: $k = Read-Host "Garmin key" -AsSecureString; $env:GARMIN_API_KEY = [System.Net.NetworkCredential]::new("", $k).Password; node tools/garmin-probe.js; Remove-Item Env:GARMIN_API_KEY');
  const tr = await fetch(BASE + '/personalapitoken-service/personal-api/personal-api-key/token', { method: 'POST', headers: { Authorization: 'ApiKey ' + key } });
  const token = (await tr.text()).trim();
  if (!tr.ok) throw new Error('Token request failed: HTTP ' + tr.status);
  console.log('Token: HTTP', tr.status);

  console.log('\n[1] JWT claim names (values hidden):');
  const claims = jwtClaims(token);
  if (claims) { for (const [k, v] of Object.entries(claims)) console.log('   ', k.padEnd(14), typeof v === 'object' ? 'object' : typeof v + (typeof v === 'string' ? ' (' + String(v).length + ' chars)' : '')) }
  else console.log('    not a decodable JWT');

  const ids = [];
  if (claims) Object.entries(claims).forEach(([k, v]) => { if (ID_LIKE.test(k) && (typeof v === 'string' || typeof v === 'number')) ids.push('jwt.' + k + ' (' + typeof v + ')') });
  const call = async (label, path) => {
    const r = await fetch(BASE + path, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
    let body = null; try { body = await r.json() } catch (e) {}
    return { label, status: r.status, body };
  };
  const from7 = addDays(today, -7), from30 = addDays(today, -30);
  const tests = [
    ['profile settings', '/userprofile-service/userprofile/settings'],
    ['activity types', '/activity-service/activity/activityTypes/simple'],
    ['activities (last 5)', '/activitylist-service/activities/search/activities?start=0&limit=5'],
    ['activities (last 99)', '/activitylist-service/activities/search/activities?start=0&limit=99'],
    ['sleep summaries (7 d)', '/sleep-service/sleep/dailySleepSummariesByDate?startDate=' + from7 + '&endDate=' + today],
    ['sleep (yesterday)', '/sleep-service/sleep/dailySleep?date=' + addDays(today, -1)],
    ['body battery (7 d)', '/wellness-service/wellness/bodyBattery/reports/daily?startDate=' + from7 + '&endDate=' + today],
    ['HRV summaries (7 d)', '/hrv-service/hrv/daily/' + from7 + '/' + today],
    ['stress (7 d)', '/usersummary-service/stats/stress/daily/' + from7 + '/' + today],
    ['daily summaries (7 d)', '/usersummary-service/v2/dailysummaries?startDate=' + from7 + '&endDate=' + today],
    ['heart rate (yesterday)', '/wellness-service/wellness/dailyHeartRate?date=' + addDays(today, -1)],
    ['SpO2 (yesterday)', '/wellness-service/wellness/daily/spo2acclimation/' + addDays(today, -1)],
    ['VO2 max (30 d)', '/metrics-service/metrics/maxmet/daily/' + from30 + '/' + today],
    ['fitness age', '/fitnessage-service/fitnessage/v2/' + today]
  ];
  const results = {};
  console.log('\n[2] Endpoints (status and field names; no values):');
  for (const [label, path] of tests) {
    try {
      const r = await call(label, path); results[label] = r;
      console.log('\n  ' + label.padEnd(24), 'HTTP', r.status);
      if (r.status === 200 && r.body != null) {
        if (label === 'activity types') console.log('     entries:', Array.isArray(r.body) ? r.body.length : '?', ' fields:', shape(Array.isArray(r.body) ? r.body[0] : r.body, 1));
        else console.log('     ' + shape(r.body, 2).slice(0, 900));
        idCandidates(r.body, label, ids, 0);
      }
    } catch (e) { console.log('\n  ' + label.padEnd(24), 'ERROR', e.message) }
    await new Promise(r => setTimeout(r, 250));
  }

  console.log('\n[3] Stable id candidates (names only, values hidden):');
  console.log(ids.length ? ids.map(x => '    ' + x).join('\n') : '    none found');

  const types = results['activity types'];
  if (types && types.status === 200 && Array.isArray(types.body)) {
    console.log('\n[4] Garmin activity typeKeys (' + types.body.length + ', public reference data):');
    console.log('   ', types.body.map(t => typeof t === 'string' ? t : (t.typeKey || t.key)).filter(Boolean).sort().join(', '));
  }
  const acts = results['activities (last 5)'];
  if (acts && acts.status === 200 && Array.isArray(acts.body) && acts.body[0]) {
    const a = acts.body[0];
    console.log('\n[5] Activity fields that could measure intensity (present = yes):');
    for (const f of ['averageHR', 'maxHR', 'calories', 'elevationGain', 'avgSpeed', 'maxSpeed', 'aerobicTrainingEffect', 'anaerobicTrainingEffect', 'activityTrainingLoad', 'steps', 'avgPower', 'vO2MaxValue', 'startTimeGMT', 'startTimeLocal', 'timeZoneId', 'locationName', 'poolLength', 'activeSets', 'totalSets', 'totalReps'])
      console.log('   ', f.padEnd(26), f in a ? 'yes' : 'no');
  }
  const recent = results['activities (last 99)'];
  if (recent && recent.status === 200 && Array.isArray(recent.body)) {
    const by = {}; recent.body.forEach(a => { const t = a.activityType || {}, k = (t.typeKey || '?') + ' (parent ' + t.parentTypeId + ')'; by[k] = (by[k] || 0) + 1 });
    console.log('\n[6] Sports in your last ' + recent.body.length + ' activities (typeKey, parent type id: count):');
    Object.entries(by).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log('   ', k + ':', n));
  }

  // [7] Is the id stable? Only yes/no answers, no values.
  console.log('\n[7] Seed id checks (yes/no only):');
  const first = (o, k) => { const f = x => { if (!x || typeof x !== 'object') return undefined; if (k in x) return x[k]; for (const v of Object.values(x)) { const r = f(Array.isArray(v) ? v[0] : v); if (r !== undefined) return r } }; return f(o) };
  const owner = acts && acts.body && acts.body[0] && acts.body[0].ownerId;
  const pks = [['sleep summaries (7 d)', 'userProfilePK'], ['heart rate (yesterday)', 'userProfilePK'], ['HRV summaries (7 d)', 'userProfilePk'], ['daily summaries (7 d)', 'userProfilePk']]
    .map(([l, k]) => ({ l, v: results[l] && results[l].status === 200 ? first(results[l].body, k) : undefined }));
  console.log('    activities[].ownerId present:', owner != null ? 'yes' : 'no');
  pks.forEach(p => console.log('    ' + p.l.padEnd(24), 'profile pk present:', p.v != null ? 'yes' : 'no', '| equals ownerId:', p.v != null && owner != null ? (String(p.v) === String(owner) ? 'YES' : 'NO') : 'n/a'));
  const tr2 = await fetch(BASE + '/personalapitoken-service/personal-api/personal-api-key/token', { method: 'POST', headers: { Authorization: 'ApiKey ' + key } });
  const c2 = jwtClaims((await tr2.text()).trim());
  console.log('    second token has the same garmin_guid:', claims && c2 && claims.garmin_guid ? (claims.garmin_guid === c2.garmin_guid ? 'YES' : 'NO') : 'n/a', '| jti (token id) differs:', claims && c2 ? (claims.jti !== c2.jti ? 'yes (expected)' : 'no') : 'n/a');
  // [8] How Garmin itself judges sleep and recovery. Field names, plus how many times each text LABEL appears
  // (e.g. a quality class). Numbers, times and heart rates are never printed.
  console.log('\n[8] Garmin own judgement of sleep and recovery (last 28 days; field names and label counts only):');
  const from28 = addDays(today, -28);
  const LABEL = /^[A-Z][A-Z0-9_]{2,}$/;
  const sets = [
    ['sleep', '/sleep-service/sleep/dailySleepSummariesByDate?startDate=' + from28 + '&endDate=' + today, d => [['sleepScores', d.sleepScores, 4], ['sleepNeed', d.sleepNeed, 2], ['nextSleepNeed', d.nextSleepNeed, 2]]],
    ['HRV', '/hrv-service/hrv/daily/' + from28 + '/' + today, d => [['baseline', d.baseline, 2]]],
    ['body battery', '/wellness-service/wellness/bodyBattery/reports/daily?startDate=' + from28 + '&endDate=' + today, d => [['bodyBatteryDynamicFeedbackEvent', d.bodyBatteryDynamicFeedbackEvent, 2], ['endOfDayBodyBatteryDynamicFeedbackEvent', d.endOfDayBodyBatteryDynamicFeedbackEvent, 2]]]
  ];
  for (const [name, path, parts] of sets) {
    try {
      const r = await call(name, path);
      console.log('\n  ' + name + ': HTTP ' + r.status);
      if (r.status !== 200 || r.body == null) continue;
      const list = Array.isArray(r.body) ? r.body : (r.body.hrvSummaries || r.body.data || [r.body]);
      console.log('    days returned:', list.length);
      if (list[0]) parts(list[0]).forEach(([label, v, depth]) => { if (v != null) console.log('    ' + label + ': ' + shape(v, depth).slice(0, 700)) });
      const counts = {};
      const leaves = (v, p, depth) => {
        if (v === null || depth > 6) return;
        if (Array.isArray(v)) { v.slice(0, 3).forEach(x => leaves(x, p + '[]', depth + 1)); return }
        if (typeof v === 'object') { for (const [k, x] of Object.entries(v)) leaves(x, p ? p + '.' + k : k, depth + 1); return }
        if (typeof v === 'string' && LABEL.test(v)) { const c = counts[p] || (counts[p] = {}); c[v] = (c[v] || 0) + 1 }
      };
      list.forEach(day => leaves(day, '', 0));
      for (const [p, c] of Object.entries(counts)) {
        const keys = Object.keys(c);
        console.log('    label ' + p + ':', keys.length <= 12 ? keys.map(k => k + ' x' + c[k]).join(', ') : keys.length + ' different labels');
      }
    } catch (e) { console.log('  ' + name + ': ERROR', e.message) }
    await new Promise(r => setTimeout(r, 250));
  }
  // [9] Effort signals, to design "what is an active day". Counts only, never the values themselves.
  console.log('\n[9] Effort signals in your last 99 activities (counts only):');
  const list99 = recent && recent.status === 200 && Array.isArray(recent.body) ? recent.body : [];
  const has = v => typeof v === 'number' && !Number.isNaN(v);
  const n = (arr, f) => arr.filter(f).length;
  const groups = [['all', list99], ['strength', list99.filter(a => a.activityType && a.activityType.typeKey === 'strength_training')],
    ['shorter than 10 min', list99.filter(a => (a.duration || 0) < 600)], ['shorter than 3 min', list99.filter(a => (a.duration || 0) < 180)]];
  for (const [label, arr] of groups) {
    console.log('    ' + label.padEnd(20), 'activities:', String(arr.length).padEnd(3), '| aerobic TE present/>=1.0:', n(arr, a => has(a.aerobicTrainingEffect)) + '/' + n(arr, a => a.aerobicTrainingEffect >= 1),
      '| anaerobic TE >=1.0:', n(arr, a => a.anaerobicTrainingEffect >= 1), '| training load present:', n(arr, a => has(a.activityTrainingLoad)), '| avg HR present:', n(arr, a => has(a.averageHR)));
  }
  const ev = {}; list99.forEach(a => { const k = (a.eventType && a.eventType.typeKey) || 'none'; ev[k] = (ev[k] || 0) + 1 });
  console.log('    event types (training, race...):', Object.entries(ev).map(([k, c]) => k + ' x' + c).join(', ') || 'none');
  const ds = results['daily summaries (7 d)'];
  if (ds && ds.status === 200 && ds.body && Array.isArray(ds.body.data) && ds.body.data[0]) console.log('    daily intensity minutes fields:', shape(ds.body.data[0].intensityMinutes, 2));
  try { const z = await call('heart rate zones', '/biometric-service/heartRateZones/v2'); console.log('    heart rate zones: HTTP', z.status, z.status === 200 ? shape(z.body, 2).slice(0, 500) : '') } catch (e) { console.log('    heart rate zones: ERROR', e.message) }

  console.log('\nDone. Nothing was saved. Paste this output in the chat (it has no personal values) to continue the design.');
}
main().catch(e => { console.error('Error:', e.message); process.exit(1) });
