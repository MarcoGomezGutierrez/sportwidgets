// Downloads your activities from the Garmin Personal API and saves them to activities.json
// Usage: node garmin-fetch.js --from=2026-09-01
// The key is NEVER saved: it is read from the GARMIN_API_KEY environment variable or typed (hidden).
const fs=require('fs');
const BASE='https://personal.connectapi.garmin.com';
const arg=n=>{const a=process.argv.find(x=>x.startsWith('--'+n+'='));return a?a.split('=')[1]:null};
const today=new Date().toISOString().slice(0,10);
const addDays=(s,n)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const from=arg('from')||addDays(today,-120);

function askKey(){return new Promise(resolve=>{
  if(process.env.GARMIN_API_KEY)return resolve(process.env.GARMIN_API_KEY.trim());
  if(!process.stdin.isTTY)return resolve('');
  process.stdout.write('Paste your Garmin key (hidden) and press Enter: ');
  let buf='';
  process.stdin.setRawMode(true);process.stdin.resume();process.stdin.setEncoding('utf8');
  const onData=chunk=>{for(const c of chunk){
    if(c==='\r'||c==='\n'){process.stdin.setRawMode(false);process.stdin.pause();process.stdin.removeListener('data',onData);
      buf=buf.replace(/\[20[01]~/g,'').trim();process.stdout.write('\n('+buf.length+' characters received)\n');return resolve(buf)}
    if(c==='\u0003')process.exit(1);
    if(c==='\u007f'||c==='\b'){buf=buf.slice(0,-1);continue}
    if(c>=' ')buf+=c}};
  process.stdin.on('data',onData);
})}
async function getToken(key){
  const r=await fetch(BASE+'/personalapitoken-service/personal-api/personal-api-key/token',{method:'POST',headers:{Authorization:'ApiKey '+key}});
  const t=(await r.text()).trim();
  if(!r.ok)throw new Error('Token request failed: HTTP '+r.status);
  if(t.split('.').length===3)return t; // the endpoint returns a plain JWT, not JSON
  try{const j=JSON.parse(t);return j.token||j.access_token||j.jwt}catch(e){throw new Error('Unrecognized token response')}
}
async function fetchWindow(token,a,b){
  const r=await fetch(BASE+'/activitylist-service/activities/search/activities?startDate='+a+'&endDate='+b+'&limit=99',{headers:{Authorization:'Bearer '+token}});
  if(!r.ok)throw new Error('Activities '+a+' to '+b+': HTTP '+r.status);
  const j=await r.json();return Array.isArray(j)?j:[];
}
(async()=>{
  const key=await askKey();
  if(!key)throw new Error('No key received. In PowerShell run:\n  $k = Read-Host "Garmin key" -AsSecureString\n  $env:GARMIN_API_KEY = [System.Net.NetworkCredential]::new("", $k).Password\n  node .\\garmin-fetch.js --from='+from+'\n  Remove-Item Env:GARMIN_API_KEY');
  const token=await getToken(key);
  const out=[];let fields=null;
  for(let a=from;a<=today;a=addDays(a,28)){
    const b=addDays(a,27)>today?today:addDays(a,27);
    const list=await fetchWindow(token,a,b);
    if(!fields&&list[0])fields=Object.keys(list[0]);
    list.forEach(x=>out.push({
      date:String(x.startTimeLocal||'').slice(0,10),
      typeKey:x.activityType&&x.activityType.typeKey||'unknown',
      km:Math.round((x.distance||0)/10)/100,
      seconds:Math.round(x.duration||x.movingDuration||x.elapsedDuration||0)}));
    await new Promise(r=>setTimeout(r,300));
  }
  out.sort((p,q)=>p.date<q.date?-1:1);
  fs.writeFileSync('activities.json',JSON.stringify(out,null,1));
  const counts={};out.forEach(x=>counts[x.typeKey]=(counts[x.typeKey]||0)+1);
  console.log('Activities downloaded:',out.length,'('+from+' to '+today+')');
  console.log('Activity types found (typeKey: count):');
  Object.entries(counts).sort((p,q)=>q[1]-p[1]).forEach(([k,v])=>console.log('  ',k+':',v));
  console.log('With duration:',out.filter(x=>x.seconds>0).length,'of',out.length);
  if(fields)console.log('Fields of each activity (names only):',fields.join(', '));
  console.log('Saved to activities.json (personal data: do NOT commit it).');
})().catch(e=>{console.error('Error:',e.message);process.exit(1)});
