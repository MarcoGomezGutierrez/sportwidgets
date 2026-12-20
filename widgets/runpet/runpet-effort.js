// runpet v2, phase 1: effort, active day and weekly XP for ANY sport. Pure functions, no network, no storage.
// Not wired into runpet.js yet (see DESIGN-v2.md sections 4 and 12). Only Garmin English keys are used (typeKey), never texts.
//
// Activity input: { date:'YYYY-MM-DD', typeKey, minutes, load, avgHR, maxHR, anaerobic }  (load/avgHR/maxHR/anaerobic may be null)
// Profile input:  { restHr, maxHr }  (from the heart rate zones endpoint; may be missing)
const STATS = ['strength', 'speed', 'endurance', 'agility', 'aqua', 'mind'];

const CFG = {
  activeFloor: 20,        // effort of a day to count as active (about 7-10 minutes of beginner jogging)
  peakHrFraction: 0.95,   // a short peak counts as active if max HR reaches this fraction of your max
  peakAnaerobic: 1.0,     // ... or the anaerobic training effect reaches this
  defaultHrFactor: 0.8,   // when there is no heart rate data
  cyclingMaxScale: 0.95,  // cycling max HR is lower than running (195 vs 204 in a real account); used only when Garmin gives no cycling zones
  xpExponent: 0.7,        // volume compression: double load gives about 1.6x XP
  xpScale: 0.65,          // calibrated so 50 km/week reaches level 50 in about 2 years, like v1
  capOverBaseline: 1.25,  // soft cap = max(1.25 x 52-week average, 1.10 x best 4-week block, minCap)
  capOverBest4: 1.10,
  minCap: 450,            // so a beginner (empty history) has room to grow
  minBaseline: 300,
  excessShare: 0.2,       // points above the soft cap still count 20%
  constancyMax: 0.25, constancyWeeks: 12, constancyHold: 0.8,
  progressMax: 0.15, progressRate: 0.5,
  deloadMin: 0.5, deloadBonus: 0.05,
};

// Sport families. First match wins. base = effort per minute at your moderate intensity (running 10 min ~ 30, like Garmin load).
// Weights split the points among the 6 stats. Review by family; unknown sports use FALLBACK.
const IGNORED = new Set(['fall_detected', 'incident_detected', 'safety', 'assistance', 'track_me', 'stop_watch', 'steps', 'casual_walking',
  'transition_v2', 'bikeToRunTransition_v2', 'runToBikeTransition_v2', 'swimToBikeTransition_v2']);
const FAMILIES = [
  // motorized, air and low-effort sports come first so words like diving or cycling inside them do not match another family
  { name: 'low-effort', re: /golf|sky_diving|snowmobil|fishing|hunting|archery|driving|e_sport|horseback|flying|sky_diving|gliding|rc_drone|auto_racing|motorcycling|motocross|atv|overland|snowmobiling|boating|disc_golf|stop|para_sports/, base: 0.6, w: { mind: 6, agility: 2, endurance: 1 } },
  { name: 'running', trustLoad: true, hrSport: 'running', re: /running|run$|ultra_run|obstacle_run|canicross|wheelchair_push_run|skijoring/, base: 3.0, w: { endurance: 5, speed: 3, agility: 1, mind: 1 } },
  // Wrist heart rate is unreliable and low in strength work (a real gym session averages about 90 bpm), so it is ignored.
  { name: 'strength', ignoreHr: true, re: /^(strength_training|fitness_equipment|mobility)$/, base: 1.2, w: { strength: 6, endurance: 2, agility: 1, mind: 1 } },
  { name: 'cardio-gym', re: /^(hiit|indoor_cardio|jump_rope|stair_climbing|floor_climbing|elliptical)$/, base: 2.0, w: { endurance: 4, strength: 3, agility: 2, mind: 1 } },
  { name: 'cycling', hrSport: 'cycling', re: /cycling|biking|bmx|cyclocross|e_bike|enduro_mtb|ride$|hand_cycling/, base: 2.0, w: { endurance: 6, speed: 2, strength: 1, agility: 1 } },
  // Breath sports: a LOW heart rate is the goal (relaxing, holding the breath), so heart rate must not reduce the effort.
  { name: 'breath', ignoreHr: true, re: /apnea|diving|snorkel|breathwork/, base: 1.2, w: { mind: 5, aqua: 4, endurance: 1 } },
  { name: 'water', re: /swim|diving|apnea|snorkel|surf|paddl|rowing|kayak|sail|wake|water|rafting|kite|wind/, base: 2.0, w: { aqua: 6, endurance: 2, strength: 2 } },
  { name: 'walking', re: /^(walking|speed_walking|hiking|rucking|snow_shoe_ws|mountaineering|wheelchair_push_walk)$/, base: 1.2, w: { endurance: 6, strength: 2, mind: 2 } },
  { name: 'climbing', re: /climbing|bouldering/, base: 2.0, w: { strength: 5, agility: 3, mind: 2 } },
  { name: 'mind-body', ignoreHr: true, re: /^(yoga|pilates|meditation|breathwork)$/, base: 0.8, w: { mind: 6, agility: 3, strength: 1 } },
  { name: 'combat', re: /boxing|mixed_martial_arts/, base: 2.5, w: { strength: 3, speed: 3, agility: 3, endurance: 1 } },
  { name: 'ball-racket', re: /soccer|basketball|volleyball|rugby|football|hockey|lacrosse|cricket|baseball|softball|tennis|squash|badminton|pickleball|paddelball|racquet|racket|table_tennis|team_sports|ultimate/, base: 2.2, w: { agility: 4, speed: 3, endurance: 2, mind: 1 } },
  { name: 'dance', re: /^dance$/, base: 1.8, w: { agility: 5, endurance: 3, mind: 2 } },
  { name: 'snow-ice', re: /ski|snowboard|skating|snow|winter_sports/, base: 2.0, w: { agility: 4, endurance: 3, strength: 2, speed: 1 } },
];
const FALLBACK = { name: 'other', base: 1.2, w: { endurance: 3, mind: 2, strength: 1, agility: 1 } };

function family(typeKey) {
  if (IGNORED.has(typeKey)) return null;
  const k = String(typeKey || '');
  return FAMILIES.find(f => f.re.test(k)) || FALLBACK;
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const num = v => typeof v === 'number' && !Number.isNaN(v);

// Your heart rate reference for a sport. Garmin keeps separate zones per sport (running, cycling...), because the same effort gives
// a much lower heart rate on a bike. prof = { restHr, maxHr, bySport?: { running: {restHr,maxHr}, cycling: {...} } }.
function profileFor(prof, hrSport) {
  if (!prof) return null;
  const own = hrSport && prof.bySport && prof.bySport[hrSport];
  if (own && num(own.maxHr) && num(own.restHr)) return own;
  if (hrSport === 'cycling' && num(prof.maxHr)) return { restHr: prof.restHr, maxHr: prof.maxHr * CFG.cyclingMaxScale };
  return prof;
}
// Builds the profile from the heart rate zones endpoint (an array with one entry per sport). Only numbers are read.
function profileFromZones(zones) {
  const list = Array.isArray(zones) ? zones : [];
  const entry = z => ({ restHr: z.restingHeartRateUsed, maxHr: z.maxHeartRateUsed });
  const out = { restHr: null, maxHr: null, bySport: {} };
  list.forEach(z => { const k = String(z.sport || '').toLowerCase(); if (!num(z.maxHeartRateUsed) || !num(z.restingHeartRateUsed)) return;
    if (k === 'running' || k === 'cycling') out.bySport[k] = entry(z); else if (k === 'default' || !out.maxHr) { out.restHr = z.restingHeartRateUsed; out.maxHr = z.maxHeartRateUsed } });
  if (!num(out.maxHr) && out.bySport.running) { out.restHr = out.bySport.running.restHr; out.maxHr = out.bySport.running.maxHr }
  return out;
}

// Intensity relative to YOUR heart rate for that sport (1.0 = moderate, 70% of heart rate reserve).
function hrFactor(a, prof) {
  const f = family(a.typeKey);
  if (f && f.ignoreHr) return 1;
  const p = profileFor(prof, f && f.hrSport);
  if (num(a.avgHR) && p && num(p.restHr) && num(p.maxHr) && p.maxHr > p.restHr) {
    return clamp((a.avgHR - p.restHr) / (p.maxHr - p.restHr) / 0.7, 0.25, 1.4);
  }
  return CFG.defaultHrFactor;
}

// Garmin load is good for running but tiny for gym, bike or surf, so minutes x family x intensity is used as a floor.
// Very long sessions do not scale linearly: minutes above 120 count 40%.
const effMinutes = m => m <= 120 ? m : 120 + 0.4 * (m - 120);
function effort(a, prof) {
  const f = family(a.typeKey);
  if (!f) return 0;
  const floor = effMinutes(a.minutes || 0) * f.base * hrFactor(a, prof);
  // Running: Garmin load was checked against real data (10 min ~ 29, median run ~ 86), so it is trusted when present.
  if (f.trustLoad && num(a.load)) return a.load;
  return Math.max(num(a.load) ? a.load : 0, floor);
}

// Splits the effort of one activity among the 6 stats. A high anaerobic effect moves 30% of the weight to speed.
function statPoints(a, prof) {
  const f = family(a.typeKey), e = effort(a, prof), out = {};
  STATS.forEach(s => { out[s] = 0 });
  if (!f || e <= 0) return out;
  const w = Object.assign({}, f.w);
  if (num(a.anaerobic) && a.anaerobic >= CFG.peakAnaerobic) { const tot = sum(Object.values(w)); Object.keys(w).forEach(k => { w[k] *= 0.7 }); w.speed = (w.speed || 0) + tot * 0.3 }
  const tot = sum(Object.values(w));
  STATS.forEach(s => { out[s] = e * (w[s] || 0) / tot });
  return out;
}
function sum(a) { return a.reduce((x, y) => x + y, 0) }

// One day: all its activities together. Active = enough total effort, or a short real peak (the 100 m sprint).
function dayInfo(acts, prof) {
  const counted = acts.filter(a => family(a.typeKey));
  const eff = sum(counted.map(a => effort(a, prof)));
  const peak = counted.some(a => (num(a.anaerobic) && a.anaerobic >= CFG.peakAnaerobic) ||
    (num(a.maxHR) && (() => { const p = profileFor(prof, family(a.typeKey).hrSport); return p && num(p.maxHr) && a.maxHR >= CFG.peakHrFraction * p.maxHr })()));
  const points = {}; STATS.forEach(s => { points[s] = sum(counted.map(a => statPoints(a, prof)[s])) });
  return { effort: eff, peak, active: eff >= CFG.activeFloor || peak, points };
}

// ---- weekly XP ----
const weekStart = date => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10) };
function weeklyTotals(acts, prof) {
  const m = {};
  acts.forEach(a => { const k = weekStart(a.date); m[k] = (m[k] || 0) + effort(a, prof) });
  return m;
}

const avg = a => a.length ? sum(a) / a.length : 0;

// Consecutive weeks that "hold" the habit: >= 80% of your baseline, or one deload week (>= 50% of recent load) per 4 weeks.
function constancy(history, baseline) {
  let chain = 0; const recent = [];
  history.forEach((p, i) => {
    const chronic = avg(history.slice(Math.max(0, i - 4), i));
    const holds = p >= CFG.constancyHold * baseline;
    const deload = !holds && chronic > 0 && p >= CFG.deloadMin * chronic && recent.slice(-3).every(x => x !== 'deload');
    if (holds) { chain++; recent.push('hold') } else if (deload) { recent.push('deload') } else { chain = 0; recent.length = 0 }
  });
  return { chain, lastWasDeload: false };
}

// history: weekly points of the previous weeks, oldest -> newest (up to 52 used). points: this week's points.
// opts.noDeloadBonus: leave the recovery bonus out (the engine pays it once, when the week closes).
function weekXp(points, history, opts) {
  const h = history.slice(-52);
  const baseline = Math.max(avg(h), CFG.minBaseline);
  const chronic = avg(h.slice(-4));
  let best4 = 0; for (let i = 0; i + 4 <= h.length; i++) best4 = Math.max(best4, avg(h.slice(i, i + 4)));
  const cap = Math.max(CFG.capOverBaseline * baseline, CFG.capOverBest4 * best4, CFG.minCap);
  const counted = Math.min(points, cap) + CFG.excessShare * Math.max(0, points - cap);
  let xp = CFG.xpScale * Math.pow(counted, CFG.xpExponent);
  const chain = constancy(h, baseline).chain;
  const constancyBonus = CFG.constancyMax * Math.min(1, chain / CFG.constancyWeeks);
  const progressBonus = clamp((Math.min(chronic, cap) / baseline - 1) * CFG.progressRate, 0, CFG.progressMax);
  const deload = points < CFG.constancyHold * baseline && chronic > 0 && points >= CFG.deloadMin * chronic;
  xp *= 1 + constancyBonus + progressBonus + (deload && !(opts && opts.noDeloadBonus) ? CFG.deloadBonus : 0);
  return { xp, counted, cap, baseline, chronic, chain, constancyBonus, progressBonus, deload };
}

module.exports = { CFG, STATS, family, profileFor, profileFromZones, hrFactor, effort, statPoints, dayInfo, weekStart, weeklyTotals, constancy, weekXp };
