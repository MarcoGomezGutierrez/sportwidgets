// Shows how many times each release was downloaded, from the public GitHub API (no login, no tracking inside the widgets).
// Usage: node tools/downloads.js [--repo=owner/name]
// GitHub counts downloads, not people: a person who downloads twice counts twice, and our own tests count too.
//   installs = SportWidgets.scriptable (the file people download by hand, the closest number to "new users")
//   widgets  = weekly-km.js / runpet2.js (downloaded by the installer every time somebody installs or updates)
const DEFAULT_REPO = 'MarcoGomezGutierrez/sportwidgets';

function summarize(releases) {
  const rows = releases.filter(r => !r.draft).map(r => {
    const count = name => (r.assets.find(a => a.name === name) || { download_count: 0 }).download_count;
    return { version: r.tag_name, date: String(r.published_at).slice(0, 10), installs: count('SportWidgets.scriptable'), weeklyKm: count('weekly-km.js'), runpet: count('runpet2.js') };
  });
  const total = { version: 'TOTAL', date: '', installs: 0, weeklyKm: 0, runpet: 0 };
  for (const r of rows) for (const k of ['installs', 'weeklyKm', 'runpet']) total[k] += r[k];
  return { rows, total };
}
function format({ rows, total }) {
  const max = Math.max(1, ...rows.map(r => r.installs));
  const line = (c, bar) => (c[0].padEnd(18) + c[1].padEnd(12) + c.slice(2).map(x => String(x).padStart(10)).join('') + '  ' + bar).trimEnd();
  const cells = r => [r.version, r.date, r.installs, r.weeklyKm, r.runpet];
  return [line(['version', 'date', 'installs', 'Weekly Km', 'RunPet'], ''), ...rows.map(r => line(cells(r), '#'.repeat(Math.round(r.installs / max * 30)))), line(cells(total), '')].join('\n');
}
async function main() {
  const arg = process.argv.find(a => a.startsWith('--repo=')), repo = arg ? arg.slice(7) : DEFAULT_REPO, releases = [];
  for (let page = 1; ; page++) {
    const res = await fetch('https://api.github.com/repos/' + repo + '/releases?per_page=100&page=' + page, { headers: { 'User-Agent': 'downloads-script' } });
    if (!res.ok) throw new Error('GitHub answered HTTP ' + res.status + (res.status === 403 || res.status === 429 ? ' (request limit, try again in an hour)' : ''));
    const list = await res.json();
    releases.push(...list);
    if (list.length < 100) break;
  }
  console.log(format(summarize(releases)));
  console.log('\nThese are downloads, not people: repeated downloads and our own tests are included.');
}
module.exports = { summarize, format };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1) });
