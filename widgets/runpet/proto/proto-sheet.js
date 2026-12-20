// Writes proto-sheet.html with many creatures so the generator can be judged by eye.
// Usage: node proto/proto-sheet.js [outputFolder]      (open the html in a browser)
const fs = require('fs');
const path = require('path');
const { makeCreature, toSvg, birthGenome } = require('./creature-proto.js');
const out = process.argv[2] || __dirname;
const cell = (seed, stats, o, label, sc) => { const c = makeCreature(seed, stats, o); return `<figure><div class="art">${toSvg(c, sc || 4)}</div><figcaption>${label}<br><small>${c.info.plan} · ${c.info.eyes} eyes · ${c.info.ears}</small></figcaption></figure>` };
const section = (title, note, items) => `<h2>${title}</h2><p>${note}</p><div class="row">${items.join('')}</div>`;

const MID = { strength: 0.4, speed: 0.4, endurance: 0.4, agility: 0.3, aqua: 0.2, mind: 0.3 };
const PROFILES = {
  'runner': { speed: 0.9, endurance: 0.7 }, 'weights': { strength: 0.95 }, 'swimmer': { aqua: 0.95, endurance: 0.5 },
  'yoga / mind': { mind: 0.95, agility: 0.6 }, 'triathlete': { speed: 0.5, endurance: 0.6, aqua: 0.5, strength: 0.3 }, 'acrobat': { agility: 0.95, speed: 0.4 }
};
let html = `<html><head><meta charset="utf-8"><style>body{background:#14182a;color:#cfd3ee;font:13px sans-serif;margin:16px;width:1180px}h2{color:#ffd75e;margin:22px 0 2px}p{margin:0 0 8px;color:#9aa0c8}
.row{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;background:#1d2340;border-radius:8px;padding:6px;text-align:center;width:136px}.art svg{width:128px;height:128px;display:block;margin:auto}figcaption{font-size:11px}small{color:#7d84b5}</style></head><body><h1>runpet: procedural creature prototype</h1>`;

const planSeeds = {}; for (let i = 1; i < 500; i++) { const pl = birthGenome('pet-' + i).plan; if (!planSeeds[pl]) planSeeds[pl] = 'pet-' + i }
html += section('0. Every body plan', 'The birth genome picks one of 7 body plans: how the creature stands or moves.', Object.entries(planSeeds).map(([pl, sd]) => cell(sd, MID, { level: 1 }, pl)));
html += section('1. Population: 24 different seeds, same average stats', 'Every seed is a different species-like family (body plan, colors, eyes, ears, tail).',
  Array.from({ length: 24 }, (_, i) => cell('pet-' + (i + 1), MID, { level: 0.8 }, 'seed pet-' + (i + 1))));
html += section('2. One seed, different sports', 'Same birth genome (colors, plan, base eyes); the stats earned by each sport bend the body.',
  Object.entries(PROFILES).map(([k, st]) => cell('pet-7', st, { level: 1 }, k)));
html += section('3. Growth with level', 'Same pet at level 3%, 20%, 45%, 70% and 100%.',
  [0.03, 0.2, 0.45, 0.7, 1].map(l => cell('pet-12', { strength: 0.5, speed: 0.5, endurance: 0.4 }, { level: l }, 'level ' + Math.round(l * 50) + '/50')));
html += section('4. Illness history = mutation', 'Same seed with mutation 0, 0.3, 0.6, 0.9 (more eyes, extra limbs, spots, spikes).',
  [0, 0.3, 0.6, 0.9].map(m => cell('pet-3', MID, { level: 1, mutation: m }, 'mutation ' + m)));
html += section('5. Fatigue', 'Fatigue lowers the head and the eyes (only looks, no health loss).',
  [0, 0.5, 1].map(f => cell('pet-5', MID, { level: 1, fatigue: f }, 'fatigue ' + f)));
for (const seed of ['pet-2', 'pet-9', 'pet-16']) {
  html += section('6. States for ' + seed, 'happy, worried (drop on the head), sick (slime floor and drops), critical, sleepy (Zzz, bad sleep), dead, and glory (reached level 50: gold, halo).',
    ['happy', 'worried', 'sick', 'critical', 'sleepy', 'dead', 'glory'].map(s => cell(seed, MID, { level: 1, state: s }, s, 4)));
}
html += '</body></html>';
fs.writeFileSync(path.join(out, 'proto-sheet.html'), html);
console.log('Written', path.join(out, 'proto-sheet.html'));
