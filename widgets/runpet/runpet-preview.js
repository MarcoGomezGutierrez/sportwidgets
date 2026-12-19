// Simulates the pet with your activities and draws a preview of the widget.
// Usage: node runpet-preview.js --born=2026-11-01 [--gym=strength_training] [--today=2026-12-19] [--demo]
const fs=require('fs');
const {simulate,addDays,xpForLevel}=require('./runpet-engine.js');
const {build,PAL}=require('./beast-generator.js');
const arg=n=>{const a=process.argv.find(x=>x.startsWith('--'+n+'='));return a?a.split('=')[1]:null};
const today=arg('today')||new Date().toISOString().slice(0,10);
const born=arg('born')||addDays(today,-60);
const GYM=(arg('gym')||'strength_training').split(',');
const isRun=k=>/run/.test(k); // running, trail_running, treadmill_running, track_running, virtual_run...
let raw;
if(process.argv.includes('--demo')){raw=[];for(let i=0;i<120;i++){const d=addDays(today,-i),w=new Date(d+'T00:00:00Z').getUTCDay();
  if([1,3,5,0].includes(w))raw.push({date:d,typeKey:'running',km:8+(i%4),seconds:(8+(i%4))*5.4*60-(w===3?300:0)});
  if([2,6].includes(w))raw.push({date:d,typeKey:'strength_training',km:0,seconds:3000})}}
else{if(!fs.existsSync('activities.json')){console.error('Missing activities.json: run node garmin-fetch.js first (or use --demo)');process.exit(1)}
  raw=JSON.parse(fs.readFileSync('activities.json','utf8'))}
const acts=[];
raw.forEach(x=>{if(isRun(x.typeKey))acts.push({date:x.date,type:'run',km:x.km,minutes:x.seconds/60});
  else if(GYM.includes(x.typeKey))acts.push({date:x.date,type:'gym'})});
const s=simulate(acts,{birth:born,today});

// current week Monday-Sunday
const monday=addDays(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7));
const week=[0,1,2,3,4,5,6].map(i=>{const d=addDays(monday,i);return{km:acts.filter(a=>a.date===d&&a.type==='run').reduce((t,a)=>t+a.km,0),gym:acts.some(a=>a.date===d&&a.type==='gym'),future:d>today}});
const weekTotal=Math.round(week.reduce((t,d)=>t+d.km,0)*10)/10;

const F='font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:600';
const T=(x,y,sz,c,t,a)=>`<text x="${x}" y="${y}" font-size="${sz}" fill="${c}" text-anchor="${a||'start'}" style="${F}">${t}</text>`;
const R=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
function creature(x,y,sc){const g=build(s.form,s.tiers,s.level);let o='';g.forEach((r,j)=>r.forEach((c,i)=>{if(c!=='.')o+=R(x+i*sc,y+j*sc,sc,sc,PAL[c])}));return o}
function blocks(x,y,n,tot,w,gap,h,col){let o='';for(let i=0;i<tot;i++)o+=R(x+i*(w+gap),y,w,h,i<n?col:'#2a3050');return o}
const L=s.level,prog=L>=50?1:Math.max(0,Math.min(1,(s.xp-xpForLevel(L))/(xpForLevel(L+1)-xpForLevel(L))));
const moodLabel={happy:'HAPPY',worried:'WORRIED',sick:'SICK',critical:'CRITICAL',dead:'DEAD',recovering:'RECOVERING'}[s.mood];
const healthColor=s.health>=67?'#7dffb0':s.health>=34?'#ffd75e':'#ff6a5e';
const frame=(w,h,i)=>`<svg x="0" y="0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${R(0,0,w,h,'#14182a').replace('<rect','<rect rx="22"')}${i}</svg>`;
function mediumA(){return frame(338,158,creature(12,24,4)+T(140,38,22,'#ffd75e','LV '+s.level)+T(324,36,12,healthColor,moodLabel,'end')
 +T(140,62,11,'#9aa0c8','XP')+R(168,53,156,10,'#2a3050')+R(168,53,Math.round(156*prog),10,'#5ec6a0')
 +T(140,88,11,'#9aa0c8','HEALTH')+blocks(196,79,Math.round(s.health/10),10,11,2,10,healthColor)
 +T(140,114,12,'#ff9f43','STREAK '+s.streak+' DAYS')+T(140,136,12,'#e8e8ff',weekTotal+' KM THIS WEEK'))}
function mediumB(){const dl=['M','T','W','T','F','S','S'];const mxk=Math.max(20,...week.map(d=>d.km));let b='';
 week.forEach((d,i)=>{const x=104+i*30,hh=d.km?Math.max(3,d.km/mxk*52):2;b+=R(x,126-hh,22,hh,d.km?(i===(new Date(today+'T00:00:00Z').getUTCDay()+6)%7?'#ffd75e':'#5ec6a0'):'#2a3050')+T(x+11,141,11,'#9aa0c8',dl[i],'middle');
  if(d.gym)b+=`<g fill="#e8e8ff">${R(x+5,126-hh-10,2,6,'#e8e8ff')}${R(x+7,126-hh-8,8,2,'#e8e8ff')}${R(x+15,126-hh-10,2,6,'#e8e8ff')}</g>`});
 return frame(338,158,creature(12,10,3)+T(14,104,13,'#ffd75e','LV '+s.level)+T(14,120,11,'#ff9f43','STREAK '+s.streak)+blocks(14,128,Math.round(s.health/12.5),8,8,2,8,healthColor)
 +T(104,48,36,'#ffffff',String(weekTotal))+T(104+String(weekTotal).length*22+8,48,13,'#9aa0c8','KM')+b)}
function small(){return frame(158,158,creature(23,6,4)+T(79,130,14,'#ffd75e','LV '+s.level,'middle')+blocks(19,137,Math.round(s.health/10),10,10,2,6,healthColor)+T(79,153,11,'#ff9f43','STREAK '+s.streak,'middle'))}
const parts=[['A. medium',mediumA(),338,158],['B. medium with bars',mediumB(),338,158],['C. small',small(),158,158]];
let y=10,o='';parts.forEach(p=>{o+=`<text x="10" y="${y+12}" font-size="13" font-family="sans-serif" fill="#555">${p[0]}</text><g transform="translate(10,${y+18})">${p[1]}</g>`;y+=p[3]+44});
fs.writeFileSync('preview.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="${y}" viewBox="0 0 360 ${y}"><rect width="100%" height="100%" fill="#f3f1ea"/>${o}</svg>`);
console.log('\nPet state ('+born+' to '+today+')');
console.table({Level:s.level,Form:s.form,XP:s.xp,'XP to next level':s.xpToNext,Health:s.health,Mood:s.mood,Streak:s.streak,'Idle days':s.idleDays,'Km since birth':s.km,'Gym sessions':s.gymSessions,'Fast runs':s.fastRuns,'Tiers (speed/endurance/strength)':s.tiers.speed+'/'+s.tiers.endurance+'/'+s.tiers.strength,'Previous deaths':s.graveyard.length});
console.log('Saved preview.svg (open it in the browser)');
