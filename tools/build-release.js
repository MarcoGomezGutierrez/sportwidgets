// Builds everything a release needs into dist/: the installer (.scriptable to import and .js), the widgets, manifest.json and the
// release notes. Usage: node tools/build-release.js [--tag=v0.1.0-beta.1] [--strict-shots]
// Without --tag it makes a development build (v0.0.0-dev) that is never published.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { bundle, read, mod } = require('./bundle.js');
const { isPlaceholder } = require('./png.js');

const root = path.join(__dirname, '..');
const arg = n => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.split('=')[1] : null };
const tag = arg('tag') || 'v0.0.0-dev';
if (!/^v\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(tag)) { console.error('Bad tag "' + tag + '". Use v1.2.3 or v1.2.3-beta.1'); process.exit(1) }
const version = tag.slice(1), isDev = tag === 'v0.0.0-dev', beta = version.startsWith('0.') || version.includes('-');
const repo = process.env.GITHUB_REPOSITORY || 'MarcoGomezGutierrez/sportwidgets';
const ref = isDev ? 'main' : tag;
const dist = arg('out') ? path.resolve(arg('out')) : path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });

const catalog = JSON.parse(read(path.join(root, 'installer', 'catalog.json')));
const sha = text => crypto.createHash('sha256').update(text).digest('hex');
// Scriptable reads the icon from these lines, which must be the first ones of the file.
const iconHeader = icon => '// Variables used by Scriptable.\n// These must be at the very top of the file. Do not edit.\n// icon-color: ' + icon.color + '; icon-glyph: ' + icon.glyph + ';\n';
const line = '// SportWidgets ' + tag + ' - https://github.com/' + repo + '\n';
const write = (name, text) => { fs.writeFileSync(path.join(dist, name), text); console.log('dist/' + name + '  ' + Math.ceil(Buffer.byteLength(text) / 1024) + ' KB') };

const installerBody = line + bundle('', [mod(path.join(root, 'installer'), 'sha256'), mod(path.join(root, 'widgets', 'runpet'), 'runpet-limiter')], mod(path.join(root, 'installer'), 'installer'))
  .replace('"__VERSION__"', JSON.stringify(version)).replace('"__REPO__"', JSON.stringify(repo)).replace('"__GUIDE_REF__"', JSON.stringify(ref));
const installerJs = iconHeader(catalog.installer.icon) + installerBody;
write(catalog.installer.file, installerJs);
write('SportWidgets.scriptable', JSON.stringify({ always_run_in_app: false, icon: catalog.installer.icon, name: catalog.installer.scriptName, script: installerBody, share_sheet_inputs: [] }));

const widgets = catalog.widgets.map(w => {
  const text = iconHeader(w.icon) + line + read(path.join(root, w.source));
  write(w.file, text);
  return { id: w.id, file: w.file, scriptName: w.scriptName, title: w.title, page: !!w.page, parameters: w.parameters, sha256: sha(text) };
});
write('manifest.json', JSON.stringify({ schema: 1, version, tag, installer: { file: catalog.installer.file, scriptName: catalog.installer.scriptName, sha256: sha(installerJs) }, widgets }, null, 1));

// ---- release notes: the template plus the commits since the previous tag ----
const shotsDir = path.join(root, 'docs', 'install', 'img');
const missing = JSON.parse(read(path.join(root, 'docs', 'install', 'shots.json'))).map(s => s.file)
  .filter(f => !fs.existsSync(path.join(shotsDir, f)) || isPlaceholder(fs.readFileSync(path.join(shotsDir, f))));
function changes() {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let previous = null;
  try { previous = git('describe', '--tags', '--abbrev=0', '--match', 'v*', isDev ? 'HEAD' : tag + '^') } catch (e) {}
  if (!previous) return '- Primera versión publicada / First published version';
  const lines = git('log', '--format=%s', previous + '..' + (isDev ? 'HEAD' : tag)).split('\n').filter(s => /^(feat|fix|balance|art|ui)\b/.test(s));
  return (lines.length ? lines.map(s => '- ' + s).join('\n') : '- Mejoras internas / Internal changes') + '\n\n[' + previous + ' → ' + tag + '](https://github.com/' + repo + '/compare/' + previous + '...' + tag + ')';
}
const raw = 'https://raw.githubusercontent.com/' + repo + '/' + ref + '/docs/install/img/';
const notes = read(path.join(root, 'docs', 'release-notes.md'))
  .replace(/\{\{shot:([\w.-]+)\}\}/g, (_, f) => missing.includes(f) ? '' : '<img src="' + raw + f + '" width="220">') // missing screenshots are left out
  .replace(/\{\{image:([\w.-]+)\}\}/g, (_, f) => raw + f)
  .replace(/\{\{beta\}\}/g, beta ? '> 🧪 **Beta**: puede tener fallos. / May contain bugs.\n' : '')
  .replace(/\{\{tag\}\}/g, tag).replace(/\{\{ref\}\}/g, ref).replace(/\{\{repo\}\}/g, repo).replace(/\{\{changes\}\}/g, () => changes());
write('RELEASE_NOTES.md', notes);

if (missing.length) {
  console.log((process.env.GITHUB_ACTIONS ? '::warning::' : 'WARNING: ') + missing.length + ' guide screenshots are still placeholders: ' + missing.join(', '));
  if (process.argv.includes('--strict-shots')) process.exit(1);
}
