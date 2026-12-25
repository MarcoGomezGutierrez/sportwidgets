// Joins several CommonJS modules and one adapter into a single script for Scriptable (which only runs single files comfortably).
// Used by build-runpet.js and build-release.js.
const fs = require('fs');
const path = require('path');
const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

// header: comment lines placed first. modules: [{ name, file }]. adapter: { name, file } runs at the top level.
function bundle(header, modules, adapter) {
  let out = header
    + 'const __modules = {};\n'
    + 'function __define(name, factory) {\n'
    + '  const module = { exports: {} };\n'
    + '  factory(module, (p) => __modules[p.replace(/^\\.\\//, "").replace(/\\.js$/, "")]);\n'
    + '  __modules[name] = module.exports;\n'
    + '}\n'
    + 'function require(p) { return __modules[p.replace(/^\\.\\//, "").replace(/\\.js$/, "")]; }\n\n';
  for (const m of modules) out += '// ===== ' + m.name + '.js =====\n__define("' + m.name + '", function (module, require) {\n' + read(m.file) + '\n});\n\n';
  return out + '// ===== ' + adapter.name + '.js =====\n' + read(adapter.file);
}
module.exports = { bundle, read, mod: (dir, name) => ({ name, file: path.join(dir, name + '.js') }) };
