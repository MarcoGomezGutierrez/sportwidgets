// Checks that advancing the pet in several steps (with a JSON checkpoint in between) gives
// exactly the same result as simulating everything at once. Run: node test-incremental.js
const assert=require('assert');
const {simulate,initState,advance,summarize,addDays}=require('./runpet-engine.js');

// Deterministic pseudo-random generator so the test is repeatable
let seed=12345;const rnd=()=>(seed=(seed*1664525+1013904223)%4294967296)/4294967296;
const START='2025-01-01',DAYS=900;
const acts=[];
for(let i=0;i<DAYS;i++){
  const d=addDays(START,i);
  const phase=Math.floor(i/150)%3; // 0 = trains, 1 = long break (pet dies), 2 = trains and gym
  if(phase===1)continue;
  if(rnd()<0.7){const km=4+Math.floor(rnd()*14);acts.push({date:d,type:'run',km,minutes:km*(5.2+rnd()*1.2)})}
  if(phase===2&&rnd()<0.4)acts.push({date:d,type:'gym'});
}
const today=addDays(START,DAYS-1);
const full=simulate(acts,{birth:START,today});
console.log('Full simulation:',{level:full.level,form:full.form,xp:full.xp,km:full.km,deaths:full.graveyard.length,tiers:full.tiers});
assert(full.graveyard.length>0,'the scenario should include at least one death and rebirth');

for(const chunk of [1,3,7,14,60,365]){
  let st=initState(START);
  for(let from=START;from<=today;from=addDays(from,chunk)){
    const to=addDays(from,chunk-1)>today?today:addDays(from,chunk-1);
    st=JSON.parse(JSON.stringify(advance(st,acts,to))); // simulate storing and loading the checkpoint
  }
  assert.deepStrictEqual(summarize(st),full,'chunk size '+chunk+' differs from the full simulation');
  console.log('chunk',String(chunk).padEnd(4),'OK');
}

// Display on a copy must not modify the stored checkpoint
const cp=advance(initState(START),acts,addDays(START,100));
const before=JSON.stringify(cp);
advance(cp,acts,addDays(START,200));
assert.strictEqual(JSON.stringify(cp),before,'advance must not modify its input');
console.log('advance does not modify its input: OK');
console.log('\nAll incremental tests passed.');
