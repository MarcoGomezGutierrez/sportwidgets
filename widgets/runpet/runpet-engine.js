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
