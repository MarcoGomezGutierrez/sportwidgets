// Engine tests with made-up data. Run: node test-engine.js
const {simulate,addDays}=require('./runpet-engine.js');
const {build,toSvg}=require('./beast-generator.js');
const fs=require('fs');
const day=i=>addDays('2026-01-01',i);
function make(days,fn){const a=[];for(let i=0;i<days;i++){const r=fn(i,new Date(day(i)+'T00:00:00Z').getUTCDay());(r||[]).forEach(x=>a.push(Object.assign({date:day(i)},x)))}return a}
const run=(km,pace)=>({type:'run',km,minutes:km*pace}),gym=()=>({type:'gym'});
const scenarios={
  regular:{desc:'Runs Mon,Tue,Thu,Fri,Sun ~10 km at 5:30 for 150 days',acts:make(150,(i,w)=>[1,2,4,5,0].includes(w)?[run(10,5.5)]:null),days:150},
  stop:{desc:'Runs daily for 60 days, then stops',acts:make(60,()=>[run(8,5.5)]),days:75},
  mixed:{desc:'3 run days + 3 gym days per week for 120 days',acts:make(120,(i,w)=>w===1||w===3||w===6?[run(10,5.4)]:w===2||w===4||w===5?[gym()]:null),days:120},
  fast:{desc:'Easy Tuesday, fast Thursday, long Saturday for 100 days',acts:make(100,(i,w)=>w===2?[run(8,5.85)]:w===4?[run(6,5.05)]:w===6?[run(12,5.85)]:null),days:100}
};
for(const [name,sc] of Object.entries(scenarios)){
  console.log('\n=== '+name+': '+sc.desc+' ===');
  console.log('day  level form XP     health idle streak mood          tiers(speed/endurance/strength)');
  const steps=name==='stop'?[55,59,60,61,62,63,64,65,66,67,68,70,75]:[10,30,60,90,sc.days-1];
  for(const p of steps){const s=simulate(sc.acts,{birth:day(0),today:day(p)});
    console.log(String(p).padEnd(4),String(s.level).padEnd(5),String(s.form).padEnd(4),String(s.xp).padEnd(6),String(s.health).padEnd(6),String(s.idleDays).padEnd(4),String(s.streak).padEnd(6),s.mood.padEnd(13),s.tiers.speed+'/'+s.tiers.endurance+'/'+s.tiers.strength+(s.graveyard.length?'  deaths:'+s.graveyard.length:''))}
  const fin=simulate(sc.acts,{birth:day(0),today:day(sc.days-1)});
  fs.writeFileSync('state-'+name+'.svg',toSvg(build(fin.form,fin.tiers,fin.level),10));
}
const real=[{date:'2026-12-14',type:'run',km:18.01},{date:'2026-12-15',type:'run',km:3.01},{date:'2026-12-15',type:'run',km:6.14},{date:'2026-12-15',type:'run',km:8.06},{date:'2026-12-16',type:'run',km:18.08},{date:'2026-12-17',type:'run',km:20.02}];
console.log('\n=== real week (Dec 14-19) ===');
for(const today of ['2026-12-17','2026-12-18','2026-12-19','2026-12-21']){const s=simulate(real,{birth:'2026-12-14',today});console.log(today,'level',s.level,'form',s.form,'xp',s.xp,'health',s.health,'mood',s.mood,'streak',s.streak)}
console.log('\nSVGs written: state-regular.svg, state-stop.svg, state-mixed.svg, state-fast.svg');
