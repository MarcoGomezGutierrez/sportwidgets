// runpet engine v2 (phase 1 integration). Pure and incremental like runpet-engine.js, but for every sport.
// NOT wired into the widget yet: runpet.js still uses the v1 engine. See DESIGN-v2.md.
//
// What changed from v1:
// - Activities are generic: { date, typeKey, minutes, km?, load?, avgHR?, maxHR?, anaerobic?, start? } (see runpet-effort.js).
// - The pet gains 6 stats (strength, speed, endurance, agility, aqua, mind) and a discipline profile (effort per typeKey).
// - XP comes from the WEEKLY effort of the user (personal soft cap, compressed volume, constancy and progress bonuses).
//   Each day pays its share of the week at a smooth rate (so Monday does not pay more than Saturday); when the week closes the
//   exact weekly total f(week) is settled. Everything is stored in the state, so chunked advance equals a full run.
// - Counters for the look: sickDays, criticalDays (mutation) and tiredDays (sleepy nights rated POOR by Garmin).
// - Level 50 = glory: shown that day; at the day change the pet goes to the hall and an heir is born with 25% of its stats.
// - Death works as in v1; the next pet inherits 10% of the stats and 10% of the XP.
const F = require('./runpet-effort.js');
const V1 = require('./runpet-engine.js');
const { xpForLevel, levelFromXp, formFromLevel, addDays, diffDays } = V1;
const STATS = F.STATS;

const CFG = {
  // Health: an idle day costs nothing, from the 2nd idle day it drops 100/(D-1) per day, so a pet at full health dies on idle day D.
  // D = deathDaysBase at level 1 up to deathDaysBase + deathDaysExtra at level 50 (more level = more endurance).
  deathDaysBase: 10, deathDaysExtra: 4,
  // An active day restores between healthGainMin (a short walk, effort = activeFloor) and healthGainMax (effort >= healthGainFullAt).
  // One decent session a week keeps the pet alive; only walks leave it slowly losing health (about 4 weeks to die).
  healthGainMin: 40, healthGainMax: 60, healthGainFullAt: 80,
  // After a death the pet stays dead until you are active on reviveDays days within reviveWindow days (then the heir is born).
  reviveDays: 3, reviveWindow: 7,
  sickXpLoss: 0.02,        // fraction of XP lost per day while sick or critical (floored at the last reached form)
  sleepyXpFactor: 0.9,     // XP multiplier on a day after a POOR night (never zero)
  inheritStatsDeath: 0.10, inheritXpDeath: 0.10,
  inheritStatsGlory: 0.25, inheritXpGlory: 0,   // open decision: the heir of a glorious pet starts at level 1 with 25% of the stats
  mutationDays: 25,        // mutation = 1 - exp(-(sickDays + 2 criticalDays) / mutationDays)
  weariDays: 20,           // weary = 1 - exp(-tiredDays / weariDays)
  weeksKept: 60, graveKept: 300,   // caps so the checkpoint never grows without limit
};

const deathDays = (L, cfg) => (cfg || CFG).deathDaysBase + Math.round((cfg || CFG).deathDaysExtra * (L - 1) / 49);
const healthGainOf = (effort, cfg) => { const t = Math.max(0, Math.min(1, (effort - F.CFG.activeFloor) / (cfg.healthGainFullAt - F.CFG.activeFloor))); return cfg.healthGainMin + (cfg.healthGainMax - cfg.healthGainMin) * t };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const zeroStats = () => { const o = {}; STATS.forEach(s => { o[s] = 0 }); return o };
const scale = (stats, f) => { const o = {}; STATS.forEach(s => { o[s] = stats[s] * f }); return o };
function newPet(born, gen, xp, stats) {
  return { born, gen, xp, stats: stats || zeroStats(), km: 0, activeDays: 0, disc: {}, streak: 0, idle: 0, health: 100, dead: false, diedOn: null,
    weekPts: 0, weekPaid: 0, revive: [], gloryDay: null, gloryStart: null, sickDays: 0, criticalDays: 0, tiredDays: 0, sleepy: false };
}

// prior: optional weekly effort of the weeks BEFORE birth (oldest -> newest), so the personal baseline of someone who already
// trains is known from day one (the pet still ignores older activities).
function initState(birth, prior) {
  const mon = F.weekStart(birth), p = prior || [];
  const weeks = p.map((pts, i) => ({ wk: addDays(mon, -7 * (p.length - i)), pts }));
  return { next: birth, weekKey: null, weekPts: 0, weeks, pet: newPet(birth, 1, 0), graveyard: [] };
}

function snapshot(pet, kind, ended) {
  const level = levelFromXp(pet.xp);
  const disc = Object.entries(pet.disc).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);
  const stats = {}; STATS.forEach(s => { stats[s] = Math.round(pet.stats[s]) });
  return { kind, born: pet.born, ended, gen: pet.gen, level, form: formFromLevel(level), xp: Math.round(pet.xp), km: Math.round(pet.km * 10) / 10,
    activeDays: pet.activeDays, days: diffDays(pet.born, ended), stats, sickDays: pet.sickDays, criticalDays: pet.criticalDays, tiredDays: pet.tiredDays,
    topDisciplines: disc, gloryStart: pet.gloryStart };
}

// activities: see header. opts: { profile (from profileFromZones), sleepPoor:['YYYY-MM-DD',...], pauses:[{from,to}], cfg }
function advance(state, activities, toDate, opts) {
  opts = opts || {};
  const cfg = Object.assign({}, CFG, opts.cfg || {});
  const prof = opts.profile || null;
  const st = JSON.parse(JSON.stringify(state));
  if (toDate < st.next) return st;
  const sleepPoor = new Set(opts.sleepPoor || []);
  const pauses = opts.pauses || [];
  const inPause = d => pauses.some(p => d >= p.from && d <= p.to);
  const byDay = {};
  activities.forEach(a => { if (a.date >= st.next && a.date <= toDate) (byDay[a.date] = byDay[a.date] || []).push(a) });
  let pet = st.pet;
  const n = diffDays(st.next, toDate);

  for (let i = 0; i <= n; i++) {
    const d = addDays(st.next, i), wk = F.weekStart(d);

    // 1. The week of the user closes (user level, not pet level).
    if (st.weekKey !== wk) {
      if (st.weekKey !== null) {
        const hist = st.weeks.map(w => w.pts);
        if (!pet.dead && !pet.gloryDay && st.weekPts > 0 && pet.weekPts > 0) {
          const withBonus = F.weekXp(st.weekPts, hist), without = F.weekXp(st.weekPts, hist, { noDeloadBonus: true });
          const share = pet.weekPts / st.weekPts; // the pet only gets the part of the week it was alive for
          pet.xp += without.xp * share - pet.weekPaid + (withBonus.xp - without.xp) * share; // settlement + recovery bonus of a deload week
          if (levelFromXp(pet.xp) >= 50) { pet.gloryDay = d; pet.gloryStart = d }
        }
        pet.weekPts = 0; pet.weekPaid = 0;
        st.weeks.push({ wk: st.weekKey, pts: st.weekPts });
        for (let w = addDays(st.weekKey, 7); w < wk; w = addDays(w, 7)) st.weeks.push({ wk: w, pts: 0 }); // weeks without activity
        st.weeks = st.weeks.slice(-cfg.weeksKept);
      }
      st.weekKey = wk; st.weekPts = 0;
    }

    const acts = byDay[d] || [];
    const info = F.dayInfo(acts, prof);

    // 2. Death or glory ceremony ended the previous pet: an heir is born. After a death the pet stays dead until your next
    //    active day (otherwise a long break would fill the hall of fame with a new death every week).
    if (pet.dead && d > pet.diedOn && info.active) {
      pet.revive = (pet.revive || []).filter(x => diffDays(x, d) < cfg.reviveWindow).concat(d);
      if (pet.revive.length >= cfg.reviveDays) pet = newPet(d, pet.gen + 1, pet.xp * cfg.inheritXpDeath, scale(pet.stats, cfg.inheritStatsDeath));
    } else if (pet.gloryDay && d > pet.gloryDay) {
      st.graveyard.push(snapshot(pet, 'glory', pet.gloryDay));
      pet = newPet(d, pet.gen + 1, pet.xp * cfg.inheritXpGlory, scale(pet.stats, cfg.inheritStatsGlory));
    }

    // 3. What the user did today, and today's XP (difference of the weekly curve).
    const sleepy = sleepPoor.has(d);
    const hist = st.weeks.map(w => w.pts);
    st.weekPts += info.effort;
    // smooth rate: XP per point of the week as it looks now (never below your recent weekly habit, so early days are not overpaid)
    const projected = Math.max(st.weekPts, avg(hist.slice(-4)));
    const rate = projected > 0 ? F.weekXp(projected, hist, { noDeloadBonus: true }).xp / projected : 0;
    const effPts = info.effort * (sleepy ? cfg.sleepyXpFactor : 1);
    const dx = effPts * rate;

    if (pet.dead) continue;
    pet.sleepy = sleepy;
    if (sleepy) pet.tiredDays++;

    // 4. Totals and stats always grow; XP stops after glory (the pet is already complete).
    STATS.forEach(s => { pet.stats[s] += info.points[s] });
    acts.forEach(a => { if (F.family(a.typeKey)) { pet.km += a.km || 0; pet.disc[a.typeKey] = (pet.disc[a.typeKey] || 0) + F.effort(a, prof) } });

    if (info.active) {
      if (pet.idle >= 2) pet.streak = 0;
      pet.streak++; pet.idle = 0; pet.activeDays++;
      pet.health = Math.min(100, pet.health + healthGainOf(info.effort, cfg));
    } else if (!inPause(d)) {
      pet.idle++;
      if (pet.idle >= 2) {
        const L = levelFromXp(pet.xp), D = deathDays(L, cfg);
        pet.health -= 100 / (D - 1);
        if (pet.health < 67 && !pet.gloryDay) { const floor = xpForLevel(V1.FORM_START_LEVELS[formFromLevel(L) - 1]); pet.xp = Math.max(floor, pet.xp * (1 - cfg.sickXpLoss)) }
        if (pet.health <= 0.01) { pet.health = 0; pet.dead = true; pet.diedOn = d; st.graveyard.push(snapshot(pet, 'death', d)) }
        else if (pet.health < 34) pet.criticalDays++;
        else if (pet.health < 67) pet.sickDays++;
      }
    }
    if (!pet.dead && !pet.gloryDay) {
      pet.xp += dx; pet.weekPts += effPts; pet.weekPaid += dx;
      if (levelFromXp(pet.xp) >= 50) { pet.gloryDay = d; const last = acts.filter(a => a.start).map(a => a.start).sort().pop(); pet.gloryStart = last || d }
    }
  }
  st.pet = pet; st.next = addDays(toDate, 1);
  if (st.graveyard.length > cfg.graveKept) st.graveyard = st.graveyard.slice(-cfg.graveKept);
  return st;
}

const mutationOf = pet => 1 - Math.exp(-(pet.sickDays + 2 * pet.criticalDays) / CFG.mutationDays);
const wearyOf = pet => 1 - Math.exp(-pet.tiredDays / CFG.weariDays);

function summarize(state) {
  const pet = state.pet, L = levelFromXp(pet.xp), last = addDays(state.next, -1);
  const total = STATS.reduce((t, s) => t + pet.stats[s], 0) || 1;
  const stats = {}, share = {}; STATS.forEach(s => { stats[s] = Math.round(pet.stats[s]); share[s] = Math.round(pet.stats[s] / total * 100) / 100 });
  const dominant = STATS.slice().sort((a, b) => pet.stats[b] - pet.stats[a])[0];
  let mood = 'happy';
  if (pet.dead) mood = 'dead';
  else if (pet.gloryDay && pet.gloryDay === last) mood = 'glory';
  else if (pet.health < 34) mood = 'critical';
  else if (pet.health < 67) mood = pet.idle >= 2 ? 'sick' : 'recovering';
  else if (pet.idle >= 2) mood = 'worried';
  else if (pet.sleepy) mood = 'sleepy';
  return { born: pet.born, generation: pet.gen, creatures: state.graveyard.length + 1, level: L, form: formFromLevel(L), xp: Math.round(pet.xp * 10) / 10,
    xpToNext: L >= 50 ? null : Math.round((xpForLevel(L + 1) - pet.xp) * 10) / 10, stats, share, dominant, health: Math.round(pet.health),
    idleDays: pet.idle, streak: pet.streak, mood, km: Math.round(pet.km * 10) / 10, activeDays: pet.activeDays,
    sickDays: pet.sickDays, criticalDays: pet.criticalDays, tiredDays: pet.tiredDays,
    mutation: Math.round(mutationOf(pet) * 100) / 100, weary: Math.round(wearyOf(pet) * 100) / 100,
    dead: pet.dead, reviveCount: pet.dead ? (pet.revive || []).filter(x => diffDays(x, last) < CFG.reviveWindow).length : 0, reviveNeeded: CFG.reviveDays,
    glory: mood === 'glory', daysToDeath: deathDays(L), graveyard: state.graveyard };
}

// opts: { birth, today, prior, profile, sleepPoor, pauses, cfg }
function simulate(activities, opts) {
  return summarize(advance(initState(opts.birth, opts.prior), activities, opts.today, opts));
}
if (typeof module !== 'undefined') module.exports = { deathDays, healthGainOf, simulate, initState, advance, summarize, CFG, mutationOf, wearyOf };
