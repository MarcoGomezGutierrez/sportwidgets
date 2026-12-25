// Usage: node tools/test-downloads.js
const { summarize, format } = require('./downloads.js');
const asset = (name, download_count) => ({ name, download_count });
const s = summarize([
  { tag_name: 'v2', published_at: '2026-02-01T00:00:00Z', assets: [asset('SportWidgets.scriptable', 10), asset('weekly-km.js', 14), asset('runpet2.js', 15), asset('manifest.json', 99)] },
  { tag_name: 'v3', draft: true, published_at: null, assets: [asset('SportWidgets.scriptable', 50)] },
  { tag_name: 'v1', published_at: '2026-01-01T00:00:00Z', assets: [asset('SportWidgets.scriptable', 5)] }
]);
const checks = [
  ['drafts are ignored', s.rows.length === 2],
  ['totals add up and other files do not count', s.total.installs === 15 && s.total.weeklyKm === 14 && s.total.runpet === 15],
  ['bars are proportional', format(s).split('\n').slice(1, 3).map(l => (l.match(/#+$/) || [''])[0].length).join() === '30,15'],
  ['a repo without releases works', /TOTAL/.test(format(summarize([])))]
];
for (const [name, good] of checks) console.log((good ? 'ok   ' : 'FAIL ') + name);
process.exit(checks.every(c => c[1]) ? 0 : 1);
