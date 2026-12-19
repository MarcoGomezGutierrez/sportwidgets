// Tests the checkpoint/sync logic with a fake Garmin API. Run: node test-sync.js
const assert=require('assert');
const E=require('./runpet-engine.js');
const {sync,mapGarmin}=require('./runpet-sync.js');

const TODAY='2026-12-19';
// Fake Garmin history: ~3 years of runs (Mon-Sat, some days twice), strength on Sundays
const raw=[];
let seed=99;const rnd=()=>(seed=(seed*1664525+1013904223)%4294967296)/4294967296;
for(let i=1100;i>=0;i--){
  const d=E.addDays(TODAY,-i),w=new Date(d+'T00:00:00Z').getUTCDay();
  if(w!==0&&rnd()<0.85){const km=5+Math.floor(rnd()*12);raw.push({startTimeLocal:d+' 07:00:00',distance:km*1000,duration:km*330,activityType:{typeKey:'running'}})}
  if(w===0)raw.push({startTimeLocal:d+' 18:00:00',distance:0,duration:3000,activityType:{typeKey:'strength_training'}});
}
function makeApi(){const api={calls:[],fail:false,
  fetchRange:async(a,b)=>{if(api.fail)throw new Error('no network');api.calls.push([a,b]);
    return raw.filter(x=>{const d=x.startTimeLocal.slice(0,10);return d>=a&&d<=b})}};return api}
function makeStore(){let data=null;return{load:()=>data&&JSON.parse(data),save:o=>{data=JSON.stringify(o)},raw:()=>data}}
const expected=(birth,today)=>E.simulate(mapGarmin(raw,['strength_training'],birth,today),{birth,today});

(async()=>{
  // 1. Default: the pet is born the day it is created and ignores older history
  let api=makeApi(),store=makeStore();
  let r=await sync({today:TODAY,fetchRange:api.fetchRange,store,budget:3});
  assert.strictEqual(r.birth,TODAY);assert.strictEqual(r.pet.level,1);assert.strictEqual(r.pet.born,TODAY);
  assert.strictEqual(api.calls.length,1);
  console.log('1. born today by default, 1 request: OK');

  // 2. Next days: same birth date (kept in the checkpoint), and only a few days are requested
  const tomorrow=E.addDays(TODAY,1);
  r=await sync({today:tomorrow,fetchRange:api.fetchRange,store,budget:3});
  assert.strictEqual(r.birth,TODAY);
  assert(api.calls.every(c=>E.diffDays(c[0],c[1])<=8),'only recent windows are requested');
  console.log('2. birth kept between runs, small requests: OK');

  // 3. Birth Parameter far in the past: history loads in chunks across runs, and ends equal to a full simulation
  api=makeApi();store=makeStore();
  const birth=E.addDays(TODAY,-700);
  let runs=0;
  do{r=await sync({today:TODAY,birth,fetchRange:api.fetchRange,store,budget:3});runs++}while(r.pending&&runs<100);
  assert(runs>5,'history should need several runs with budget 3 ('+runs+')');
  assert.deepStrictEqual(r.pet,expected(birth,TODAY));
  console.log('3. birth 700 days ago: loaded in',runs,'runs, result equals a full simulation: OK');
  console.log('   level',r.pet.level,'form',r.pet.form,'tiers',JSON.stringify(r.pet.tiers),'week km',r.weekTotal);

  // 4. Once loaded, every run is a single small request
  api.calls.length=0;
  r=await sync({today:TODAY,birth,fetchRange:api.fetchRange,store,budget:3});
  assert.strictEqual(api.calls.length,1);assert(E.diffDays(api.calls[0][0],api.calls[0][1])<=8);
  console.log('4. steady state: 1 request of',E.diffDays(api.calls[0][0],api.calls[0][1])+1,'days: OK');

  // 5. Unlimited budget (running inside the Scriptable app) loads everything in one run
  api=makeApi();store=makeStore();
  r=await sync({today:TODAY,birth,fetchRange:api.fetchRange,store});
  assert.strictEqual(r.pending,false);assert.deepStrictEqual(r.pet,expected(birth,TODAY));
  console.log('5. unlimited budget: loaded in one run with',api.calls.length,'requests: OK');

  // 6. Removing the Parameter keeps the stored birth; changing it rebuilds from the new date
  r=await sync({today:TODAY,fetchRange:api.fetchRange,store});
  assert.strictEqual(r.birth,birth);
  const birth2=E.addDays(TODAY,-60);
  r=await sync({today:TODAY,birth:birth2,fetchRange:api.fetchRange,store});
  assert.strictEqual(r.birth,birth2);assert.deepStrictEqual(r.pet,expected(birth2,TODAY));
  console.log('6. Parameter removed keeps birth; new Parameter rebuilds: OK');

  // 7. Invalid or future birth dates are ignored
  api=makeApi();store=makeStore();
  r=await sync({today:TODAY,birth:'2027-01-01',fetchRange:api.fetchRange,store});assert.strictEqual(r.birth,TODAY);
  api=makeApi();store=makeStore();
  r=await sync({today:TODAY,birth:'banana',fetchRange:api.fetchRange,store});assert.strictEqual(r.birth,TODAY);
  console.log('7. invalid/future birth ignored: OK');

  // 8. Offline: shows the last result; a failed first run still stores the birth date
  api=makeApi();store=makeStore();
  await sync({today:TODAY,birth,fetchRange:api.fetchRange,store});
  api.fail=true;
  r=await sync({today:TODAY,birth,fetchRange:api.fetchRange,store});
  assert.strictEqual(r.offline,true);assert.strictEqual(r.pet.level,expected(birth,TODAY).level);
  api=makeApi();api.fail=true;store=makeStore();
  await assert.rejects(()=>sync({today:TODAY,fetchRange:api.fetchRange,store}),/no network/);
  assert.strictEqual(store.load().birth,TODAY);
  console.log('8. offline fallback and birth stored after a failed first run: OK');

  // 9. A change in the rules (CFG) rebuilds the pet but keeps the birth date
  api=makeApi();store=makeStore();
  await sync({today:TODAY,birth:birth2,fetchRange:api.fetchRange,store});
  const cfg=Object.assign({},E.CFG,{levelCoef:8});
  r=await sync({today:TODAY,fetchRange:api.fetchRange,store,cfg});
  assert.strictEqual(r.birth,birth2);assert.deepStrictEqual(r.pet,E.simulate(mapGarmin(raw,['strength_training'],birth2,TODAY),{birth:birth2,today:TODAY,cfg}));
  console.log('9. CFG change rebuilds and keeps the birth date: OK');

  console.log('\nAll sync tests passed.');
})().catch(e=>{console.error('FAILED:',e.message);process.exit(1)});
