// Months to reach level 50 for different weekly volumes and difficulty values. Run: node calibrate.js
const {simulate,addDays,CFG}=require('./runpet-engine.js');
const day=i=>addDays('2026-01-01',i);
function make(n,fn){const a=[];for(let i=0;i<n;i++){const w=new Date(day(i)+'T00:00:00Z').getUTCDay();const r=fn(w);if(r)a.push(Object.assign({date:day(i)},r))}return a}
for(const coef of [6,8,10]){CFG.levelCoef=coef;console.log('levelCoef',coef);
  for(const [kmWeek,days] of [[15,5],[30,5],[50,5],[70,6],[100,6],[160,6]]){
    const set=days===6?[1,2,3,4,5,6]:[1,2,4,5,0];
    const a=make(1500,w=>set.includes(w)?{type:'run',km:kmWeek/days,minutes:kmWeek/days*5.5}:null);
    let n=null;for(let d=30;d<1500;d+=15){if(simulate(a,{birth:day(0),today:day(d)}).level>=50){n=d;break}}
    console.log('  ',String(kmWeek).padStart(3),'km/week ->',n?Math.round(n/30.4)+' months':'>49 months')}}
