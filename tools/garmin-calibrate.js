// Calibrates the runpet v2 rules with YOUR last 52 weeks. Computer only (Node 18+).
// Usage: node tools/garmin-calibrate.js
//
// PRIVACY: it prints only aggregated numbers (percentiles, counts per threshold, weekly totals). It never prints dates,
// names, places, ids or the key, and it saves nothing. The key is read from GARMIN_API_KEY or typed hidden.
//
// It answers: how big is a "normal" activity load per sport, how many days would be active with each effort floor,
// and what the personal baseline / soft cap of section 4 of DESIGN-v2.md would be for you.
const BASE = 'https://personal.connectapi.garmin.com';
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) };
const today = new Date().toISOString().slice(0, 10);
const WEEKS = 52, WINDOW = 14;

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

const pct = (arr, p) => { if (!arr.length) return '-'; const s = arr.slice().sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))].toFixed(1) };
const sum = a => a.reduce((x, y) => x + y, 0);
const avg = a => a.length ? sum(a) / a.length : 0;

// Pure analysis, so it can be tested without the network. acts: [{date, key, minutes, km, load, avgHR, maxHR, anaerobic}]
function analyze(acts, maxHr, endDate) {
  const out = [];
  const byKey = {};
  acts.forEach(a => (byKey[a.key] = byKey[a.key] || []).push(a));
  out.push('Per sport (count | minutes p10/p50/p90 | training load p10/p50/p90 | average HR p10/p50/p90 | max HR p95):');
  Object.entries(byKey).sort((a, b) => b[1].length - a[1].length).forEach(([k, l]) => {
    const m = l.map(a => a.minutes), t = l.filter(a => a.load != null).map(a => a.load);
    const hr = l.filter(a => typeof a.avgHR === 'number').map(a => a.avgHR), mx = l.filter(a => typeof a.maxHR === 'number').map(a => a.maxHR);
    out.push('  ' + k.padEnd(22) + String(l.length).padEnd(5) + '| ' + [10, 50, 90].map(p => pct(m, p)).join('/') + ' | ' + [10, 50, 90].map(p => pct(t, p)).join('/') + ' | ' + [10, 50, 90].map(p => pct(hr, p)).join('/') + ' | ' + pct(mx, 95));
  });

  const days = {};
  acts.forEach(a => { const d = days[a.date] = days[a.date] || { load: 0, peak: false, n: 0 }; d.load += a.load || 0; d.n++;
    if (a.anaerobic >= 1 || (maxHr && a.maxHR >= 0.95 * maxHr)) d.peak = true });
  const dl = Object.values(days);
  out.push('\nDays with at least one counted activity: ' + dl.length + ' of ' + WEEKS * 7);
  out.push('Daily total training load p10/p25/p50/p75/p90: ' + [10, 25, 50, 75, 90].map(p => pct(dl.map(d => d.load), p)).join(' / '));
  out.push('Days with a short real peak (anaerobic effect >= 1 or max HR >= 95% of your max): ' + dl.filter(d => d.peak).length);
  out.push('Active days for each candidate effort floor (daily load, or a peak):');
  [10, 20, 30, 40, 60, 80].forEach(f => out.push('  floor ' + String(f).padEnd(3) + '-> ' + dl.filter(d => d.load >= f || d.peak).length + ' active days'));

  const weeks = Array.from({ length: WEEKS }, () => ({ km: 0, load: 0 }));
  acts.forEach(a => { const i = Math.floor((new Date(endDate) - new Date(a.date)) / 864e5 / 7); if (i >= 0 && i < WEEKS) { weeks[i].km += a.km; weeks[i].load += a.load || 0 } });
  const km = weeks.map(w => w.km), ld = weeks.map(w => w.load);
  const baseKm = avg(km), chronicKm = avg(km.slice(0, 4));
  let best4 = 0; for (let i = 0; i + 4 <= km.length; i++) best4 = Math.max(best4, avg(km.slice(i, i + 4)));
  const cap = Math.max(1.25 * baseKm, 1.10 * best4);
  out.push('\nWeekly km, last ' + WEEKS + ' weeks: average ' + baseKm.toFixed(0) + ' | median ' + pct(km, 50) + ' | p90 ' + pct(km, 90) + ' | max ' + pct(km, 100));
  out.push('Chronic (last 4 weeks): ' + chronicKm.toFixed(0) + ' km | best 4-week block: ' + best4.toFixed(0) + ' km');
  out.push('Soft cap by the proposed rule: ' + cap.toFixed(0) + ' km/week -> your chronic is ' + (chronicKm / cap * 100).toFixed(0) + '% of it');
  out.push('Weekly training load: average ' + avg(ld).toFixed(0) + ' | p90 ' + pct(ld, 90));
  out.push('Weeks at >= 80% of your average (constancy): ' + km.filter(v => v >= 0.8 * baseKm).length + ' of ' + WEEKS);
  return out.join('\n');
}

async function main() {
  const key = await askKey();
  if (!key) { console.error('Set GARMIN_API_KEY or run in an interactive terminal.'); process.exit(1) }
  const tr = await fetch(BASE + '/personalapitoken-service/personal-api/personal-api-key/token', { method: 'POST', headers: { Authorization: 'ApiKey ' + key } });
  if (!tr.ok) { console.error('Token: HTTP', tr.status); process.exit(1) }
  const jwt = (await tr.text()).trim();
  const get = async p => { const r = await fetch(BASE + p, { headers: { Authorization: 'Bearer ' + jwt } }); return r.ok ? r.json() : null };

  let maxHr = 0;
  const zones = await get('/biometric-service/heartRateZones/v2');
  if (Array.isArray(zones)) maxHr = Math.max(0, ...zones.map(z => z.maxHeartRateUsed || 0));
  const zoneLines = (Array.isArray(zones) ? zones : []).map(z => '  zones for sport ' + String(z.sport) + ': resting ' + z.restingHeartRateUsed + ', max ' + z.maxHeartRateUsed + ', lactate threshold ' + z.lactateThresholdHeartRateUsed + ', zone 2 floor ' + z.zone2Floor);

  const acts = [];
  const start = addDays(today, -WEEKS * 7);
  for (let from = start; from <= today; from = addDays(from, WINDOW + 1)) {
    const to = addDays(from, WINDOW) > today ? today : addDays(from, WINDOW);
    const list = await get('/activitylist-service/activities/search/activities?startDate=' + from + '&endDate=' + to + '&limit=99');
    (Array.isArray(list) ? list : []).forEach(a => acts.push({
      date: String(a.startTimeLocal || '').slice(0, 10), key: (a.activityType && a.activityType.typeKey) || 'other',
      minutes: (a.duration || 0) / 60, km: (a.distance || 0) / 1000, load: typeof a.activityTrainingLoad === 'number' ? a.activityTrainingLoad : null,
      avgHR: a.averageHR, maxHR: a.maxHR, anaerobic: a.anaerobicTrainingEffect }));
    await new Promise(r => setTimeout(r, 200));
  }
  console.log('Activities read: ' + acts.length + ' | max heart rate known: ' + (maxHr ? 'yes' : 'no') + '\n');
  if (zoneLines.length) console.log('Heart rate zones Garmin keeps per sport:\n' + zoneLines.join('\n') + '\n');
  console.log(analyze(acts, maxHr, today));
  console.log('\nDone. Nothing was saved. Paste this output in the chat (aggregated numbers only).');
}
if (require.main === module) main().catch(e => { console.error('Error:', e.message); process.exit(1) });
module.exports = { analyze };
