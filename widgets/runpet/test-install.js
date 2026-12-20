// Checks the Scriptable installer (install-runpet.js) against a fake Scriptable: success, update, HTTP error, tiny file, no network.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'install-runpet.js'), 'utf8');
const real = fs.readFileSync(path.join(__dirname, 'runpet2.js'), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };

async function run(reply, files = {}) {
  const log = { alerts: [], opened: null, written: null };
  class Alert { constructor() { this.actions = []; } addAction(t) { this.actions.push(t) } addCancelAction(t) { this.cancel = t } async present() { log.alerts.push(this) } async presentAlert() { log.alerts.push(this); return 0 } }
  class Request { constructor(u) { this.url = u } async loadString() { if (reply.throws) throw new Error('offline'); this.response = { statusCode: reply.status }; return reply.body } }
  const fm = { documentsDirectory: () => '/docs', joinPath: (a, b) => a + '/' + b, fileExists: p => p in files, writeString: (p, s) => { log.written = [p, s] } };
  const FileManager = { iCloud: () => fm, local: () => fm };
  const Safari = { open: u => { log.opened = u } };
  const Script = { complete() {} };
  await new AsyncFunction('Alert', 'Request', 'FileManager', 'Safari', 'Script', 'Device', src)(Alert, Request, FileManager, Safari, Script, { language: () => 'en' });
  return log;
}
(async () => {
  let r = await run({ status: 200, body: real });
  ok('saves the widget as RunPet.js', r.written && r.written[0] === '/docs/RunPet.js' && r.written[1] === real);
  ok('offers to open it and opens the right script', r.alerts[0].title === 'Installed' && r.opened === 'scriptable:///run/RunPet');
  r = await run({ status: 200, body: real }, { '/docs/RunPet.js': 1 });
  ok('an existing install is reported as updated', r.alerts[0].title === 'Updated' && r.written);
  r = await run({ status: 404, body: 'Not found' });
  ok('HTTP error: nothing saved, error shown', !r.written && r.alerts[0].title === 'Could not install');
  r = await run({ status: 200, body: '<html>error page</html>' });
  ok('a file that is not the widget is rejected', !r.written && r.alerts[0].title === 'Could not install');
  r = await run({ throws: true });
  ok('no network: nothing saved, error shown', !r.written && r.alerts[0].title === 'Could not install');
  ok('the real widget file passes the installer checks', real.length > 50000 && real.includes('Runpet v2'));
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
})();
