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
