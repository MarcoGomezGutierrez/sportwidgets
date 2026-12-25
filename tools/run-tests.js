// Runs every automatic test at the same time and prints the output of the ones that fail. Usage: node tools/run-tests.js
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const find = dir => fs.readdirSync(path.join(root, dir)).filter(f => /^test-.*\.js$/.test(f)).map(f => dir + '/' + f);
const tests = [...find('widgets/runpet'), ...find('widgets/runpet/proto'), ...find('tools')];
const run = file => new Promise(done => {
  const t0 = Date.now(), p = spawn(process.execPath, [path.basename(file)], { cwd: path.join(root, path.dirname(file)) });
  let out = '';
  p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { out += d });
  p.on('close', code => { console.log((code ? 'FAIL ' : 'ok   ') + file + '  ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s'); if (code) console.log(out); done(code === 0) });
});
Promise.all(tests.map(run)).then(r => { const bad = r.filter(x => !x).length; console.log(bad ? '\n' + bad + ' of ' + r.length + ' FAILED' : '\nall ' + r.length + ' passed'); process.exit(bad ? 1 : 0) });
