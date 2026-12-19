// Runpet: evolving running pet widget for Scriptable (iPhone). Garmin compatible.
// GENERATED FILE: do not edit. Edit the files in widgets/runpet/ and run: node tools/build-runpet.js
// Parameter (optional): "species,layout,palette,birth"  e.g. beast,a,arcade  or  beast,b,paper,2026-01-01
const __modules = {};
function __define(name, factory) {
  const module = { exports: {} };
  factory(module, (p) => __modules[p.replace(/^\.\//, "").replace(/\.js$/, "")]);
  __modules[name] = module.exports;
}
function require(p) { return __modules[p.replace(/^\.\//, "").replace(/\.js$/, "")]; }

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

// ===== beast-generator.js =====
__define("beast-generator", function (module, require) {
// Beast generator: pixel creature on a 28x28 grid, drawn only with rectangles (reusable in Scriptable).
// build(form 1-10, {speed,endurance,strength} 0-3, level 1-50) -> grid of color keys; toSvg(grid, scale) -> SVG string.
const W=28, CX=13.5, G=27;
const FORM_START_LEVELS=[1,4,8,13,19,26,33,40,46,50];
const PAL={m:'#5f7ea8',d:'#34495f',l:'#cfdcec',a:'#ff8a3d',e:'#1c1c24',w:'#ffffff',
 v:'#35d0c8',V:'#1d8f89',u:'#8a5cd6',U:'#4f2f92',s:'#e24b4a',S:'#a32d2d',A:'#d9561a',
 // auras: speed 1-3, endurance 4-6, strength 7-9, neutral o/O/0
 '1':'#7fe6df','2':'#b8fff6','3':'#f2fffd','4':'#b08cf0','5':'#d9c4ff','6':'#f6eeff','7':'#ff7a6e','8':'#ffb09a','9':'#fff0e8','o':'#ffb347','O':'#ffd75e','0':'#fff6c8'};
const FORMS=[[4.5,4,3,2.5,1,2],[4.5,4,3.5,3,1,3],[5,4.5,4,3.5,2,3],[5,4.5,4.5,4,2,4],[5.5,5,5,4,2,4],
 [5.5,5,5.5,4.5,2,4],[6,5,6,4.5,2,5],[6,5.5,6.5,5,2,5],[6.5,5.5,7,5,2,5],[6.5,5.5,7.5,5,2,5]];
function build(form,t,level){
 level=level||FORM_START_LEVELS[form-1];
 const wSpeed=t.speed/3, wEndu=t.endurance/3, wStr=t.strength/3;
 const g=Array.from({length:W},()=>Array(W).fill('.'));
 const P=(x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&x<W&&y>=0&&y<W)g[y][x]=c};
 const PM=(x,y,c)=>{P(x,y,c);P(27-x,y,c)};
 const inE=(x,y,cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
 const ell=(cx,cy,rx,ry,c,only)=>{for(let y=0;y<W;y++)for(let x=0;x<W;x++)if(inE(x,y,cx,cy,rx,ry)&&(!only||only(x,y)))P(x,y,c)};
 const ellM=(cx,cy,rx,ry,c)=>{for(let y=0;y<W;y++)for(let x=0;x<W;x++)if(inE(x,y,cx,cy,rx,ry))PM(x,y,c)};
 let [hrx,hry,brx,bry,lh,eh]=FORMS[form-1];
 const adult=form>=3;
 const dv=Math.max(0,Math.min(1,(form-3)/4)); // how much the face diverges by branch
 const sh=Math.max(2,brx*(1+0.34*wStr+0.20*wSpeed-0.30*wEndu));
 const wa=Math.max(1.8,brx*(1+0.08*wStr+0.02*wSpeed-0.38*wEndu));
 hrx=hrx*(1+(0.14*wStr-0.10*wSpeed-0.04*wEndu)*dv);
 hry=hry*(1+(0.10*wSpeed-0.05*wStr)*dv);
 if(adult)lh=lh+Math.round(2*wEndu*(form>=5?1:0.5)+1*wSpeed*(form>=5?1:0));
 eh=eh+Math.round((2.5*wSpeed-1.5*wStr)*dv);
 const bcy=G-lh-bry, hcy=bcy-bry-hry+2, top=bcy-bry;
 eh=Math.max(1,Math.min(eh,Math.floor(hcy-hry*0.7)));
 const armW=adult?Math.max(2,2+Math.round(3.6*wStr+1.2*wSpeed-0.8*wEndu)):0;
 const armL=adult?5+Math.round(2.4*wStr+0.6*wSpeed):0;
 const mx=Math.max(t.speed,t.endurance,t.strength);
 const dom=[];if(mx>0){if(t.speed===mx)dom.push('v');if(t.endurance===mx)dom.push('u');if(t.strength===mx)dom.push('s')}
 // ---- AURA by level: always drawn first, fills the whole background ----
 const I=Math.min(1,level/50);
 if(I>=0.2){const th=dom.length===1?dom[0]:'n';const ch={v:['1','2','3'],u:['4','5','6'],s:['7','8','9'],n:['o','O','0']}[th];
  const ry=8+5.5*I, rx=7.5+6*I, cy=G-ry+0.5; // anchored to the ground
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
   const nx=(x-CX)/rx,ny=(y-cy)/ry,d=Math.sqrt(nx*nx+ny*ny),ang=Math.atan2(ny,nx);
   const fl=I>=0.5?1+0.14*I*Math.abs(Math.sin(4*ang+1))*(ny<0?1.9:0.5):1,dd=d/fl;
   if(dd>1)continue;
   if(dd>0.84){ if(I>=0.5||(x+y)%2===0)P(x,y,ch[0]) }
   else if(dd>0.68&&I>=0.3)P(x,y,ch[1]);
   else P(x,y,I>=0.7?ch[2]:I>=0.3?ch[1]:ch[0]);
  }}
 // ---- solid mane attached to the head (with spikes) ----
 if(form>=4){const k=Math.min(2.2,0.8+(form-3)*0.22), amp=Math.min(2.6,0.9+(form-3)*0.25), N=form>=8?8:6;
  const mcx=CX,mcy=hcy+0.3;
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
   if(y>hcy+hry*0.55)continue;
   const nx=(x-mcx)/(hrx+k),ny=(y-mcy)/(hry+k),d=Math.sqrt(nx*nx+ny*ny);
   const ang=Math.atan2(ny,nx),tri=Math.abs(((ang*N/(2*Math.PI))%1+1)%1-0.5)*2;
   const reach=1+amp*tri/(hrx+k)*1.6;
   if(d<=reach*0.9&&!inE(x,y,CX,hcy,hrx,hry)){
     const inner=inE(x,y,CX,hcy,hrx+1.2,hry+1.2);
     P(x,y,inner?'A':'a')}}}
 // ---- trapezoid torso ----
 const rows=[];
 for(let y=Math.floor(top);y<=Math.ceil(bcy+bry);y++){const u=(y-bcy)/bry;if(Math.abs(u)>1)continue;
  const base=sh+(wa-sh)*(u+1)/2, hw=base*Math.sqrt(1-Math.pow(Math.abs(u),4));
  rows.push([y,hw]);for(let x=0;x<W;x++)if(Math.abs(x-CX)<=hw)P(x,y,'m')}
 if(adult&&mx>0)rows.forEach(([y,hw],i)=>{if(i<2||i>=rows.length-1)return;const c=dom[Math.min(dom.length-1,Math.floor((i-2)/(rows.length-3)*dom.length))];for(let x=0;x<W;x++)if(Math.abs(x-CX)<=hw-1.4)P(x,y,c)});
 else ell(CX,bcy+1,wa*0.6,bry*0.6,'l');
 // ---- legs ----
 const legW=1+Math.round(1+0.8*wStr+1.0*wSpeed-0.8*wEndu);
 const lx=Math.round(CX-Math.max(2,wa*0.5)),lx0=lx-Math.floor(legW/2);
 for(let i=0;i<lh;i++){const y=G-lh+1+i;for(let k=0;k<legW;k++)PM(lx0+k,y,((t.speed>=2&&i>=lh-1)||(t.speed>=3&&i===0))?'v':'m')}
 if(form>=7){PM(lx0,G,'w');PM(lx0+legW-1,G,'w')}
 // ---- arms ----
 if(adult){const acx=CX-sh-armW/2+1.4;
  const ya=top+armL*0.32+1, yb=top+armL*0.78+1;
  ellM(acx,ya,armW/2+0.3,armL*0.40,'m');
  ellM(acx+0.2,yb,Math.max(1,armW/2-0.9),armL*0.30,'m');
  if(wStr>=0.6)PM(Math.round(acx),Math.round(top+armL*0.25+1),'l');
  PM(Math.round(acx),Math.round(top+armL+2),'d');PM(Math.round(acx)+1,Math.round(top+armL+2),'d');
  const band=(y,c)=>{const yy=Math.round(y);for(let x=0;x<14;x++)if(g[yy][x]==='m')PM(x,yy,c)};
  if(t.speed>=1)band(yb+1,'v'); if(t.speed>=2)band(ya-1,'v'); if(t.speed>=3)band(ya+1,'V')}
 // ---- ears ----
 const roundEars=wStr*dv>=0.5&&wStr>wSpeed;
 if(roundEars){const ex=CX-hrx*0.85,ey=hcy-hry*0.7;ellM(ex,ey,2.2,2.2,'m');ellM(ex+0.3,ey+0.3,1,1,'d')}
 else for(let i=0;i<eh;i++){const ex=Math.round(CX-hrx*0.7)+Math.floor(i/3);const ey=Math.round(hcy-hry*0.7)-i;PM(ex,ey,'m');PM(ex+1,ey,'m');if(i<eh-1)PM(ex+2,ey,'m');PM(ex+1,ey+1,'d')}
 // ---- head ----
 ell(CX,hcy,hrx,hry,'m');
 const mzw=hrx*(0.5+0.2*wStr*dv-0.12*wSpeed*dv), mzh=hry*(0.38+0.10*wSpeed*dv);
 ell(CX,hcy+hry*0.45,mzw,mzh,'l');
 P(13,Math.round(hcy+hry*0.3),'d');P(14,Math.round(hcy+hry*0.3),'d');
 const ex=Math.round(CX-hrx*0.48),ey=Math.round(hcy-hry*0.15);
 const ec=form>=8?'a':'e';PM(ex,ey,ec);if(form>=3)PM(ex,ey+1,ec);if(form<8)PM(ex+1,ey,'w');
 if(wStr*dv>=0.5){PM(ex,ey-1,'d');PM(ex+1,ey-1,'d')}
 if(form>=5)PM(Math.round(CX-1.5),Math.round(hcy+hry*0.75),'w');
 if(wStr*dv>=0.65){PM(Math.round(CX-3),Math.round(hcy+hry*0.7),'w');PM(Math.round(CX-3),Math.round(hcy+hry*0.7)+1,'w')}
 if(mx>=1&&adult){const y=Math.round(hcy-hry*0.5);for(let x=0;x<W;x++)if(inE(x,y,CX,hcy,hrx,hry))P(x,y,dom[0])}
 return g;
}
function toSvg(g,sc){let o='';g.forEach((r,y)=>r.forEach((c,x)=>{if(c!=='.')o+=`<rect x="${x*sc}" y="${y*sc}" width="${sc}" height="${sc}" fill="${PAL[c]}"/>`}));return `<svg xmlns="http://www.w3.org/2000/svg" width="${W*sc}" height="${W*sc}" viewBox="0 0 ${W*sc} ${W*sc}" shape-rendering="crispEdges">${o}</svg>`}
if(typeof module!=='undefined')module.exports={build,toSvg,PAL,FORMS,W,FORM_START_LEVELS};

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

// ===== runpet-widget.js =====
// Runpet widget (Scriptable adapter): reads Garmin, advances the pet from a stored checkpoint and draws the widget.
// This file only works inside Scriptable. It is combined with the engine, the generator and the sync module
// into the single file `runpet.js` by `node tools/build-runpet.js`.
//
// Widget Parameter (optional): "species,layout,palette,birth"
//   species: beast
//   layout:  a (pet is the protagonist) | b (pet + weekly bars)       (small is always a)
//   palette: arcade | paper
//   birth:   YYYY-MM-DD. By default the pet is born the day it is created. With a date, the pet is born then
//            and your history since that day is loaded.
//   Examples: beast,a,arcade   |   beast,b,paper,2026-01-01
const engine = require("./runpet-engine.js");
const beast = require("./beast-generator.js");
const syncLib = require("./runpet-sync.js");

const DEFAULTS = { species: "beast", layout: "a", palette: "arcade", birth: null };
const GYM_KEYS = ["strength_training"]; // typeKeys that count as a gym session (to verify with real data)
const WIDGET_CHUNK_BUDGET = 6;           // history chunks per widget refresh (inside the app there is no limit)
const KEY_NAME = "garmin_personal_api_key";
const TOKEN_CACHE = "garmin_token_cache";
const BASE = "https://personal.connectapi.garmin.com";

// ---------- texts (es / en) ----------
const STRINGS = {
  en: { lv: "LV", xp: "XP", health: "HEALTH", streak: "STREAK", day: "DAY", days: "DAYS", kmWeek: "KM WEEK", loading: "LOADING", offline: "OFFLINE",
        mood: { happy: "HAPPY", worried: "WORRIED", sick: "SICK", critical: "CRITICAL", recovering: "RECOVERING", dead: "DEAD" }, dayLetters: "MTWTFSS",
        keyTitle: "Garmin key", keyMsg: "Paste your Personal API Key (it is stored in the iPhone Keychain).", save: "Save", cancel: "Cancel" },
  es: { lv: "NIV", xp: "XP", health: "SALUD", streak: "RACHA", day: "DIA", days: "DIAS", kmWeek: "KM SEMANA", loading: "CARGANDO", offline: "SIN RED",
        mood: { happy: "FELIZ", worried: "PREOCUPADO", sick: "ENFERMO", critical: "CRITICO", recovering: "RECUPERANDO", dead: "MUERTO" }, dayLetters: "LMXJVSD",
        keyTitle: "Clave de Garmin", keyMsg: "Pega tu Personal API Key (se guarda en el llavero del iPhone).", save: "Guardar", cancel: "Cancelar" }
};
const T = STRINGS[String(Device.language()).toLowerCase().startsWith("es") ? "es" : "en"];

// ---------- palettes (only the widget UI; the creature has its own colors) ----------
const PALETTES = {
  arcade: { bg: "#14182a", track: "#2a3050", label: "#9aa0c8", lv: "#ffd75e", xp: "#5ec6a0", streak: "#ff9f43", text: "#e8e8ff", today: "#ffd75e", gym: "#e8e8ff" },
  paper:  { bg: "#f4ecd8", track: "#d9cfb4", label: "#5d5d6b", lv: "#b13e53", xp: "#3b5dc9", streak: "#b13e53", text: "#1a1c2c", today: "#b13e53", gym: "#1a1c2c" }
};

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

// ---------- configuration ----------
function readConfig() {
  const c = Object.assign({}, DEFAULTS);
  if (args.widgetParameter) {
    const p = String(args.widgetParameter).split(",").map(s => s.trim().toLowerCase());
    if (p[0] === "beast") c.species = p[0];
    if (p[1] === "a" || p[1] === "b") c.layout = p[1];
    if (PALETTES[p[2]]) c.palette = p[2];
    if (syncLib.isValidDate(p[3])) c.birth = p[3];
  }
  return c;
}

// ---------- Garmin (Personal API) ----------
const fm = FileManager.local();
const CHECKPOINT_PATH = fm.joinPath(fm.documentsDirectory(), "runpet-checkpoint.json");
const store = {
  load() { try { return fm.fileExists(CHECKPOINT_PATH) ? JSON.parse(fm.readString(CHECKPOINT_PATH)) : null; } catch (e) { return null; } },
  save(o) { fm.writeString(CHECKPOINT_PATH, JSON.stringify(o)); }
};
function pad2(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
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
async function getToken(key) {
  if (Keychain.contains(TOKEN_CACHE)) {
    try {
      const c = JSON.parse(Keychain.get(TOKEN_CACHE));
      if (c.exp - 600000 > Date.now()) return c.token;
    } catch (e) {}
  }
  const req = new Request(BASE + "/personalapitoken-service/personal-api/personal-api-key/token");
  req.method = "POST";
  req.headers = { "Authorization": "ApiKey " + key };
  const body = (await req.loadString()).trim();
  if (req.response.statusCode !== 200) throw new Error("token HTTP " + req.response.statusCode);
  let token = body;
  if (body.startsWith("{")) { const j = JSON.parse(body); token = j.access_token || j.token; }
  if (!token) throw new Error("response without token");
  Keychain.set(TOKEN_CACHE, JSON.stringify({ token: token, exp: jwtExpMs(token) || (Date.now() + 3600000) }));
  return token;
}
function makeFetchRange(key) {
  return async function fetchRange(from, to) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await getToken(key);
      const req = new Request(BASE + "/activitylist-service/activities/search/activities?startDate=" + from + "&endDate=" + to + "&limit=99");
      req.method = "GET";
      req.headers = { "Authorization": "Bearer " + token, "Accept": "application/json" };
      const text = await req.loadString();
      const st = req.response.statusCode;
      if (st === 401 || st === 403) { if (Keychain.contains(TOKEN_CACHE)) Keychain.remove(TOKEN_CACHE); continue; }
      if (st !== 200) throw new Error("activities HTTP " + st);
      const list = JSON.parse(text);
      if (!Array.isArray(list)) throw new Error("unexpected response");
      return list;
    }
    throw new Error("not authorized");
  };
}

// ---------- drawing ----------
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
function drawText(ctx, text, x, y, s, col, align, maxW) {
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
        px(ctx, x + q * s, y + r * s, (e - q) * s, s, col);
        q = e;
      }
    }
    x += (g[0].length + 1) * s;
  }
}
function drawCreature(ctx, pet, x, y, sc) {
  const grid = beast.build(pet.form, pet.tiers, pet.level);
  for (let j = 0; j < grid.length; j++) {
    let i = 0;
    while (i < grid[j].length) { // merge horizontal runs of the same color
      const c = grid[j][i];
      if (c === ".") { i++; continue; }
      let e = i;
      while (e < grid[j].length && grid[j][e] === c) e++;
      px(ctx, x + i * sc, y + j * sc, (e - i) * sc, sc, beast.PAL[c]);
      i = e;
    }
  }
}
function blocks(ctx, x, y, n, total, w, gap, h, col, off) {
  for (let i = 0; i < total; i++) px(ctx, x + i * (w + gap), y, w, h, i < n ? col : off);
}
function dumbbell(ctx, x, y, col) { // 16x6 icon
  px(ctx, x, y, 2, 6, col); px(ctx, x + 2, y + 2, 8, 2, col); px(ctx, x + 10, y, 2, 6, col);
}
function healthColor(h) { return h >= 67 ? "#7dffb0" : h >= 34 ? "#ffd75e" : "#ff6a5e"; }

function weekBars(ctx, P, week, x0, pitch, bw, base, maxH, letterY, letterScale) {
  const mx = Math.max(20, ...week.map(d => d.km));
  let todayIdx = -1;
  week.forEach((d, i) => { if (!d.future) todayIdx = i; });
  week.forEach((d, i) => {
    const x = x0 + i * pitch;
    const h = d.km ? Math.max(3, d.km / mx * maxH) : 2;
    px(ctx, x, base - h, bw, h, d.km ? (i === todayIdx ? P.today : P.xp) : P.track);
    if (d.gym) dumbbell(ctx, x + (bw - 12) / 2, base - h - 9, P.gym);
    drawText(ctx, T.dayLetters[i], x + bw / 2, letterY, letterScale, P.label, "c");
  });
}

function statusTag(ctx, P, data, x, y, align) {
  const tag = data.pending ? T.loading : (data.offline ? T.offline : null);
  if (tag) drawText(ctx, tag, x, y, 1, P.label, align);
}

function render(kind, cfg, data) {
  const P = PALETTES[cfg.palette], pet = data.pet;
  const size = kind === "small" ? [158, 158] : kind === "large" ? [338, 354] : [338, 158];
  const ctx = new DrawContext();
  ctx.size = new Size(size[0], size[1]);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  px(ctx, 0, 0, size[0], size[1], P.bg);
  const L = pet.level;
  const prog = L >= 50 ? 1 : Math.max(0, Math.min(1, (pet.xp - engine.xpForLevel(L)) / (engine.xpForLevel(L + 1) - engine.xpForLevel(L))));
  const hc = healthColor(pet.health), mood = T.mood[pet.mood] || "";
  const streakTxt = T.streak + " " + pet.streak + " " + (pet.streak === 1 ? T.day : T.days);
  const lvTxt = T.lv + " " + L;

  if (kind === "small") {
    drawCreature(ctx, pet, 23, 4, 4);
    drawText(ctx, lvTxt, 79, 119, 2, P.lv, "c");
    blocks(ctx, 19, 137, Math.round(pet.health / 10), 10, 10, 2, 5, hc, P.track);
    drawText(ctx, T.streak + " " + pet.streak, 79, 146, 1, P.streak, "c");
    statusTag(ctx, P, data, 6, 6, "l");
  } else if (kind === "medium" && cfg.layout === "a") {
    drawCreature(ctx, pet, 12, 24, 4);
    drawText(ctx, lvTxt, 140, 14, 3, P.lv);
    drawText(ctx, mood, 324, 18, 2, hc, "r", 120);
    drawText(ctx, T.xp, 140, 52, 2, P.label);
    px(ctx, 172, 53, 152, 10, P.track); px(ctx, 172, 53, Math.round(152 * prog), 10, P.xp);
    drawText(ctx, T.health, 140, 76, 2, P.label, "l", 76);
    blocks(ctx, 220, 77, Math.round(pet.health / 10), 10, 8, 2, 10, hc, P.track);
    drawText(ctx, streakTxt, 140, 100, 2, P.streak, "l", 184);
    drawText(ctx, data.weekTotal + " " + T.kmWeek, 140, 126, 2, P.text, "l", 184);
    statusTag(ctx, P, data, 324, 4, "r");
  } else if (kind === "medium") { // layout b
    drawCreature(ctx, pet, 10, 8, 3);
    drawText(ctx, lvTxt, 14, 96, 2, P.lv, "l", 90);
    drawText(ctx, T.streak + " " + pet.streak, 14, 116, 1, P.streak);
    blocks(ctx, 14, 134, Math.round(pet.health / 12.5), 8, 9, 2, 8, hc, P.track);
    drawText(ctx, String(data.weekTotal), 104, 12, 5, P.text);
    drawText(ctx, "KM", 104 + textWidth(String(data.weekTotal), 5) + 8, 28, 2, P.label);
    weekBars(ctx, P, data.week, 104, 30, 22, 126, 52, 133, 2);
    statusTag(ctx, P, data, 324, 4, "r");
  } else { // large
    drawCreature(ctx, pet, 14, 14, 5);
    drawText(ctx, lvTxt, 170, 20, 3, P.lv);
    drawText(ctx, mood, 324, 52, 2, hc, "r", 150);
    drawText(ctx, T.xp, 170, 76, 2, P.label);
    px(ctx, 202, 77, 122, 10, P.track); px(ctx, 202, 77, Math.round(122 * prog), 10, P.xp);
    drawText(ctx, T.health, 170, 100, 2, P.label, "l", 72);
    blocks(ctx, 244, 101, Math.round(pet.health / 10), 10, 6, 2, 10, hc, P.track);
    drawText(ctx, streakTxt, 170, 124, 2, P.streak, "l", 154);
    drawText(ctx, String(data.weekTotal), 14, 176, 4, P.text);
    drawText(ctx, T.kmWeek, 14 + textWidth(String(data.weekTotal), 4) + 8, 190, 2, P.label);
    weekBars(ctx, P, data.week, 20, 44, 32, 316, 100, 326, 2);
    statusTag(ctx, P, data, 324, 4, "r");
  }
  return ctx.getImage();
}

function buildWidget(kind, cfg, data) {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = render(kind, cfg, data);
  w.refreshAfterDate = new Date(Date.now() + (data.pending ? 15 : 30) * 60 * 1000);
  return w;
}
function errorWidget(message) {
  const w = new ListWidget();
  w.backgroundColor = new Color(PALETTES.arcade.bg);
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
  data = await syncLib.sync({
    today: ymd(new Date()),
    birth: cfg.birth,
    fetchRange: makeFetchRange(key),
    store: store,
    budget: config.runsInWidget ? WIDGET_CHUNK_BUDGET : Infinity,
    gymKeys: GYM_KEYS
  });
} catch (e) {
  failure = String(e && e.message ? e.message : e);
  console.error(failure);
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
