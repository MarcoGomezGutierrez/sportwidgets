// Invariants of the procedural generator. Run: node proto/test-proto.js
//  - deterministic: same seed + stats + state = same picture
//  - no stray pixels: everything (except state decorations) is one 8-connected shape
//  - nothing is cut by the border of the grid
//  - different seeds give different creatures
const assert = require('assert');
const { makeCreature, W, H } = require('./creature-proto.js');

const STATES = ['happy', 'worried', 'sick', 'critical', 'sleepy', 'dead', 'glory'];
const DECO = new Set(['H', 'c', 'C', 'S', 'Z', 'Y', 'z']); // halo, sparkles, drops, slime and Zs are allowed to float
let seed = 2024; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

function components(grid, keep) {
  const seen = grid.map(r => r.map(() => false)); let count = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (keep(grid[y][x]) && !seen[y][x]) { count++; const st = [[x, y]]; seen[y][x] = true;
    while (st.length) { const [a, b] = st.pop(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = a + dx, ny = b + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && keep(grid[ny][nx]) && !seen[ny][nx]) { seen[ny][nx] = true; st.push([nx, ny]) } } } }
  return count;
}

let bad = 0, total = 0, removed = 0; const hashes = new Set();
for (let i = 0; i < 1500; i++) {
  const sd = 'seed-' + i, st = { strength: rnd(), speed: rnd(), endurance: rnd(), agility: rnd(), aqua: rnd(), mind: rnd() };
  const o = { level: rnd(), mutation: rnd() < 0.3 ? rnd() : 0, fatigue: rnd() < 0.3 ? rnd() : 0, state: STATES[i % STATES.length] };
  const a = makeCreature(sd, st, o), b = makeCreature(sd, st, o);
  assert.deepStrictEqual(a.grid, b.grid, 'not deterministic for ' + sd);
  total++; removed += a.removedPixels;
  const parts = components(a.grid, c => c !== '.' && !DECO.has(c));
  if (parts !== 1) { bad++; if (bad <= 5) console.log('  more than one shape:', sd, JSON.stringify(o), 'shapes:', parts, a.info.plan) }
  for (let y = 0; y < H; y++) for (const x of [0, W - 1]) if (a.grid[y][x] !== '.' && !DECO.has(a.grid[y][x])) { bad++; if (bad <= 5) console.log('  touches the side border:', sd, a.info.plan) }
  for (let x = 0; x < W; x++) if (a.grid[0][x] !== '.' && !DECO.has(a.grid[0][x])) { bad++; if (bad <= 5) console.log('  touches the top border:', sd, a.info.plan) }
  hashes.add(a.grid.map(r => r.join('')).join('').replace(/\./g, '') + a.info.hue);
}
console.log('Creatures checked:', total, '| problems:', bad, '| stray pixels removed by the cleanup:', removed, '(avg ' + (removed / total).toFixed(2) + ' per creature)');
console.log('Distinct pictures:', hashes.size, 'of', total);
const base = makeCreature('x', { strength: 0.5 }, { level: 1 }), other = makeCreature('y', { strength: 0.5 }, { level: 1 });
assert.notDeepStrictEqual(base.grid, other.grid, 'different seeds must differ');
assert.strictEqual(bad, 0, 'there are problems');
console.log('All procedural generator tests passed.');
