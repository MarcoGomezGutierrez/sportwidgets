// Runpet v2: evolving pet widget for Scriptable (iPhone). Garmin compatible.
// GENERATED FILE: do not edit. Edit the files in widgets/runpet/ and run: node tools/build-runpet.js --v2
// Parameter (optional): "layout,palette,birth"  e.g. a,arcade  or  b,paper,2026-01-01  or  a,arcade,first
const __modules = {};
function __define(name, factory) {
  const module = { exports: {} };
  factory(module, (p) => __modules[p.replace(/^\.\//, "").replace(/\.js$/, "")]);
  __modules[name] = module.exports;
}
function require(p) { return __modules[p.replace(/^\.\//, "").replace(/\.js$/, "")]; }

// ===== runpet-effort.js =====
__define("runpet-effort", function (module, require) {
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

});

// ===== runpet-icons.js =====
__define("runpet-icons", function (module, require) {
// Sport icons for the weekly chart: 9x9 pixel grids, one color. Sports are generalized to a few icons (all kinds of running share one,
// trail running has its own, every swimming style is one swimmer...). iconFor(typeKey) -> icon name or null for non-sports.
const F = require('./runpet-effort.js');

const ICONS = {
  run: ["....##...", "....##...", "..####...", ".#.##.#..", "...###...", "..##..#..", ".##...#..", "#.....##.", "........."],
  trail: [".........", ".........", "...#.....", "..###....", "..###.#..", ".#####.#.", ".#####.##", "#########", "#########"],
  walk: ["...##....", "...##....", "..####...", ".#.##.#..", ".#.##.#..", "...##....", "..#..#...", "..#..#...", ".##..##.."],
  bike: [".........", ".........", "..##..##.", "...#..#..", "...####..", ".##.#.##.", "#..###..#", "#..#.#..#", ".##...##."],
  swim: [".........", "..##.....", ".#..#.##.", "#....###.", ".....##..", ".........", ".##..##..", "#..##..##", "........."],
  strength: [".........", ".........", ".#.....#.", "###...###", "#########", "###...###", ".#.....#.", ".........", "........."],
  hiit: ["....###..", "...##....", "..##.....", ".#####...", "....##...", "...##....", "..##.....", ".#.......", "........."],
  mind: ["...###...", "...###...", "..#####..", ".#.###.#.", "#..###..#", ".#######.", "#########", ".#######.", "........."],
  water: ["....#....", "....##...", "....###..", "....####.", "....#####", "....#....", "#########", ".#######.", "#.#.#.#.#"],
  climb: ["..#####..", ".#..#..#.", "#...#...#", "....#....", "....#....", "....#....", "....#....", "....#....", "....#...."],
  ball: ["..#####..", ".#..#..#.", "#...#...#", "#########", "#...#...#", "#...#...#", ".#..#..#.", "..#####..", "........."],
  combat: [".........", "..#####..", "#.#######", "#.#######", "#.#.....#", "#.#######", "#.#######", "..#####..", "........."],
  snow: ["....#....", ".#..#..#.", "..#.#.#..", "...###...", "#########", "...###...", "..#.#.#..", ".#..#..#.", "....#...."],
  dance: ["....####.", "....#..#.", "....#..#.", "....#....", "....#....", "..###....", ".####....", "..##.....", "........."],
  breath: [".........", ".....#...", "....#.#.#", ".....#...", ".......#.", "..##.....", ".#..#....", ".#..#....", "..##....."],
  other: ["....#....", "....#....", "...###...", "#########", ".#######.", "..#####..", "..##.##..", ".##...##.", "........."]
};

// typeKey -> icon. Uses the sport families of runpet-effort.js, with two refinements: trail running and swimming.
const BY_FAMILY = { running: 'run', strength: 'strength', 'cardio-gym': 'hiit', cycling: 'bike', breath: 'breath', water: 'water', walking: 'walk',
  climbing: 'climb', 'mind-body': 'mind', combat: 'combat', 'ball-racket': 'ball', dance: 'dance', 'snow-ice': 'snow', 'low-effort': 'other', other: 'other' };
function iconFor(typeKey) {
  const fam = F.family(typeKey);
  if (!fam) return null; // not a sport (steps, fall detected...)
  const k = String(typeKey || '');
  if (fam.name === 'running' && /trail/.test(k)) return 'trail';
  if (fam.name === 'water' && /swim/.test(k)) return 'swim';
  return BY_FAMILY[fam.name] || 'other';
}
// The icons of one day, in the order the activities started, each icon once, at most `max`.
function dayIcons(list, max) {
  const out = [];
  list.slice().sort((a, b) => String(a.start || '').localeCompare(String(b.start || ''))).forEach(a => {
    const i = iconFor(a.typeKey);
    if (i && !out.includes(i)) out.push(i);
  });
  return out.slice(0, max || 3);
}
if (typeof module !== 'undefined') module.exports = { ICONS, iconFor, dayIcons, BY_FAMILY };

});

// ===== runpet-engine.js =====
__define("runpet-engine", function (module, require) {
// Runpet engine: pure functions (no network, no Scriptable APIs). Testable in Node, reusable in Scriptable.
// Input: a list of activities. Output: the pet state.
const FORM_START_LEVELS=[1,4,8,13,19,26,33,40,46,50]; // level at which each of the 10 forms begins
const CFG={
  inheritFraction:0.10,      // fraction of XP the next pet inherits after a death
  gymXp:6,                   // fixed XP per gym session (km-equivalent)
  minKm:1,                   // minimum km for a run to count
  healthGain:50,             // health restored by each active day
  sickXpLoss:0.02,           // fraction of XP lost per day while sick or critical
  paceBonusMax:0.25,         // max XP bonus for pace
  streakBonusMax:0.50,       // max XP bonus for streak
  fastRunPct:0.05,           // a run is "fast" if it is 5% faster than your usual pace
  speedTiers:[5,20,60],      // fast runs needed for speed tiers 1,2,3
  enduranceTiers:[100,400,1200], // total km needed for endurance tiers 1,2,3
  strengthTiers:[8,30,90],   // gym sessions needed for strength tiers 1,2,3
  weekCap:[[50,1],[100,0.5],[Infinity,0.2]], // per week: up to 50 km counts 100%, 50-100 km 50%, beyond 20%
  levelCoef:6.0              // curve difficulty: km-equivalents to reach level L = levelCoef * L^1.8
};
const xpForLevel=L=>CFG.levelCoef*Math.pow(L,1.8);
const levelFromXp=xp=>Math.max(1,Math.min(50,Math.floor(Math.pow(Math.max(xp,0)/CFG.levelCoef,1/1.8))));
const formFromLevel=L=>{let f=1;for(let i=0;i<FORM_START_LEVELS.length;i++)if(L>=FORM_START_LEVELS[i])f=i+1;return f};
const daysToDeath=L=>7+Math.round(3*(L-1)/49);
const addDays=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const diffDays=(a,b)=>Math.round((new Date(b+'T00:00:00Z')-new Date(a+'T00:00:00Z'))/864e5);
const mondayOf=s=>addDays(s,-((new Date(s+'T00:00:00Z').getUTCDay()+6)%7));
function effectiveKm(prev,add,cap){let xp=0,lower=0;for(const [up,rate] of cap){const seg=Math.max(0,Math.min(prev+add,up)-Math.max(prev,lower));xp+=seg*rate;lower=up}return xp}
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2};
const tierOf=(v,th)=>th.filter(x=>v>=x).length;
function newPet(born,xp){return{born,xp,weekKey:null,weekKm:0,km:0,fastRuns:0,gymSessions:0,streak:0,idle:0,health:100,dead:false,diedOn:null}}

// ---- Incremental API ----
// The state is plain JSON, so it can be stored (checkpoint) and advanced later with only the new days.
// state: {next:'YYYY-MM-DD' (first unprocessed day), pet, runs (last 56 days), graveyard}
function initState(birth){return{next:birth,pet:newPet(birth,0),runs:[],graveyard:[]}}

// Processes every day from state.next to toDate (inclusive) and returns a NEW state (the input is not modified).
// activities: [{date:'YYYY-MM-DD', type:'run'|'gym', km, minutes}] (dates outside the range are ignored)
// opts: {pauses:[{from,to}], cfg}
function advance(state,activities,toDate,opts){
  opts=opts||{};
  const cfg=Object.assign({},CFG,opts.cfg||{});
  const st=JSON.parse(JSON.stringify(state));
  if(toDate<st.next)return st;
  let pet=st.pet,runs=st.runs;const graveyard=st.graveyard; // runs: {date,pace,km}
  const byDay={};
  activities.forEach(a=>{if(a.date<st.next||a.date>toDate)return;
    const d=byDay[a.date]||(byDay[a.date]={km:0,minutes:0,gym:false});
    if(a.type==='gym')d.gym=true;else{d.km+=a.km||0;d.minutes+=a.minutes||0}});
  const pauses=opts.pauses||[];
  const inPause=d=>pauses.some(p=>d>=p.from&&d<=p.to);
  const n=diffDays(st.next,toDate);
  for(let i=0;i<=n;i++){
    const d=addDays(st.next,i);
    if(pet.dead&&d>pet.diedOn){pet=newPet(d,graveyard[graveyard.length-1].xp*cfg.inheritFraction);runs=[]}
    if(pet.dead)continue;
    runs=runs.filter(r=>diffDays(r.date,d)<=56); // only the last 8 weeks matter for the pace baseline
    const day=byDay[d]||{km:0,minutes:0,gym:false};
    const active=day.km>=cfg.minKm||day.gym;
    if(active){
      if(pet.idle>=2)pet.streak=0;
      pet.streak++;pet.idle=0;
      let xp=0;
      if(day.km>=cfg.minKm){
        const basePace=median(runs.filter(r=>r.pace).map(r=>r.pace));
        let bonus=0;
        if(day.minutes>0&&basePace){const pace=day.minutes/day.km,rel=(basePace-pace)/basePace;
          bonus=Math.max(0,Math.min(cfg.paceBonusMax,rel*2));
          if(rel>=cfg.fastRunPct)pet.fastRuns++}
        const wk=mondayOf(d);if(pet.weekKey!==wk){pet.weekKey=wk;pet.weekKm=0}
        xp+=effectiveKm(pet.weekKm,day.km,cfg.weekCap)*(1+bonus);pet.weekKm+=day.km;pet.km+=day.km;
        runs.push({date:d,pace:day.minutes>0?day.minutes/day.km:null,km:day.km});
      }
      if(day.gym){xp+=cfg.gymXp;pet.gymSessions++}
      xp*=1+Math.min(cfg.streakBonusMax,0.05*(pet.streak-1));
      pet.xp+=xp;pet.health=Math.min(100,pet.health+cfg.healthGain);
    }else if(!inPause(d)){
      pet.idle++;
      if(pet.idle>=2){ // phases always start on the 2nd idle day; higher level = slower decay
        const L=levelFromXp(pet.xp),D=daysToDeath(L);
        pet.health-=100/(D-1);
        if(pet.health<67){const floor=xpForLevel(FORM_START_LEVELS[formFromLevel(L)-1]);pet.xp=Math.max(floor,pet.xp*(1-cfg.sickXpLoss))}
        if(pet.health<=0.01){pet.health=0;pet.dead=true;pet.diedOn=d;
          const L2=levelFromXp(pet.xp);
          graveyard.push({born:pet.born,died:d,level:L2,form:formFromLevel(L2),xp:pet.xp,km:pet.km,days:diffDays(pet.born,d)})}
      }
    }
  }
  st.pet=pet;st.runs=runs;st.next=addDays(toDate,1);
  return st;
}

// Turns a state into the public pet description used by the widgets.
function summarize(state,cfgOverride){
  const cfg=Object.assign({},CFG,cfgOverride||{});
  const pet=state.pet,graveyard=state.graveyard;
  const L=levelFromXp(pet.xp),form=formFromLevel(L);
  const tiers={speed:tierOf(pet.fastRuns,cfg.speedTiers),endurance:tierOf(pet.km,cfg.enduranceTiers),strength:tierOf(pet.gymSessions,cfg.strengthTiers)};
  let mood='happy';
  if(pet.dead)mood='dead';else if(pet.health<34)mood='critical';else if(pet.health<67)mood=pet.idle>=2?'sick':'recovering';
  else if(pet.idle>=2)mood='worried';
  return{born:pet.born,level:L,form,xp:Math.round(pet.xp*10)/10,
    xpToNext:L>=50?null:Math.round((xpForLevel(L+1)-pet.xp)*10)/10,
    tiers,health:Math.round(pet.health),idleDays:pet.idle,streak:pet.streak,mood,
    km:Math.round(pet.km*10)/10,gymSessions:pet.gymSessions,fastRuns:pet.fastRuns,
    dead:pet.dead,daysToDeath:daysToDeath(L),graveyard};
}

// One-shot simulation from birth to today (same result as advancing in several steps).
// opts: {birth, today, pauses:[{from,to}], cfg}
function simulate(activities,opts){
  return summarize(advance(initState(opts.birth),activities,opts.today,{pauses:opts.pauses,cfg:opts.cfg}),opts.cfg);
}
if(typeof module!=='undefined')module.exports={simulate,initState,advance,summarize,CFG,FORM_START_LEVELS,xpForLevel,levelFromXp,formFromLevel,daysToDeath,addDays,diffDays};

});

// ===== runpet-engine2.js =====
__define("runpet-engine2", function (module, require) {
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

});

// ===== creature-gen.js =====
__define("creature-gen", function (module, require) {
// Procedural creature generator (retro arcade, 32x32 grid, rectangles only). Used by runpet2.js; also tested in proto/.
// It answers: can unique creatures be built from a seed + stats, drawn as z-ordered body parts, with no stray pixels,
// and with a face for every state?
//
//   makeCreature(seed, stats, opts) -> {grid, palette, info}
//     seed:  any string (the future "pet seed")
//     stats: {strength, speed, endurance, agility, aqua, mind} each 0-1 (what the sports earned)
//     opts:  {level 0-1 (growth), mutation 0-1 (illness history), fatigue 0-1, state}
//     state: happy | worried | sick | critical | sleepy | dead | glory
//
// Design rules:
//  * The BIRTH genome comes only from the seed (body plan, palette, base eyes, ears, tail). It never changes.
//  * The stats only bend the genome (thicker limbs, longer legs, extra eyes...). Same seed = same family.
//  * Every trait uses its own random stream (seed + label), so adding a trait later does not change old pets.
//  * Parts are drawn on separate layers with a z value and composited back to front; each part draws its own
//    outline just before it is painted, so a part in front always covers the outline of the parts behind it.
const W = 32, H = 32, CX = 15.5, G = 30;

// ---------- seeded random streams ----------
function xmur3(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19 } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^= h >>> 16) >>> 0 } }
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function stream(seed, label) {
  const f = mulberry32(xmur3(seed + '|' + label)());
  return { f, range: (a, b) => a + (b - a) * f(), int: (a, b) => a + Math.floor(f() * (b - a + 1)), chance: p => f() < p, pick: arr => arr[Math.floor(f() * arr.length)] };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- colors ----------
function hsl(h, s, l) { h = ((h % 360) + 360) % 360; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('') }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = c => '#' + c.map(x => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return toHex(A.map((x, i) => lerp(x, B[i], t))) };
const gray = h => { const [r, g, b] = rgb(h), y = 0.3 * r + 0.59 * g + 0.11 * b; return toHex([y, y, y]) };
function makePalette(hue, sat, light, accentHue) {
  return { m: hsl(hue, sat, light), l: hsl(hue, sat * 0.9, light + 0.17), d: hsl(hue, sat, light - 0.16), k: hsl(hue, 0.35, 0.1),
    b: hsl(hue + 8, sat * 0.5, 0.82), a: hsl(accentHue, 0.7, 0.55), A: hsl(accentHue, 0.7, 0.36),
    w: '#f4f4f4', e: '#14141c', c: '#7fd6ff', t: '#e8688a', G: '#ffd75e', H: '#ffd75e', g: '#c99a1a', s: '#9cc23c', y: '#d7ef8a',
    C: '#2f7fb5', S: '#7fae2f', Z: '#4d7a1f', Y: '#c4e86a', z: '#e8ecff' };
}
function stylePalette(P, state) {
  const out = Object.assign({}, P);
  if (state === 'sick') for (const k of ['m', 'l', 'd', 'b']) out[k] = mix(mix(P[k], '#ffffff', 0.14), '#b4cf5c', 0.3);
  if (state === 'sleepy') for (const k of ['m', 'l', 'd', 'b']) out[k] = mix(P[k], '#7f8fd0', 0.2);
  if (state === 'critical') for (const k of ['m', 'l', 'd', 'b', 'a', 'A']) out[k] = mix(gray(P[k]), '#8aa0c8', 0.28);
  if (state === 'dead') for (const k of ['m', 'l', 'd', 'b', 'a', 'A', 'k']) out[k] = mix(gray(P[k]), '#c8c8d8', 0.12);
  if (state === 'glory') { out.a = P.G; out.A = P.g; out.b = mix(P.b, '#fff3c4', 0.6) }
  return out;
}

// ---------- layers and drawing primitives ----------
const blank = () => Array.from({ length: H }, () => Array(W).fill('.'));
class Layer {
  constructor(name, z, o) { this.name = name; this.z = z; this.g = blank(); Object.assign(this, { outline: true, shade: true, clean: true }, o || {}) }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) this.g[y][x] = c }
  get(x, y) { return x >= 0 && x < W && y >= 0 && y < H ? this.g[y][x] : '.' }
  has(x, y) { return this.get(x, y) !== '.' }
  ell(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0) this.set(x, y, c) }
  rect(x0, y0, x1, y1, c) { for (let y = Math.round(y0); y <= Math.round(y1); y++) for (let x = Math.round(x0); x <= Math.round(x1); x++) this.set(x, y, c) }
  tri(p, c) { const [a, b, d] = p, minx = Math.floor(Math.min(a[0], b[0], d[0])), maxx = Math.ceil(Math.max(a[0], b[0], d[0])), miny = Math.floor(Math.min(a[1], b[1], d[1])), maxy = Math.ceil(Math.max(a[1], b[1], d[1]));
    const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) { const q = [x, y], d1 = s(q, a, b), d2 = s(q, b, d), d3 = s(q, d, a); if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) this.set(x, y, c) } }
  // thick polyline with width interpolated from w0 to w1 (limbs, tentacles, tails)
  stroke(pts, w0, w1, c) { if (pts.length < 2) return; let total = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l }
    const n = Math.max(2, Math.ceil(total / 0.3)); for (let k = 0; k <= n; k++) { let d = total * k / n, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++ } const u = seg[i] ? d / seg[i] : 0, x = lerp(pts[i][0], pts[i + 1][0], u), y = lerp(pts[i][1], pts[i + 1][1], u), r = Math.max(0.5, lerp(w0, w1, k / n) / 2);
      for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy++) for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx++) if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r + 0.15) this.set(xx, yy, c) } }
  // copy the left half onto the right half (bilateral symmetry)
  mirror() { for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) { const c = this.g[y][x]; if (c !== '.') this.g[y][W - 1 - x] = c; else if (this.g[y][W - 1 - x] !== '.') this.g[y][x] = this.g[y][W - 1 - x] } }
  mask() { return this.g.map(r => r.map(c => c !== '.')) }
}
const bez = (p0, p1, p2, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]] });
// wavy limb: from anchor a along direction (dx,dy), with a sine wave across it
function wave(a, dx, dy, len, amp, cycles, n) { const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, px = -uy, py = ux; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, o = amp * Math.sin(2 * Math.PI * cycles * t) * t; return [a[0] + ux * len * t + px * o, a[1] + uy * len * t + py * o] }) }

// ---------- birth genome (seed only) ----------
const PLANS = ['biped', 'biped', 'quad', 'multi', 'serpent', 'floater', 'wheeled', 'blob'];
const EARS = ['pointed', 'round', 'antenna', 'horns', 'none'];
const TAILS = ['none', 'short', 'long', 'fin'];
function birthGenome(seed) {
  const r = n => stream(seed, n);
  const plan = r('plan').pick(PLANS), body = r('body'), head = r('head'), col = r('color'), eyes = r('eyes'), feat = r('features');
  const hue = col.int(0, 15) * 22.5 + col.range(-6, 6);
  return {
    plan, hue, sat: col.range(0.45, 0.68), light: col.range(0.42, 0.54), accentHue: hue + col.pick([150, 180, 210, 120, 240]),
    bodyRx: body.range(4.6, 7.4), bodyRy: body.range(4.6, 7.2), legLen: body.range(4, 8), legCount: plan === 'multi' ? body.int(2, 3) : 1,
    mergedHead: plan === 'blob' || plan === 'serpent' && head.chance(0.5),
    headRx: head.range(3.8, 6.6), headRy: head.range(3.6, 5.8),
    baseEyes: eyes.pick([1, 2, 2, 2, 3]), eyeShape: eyes.int(0, 1),
    ears: feat.pick(EARS), tail: feat.pick(TAILS), wings: feat.chance(0.22), tentacleArms: feat.chance(0.25), spots: feat.chance(0.35), clawHands: feat.chance(0.5)
  };
}

// ---------- stats -> traits ----------
function traits(gn, st, o) {
  const s = Object.assign({ strength: 0, speed: 0, endurance: 0, agility: 0, aqua: 0, mind: 0 }, st);
  const grow = clamp(o.level == null ? 1 : o.level, 0, 1), sc = 0.58 + 0.42 * grow, mut = o.mutation || 0, fat = o.fatigue || 0;
  let bodyRx = gn.bodyRx * sc * (1 + 0.32 * s.strength - 0.24 * s.endurance + 0.06 * s.speed);
  let bodyRy = gn.bodyRy * sc * (1 + 0.18 * s.endurance - 0.08 * s.strength);
  let legLen = gn.legLen * sc * (1 + 0.45 * s.speed + 0.4 * s.endurance);
  let headRx = gn.headRx * sc * (1 + 0.14 * s.strength + 0.18 * s.mind - 0.08 * s.speed), headRy = gn.headRy * sc * (1 + 0.16 * s.mind);
  if (gn.plan === 'serpent') legLen = 2; if (gn.plan === 'blob') legLen = 2; if (gn.plan === 'floater') legLen = 7 + 3 * s.agility; if (gn.plan === 'wheeled') legLen = 4 + 2 * s.speed;
  const hornExtra = gn.ears === 'horns' || gn.ears === 'antenna' || gn.ears === 'pointed' ? 3 + 3 * Math.max(s.strength, s.speed, s.mind) : 1;
  const total = legLen + 2 * bodyRy - 2 + (gn.mergedHead ? 0 : 2 * headRy - 3) + hornExtra;
  const f = Math.min(1, 25 / total);
  const eyesExtra = (s.mind > 0.7 && gn.baseEyes < 3 ? 1 : 0) + Math.floor(mut * 4);
  return { s, grow, sc, mut, fat, f, bodyRx: Math.min(8.4, bodyRx * f), bodyRy: bodyRy * f, legLen: legLen * f, headRx: Math.min(7, headRx * f), headRy: headRy * f, hornExtra: hornExtra * f,
    legW: clamp(1.6 + 2.6 * s.strength * f + 0.8 * s.speed - 0.7 * s.endurance, 1.4, 4.2), armW: clamp(1.7 + 3.4 * s.strength - 0.5 * s.endurance, 1.5, 5),
    armLen: clamp((4.5 + 3 * s.strength + 2 * s.agility) * f * sc, 3, 8), eyes: Math.min(6, gn.baseEyes + eyesExtra), armPairs: gn.plan === 'multi' ? 2 : (gn.plan === 'serpent' || gn.plan === 'blob') && s.agility < 0.4 && !gn.tentacleArms ? 0 : 1 + (s.agility > 0.6 ? 1 : 0) + (mut > 0.5 ? 1 : 0),
    tentacleArms: gn.tentacleArms || s.aqua > 0.55 || mut > 0.7 };
}

// ---------- the creature ----------
// Builds the creature; if a long part (tail, wing, arm, horn) would touch the border, rebuilds it with shorter reach.
function makeCreature(seed, stats, opts) {
  let res;
  for (let k = 0; k < 10; k++) { res = build(seed, stats, opts, Math.pow(0.88, k)); if (fits(res.grid)) break }
  return res;
}
const FLOATING = new Set(['H', 'c', 'C', 'S', 'Z', 'Y', 'z']); // halo, sparkles, drops, slime and Zs may float; everything else must be one shape
function fits(g) { for (let y = 0; y < H; y++) for (const x of [0, W - 1]) if (g[y][x] !== '.' && !FLOATING.has(g[y][x])) return false; return g[0].every(c => c === '.' || FLOATING.has(c)) }

function build(seed, stats, opts, reach) {
  opts = opts || {};
  const gn = birthGenome(seed), T = traits(gn, stats || {}, opts), state = opts.state || 'happy', R = n => stream(seed, n), S = T.s;
  if (state === 'sleepy') T.fat = Math.max(T.fat, 0.8);
  const layers = [], add = (name, z, o) => { const L = new Layer(name, z, o); layers.push(L); return L };
  // vertical layout, bottom to top
  const droop = Math.round(T.fat * 2);
  const legTop = G - T.legLen, bodyCy = legTop - T.bodyRy + 2, headCy = gn.mergedHead ? bodyCy - 0.5 : bodyCy - T.bodyRy - T.headRy + 3 + droop;
  const hrx = gn.mergedHead ? T.bodyRx : T.headRx, hry = gn.mergedHead ? T.bodyRy : T.headRy, topY = headCy - hry;
  const body = add('body', 20), head = gn.mergedHead ? body : add('head', 40);

  // body
  body.ell(CX, bodyCy, T.bodyRx, T.bodyRy, 'm');
  if (gn.plan === 'serpent') { body.ell(CX, bodyCy + T.bodyRy * 0.7, T.bodyRx * (1 + 0.25 * reach), T.bodyRy * 0.55, 'm') }
  body.ell(CX, bodyCy + T.bodyRy * 0.35, T.bodyRx * 0.55, T.bodyRy * 0.55, 'b');
  if (S.speed > 0.45) for (let y = Math.round(bodyCy - T.bodyRy); y <= bodyCy + T.bodyRy; y++) for (let x = 0; x < W; x++) if (body.get(x, y) === 'm' && (x + y) % 6 === 0 && Math.abs(x - CX) > 1.5) body.set(x, y, 'a');
  if (gn.spots || T.mut > 0.35) { const r = R('spots'); for (let i = 0; i < 3 + Math.round(T.mut * 5); i++) { const x = Math.round(CX + r.range(-T.bodyRx * 0.7, T.bodyRx * 0.7)), y = Math.round(bodyCy + r.range(-T.bodyRy * 0.6, T.bodyRy * 0.5)); if (body.get(x, y) === 'm') { body.set(x, y, 'A'); body.set(x + 1, y, 'A'); body.set(x, y + 1, 'A') } } }

  // head
  if (!gn.mergedHead) { head.ell(CX, headCy, hrx, hry, 'm'); head.ell(CX, headCy + hry * 0.45, hrx * 0.6, hry * 0.45, 'b') }

  // ears / horns / antennae (behind the head)
  const eh = (2.5 + 4 * Math.max(S.speed, S.strength, S.mind) * T.f) * reach, ears = add('ears', 30);
  if (gn.ears === 'pointed') ears.tri([[CX - hrx * 0.9, headCy - hry * 0.2], [CX - hrx * 0.85, headCy - hry - eh], [CX - hrx * 0.1, headCy - hry * 0.85]], 'm');
  if (gn.ears === 'round') ears.ell(CX - hrx * 0.8, headCy - hry * 0.8, 2.2 + S.strength, 2.2 + S.strength, 'm');
  if (gn.ears === 'horns') ears.stroke(bez([CX - hrx * 0.5, headCy - hry * 0.7], [CX - hrx * 0.9, headCy - hry - eh * 0.6], [CX - hrx * 1.2, headCy - hry - eh * 0.9], 8), 2.6 + S.strength, 1, 'b');
  if (gn.ears === 'antenna') { const n = 1 + (S.mind > 0.6 ? 1 : 0); for (let i = 0; i < n; i++) { const x0 = CX - hrx * (0.35 + 0.35 * i); ears.stroke([[x0, headCy - hry + 1], [x0 - 1 - i, headCy - hry - eh]], 1.2, 1.2, 'm'); ears.ell(x0 - 1 - i, headCy - hry - eh - 0.5, 1.2, 1.2, 'a') } }
  if (gn.ears === 'none' && S.aqua > 0.4) ears.tri([[CX - 2.5, headCy - hry + 1], [CX, headCy - hry - 2.5 - 3 * S.aqua], [CX + 2.5, headCy - hry + 1]], 'a');
  ears.mirror();
  if (T.mut > 0.5 || S.strength > 0.8) { const sp = add('spikes', 31); for (let i = 0; i < 3; i++) sp.tri([[CX - 1 + i * 0, topY + 1], [CX, topY - 2 - i], [CX + 1, topY + 1]], 'A'); }

  // legs / lower body by plan (behind the body so the joints are clean)
  const reachMax = Math.min(12.5, T.bodyRx + 7);
  if (gn.plan === 'biped' || gn.plan === 'quad') {
    const legs = add('legs', 10), sep = Math.max(2.2, T.bodyRx * 0.52);
    legs.rect(CX - sep - T.legW / 2, legTop, CX - sep + T.legW / 2, G - 1, 'm'); legs.rect(CX - sep - T.legW / 2 - 1, G - 1, CX - sep + T.legW / 2 + 1, G, 'd'); legs.mirror();
    if (gn.plan === 'quad') { const back = add('legsBack', 5), s2 = T.bodyRx * 0.95; back.rect(CX - s2 - 1, legTop - 1, CX - s2 + 1, G - 2, 'm'); back.rect(CX - s2 - 2, G - 2, CX - s2 + 1, G - 1, 'd'); back.mirror() }
  } else if (gn.plan === 'multi') {
    const legs = add('legs', 5);
    for (let i = 0; i < gn.legCount + (T.mut > 0.5 ? 1 : 0); i++) { const y0 = bodyCy + T.bodyRy * (0.1 + 0.28 * i), out = Math.min(reachMax, T.bodyRx + (3 + 2.2 * i) * reach);
      legs.stroke(bez([CX - T.bodyRx * 0.8, y0], [CX - out - 1, y0 - 2 - i], [CX - out, G - 0.5]), 1.8, 1.4, 'm') }
    legs.mirror();
  } else if (gn.plan === 'floater') {
    const tent = add('tentacles', 5), n = 2 + Math.round(2 * S.agility) + (T.mut > 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) { const x0 = CX - T.bodyRx * 0.75 + i * (T.bodyRx * 0.75 / Math.max(1, n - 1)) * 1.0; tent.stroke(wave([x0, bodyCy + T.bodyRy - 1], 0.12 * (i - n / 2), 1, G - (bodyCy + T.bodyRy) , 1.6, 1.25, 18), 2.4, 1, 'm') }
    tent.mirror(); tent.stroke(wave([CX, bodyCy + T.bodyRy - 1], 0, 1, G - (bodyCy + T.bodyRy), 1.2, 1.5, 18), 2.4, 1, 'm');
  } else if (gn.plan === 'wheeled') {
    const wr = clamp(3 + 1.5 * S.strength + S.speed, 3, 5.2), wheels = add('wheels', 45, { shade: false }), x = Math.max(wr + 0.5, T.bodyRx * 0.62);
    wheels.ell(CX - x, G - wr + 0.5, wr, wr, 'k'); wheels.ell(CX - x, G - wr + 0.5, wr - 1.3, wr - 1.3, 'd'); wheels.ell(CX - x, G - wr + 0.5, 1.2, 1.2, 'l'); wheels.mirror();
  } else if (gn.plan === 'serpent') { /* the coil under the body is the lower part */ }
  else if (gn.plan === 'blob') { const feet = add('feet', 10); feet.ell(CX - T.bodyRx * 0.5, G - 1, 2.6, 1.6, 'd'); feet.mirror() }

  // arms (in front of the body)
  if (T.armPairs > 0) {
    const arms = add('arms', 50), sy = bodyCy - T.bodyRy * 0.35, sx = CX - T.bodyRx * 0.85;
    for (let i = 0; i < T.armPairs; i++) {
      const y0 = sy + i * Math.max(2, T.bodyRy * 0.5), L = T.armLen * (1 - 0.12 * i) * reach;
      if (T.tentacleArms) arms.stroke(wave([sx, y0], -1, 0.9 + 0.2 * i, L + 3, 2.2, 1.0 + 0.5 * i, 18), T.armW * 0.8, 1, 'm');
      else { arms.stroke(bez([sx, y0], [sx - L * 0.8, y0 + L * 0.2], [sx - L * 0.7, y0 + L * 0.95], 10), T.armW, Math.max(1.4, T.armW * 0.75), 'm'); arms.ell(sx - L * 0.7, y0 + L * 0.95, Math.max(1.2, T.armW * 0.5), Math.max(1.2, T.armW * 0.5), 'm');
        if (gn.clawHands || S.strength > 0.6) { arms.set(sx - L * 0.7 - 1, y0 + L * 0.95 + 2, 'w'); arms.set(sx - L * 0.7 + 1, y0 + L * 0.95 + 2, 'w') } }
    }
    arms.mirror();
  }

  // tail (behind everything)
  if (gn.tail !== 'none') {
    const tail = add('tail', 2), len = ((gn.tail === 'short' ? 4 : 8) + 4 * S.endurance) * reach, y0 = bodyCy + T.bodyRy * 0.55, x0 = CX + T.bodyRx * 0.5;
    tail.stroke(bez([x0, y0], [x0 + len * 0.9, y0 + 1], [x0 + len * 0.8, y0 - len * 0.6], 10), 3, 1.2, 'm');
    if (gn.tail === 'fin') tail.tri([[x0 + len * 0.8, y0 - len * 0.6 - 3], [x0 + len * 0.8 + 3, y0 - len * 0.6 + 1], [x0 + len * 0.5, y0 - len * 0.2]], 'a');
  }
  // wings
  if (gn.wings || S.speed > 0.8 && S.aqua < 0.3 && S.mind > 0.5) { const w = add('wings', 3), s = (6 + 4 * S.speed) * reach; w.tri([[CX - T.bodyRx * 0.7, bodyCy - T.bodyRy * 0.5], [CX - T.bodyRx - s, bodyCy - T.bodyRy - 3], [CX - T.bodyRx - 1, bodyCy + T.bodyRy * 0.1]], 'a'); w.mirror() }

  // ---------- face ----------
  const face = add('face', 60, { outline: false, shade: false, clean: false });
  drawFace(face, gn, T, state, hrx, hry, headCy, R('face'));
  // ---------- state decorations ----------
  const deco = add('deco', 70, { outline: false, shade: false, clean: false });
  if (state === 'glory') { deco.ell(CX, topY - 2.2, hrx * 0.8, 1.4, 'H'); deco.ell(CX, topY - 2.2, hrx * 0.8 - 1.4, 0.4, '.'); }
  if (state === 'critical') for (const [dx, dy] of [[-hrx - 2, -hry * 0.5], [hrx + 2, -hry * 0.2]]) { deco.set(CX + dx, headCy + dy, 'c'); deco.set(CX + dx, headCy + dy + 1, 'c') }

  // ---------- cleanup, shading, outline, composite ----------
  layers.forEach(L => { if (L.clean) fillHoles(L) });
  const removed = removeStragglers(layers.filter(l => l.clean), Math.round(CX), Math.round(bodyCy));
  layers.forEach(L => { if (L.shade) shade(L) });
  layers.sort((a, b) => a.z - b.z);
  const out = blank();
  for (const L of layers) {
    if (L.outline) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!L.has(x, y)) { if (L.has(x - 1, y) || L.has(x + 1, y) || L.has(x, y - 1) || L.has(x, y + 1)) out[y][x] = 'k' }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L.g[y][x] !== '.' && (L.name !== 'deco' || out[y][x] === '.')) out[y][x] = L.g[y][x];
  }
  if (state === 'glory') for (const [sx, sy] of [[3, 6], [28, 9], [4, 15], [27, 16], [5, 24], [26, 26]]) { // sparkles only where there is free space
    let free = true; for (let y = sy - 3; y <= sy + 3 && free; y++) for (let x = sx - 3; x <= sx + 3; x++) if (y >= 0 && x >= 0 && y < H && x < W && out[y][x] !== '.') { free = false; break }
    if (free) for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) out[sy + dy][sx + dx] = 'H' }
  // ---- state scenes: the worried drop goes last on the head; the sick floor and drops go behind the creature ----
  if (state === 'worried') dropOnHead(out, head, face);
  if (state === 'sick') sickScene(out, R('sick'), T.bodyRx, hrx, hry, headCy);
  if (state === 'sleepy') sleepZs(out, hrx, topY);
  return { grid: out, palette: stylePalette(makePalette(gn.hue, gn.sat, gn.light, gn.accentHue), state), removedPixels: removed,
    info: { plan: gn.plan, ears: gn.ears, tail: gn.tail, eyes: T.eyes, arms: T.armPairs, tentacleArms: T.tentacleArms, hue: Math.round(gn.hue) } };
}

// A sweat drop painted LAST, always inside the head silhouette near the top (never over the eyes).
const DROP = ['.C.', 'CcC', 'CcC', '.C.'];
function dropOnHead(out, head, face) {
  const near = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (face.has(x + i, y + j)) return true; return false };
  for (const strict of [true, false]) for (const k of [3, -3, 5, -5, 1, -1, 6, -6]) {
    const x0 = Math.round(CX + k * 0.5); let ty = -1; for (let y = 0; y < H; y++) if (head.has(x0, y)) { ty = y; break } if (ty < 0) continue;
    const y0 = ty + 1; let ok = true;
    DROP.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '.') return; const x = x0 - 1 + i, y = y0 + j; if (!head.has(x, y) || face.has(x, y) || (strict && near(x, y))) ok = false }));
    if (ok) { DROP.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') out[y0 + j][x0 - 1 + i] = ch })); return true }
  }
  return false;
}
// Sick: green slime puddle on the floor, plus sweat and snot drops flying around the face. Everything here is painted
// BEHIND the creature (only on empty cells), as if it had been drawn first.
function sickScene(out, r, bodyRx, hrx, hry, headCy) {
  const bg = blank(), prx = Math.min(15, bodyRx * 1.7 + 4);
  for (let x = Math.ceil(CX - prx); x <= Math.floor(CX + prx); x++) { if (x < 0 || x >= W) continue; const u = Math.abs(x - CX) / prx; if (u > 1) continue;
    const h = clamp(Math.round(5 * Math.pow(1 - u * u, 0.5) + (r.chance(0.35) ? 1 : 0) - (r.chance(0.3) ? 1 : 0)), 1, 5);
    for (let k = 0; k < h; k++) bg[H - 1 - k][x] = k === 0 ? 'Z' : (k === h - 1 && r.chance(0.5) ? 'Y' : 'S');
    if (h >= 3 && r.chance(0.35)) bg[H - 2][x] = 'Y' } // bubbles
  const free = (x, y) => { for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (out[yy][xx] !== '.' || bg[yy][xx] !== '.') return false } return x >= 0 && y >= 0 && x + 1 < W && y + 1 < H };
  for (let t = 0, n = 0; t < 200 && n < 8; t++) {
    const x = Math.round(CX - hrx - 7 + r.f() * (2 * hrx + 13)), y = Math.round(headCy - hry - 5 + r.f() * (2 * hry + 8));
    if (y > H - 6 || !free(x, y)) continue;
    const a = n % 2 ? ['S', 'S', 'S', 'Z'] : ['c', 'c', 'c', 'C']; bg[y][x] = a[0]; bg[y][x + 1] = a[1]; bg[y + 1][x] = a[2]; bg[y + 1][x + 1] = a[3]; n++ }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bg[y][x] !== '.' && out[y][x] === '.') out[y][x] = bg[y][x];
}
// Sleepy: Zzz floating up and to the side of the head, in free space only.
function sleepZs(out, hrx, topY) {
  const Z = { 3: ['zzz', '.z.', 'zzz'], 4: ['zzzz', '..z.', '.z..', 'zzzz'], 5: ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'] };
  const spot = (sz, cx, cy) => { for (let rad = 0; rad <= 7; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue; const x = Math.round(cx + dx), y = Math.round(cy + dy); if (x < 0 || y < 0 || x + sz + 1 > W || y + sz + 1 > H) continue;
      let ok = true; for (let j = -1; j <= sz; j++) for (let i = -1; i <= sz; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < W && yy < H && out[yy][xx] !== '.') ok = false } if (ok) return [x, y] } return null };
  const draw = (sz, p) => Z[sz].forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'z') { out[p[1] + j][p[0] + i] = 'z'; if (out[p[1] + j + 1] && out[p[1] + j + 1][p[0] + i + 1] === '.') out[p[1] + j + 1][p[0] + i + 1] = 'C' } }));
  for (const side of [1, -1]) { let px = side > 0 ? CX + hrx + 1 : CX - hrx - 5, py = topY + 3, placed = 0;
    for (const sz of [4, 4, 5]) { const p = spot(sz, px, py - sz); if (!p) break; draw(sz, p); placed++; px = side > 0 ? p[0] + sz : p[0] - sz; py = p[1] - 1 }
    if (placed >= 2) return }
}

function drawFace(f, gn, T, state, hrx, hry, cy, r) {
  const n = T.eyes, big = n <= 2, s = clamp(Math.round(hrx * (big ? 0.42 : 0.3)), 2, 4), rowH = s + 2;
  const rows = n <= 2 ? [n] : n === 3 ? [1, 2] : n === 4 ? [2, 2] : n === 5 ? [2, 3] : [3, 3];
  const y0 = cy - hry * 0.3 - (rows.length - 1) * rowH * 0.5 + (T.fat > 0.5 ? 1 : 0);
  const spread = hrx * (n === 1 ? 0 : 0.62), eyeSpots = [];
  rows.forEach((cnt, ri) => { for (let i = 0; i < cnt; i++) { const x = CX + (cnt === 1 ? 0 : (i - (cnt - 1) / 2) * (2 * spread / Math.max(1, (cnt - 1)) * (cnt === 2 ? 1 : 0.7))); eyeSpots.push([x, y0 + ri * rowH]) } });
  const half = x => Math.round(x - s / 2 + 0.01);
  for (const [ex, ey] of eyeSpots) {
    const x = half(ex + 0.5), y = Math.round(ey - s / 2 + 0.5), left = ex < CX;
    const box = c => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) f.set(x + i, y + j, c) };
    if (state === 'dead') { for (let i = 0; i < s; i++) { f.set(x + i, y + i, 'k'); f.set(x + s - 1 - i, y + i, 'k') } }
    else if (state === 'critical') { for (let i = 0; i < s; i++) f.set(x + i, y + Math.floor(s / 2), 'k'); for (let i = 0; i < s; i++) f.set(x + i, y + Math.floor(s / 2) + 1, 'd') }
    else if (state === 'glory') { box('G'); f.set(x, y + s - 1, 'k'); f.set(x + s - 1, y + s - 1, 'k'); for (let i = 1; i < s - 1; i++) f.set(x + i, y + s - 2, 'k'); f.set(x + Math.floor(s / 2), y, 'w') }
    else if (state === 'sleepy') { box('w'); f.set(x + Math.floor(s / 2), y + s - 1, 'e'); for (let j = 0; j <= s - 2; j++) for (let i = 0; i < s; i++) f.set(x + i, y + j, j === s - 2 ? 'k' : 'd'); if (s >= 3) for (let i = 0; i < s; i++) f.set(x + i, y + s, 'd') }
    else { box('w'); const px = x + (gn.eyeShape ? Math.floor(s / 2) : (left ? s - 2 : 0)), py = y + (state === 'sick' ? s - 2 : Math.max(0, s - 2));
      f.set(px, py, 'e'); f.set(px + (s > 2 ? 1 : 0), py, 'e'); f.set(px, py + (s > 2 && py + 1 < y + s ? 1 : 0), 'e'); if (s === 2) f.set(px + 1, py + 1, 'e');
      if (state === 'sick') { for (let i = 0; i < s; i++) f.set(x + i, y, 'd') }
      if (state === 'worried') { for (let i = 0; i < s; i++) f.set(x + i, y - 1 - (left ? (s - 1 - i) : i) * 0 - (i > s / 2 ? (left ? 0 : 1) : (left ? 1 : 0)), 'k') } }
  }
  // mouth below the lowest eye row
  const my = Math.round(Math.max(...eyeSpots.map(e => e[1])) + s / 2 + 2), mw = Math.max(2, Math.round(hrx * 0.45));
  if (my < cy + hry - 0.5) {
    if (state === 'happy' || state === 'glory') { for (let i = -mw; i <= mw; i++) f.set(CX + i + 0.5, my + (Math.abs(i) >= mw - 0 ? 0 : 1), 'k'); if (state === 'glory') for (let i = -mw + 2; i <= mw - 2; i++) f.set(CX + i + 0.5, my + 1, 'w') }
    else if (state === 'worried') { for (let i = -mw + 1; i <= mw - 1; i++) f.set(CX + i + 0.5, my + (i % 2 === 0 ? 0 : 1), 'k') }
    else if (state === 'sick') { for (let i = -mw; i <= mw; i++) f.set(CX + i + 0.5, my + ((i + mw) % 2), 'k'); f.set(CX + mw + 1.5, my + 1, 's');
      for (const [x, len] of [[14, 2], [17, 4]]) { for (let i = 0; i < len; i++) f.set(x, my - 2 + i, 's'); f.set(x, my - 2 + len, 'y') } } // snot from the nose, in front
    else if (state === 'sleepy') { for (const x of [14, 15, 16, 17]) f.set(x, my, 'k'); f.set(14, my + 1, 'k'); f.set(15, my + 1, 't'); f.set(16, my + 1, 't'); f.set(17, my + 1, 'k'); if (my + 2 < cy + hry - 0.5) { f.set(15, my + 2, 'k'); f.set(16, my + 2, 'k') } }
    else if (state === 'critical') { f.set(CX - 0.5, my, 'k'); f.set(CX + 0.5, my, 'k'); f.set(CX - 0.5, my + 1, 'k'); f.set(CX + 0.5, my + 1, 'k') }
    else if (state === 'dead') { for (let i = -mw; i <= mw; i++) f.set(CX + i + 0.5, my, 'k'); f.set(CX + 0.5, my + 1, 't'); f.set(CX + 0.5, my + 2, 't') }
  }
}

// fill 1-pixel holes inside a layer
function fillHoles(L) { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!L.has(x, y) && L.has(x - 1, y) && L.has(x + 1, y) && L.has(x, y - 1) && L.has(x, y + 1)) L.g[y][x] = L.g[y][x - 1] }
// keep only what is 8-connected to the body; everything else is a stray pixel and is deleted
function removeStragglers(ls, sx, sy) {
  const U = blank().map(r => r.map(() => false)); ls.forEach(L => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L.g[y][x] !== '.') U[y][x] = true });
  const seen = blank().map(r => r.map(() => false)), st = [];
  let start = null; for (let y = sy; y < H && !start; y++) if (U[y][sx]) start = [sx, y]; if (!start) for (let y = 0; y < H && !start; y++) for (let x = 0; x < W && !start; x++) if (U[y][x]) start = [x, y];
  if (!start) return 0; st.push(start); seen[start[1]][start[0]] = true;
  while (st.length) { const [x, y] = st.pop(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && U[ny][nx] && !seen[ny][nx]) { seen[ny][nx] = true; st.push([nx, ny]) } } }
  let removed = 0; ls.forEach(L => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L.g[y][x] !== '.' && !seen[y][x]) { L.g[y][x] = '.'; removed++ } });
  return removed;
}
// retro shading: light on the top-left edge, dark on the bottom-right edge (mid color only)
function shade(L) { const src = L.g.map(r => r.slice()); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (src[y][x] === 'm') { const e = (a, b) => !(a >= 0 && b >= 0 && a < W && b < H && src[b][a] !== '.'); if (e(x, y - 1) || e(x - 1, y)) L.g[y][x] = 'l'; else if (e(x, y + 1) || e(x + 1, y)) L.g[y][x] = 'd' } }

function toSvg(c, scale) {
  let o = ''; c.grid.forEach((row, y) => { let x = 0; while (x < W) { const ch = row[x]; if (ch === '.') { x++; continue } let e = x; while (e < W && row[e] === ch) e++; o += `<rect x="${x * scale}" y="${y * scale}" width="${(e - x) * scale}" height="${scale}" fill="${c.palette[ch] || '#f0f'}"/>`; x = e } });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W * scale} ${H * scale}" shape-rendering="crispEdges">${o}</svg>`;
}
if (typeof module !== 'undefined') module.exports = { makeCreature, toSvg, birthGenome, W, H };

});

// ===== runpet-creature.js =====
__define("runpet-creature", function (module, require) {
// Glue between the v2 engine and the creature generator: seeds, stat normalization and mood -> face state.
// Pure functions, no Scriptable APIs. The same seed always draws the same creature.
const G = require('./creature-gen.js');
const STATS = ['strength', 'speed', 'endurance', 'agility', 'aqua', 'mind'];

function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }
const digest = stats => STATS.map(s => Math.round((stats && stats[s]) || 0)).join('.');

// Seed of generation g. Generation 1 comes from the user and the birth date; every heir also uses what ended its parent
// (the start time of the activity that completed level 50, or the day of death) and the parent's stats, so heirs differ.
// graveyard[i] is the hall entry of generation i + 1.
function seedFor(userKey, gen, born, graveyard) {
  const uk = String(userKey == null ? 'anonymous' : userKey);
  if (gen <= 1) return 'pet|' + uk + '|1|' + born;
  const prev = (graveyard || [])[gen - 2];
  const basis = prev ? [prev.kind, prev.gloryStart || prev.ended, digest(prev.stats)].join('|') : born;
  return 'pet|' + uk + '|' + gen + '|' + basis;
}

// stats in points -> 0..1 for the generator. Shares decide the shape, the level decides how strongly it shows.
function traitStats(stats, level) {
  const total = STATS.reduce((t, s) => t + (stats[s] || 0), 0) || 1, k = 0.35 + 0.65 * Math.min(1, level / 50);
  const o = {}; STATS.forEach(s => { o[s] = Math.max(0, Math.min(1, (stats[s] || 0) / total * 2.2)) * k }); return o;
}
const mutationOf = c => 1 - Math.exp(-((c.sickDays || 0) + 2 * (c.criticalDays || 0)) / 25);
const wearyOf = c => 1 - Math.exp(-(c.tiredDays || 0) / 20);
const FACE = { happy: 'happy', worried: 'worried', sick: 'sick', critical: 'critical', recovering: 'worried', sleepy: 'sleepy', dead: 'dead', glory: 'glory' };

// summary = engine2.summarize(state) (or a hall entry with kind 'death' | 'glory'). Returns {grid, palette, info}.
function forPet(userKey, summary, born, graveyard, gen) {
  const hall = summary.kind != null;
  const level = summary.level, mood = hall ? (summary.kind === 'glory' ? 'glory' : 'dead') : summary.mood;
  const stats = summary.stats || {};
  const seed = seedFor(userKey, gen == null ? (summary.generation || summary.gen) : gen, born, graveyard);
  return G.makeCreature(seed, traitStats(stats, level), { level: Math.min(1, level / 50), mutation: mutationOf(summary), fatigue: wearyOf(summary), state: FACE[mood] || 'happy' });
}
if (typeof module !== 'undefined') module.exports = { seedFor, traitStats, forPet, mutationOf, wearyOf, FACE, digest };

});

// ===== runpet-limiter.js =====
__define("runpet-limiter", function (module, require) {
// Request limiter for the Garmin Personal API. Garmin says rate limits exist but publishes no numbers or time window, and a
// client "should handle rate-limit responses and adjust request frequency accordingly" (Personal API FAQ). So we are conservative:
//  - a minimum gap between two requests (a queue: one request at a time, never a burst),
//  - a budget per run and a budget per hour (shared by every run, stored in `log`),
//  - after an HTTP 429 we STOP and pause for at least an hour (no retries: hammering a limited API can make a block longer).
// Pure logic: time, sleep and storage are injected, so it is testable. When the budget is used up it throws RateLimitError; the sync
// keeps the progress already saved and continues in the next run, so a long history simply takes several runs.
class RateLimitError extends Error {
  constructor(message, until) { super(message); this.name = 'RateLimitError'; this.until = until || 0 }
}
const stamp = ms => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

// o: { log:{load,save}, maxPerRun, maxPerHour, minGapMs, blockMs, now(), sleep(ms) }
function createLimiter(o) {
  const cfg = Object.assign({ maxPerRun: 40, maxPerHour: 60, minGapMs: 1500, blockMs: 3600000 }, o);
  const now = o.now || Date.now, sleep = o.sleep || (ms => new Promise(r => setTimeout(r, ms)));
  let ran = 0, last = 0;
  const read = () => { const s = cfg.log.load() || {}; return { times: Array.isArray(s.times) ? s.times : [], blockedUntil: s.blockedUntil || 0 } };

  async function gate() { // call before every request
    const t = now(), s = read();
    s.times = s.times.filter(x => t - x < 3600000);
    if (s.blockedUntil > t) throw new RateLimitError('Garmin asked us to slow down (HTTP 429). Paused until ' + stamp(s.blockedUntil) + '.', s.blockedUntil);
    if (ran >= cfg.maxPerRun) throw new RateLimitError('Request budget of this run reached (' + cfg.maxPerRun + '). The rest continues in the next run.', 0);
    if (s.times.length >= cfg.maxPerHour) { const until = s.times[s.times.length - cfg.maxPerHour] + 3600000; throw new RateLimitError('Hourly budget reached (' + cfg.maxPerHour + ' requests). Next request allowed at ' + stamp(until) + '.', until) }
    const wait = last + cfg.minGapMs - t;
    if (wait > 0) await sleep(wait);
    ran++; last = now(); s.times.push(last); cfg.log.save(s);
  }
  // wraps an async request function; an error with status 429 starts the pause (Retry-After is respected if longer)
  function wrap(fn) {
    return async (...args) => {
      await gate();
      try { return await fn(...args) } catch (e) {
        if (e && e.status === 429) { const s = read(); s.blockedUntil = now() + Math.max(cfg.blockMs, (e.retryAfter || 0) * 1000); cfg.log.save(s) }
        throw e;
      }
    };
  }
  const status = () => { const t = now(), s = read(); return { usedThisRun: ran, usedLastHour: s.times.filter(x => t - x < 3600000).length, blockedUntil: s.blockedUntil > t ? s.blockedUntil : 0 } };
  return { gate, wrap, status };
}
if (typeof module !== 'undefined') module.exports = { createLimiter, RateLimitError, stamp };

});

// ===== runpet-sync.js =====
__define("runpet-sync", function (module, require) {
// Runpet sync: keeps a checkpoint of the pet so the widget only downloads the new days.
// Pure logic (no Scriptable APIs): the network and the storage are injected, so it is testable in Node.
//
// How it works:
// - The pet is born on `birth` (default: the day the checkpoint is first created; or the 4th widget Parameter).
// - The checkpoint holds the engine state up to (today - LAG_DAYS). The last days are always replayed on a copy,
//   because today is not finished and the watch may sync late.
// - Old history is loaded in chunks of CHUNK_DAYS. `budget` limits the chunks per run (widgets have ~30 s).
const E=require('./runpet-engine.js');
const SCHEMA=1, LAG_DAYS=7, CHUNK_DAYS=14;
const DATE_RE=/^\d{4}-\d{2}-\d{2}$/;

const isValidDate=s=>typeof s==='string'&&DATE_RE.test(s)&&E.addDays(s,0)===s;
const mondayOf=s=>E.addDays(s,-((new Date(s+'T00:00:00Z').getUTCDay()+6)%7));
function hash(str){let h=5381;for(let i=0;i<str.length;i++)h=((h<<5)+h+str.charCodeAt(i))|0;return String(h>>>0)}
const cfgSignature=cfg=>hash(JSON.stringify(cfg||E.CFG));

// Garmin activity list -> engine activities. gymKeys: typeKeys that count as a gym session.
function mapGarmin(list,gymKeys,from,to){
  const out=[];
  (list||[]).forEach(x=>{
    const date=String(x.startTimeLocal||'').slice(0,10);
    if(!isValidDate(date)||date<from||date>to)return;
    const key=(x.activityType&&x.activityType.typeKey)||'';
    if(/run/.test(key))out.push({date,type:'run',km:(x.distance||0)/1000,minutes:(x.duration||x.movingDuration||x.elapsedDuration||0)/60});
    else if(gymKeys.includes(key))out.push({date,type:'gym'});
  });
  return out;
}

// The 7 days of the current week (Monday to Sunday)
function weekOf(today,acts){
  const monday=mondayOf(today);
  const days=[0,1,2,3,4,5,6].map(i=>{const d=E.addDays(monday,i);
    return{date:d,km:0,gym:false,future:d>today}});
  acts.forEach(a=>{const i=E.diffDays(monday,a.date);if(i<0||i>6)return;
    if(a.type==='run')days[i].km+=a.km;else days[i].gym=true});
  days.forEach(d=>d.km=Math.round(d.km*10)/10);
  return days;
}

// o: {today, birth (optional), fetchRange(from,to)->raw Garmin list, store:{load,save}, budget, gymKeys, cfg}
// Returns {pet, week, weekTotal, birth, pending, offline}
//   pending: the old history is still loading (the pet shown is the last checkpoint)
//   offline: there was no network, so the last saved result is shown
async function sync(o){
  const gymKeys=o.gymKeys||['strength_training'];
  const budget=o.budget==null?Infinity:o.budget;
  const sig=cfgSignature(o.cfg);
  const today=o.today;
  let cp=o.store.load();
  // Birth: explicit Parameter wins; otherwise keep the one in the checkpoint; otherwise today.
  const wanted=isValidDate(o.birth)&&o.birth<=today?o.birth:null;
  const birth=wanted||(cp&&cp.birth)||today;
  // Rebuild when the schema or the rules (CFG) changed, or when the Parameter asks for another birth date.
  if(cp&&(cp.schema!==SCHEMA||cp.sig!==sig||cp.birth!==birth))cp=null;
  if(!cp){cp={schema:SCHEMA,sig,birth,state:E.initState(birth),last:null};
    o.store.save(cp)} // saved right away so the birth date survives a failed first run

  try{
    const target=E.addDays(today,-LAG_DAYS);
    let chunks=0;
    while(cp.state.next<=target&&chunks<budget){
      const a=cp.state.next,b=E.addDays(a,CHUNK_DAYS-1)>target?target:E.addDays(a,CHUNK_DAYS-1);
      const acts=mapGarmin(await o.fetchRange(a,b),gymKeys,a,b);
      cp.state=E.advance(cp.state,acts,b,{cfg:o.cfg});
      o.store.save(cp);
      chunks++;
    }
    const pending=cp.state.next<=target;
    const monday=mondayOf(today);
    let state=cp.state,acts;
    if(pending){ // the pet stays at the checkpoint; only the week bars are fetched
      acts=mapGarmin(await o.fetchRange(monday,today),gymKeys,monday,today);
    }else{
      const from=cp.state.next<monday?cp.state.next:monday;
      acts=mapGarmin(await o.fetchRange(from,today),gymKeys,from,today);
      state=E.advance(cp.state,acts,today,{cfg:o.cfg}); // copy: the checkpoint is not modified
    }
    const week=weekOf(today,acts);
    const res={pet:E.summarize(state,o.cfg),week,weekTotal:Math.round(week.reduce((t,d)=>t+d.km,0)*10)/10,birth,pending,offline:false};
    cp.last={today,res};
    o.store.save(cp);
    return res;
  }catch(e){
    if(cp.last)return Object.assign({},cp.last.res,{offline:true});
    throw e;
  }
}
if(typeof module!=='undefined')module.exports={sync,mapGarmin,weekOf,isValidDate,mondayOf,SCHEMA,LAG_DAYS,CHUNK_DAYS};

});

// ===== runpet-sync2.js =====
__define("runpet-sync2", function (module, require) {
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

});

// ===== runpet-ui.js =====
__define("runpet-ui", function (module, require) {
// runpet UI: layouts and drawing for the v2 widget. Shared by the Scriptable adapter (runpet2-widget.js) and the Node preview
// (runpet-run.js), so the preview shows exactly what the iPhone draws. Needs the globals DrawContext, Color, Rect and Size.
const engine = require("./runpet-engine.js");
const creatureLib = require("./runpet-creature.js");
const iconLib = require("./runpet-icons.js");

// ---------- 5x7 pixel font (drawn with rectangles, no fonts needed) ----------
const GL = {
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  ".": ["..", "..", "..", "..", "..", "##", "##"],
  ":": ["..", "..", "##", "..", "..", "##", ".."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  " ": ["...", "...", "...", "...", "...", "...", "..."],
  "%": ["##..#", "##..#", "...#.", "..#..", ".#...", "#..##", "#..##"],
  "\u00ba": [".#.", "#.#", ".#.", "...", "...", "...", "..."],
  "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  "C": [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  "F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  "G": [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
  "H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "I": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  "M": ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  "N": ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  "Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  "S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  "U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  "W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  "X": ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  "Y": ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  "Z": ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"]
};

// ---------- texts (es / en) ----------
const STRINGS = {
  en: { lv: "LV", xp: "XP", health: "HEALTH", streak: "STREAK", day: "DAY", days: "DAYS", kmWeek: "KM WEEK", kmShort: "KM", loading: "LOADING", offline: "OFFLINE", pet: "PET",
        mood: { happy: "HAPPY", worried: "WORRIED", sick: "SICK", critical: "CRITICAL", recovering: "RECOVERING", dead: "DEAD", sleepy: "SLEEPY", glory: "GLORY" }, dayLetters: "MTWTFSS" },
  es: { lv: "NIV", xp: "XP", health: "SALUD", streak: "RACHA", day: "DIA", days: "DIAS", kmWeek: "KM SEMANA", kmShort: "KM", loading: "CARGANDO", offline: "SIN RED", pet: "MASCOTA",
        mood: { happy: "FELIZ", worried: "PREOCUPADO", sick: "ENFERMO", critical: "CRITICO", recovering: "RECUPERANDO", dead: "MUERTO", sleepy: "CANSADO", glory: "GLORIA" }, dayLetters: "LMXJVSD" }
};
const textsFor = lang => STRINGS[String(lang || "en").toLowerCase().startsWith("es") ? "es" : "en"];

// ---------- palettes (only the widget UI; the creature has its own colors) ----------
const PALETTES = {
  arcade: { bg: "#14182a", track: "#2a3050", label: "#9aa0c8", lv: "#ffd75e", xp: "#5ec6a0", streak: "#ff9f43", text: "#e8e8ff", today: "#ffd75e", gym: "#e8e8ff", card: "#1b2140", cardEdge: "#262d52", heart: "#ff4d5e", heartOff: "#2c3354", shadow: "#0e1120", good: "#7dffb0", warn: "#ffd75e", bad: "#ff6a5e", onTrack: "#e8e8ff", onFill: "#14182a" },
  // retro: four greens like an old handheld LCD; mono = the creature is redrawn with the same four shades
  retro:  { bg: "#8bac0f", track: "#7c9a0e", label: "#306230", lv: "#0f380f", xp: "#306230", streak: "#0f380f", text: "#0f380f", today: "#0f380f", gym: "#0f380f", card: "#9bbc0f", cardEdge: "#306230", heart: "#0f380f", heartOff: "#7c9a0e", shadow: "#7c9a0e", onTrack: "#0f380f", onFill: "#9bbc0f", mono: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"] },
  paper:  { bg: "#f4ecd8", track: "#d9cfb4", label: "#5d5d6b", lv: "#b13e53", xp: "#3b5dc9", streak: "#b13e53", text: "#1a1c2c", today: "#b13e53", gym: "#1a1c2c", card: "#ece2c8", cardEdge: "#d9cfb4", heart: "#c9304a", heartOff: "#d9cfb4", shadow: "#c9bf9f", good: "#2f7d4f", warn: "#a8741a", bad: "#b13e53", onTrack: "#1a1c2c", onFill: "#f4ecd8" },
  // neon: same colors as the neon style of the weekly km widget
  neon:   { bg: "#1b0b2e", track: "#43246b", label: "#b39ddb", lv: "#00e5ff", xp: "#00e5ff", streak: "#ff9a3c", text: "#ffffff", today: "#ff2e97", gym: "#ffffff", card: "#26113f", cardEdge: "#5a2f8f", heart: "#ff2e97", heartOff: "#43246b", shadow: "#12061f", good: "#5dffb0", warn: "#ffd75e", bad: "#ff6a6a", onTrack: "#ffffff", onFill: "#1b0b2e" }
};

// ---------- drawing primitives (DrawContext, Color, Rect and Size come from Scriptable or from the Node preview) ----------
function px(ctx, x, y, w, h, col) {
  ctx.setFillColor(new Color(col));
  ctx.fillRect(new Rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)));
}
function textWidth(t, s) {
  let w = 0;
  for (const ch of t) w += (GL[ch][0].length + 1) * s;
  return w - s;
}
function fitScale(t, s, maxW) { while (s > 1 && textWidth(t, s) > maxW) s--; return s; }
// align: "l" (default), "r" (x is the right edge), "c" (x is the center)
function drawText(ctx, text, x, y, s, col, align, maxW, clip) { // clip = [x0, x1]: only the part of the text inside is drawn
  const t = String(text).toUpperCase().split("").filter(ch => GL[ch]).join("");
  if (maxW) s = fitScale(t, s, maxW);
  if (align === "r") x -= textWidth(t, s);
  else if (align === "c") x -= textWidth(t, s) / 2;
  for (const ch of t) {
    const g = GL[ch];
    for (let r = 0; r < 7; r++) {
      let q = 0;
      while (q < g[r].length) { // merge horizontal runs into one rectangle
        if (g[r][q] !== "#") { q++; continue; }
        let e = q;
        while (e < g[r].length && g[r][e] === "#") e++;
        { let a = x + q * s, b = a + (e - q) * s; if (clip) { a = Math.max(a, clip[0]); b = Math.min(b, clip[1]) } if (b > a) px(ctx, a, y + r * s, b - a, s, col) }
        q = e;
      }
    }
    x += (g[0].length + 1) * s;
  }
}
// The creature is a 32x32 grid of palette letters; equal neighbours are merged into one rectangle.
function drawCreature(ctx, cr, x, y, sc) {
  for (let j = 0; j < cr.grid.length; j++) {
    let i = 0;
    while (i < cr.grid[j].length) {
      const c = cr.grid[j][i];
      if (c === ".") { i++; continue; }
      let e = i;
      while (e < cr.grid[j].length && cr.grid[j][e] === c) e++;
      px(ctx, x + i * sc, y + j * sc, (e - i) * sc, sc, cr.palette[c] || "#ff00ff");
      i = e;
    }
  }
}
// the color of the mood text: palette specific (bright on dark backgrounds, dark on paper, retro keeps its four greens)
function healthColor(h, P) { if (P.mono) return P.lv; return h >= 67 ? P.good : h >= 34 ? P.warn : P.bad; }

// ---------- nicer primitives (cards, hearts, bars, flame, creature standing on a ground shadow) ----------
function mix(a, b, t) {
  const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const x = h(a), y = h(b);
  return "#" + x.map((v, i) => ("0" + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2)).join("");
}
// rectangle with the four corner pixels cut
function round(ctx, x, y, w, h, col) { px(ctx, x + 1, y, w - 2, h, col); px(ctx, x, y + 1, w, h - 2, col); }
function card(ctx, P, x, y, w, h) { round(ctx, x, y, w, h, P.cardEdge); round(ctx, x + 1, y + 1, w - 2, h - 2, P.card); }
// progress bar with a rounded track, a lighter top edge and a one pixel gap before the end
function fillBar(ctx, P, x, y, w, h, frac, col, label) {
  round(ctx, x, y, w, h, P.track);
  const fw = Math.round((w - 2) * Math.max(0, Math.min(1, frac)));
  if (fw > 0) { round(ctx, x + 1, y + 1, fw, h - 2, col); px(ctx, x + 2, y + 1, Math.max(0, fw - 2), 1, mix(col, "#ffffff", 0.35)) }
  if (label) { // right aligned; the part over the fill and the part over the empty track get different colors so it always reads
    const ty = y + Math.round((h - 7) / 2), tx = x + w - 4, fx = x + 1 + fw;
    drawText(ctx, label, tx, ty, 1, P.onFill, "r", 0, [0, fx]);
    drawText(ctx, label, tx, ty, 1, P.onTrack, "r", 0, [fx, 1e9]);
  }
}
const HEART = [".oo.oo.", "ooooooo", "ooooooo", ".ooooo.", "..ooo..", "...o..."];
// state: 2 full, 1 half (left side), 0 empty. s = pixel size. Highlight at the top left, shade at the bottom right.
function heart(ctx, P, x, y, s, state) {
  HEART.forEach((row, r) => { for (let c = 0; c < 7; c++) {
    if (row[c] !== "o") continue;
    const on = state === 2 || (state === 1 && c <= 3);
    let col = on ? P.heart : P.heartOff;
    if (on && r === 1 && c === 1) col = mix(P.heart, "#ffffff", 0.55);
    else if (on && r === 1 && c === 2) col = mix(P.heart, "#ffffff", 0.25);
    else if (on && (r >= 3 || c >= 5) && c >= 3) col = mix(P.heart, "#000000", 0.25);
    px(ctx, x + c * s, y + r * s, s, s, col);
  } });
}
// health 0-100 -> n hearts, each worth 100/n, half hearts in between
function hearts(ctx, P, x, y, s, gap, health, n, perRow) {
  const units = Math.round(health / (100 / n) * 2); // half hearts
  for (let i = 0; i < n; i++) {
    const st = units >= 2 * (i + 1) ? 2 : units === 2 * i + 1 ? 1 : 0;
    heart(ctx, P, x + (i % perRow) * (7 * s + gap), y + Math.floor(i / perRow) * (6 * s + gap), s, st);
  }
}
function heartsWidth(s, gap, perRow) { return perRow * 7 * s + (perRow - 1) * gap }
function flame(ctx, x, y, s, col) {
  ["..#..", "..##.", ".###.", "##.##", "#####", "#####", ".###."].forEach((row, r) => { for (let c = 0; c < 5; c++) if (row[c] === "#") px(ctx, x + c * s, y + r * s, s, s, col) });
  px(ctx, x + 2 * s, y + 4 * s, s, 2 * s, mix(col, "#ffffff", 0.6));
}
const boxCache = new WeakMap();
function creatureBox(cr) {
  if (boxCache.has(cr)) return boxCache.get(cr);
  let r0 = 99, r1 = 0, c0 = 99, c1 = 0;
  cr.grid.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== ".") { r0 = Math.min(r0, j); r1 = Math.max(r1, j); c0 = Math.min(c0, i); c1 = Math.max(c1, i) } });
  const b = { r0, r1, c0, c1, w: c1 - c0 + 1, h: r1 - r0 + 1 };
  boxCache.set(cr, b);
  return b;
}
// The creature stands with its feet on `bottom`, centered on cx, over a small ground shadow.
function monoCreature(cr, shades) {
  const lum = h => (0.3 * parseInt(h.slice(1, 3), 16) + 0.59 * parseInt(h.slice(3, 5), 16) + 0.11 * parseInt(h.slice(5, 7), 16)) / 255;
  const palette = {};
  for (const k of Object.keys(cr.palette)) palette[k] = shades[Math.min(3, Math.floor(lum(cr.palette[k]) * 4.4 + 0.5))];
  return { grid: cr.grid, palette };
}
function drawCreatureStanding(ctx, P, cr0, cx, bottom, sc) {
  const b = creatureBox(cr0), w = b.w * sc, cr = P.mono ? monoCreature(cr0, P.mono) : cr0;
  const sw = Math.round(w * 0.8);
  round(ctx, cx - sw / 2, bottom, sw, 3, P.shadow);
  px(ctx, cx - sw / 2 + 3, bottom + 3, sw - 6, 1, P.shadow);
  drawCreature(ctx, cr, Math.round(cx - (b.c0 + b.w / 2) * sc), bottom - (b.r1 + 1) * sc, sc);
}
function drawIcon(ctx, x, y, name, col) {
  (iconLib.ICONS[name] || iconLib.ICONS.other).forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (row[c] !== "#") { c++; continue; }
      let e = c;
      while (e < row.length && row[e] === "#") e++;
      px(ctx, x + c, y + r, e - c, 1, col);
      c = e;
    }
  });
}
// Prototype layout "c": the bars measure km instead of effort (a yoga or gym day has no bar, only its icons). Set by render().
let CHART_KM = false;
const dayValue = d => (CHART_KM ? d.km : d.effort) || 0;
function fmtKm(km) { return String(km >= 100 ? Math.round(km) : Math.round(km * 10) / 10); }
// Daily effort chart: rounded bars with a light top, dotted average line, today in gold. Above each bar: the km of the day and, stacked
// upwards in the order the activities started, the icon of each sport (at most 3). The bars are as tall as the room left over.
// maxH = total height of the chart area (bars + km + icons). floor = effort that fills a whole bar at least.
function chart(ctx, P, T, week, x0, pitch, bw, base, maxH, letterY, ls, floor, opts) {
  opts = Object.assign({ avg: "dim" }, opts || {}); // the faint dotted average line is the default
  opts.avg = opts.avg || "dim";
  const icons = week.map(d => d.sports || (d.gym ? ["strength"] : []));
  // one honest scale for the whole week: the tallest day fills the area under its km label, so a bar is always as tall as its effort.
  // The icons live INSIDE the bar (first activity at the bottom) and the ones that do not fit continue above the km number.
  const maxEffort = week.reduce((m, d) => Math.max(m, dayValue(d)), 0);
  const perEffort = (maxH - 11) / Math.max(CHART_KM ? 12 : (floor || 120), maxEffort); // a quiet week does not fill the whole chart
  let todayIdx = -1;
  week.forEach((d, i) => { if (!d.future) todayIdx = i; });
  px(ctx, x0 - 3, base + 1, (week.length - 1) * pitch + bw + 6, 1, P.track);
  const done = week.filter(d => !d.future), avg = done.reduce((t, d) => t + dayValue(d), 0) / Math.max(1, done.length);
  const ay = Math.round(base - avg * perEffort), right = x0 + (week.length - 1) * pitch + bw + 3;
  // average, style "dim": a faint dotted line behind everything, like a chart gridline
  if (opts.avg === "dim" && avg > 0) for (let x = x0 - 3; x < right; x += 4) px(ctx, x, ay, 2, 1, mix(P.track, P.label, 0.35));
  // style "marker": two small arrows at the sides pointing at the average height, nothing crosses the labels
  if (opts.avg === "marker" && avg > 0) {
    [[x0 - 9, 1], [right + 1, -1]].forEach(([mx0, dir]) => [0, 1, 2].forEach(k => px(ctx, dir > 0 ? mx0 + k : mx0 + 2 - k, ay - 2 + k, 1, 5 - 2 * k, P.label)));
  }
  week.forEach((d, i) => {
    const x = x0 + i * pitch, isToday = i === todayIdx;
    const col = isToday ? P.today : P.xp;
    if (dayValue(d) > 0) {
      const h = Math.max(4, Math.round(dayValue(d) * perEffort));
      const top = base - h + 1;
      round(ctx, x, top, bw, h, col);
      px(ctx, x + 1, top, bw - 2, 1, mix(col, "#ffffff", 0.4));
      px(ctx, x + bw - 3, top + 2, 2, h - 3, mix(col, "#000000", 0.18));
      const inside = Math.max(0, Math.floor((h - 2) / 10)), ink = P.bg;
      icons[i].slice(0, inside).forEach((n, k) => drawIcon(ctx, Math.round(x + (bw - 9) / 2) - 1, base - 1 - (k + 1) * 10 + 1, n, ink));
      let y = top - 2;
      if (d.km > 0) { y -= 7; const t = fmtKm(d.km); drawText(ctx, t, x + bw / 2, y, 1, isToday ? P.today : P.text, "c"); y -= 2; }
      icons[i].slice(inside).forEach(n => { y -= 9; drawIcon(ctx, Math.round(x + (bw - 9) / 2), y, n, isToday ? P.today : P.gym); y -= 1; });
    } else {
      px(ctx, x, base - 1, bw, 2, d.future ? P.card : P.track);
      // no bar (for example yoga in the km chart): the icons still stand on the axis
      let y = base - 2;
      icons[i].forEach(n => { y -= 9; drawIcon(ctx, Math.round(x + (bw - 9) / 2), y, n, isToday ? P.today : P.gym); y -= 1; });
    }
    drawText(ctx, T.dayLetters[i], x + bw / 2, letterY, ls, isToday ? P.today : P.label, "c");
  });
  // gutter style: the line only shows between the columns and as a darker stripe across the bars that are taller than the average
  if (opts.avg === "gutter" && avg > 0) week.forEach((d, i) => {
    const x = x0 + i * pitch;
    if (d.effort && base - Math.max(4, Math.round(d.effort * perEffort)) + 1 < ay) px(ctx, x + 1, ay, bw - 2, 1, mix(i === todayIdx ? P.today : P.xp, "#000000", 0.4));
    if (i < week.length - 1) px(ctx, x + bw + 1, ay, pitch - bw - 2, 1, P.label);
    if (i === 0) px(ctx, x - 3, ay, 3, 1, P.label);
    if (i === week.length - 1) px(ctx, x + bw, ay, 3, 1, P.label);
  });
}

// Medium layout B: creature, level, XP and hearts in a left card; kilometers, streak and the weekly chart on the right.
// Health is 5 hearts = 10 lives (a heart is 20 health, a half heart 10).
function mediumB(ctx, P, T, data, cr, prog, avg) {
  const pet = data.pet, hc = healthColor(pet.health, P), counter = "N\u00ba " + pet.creatures;
  const lv = T.lv + " " + pet.level, pct = Math.round(prog * 100) + "%";
  const km = String(data.weekTotal);
  // b1: creature, level, XP and hearts stacked in a left card; kilometers, streak and chart on the right
  card(ctx, P, 4, 4, 120, 150);
  const cb = creatureBox(cr); // tall creatures are drawn smaller so they always fit the card
  drawCreatureStanding(ctx, P, cr, 64, 76, Math.max(1, Math.min(3, Math.floor(108 / cb.w), Math.floor(68 / cb.h))));
  drawText(ctx, lv, 64, 87, 2, P.lv, "c", 108);
  drawText(ctx, T.xp, 12, 107, 1, P.label); fillBar(ctx, P, 27, 104, 90, 11, prog, P.xp, pct);
  hearts(ctx, P, 64 - heartsWidth(3, 2, 5) / 2, 124, 3, 2, pet.health, 5, 5); // 5 hearts = 10 lives, a half heart is one life
  drawText(ctx, km, 134, 10, 4, P.text); drawText(ctx, "KM", 134 + textWidth(km, 4) + 6, 26, 2, P.label);
  drawText(ctx, counter, 328, 12, 1, P.label, "r");
  flame(ctx, 134, 46, 2, P.streak); drawText(ctx, T.streak + " " + pet.streak, 150, 48, 2, P.streak);
  chart(ctx, P, T, data.week, 138, 27, 19, 134, 66, 140, 2, 0, { avg: avg, bg: P.bg });
}

function creatureScale(cr, maxW, maxH, maxS) { const b = creatureBox(cr); return Math.max(1, Math.min(maxS, Math.floor(maxW / b.w), Math.floor(maxH / b.h))); }
// flame + number, centered on cx (align "c") or starting at x (align "l")
function streakLine(ctx, P, x, y, s, text, align, col, ts) {
  ts = ts || s; // flame scale s, text scale ts
  const w = 8 * s + textWidth(text, ts), x0 = align === "c" ? Math.round(x - w / 2) : x;
  flame(ctx, x0, y, s, col);
  drawText(ctx, text, x0 + 8 * s, y + Math.round((7 * s - 7 * ts) / 2), ts, col);
}

// Small A: everything stacked and centered in one card. Top: streak (or the state) on the left and the creature number on the right, both on
// the same line; bottom: the km of the week.
function smallLayout(ctx, P, T, data, cr, prog) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P), km = String(data.weekTotal);
  card(ctx, P, 4, 4, 150, 150);
  drawCreatureStanding(ctx, P, cr, 79, 72, creatureScale(cr, 120, 60, 3));
  drawText(ctx, T.lv + " " + pet.level, 79, 81, 2, P.lv, "c", 130);
  fillBar(ctx, P, 14, 99, 130, 11, prog, P.xp, pct);
  hearts(ctx, P, 79 - heartsWidth(3, 2, 5) / 2, 115, 3, 2, pet.health, 5, 5);
  const gw = textWidth(km, 2) + 4 + textWidth(T.kmShort, 1), gx = Math.round(79 - gw / 2);
  drawText(ctx, km, gx, 136, 2, P.text);
  drawText(ctx, T.kmShort, gx + textWidth(km, 2) + 4, 143, 1, P.label);
  if (data.pending || data.offline) statusTag(ctx, P, T, data, 12, 11, "l");
  else if (pet.mood !== "happy") drawText(ctx, T.mood[pet.mood] || "", 12, 11, 1, hc, "l", 62);
  else streakLine(ctx, P, 12, 11, 1, String(pet.streak), "l", P.streak);
  drawText(ctx, "N\u00ba " + pet.creatures, 146, 11, 1, P.label, "r");
}

// Medium A: the pet is the protagonist (big creature, level, XP, hearts, streak and the km of the week).
function mediumA(ctx, P, T, data, cr, prog) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P);
  card(ctx, P, 4, 4, 114, 150);
  drawCreatureStanding(ctx, P, cr, 61, 118, creatureScale(cr, 104, 96, 4));
  drawText(ctx, T.mood[pet.mood] || "", 61, 134, 2, hc, "c", 104);
  drawText(ctx, T.lv + " " + pet.level, 130, 12, 3, P.lv);
  drawText(ctx, "N\u00ba " + pet.creatures, 326, 14, 1, P.label, "r");
  drawText(ctx, T.xp, 130, 44, 1, P.label); fillBar(ctx, P, 146, 40, 180, 13, prog, P.xp, pct);
  hearts(ctx, P, 130, 62, 4, 3, pet.health, 5, 5);
  streakLine(ctx, P, 130, 94, 2, T.streak + " " + pet.streak + " " + (pet.streak === 1 ? T.day : T.days), "l", P.streak);
  const km = String(data.weekTotal);
  drawText(ctx, km, 130, 118, 4, P.text);
  drawText(ctx, T.kmWeek, 130 + textWidth(km, 4) + 8, 139, 1, P.label);
  statusTag(ctx, P, T, data, 326, 3, "r");
}

// Large: a pet card on top and a weekly chart card below.
function largeLayout(ctx, P, T, data, cr, prog, avg) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P);
  card(ctx, P, 4, 4, 330, 172);
  drawCreatureStanding(ctx, P, cr, 80, 142, creatureScale(cr, 140, 120, 5));
  drawText(ctx, T.mood[pet.mood] || "", 80, 153, 2, hc, "c", 140);
  drawText(ctx, "N\u00ba " + pet.creatures, 326, 12, 1, P.label, "r");
  drawText(ctx, T.lv + " " + pet.level, 168, 24, 4, P.lv);
  drawText(ctx, T.xp, 168, 66, 1, P.label); fillBar(ctx, P, 184, 62, 142, 13, prog, P.xp, pct);
  hearts(ctx, P, 168, 86, 4, 3, pet.health, 5, 5);
  streakLine(ctx, P, 168, 122, 3, T.streak + " " + pet.streak, "l", P.streak, 2);
  card(ctx, P, 4, 182, 330, 168);
  const km = String(data.weekTotal);
  drawText(ctx, km, 18, 194, 4, P.text);
  drawText(ctx, T.kmWeek, 18 + textWidth(km, 4) + 8, 208, 2, P.label);
  chart(ctx, P, T, data.week, 24, 44, 30, 326, 100, 332, 2, 180, { avg: avg, bg: P.card });
  statusTag(ctx, P, T, data, 168, 11, "l");
}

// Small B (and C): level top left, creature number top right, a smaller creature, then streak (left) and km of the week (right) over the XP
// bar, the hearts and a mini chart of the week (B = effort of each day, C = km of each day).
function smallB(ctx, P, T, data, cr, prog) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P), km = String(data.weekTotal);
  card(ctx, P, 4, 4, 150, 150);
  drawText(ctx, T.lv, 12, 11, 1, P.label);
  drawText(ctx, String(pet.level), 12, 21, 3, P.lv);
  drawText(ctx, "N\u00ba " + pet.creatures, 146, 11, 1, P.label, "r");
  drawCreatureStanding(ctx, P, cr, 79, 82, creatureScale(cr, 104, 72, 4));
  // streak on the left, km on the right, same small size as the streak of the small A, on one line over the XP bar
  streakLine(ctx, P, 12, 86, 1, String(pet.streak), "l", P.streak);
  drawText(ctx, T.kmShort, 146, 86, 1, P.label, "r");
  drawText(ctx, km, 146 - textWidth(T.kmShort, 1) - 4, 86, 1, P.text, "r");
  fillBar(ctx, P, 12, 98, 134, 11, prog, P.xp, pct);
  hearts(ctx, P, 79 - heartsWidth(3, 2, 5) / 2, 113, 3, 2, pet.health, 5, 5);
  // a state other than happy (or LOADING / OFFLINE) is written under the hearts, above the mini chart
  if (data.pending || data.offline) statusTag(ctx, P, T, data, 79, 131, "c");
  else if (pet.mood !== "happy") drawText(ctx, T.mood[pet.mood] || "", 79, 131, 1, hc, "c", 134);
  const mx = Math.max(CHART_KM ? 12 : 180, ...data.week.map(dayValue));
  data.week.forEach((d, i) => {
    const x = 20 + i * 18, h = dayValue(d) ? Math.max(2, Math.round(dayValue(d) / mx * 8)) : 1;
    const today = !d.future && (i === data.week.length - 1 || data.week[i + 1].future);
    round(ctx, x, 147 - h, 12, h, dayValue(d) ? (today ? P.today : P.xp) : P.track);
  });
}

// Large B: big creature as the hero, then a row with hearts and XP, then the weekly chart.
function largeB(ctx, P, T, data, cr, prog, avg) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P);
  card(ctx, P, 4, 4, 330, 142);
  drawCreatureStanding(ctx, P, cr, 169, 122, creatureScale(cr, 170, 104, 6));
  drawText(ctx, T.lv, 14, 12, 1, P.label);
  drawText(ctx, String(pet.level), 14, 22, 5, P.lv);
  drawText(ctx, "N\u00ba " + pet.creatures, 326, 12, 1, P.label, "r");
  const st = String(pet.streak), sw = 8 * 3 + textWidth(st, 3);
  streakLine(ctx, P, 326 - sw, 26, 3, st, "l", P.streak);
  drawText(ctx, T.mood[pet.mood] || "", 169, 130, 2, hc, "c", 200);
  card(ctx, P, 4, 152, 150, 48);
  hearts(ctx, P, 79 - heartsWidth(3, 2, 5) / 2, 167, 3, 2, pet.health, 5, 5);
  card(ctx, P, 160, 152, 174, 48);
  drawText(ctx, T.xp, 170, 158, 1, P.label);
  fillBar(ctx, P, 170, 170, 154, 20, prog, P.xp, pct);
  card(ctx, P, 4, 206, 330, 144);
  const km = String(data.weekTotal);
  drawText(ctx, km, 16, 214, 3, P.text);
  drawText(ctx, T.kmWeek, 16 + textWidth(km, 3) + 8, 224, 2, P.label);
  chart(ctx, P, T, data.week, 24, 44, 30, 322, 84, 328, 2, 180, { avg: avg, bg: P.card });
  statusTag(ctx, P, T, data, 170, 158 + 0, "r");
}

function statusTag(ctx, P, T, data, x, y, align) {
  const tag = data.pending ? T.loading : (data.offline ? T.offline : null);
  if (tag) drawText(ctx, tag, x, y, 1, P.label, align);
}

// data: {pet (engine2 summary), week, weekTotal, birth, userKey, pending, offline}. kind: small | medium | large.
function render(kind, cfg, data, lang) {
  const P = PALETTES[cfg.palette] || PALETTES.arcade, T = textsFor(lang), pet = data.pet;
  const size = kind === "small" ? [158, 158] : kind === "large" ? [338, 354] : [338, 158];
  const ctx = new DrawContext();
  ctx.size = new Size(size[0], size[1]);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  px(ctx, 0, 0, size[0], size[1], P.bg);
  const cr = data.creature || creatureLib.forPet(data.userKey, pet, pet.born, pet.graveyard, pet.generation);
  const L = pet.level;
  const prog = L >= 50 ? 1 : Math.max(0, Math.min(1, (pet.xp - engine.xpForLevel(L)) / (engine.xpForLevel(L + 1) - engine.xpForLevel(L))));

  CHART_KM = cfg.layout === "c";
  const lay = cfg.layout === "c" ? "b" : cfg.layout; // c = b with km bars (prototype)
  if (kind === "small") (lay === "b" ? smallB : smallLayout)(ctx, P, T, data, cr, prog);
  else if (kind === "medium" && lay === "a") mediumA(ctx, P, T, data, cr, prog);
  else if (kind === "medium") { // layout b
    mediumB(ctx, P, T, data, cr, prog, cfg.avg);
    statusTag(ctx, P, T, data, 330, 4, "r");
  } else (lay === "b" ? largeB : largeLayout)(ctx, P, T, data, cr, prog, cfg.avg);
  return ctx.getImage();
}
if (typeof module !== "undefined") module.exports = { render, textsFor, PALETTES, STRINGS, textWidth, drawText, GL };

});

// ===== runpet2-widget.js =====
// Runpet v2 widget (Scriptable adapter): reads Garmin, advances the pet from a stored checkpoint and draws the widget.
// This file only works inside Scriptable. It is combined with the other modules into the single file `runpet2.js`
// by `node tools/build-runpet.js --v2`. The layouts live in runpet-ui.js (shared with the computer preview).
//
// Widget Parameter (optional): "layout,palette,birth"
//   layout:  a | b | c, three designs for every size (small, medium, large): a = the pet is the protagonist, b = a different arrangement
//            with the weekly chart (medium and large) or a mini chart (small) whose bars measure effort, c = like b but the bars measure km
//            (a day without km, like yoga, has no bar, only its icons)
//   palette: arcade | paper | retro | neon
//   birth:   YYYY-MM-DD, or "first". By default the pet is born the day it is created. With a date the pet is born then and
//            your history since that day is loaded. With "first" it is born on the day of your first Garmin activity.
//   Examples: a,arcade   |   b,paper,2026-01-01   |   a,arcade,first
// First run with a long history: run the script inside Scriptable once (no time limit); the widget then only adds new days.
const syncLib = require("./runpet-sync2.js");
const ui = require("./runpet-ui.js");
const limiterLib = require("./runpet-limiter.js");

const DEFAULTS = { layout: "a", palette: "arcade", birth: null };
const WIDGET_CHUNK_BUDGET = 6;           // history chunks per widget refresh (each chunk is about 2 requests)
// Garmin publishes no request limits, so requests are queued: a gap between them, a budget per run and per hour (shared by every
// run) and, after an HTTP 429, a pause of at least one hour. A long history loads little by little over several runs.
// Steady pace: one request every 1.5 s = 40 per minute, never a burst (about 40 requests per minute for several minutes did not trigger
// HTTP 429, 150 in a few minutes did). Inside Scriptable a run has no budget, so the whole history loads in one go (about a minute for
// ten years). A widget run lasts about 30 s, so it does at most 12 requests and the history finishes over a few refreshes.
const MAX_PER_RUN = config.runsInWidget ? 12 : Infinity;
const MAX_PER_HOUR = 300;                // safety net shared by all runs; normal days use about 4 per hour
const KEY_NAME = "garmin_personal_api_key";
const TOKEN_CACHE = "garmin_token_cache";
const BASE = "https://personal.connectapi.garmin.com";
const LANG = Device.language();

const TXT = {
  en: { keyTitle: "Garmin key", keyMsg: "Paste your Personal API Key (it is stored in the iPhone Keychain).", save: "Save", cancel: "Cancel", keyRejected: "Garmin rejected the key (wrong or expired). It was removed: run the script again to enter a new one.",
          birthTitle: "Load your history?", birthMsg: "RunPet can read your whole Garmin history so the pet starts where your training really is. Otherwise a new pet is born today at level 1.", birthYes: "Load my history (recommended)", birthNo: "Start today" },
  es: { keyTitle: "Clave de Garmin", keyMsg: "Pega tu Personal API Key (se guarda en el llavero del iPhone).", save: "Guardar", cancel: "Cancelar", keyRejected: "Garmin rechazo la clave (incorrecta o caducada). Se ha borrado: ejecuta el script otra vez para poner una nueva.",
          birthTitle: "Cargar tu historial?", birthMsg: "RunPet puede leer todo tu historial de Garmin para que la mascota empiece donde esta tu entrenamiento de verdad. Si no, nace una nueva hoy en el nivel 1.", birthYes: "Cargar mi historial (recomendado)", birthNo: "Empezar hoy" }
};
const T = TXT[String(LANG).toLowerCase().startsWith("es") ? "es" : "en"];

function readConfig() {
  const c = Object.assign({}, DEFAULTS);
  if (args.widgetParameter) {
    let p = String(args.widgetParameter).split(",").map(s => s.trim().toLowerCase());
    if (p[0] === "beast") p = p.slice(1); // v1 Parameters started with the species
    if (p[0] === "a" || p[0] === "b" || p[0] === "c") c.layout = p[0];
    if (ui.PALETTES[p[1]]) c.palette = p[1];
    if (p[2] === "first" || syncLib.isValidDate(p[2])) c.birth = p[2];
  }
  return c;
}

// ---------- storage ----------
const fm = FileManager.local();
const CHECKPOINT_PATH = fm.joinPath(fm.documentsDirectory(), "runpet2-checkpoint.json");
const store = {
  load() { try { return fm.fileExists(CHECKPOINT_PATH) ? JSON.parse(fm.readString(CHECKPOINT_PATH)) : null; } catch (e) { return null; } },
  save(o) { fm.writeString(CHECKPOINT_PATH, JSON.stringify(o)); }
};
const SETTINGS_PATH = fm.joinPath(fm.documentsDirectory(), "runpet2-settings.json");
const settings = {
  load() { try { return fm.fileExists(SETTINGS_PATH) ? JSON.parse(fm.readString(SETTINGS_PATH)) : {}; } catch (e) { return {}; } },
  save(o) { fm.writeString(SETTINGS_PATH, JSON.stringify(o)); }
};
const REQUEST_LOG_PATH = fm.joinPath(fm.documentsDirectory(), "runpet2-requests.json");
const limiter = limiterLib.createLimiter({
  log: {
    load() { try { return fm.fileExists(REQUEST_LOG_PATH) ? JSON.parse(fm.readString(REQUEST_LOG_PATH)) : null; } catch (e) { return null; } },
    save(o) { fm.writeString(REQUEST_LOG_PATH, JSON.stringify(o)); }
  },
  maxPerRun: MAX_PER_RUN, maxPerHour: MAX_PER_HOUR, minGapMs: 1500,
  sleep: ms => new Promise(r => Timer.schedule(ms, false, r))
});
function httpError(req, what) {
  const e = new Error("HTTP " + req.response.statusCode + " " + what);
  e.status = req.response.statusCode;
  const h = req.response.headers || {};
  e.retryAfter = Number(h["Retry-After"] || h["retry-after"]) || 0;
  return e;
}
function pad2(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }

// ---------- Garmin (Personal API) ----------
function jwtExpMs(token) {
  try {
    let p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    while (p.length % 4) p += "=";
    const payload = JSON.parse(Data.fromBase64String(p).toRawString());
    return payload.exp ? payload.exp * 1000 : null;
  } catch (e) { return null; }
}
async function getKey() {
  if (Keychain.contains(KEY_NAME)) return Keychain.get(KEY_NAME);
  if (config.runsInWidget) return null;
  const a = new Alert();
  a.title = T.keyTitle;
  a.message = T.keyMsg;
  a.addSecureTextField("key");
  a.addAction(T.save);
  a.addCancelAction(T.cancel);
  if ((await a.present()) === -1) return null;
  const k = a.textFieldValue(0).trim();
  if (!k) return null;
  Keychain.set(KEY_NAME, k);
  return k;
}
const requestToken = limiter.wrap(async function (key) {
  const req = new Request(BASE + "/personalapitoken-service/personal-api/personal-api-key/token");
  req.method = "POST";
  req.headers = { "Authorization": "ApiKey " + key };
  const body = (await req.loadString()).trim();
  if (req.response.statusCode !== 200) throw httpError(req, "token");
  return body;
});
async function getToken(key) {
  if (Keychain.contains(TOKEN_CACHE)) {
    try {
      const c = JSON.parse(Keychain.get(TOKEN_CACHE));
      if (c.exp - 600000 > Date.now()) return c.token;
    } catch (e) {}
  }
  const body = await requestToken(key);
  let token = body;
  if (body.startsWith("{")) { const j = JSON.parse(body); token = j.access_token || j.token; }
  if (!token) throw new Error("response without token");
  Keychain.set(TOKEN_CACHE, JSON.stringify({ token: token, exp: jwtExpMs(token) || (Date.now() + 3600000) }));
  return token;
}
function makeGet(key) {
  // every request waits its turn in the queue; an expired token is renewed once, any other error is reported as it is (no retries)
  const fetchOnce = limiter.wrap(async function (path, token) {
    const req = new Request(BASE + path);
    req.method = "GET";
    req.headers = { "Authorization": "Bearer " + token, "Accept": "application/json" };
    const text = await req.loadString();
    const st = req.response.statusCode;
    if (st !== 200) throw httpError(req, path.split("?")[0]);
    return JSON.parse(text);
  });
  return async function get(path) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await getToken(key);
      try { return await fetchOnce(path, token); } catch (e) {
        if ((e.status === 401 || e.status === 403) && attempt === 0) { if (Keychain.contains(TOKEN_CACHE)) Keychain.remove(TOKEN_CACHE); continue; }
        throw e;
      }
    }
    throw new Error("not authorized");
  };
}

// ---------- widget ----------
function buildWidget(kind, cfg, data) {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = ui.render(kind, cfg, data, LANG);
  w.refreshAfterDate = new Date(Date.now() + (data.pending ? 15 : 30) * 60 * 1000);
  return w;
}
function errorWidget(message) {
  const w = new ListWidget();
  w.backgroundColor = new Color(ui.PALETTES.arcade.bg);
  const t = w.addText("RUNPET\n" + message);
  t.textColor = new Color("#ff6a5e");
  t.font = Font.systemFont(11);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  return w;
}

// ---------- run ----------
const cfg = readConfig();
let data = null, failure = null;
try {
  const key = await getKey();
  if (!key) throw new Error("No Garmin key. Run this script once inside Scriptable to save it.");
  // Running inside Scriptable there is no widget Parameter, so ask ONCE (when the pet is new) whether to load the Garmin history.
  if (!config.runsInWidget && !cfg.birth) {
    const st = settings.load();
    const cp = store.load();
    const young = !cp || !cp.birth || cp.birth >= ymd(new Date(Date.now() - 30 * 86400000));
    if (!st.birthAsked && young) {
      const a = new Alert();
      a.title = T.birthTitle;
      a.message = T.birthMsg;
      a.addAction(T.birthYes);
      a.addCancelAction(T.birthNo);
      if ((await a.presentAlert()) === 0) cfg.birth = "first";
      st.birthAsked = true;
      settings.save(st);
    }
  }
  const get = makeGet(key);
  data = await syncLib.sync({
    today: ymd(new Date()),
    birth: cfg.birth,
    fetchRange: (from, to) => get("/activitylist-service/activities/search/activities?startDate=" + from + "&endDate=" + to + "&limit=99"),
    fetchAsc: (from, limit) => get("/activitylist-service/activities/search/activities?startDate=" + from + "&sortOrder=asc&limit=" + limit),
    fetchSleep: (from, to) => get("/sleep-service/sleep/dailySleepSummariesByDate?startDate=" + from + "&endDate=" + to),
    fetchZones: () => get("/biometric-service/heartRateZones/v2"),
    store: store,
    budget: config.runsInWidget ? WIDGET_CHUNK_BUDGET : Infinity
  });
} catch (e) {
  failure = String(e && e.message ? e.message : e);
  console.error(failure);
  // Garmin rejected the key (wrong or expired): forget it so running the script inside Scriptable asks for a new one
  if (!config.runsInWidget && (e.status === 401 || e.status === 403) && /token/.test(failure)) {
    if (Keychain.contains(KEY_NAME)) Keychain.remove(KEY_NAME);
    if (Keychain.contains(TOKEN_CACHE)) Keychain.remove(TOKEN_CACHE);
    failure = T.keyRejected;
  }
}
if (config.runsInWidget) {
  if (!data) Script.setWidget(errorWidget(failure));
  else {
    const kind = config.widgetFamily === "small" ? "small" : (config.widgetFamily === "large" ? "large" : "medium");
    Script.setWidget(buildWidget(kind, cfg, data));
  }
} else if (!data) {
  await errorWidget(failure).presentMedium();
} else {
  await buildWidget("small", cfg, data).presentSmall();
  await buildWidget("medium", cfg, data).presentMedium();
  await buildWidget("large", cfg, data).presentLarge();
}
Script.complete();
