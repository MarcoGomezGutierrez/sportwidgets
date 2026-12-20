// Glue between the v2 engine and the creature generator: seeds, stat normalization and mood -> face state.
// Pure functions, no Scriptable APIs. The same seed always draws the same creature.
const G = require('./creature-gen.js');
const STATS = ['strength', 'speed', 'endurance', 'agility', 'aqua', 'mind'];

function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }
const digest = stats => STATS.map(s => Math.round((stats && stats[s]) || 0)).join('.');

// Seed of generation g. Generation 1 comes from the user and the birth date; every heir also uses what ended its parent
// (the start time of the activity that completed level 50, or the day of death) and the parent's stats, so heirs differ.
// graveyard[i] is the hall entry of generation i + 1.
function seedFor(userKey, gen, born, graveyard) {
  const uk = String(userKey == null ? 'anonymous' : userKey);
  if (gen <= 1) return 'pet|' + uk + '|1|' + born;
  const prev = (graveyard || [])[gen - 2];
  const basis = prev ? [prev.kind, prev.gloryStart || prev.ended, digest(prev.stats)].join('|') : born;
  return 'pet|' + uk + '|' + gen + '|' + basis;
}

// stats in points -> 0..1 for the generator. Shares decide the shape, the level decides how strongly it shows.
function traitStats(stats, level) {
  const total = STATS.reduce((t, s) => t + (stats[s] || 0), 0) || 1, k = 0.35 + 0.65 * Math.min(1, level / 50);
  const o = {}; STATS.forEach(s => { o[s] = Math.max(0, Math.min(1, (stats[s] || 0) / total * 2.2)) * k }); return o;
}
const mutationOf = c => 1 - Math.exp(-((c.sickDays || 0) + 2 * (c.criticalDays || 0)) / 25);
const wearyOf = c => 1 - Math.exp(-(c.tiredDays || 0) / 20);
const FACE = { happy: 'happy', worried: 'worried', sick: 'sick', critical: 'critical', recovering: 'worried', sleepy: 'sleepy', dead: 'dead', glory: 'glory' };

// summary = engine2.summarize(state) (or a hall entry with kind 'death' | 'glory'). Returns {grid, palette, info}.
function forPet(userKey, summary, born, graveyard, gen) {
  const hall = summary.kind != null;
  const level = summary.level, mood = hall ? (summary.kind === 'glory' ? 'glory' : 'dead') : summary.mood;
  const stats = summary.stats || {};
  const seed = seedFor(userKey, gen == null ? (summary.generation || summary.gen) : gen, born, graveyard);
  return G.makeCreature(seed, traitStats(stats, level), { level: Math.min(1, level / 50), mutation: mutationOf(summary), fatigue: wearyOf(summary), state: FACE[mood] || 'happy' });
}
if (typeof module !== 'undefined') module.exports = { seedFor, traitStats, forPet, mutationOf, wearyOf, FACE, digest };
