// Sport icons for the weekly chart: 9x9 pixel grids, one color. Sports are generalized to a few icons (all kinds of running share one,
// trail running has its own, every swimming style is one swimmer...). iconFor(typeKey) -> icon name or null for non-sports.
const F = require('./runpet-effort.js');

const ICONS = {
  run: ["....##...", "....##...", "..####...", ".#.##.#..", "...###...", "..##..#..", ".##...#..", "#.....##.", "........."],
  trail: [".........", ".........", "...#.....", "..###....", "..###.#..", ".#####.#.", ".#####.##", "#########", "#########"],
  walk: ["...##....", "...##....", "..####...", ".#.##.#..", ".#.##.#..", "...##....", "..#..#...", "..#..#...", ".##..##.."],
  bike: [".........", ".........", "..##..##.", "...#..#..", "...####..", ".##.#.##.", "#..###..#", "#..#.#..#", ".##...##."],
  swim: [".........", "..##.....", ".#..#.##.", "#....###.", ".....##..", ".........", ".##..##..", "#..##..##", "........."],
  strength: [".........", ".........", ".#.....#.", "###...###", "#########", "###...###", ".#.....#.", ".........", "........."],
  hiit: ["....###..", "...##....", "..##.....", ".#####...", "....##...", "...##....", "..##.....", ".#.......", "........."],
  mind: ["...###...", "...###...", "..#####..", ".#.###.#.", "#..###..#", ".#######.", "#########", ".#######.", "........."],
  water: ["....#....", "....##...", "....###..", "....####.", "....#####", "....#....", "#########", ".#######.", "#.#.#.#.#"],
  climb: ["..#####..", ".#..#..#.", "#...#...#", "....#....", "....#....", "....#....", "....#....", "....#....", "....#...."],
  ball: ["..#####..", ".#..#..#.", "#...#...#", "#########", "#...#...#", "#...#...#", ".#..#..#.", "..#####..", "........."],
  combat: [".........", "..#####..", "#.#######", "#.#######", "#.#.....#", "#.#######", "#.#######", "..#####..", "........."],
  snow: ["....#....", ".#..#..#.", "..#.#.#..", "...###...", "#########", "...###...", "..#.#.#..", ".#..#..#.", "....#...."],
  dance: ["....####.", "....#..#.", "....#..#.", "....#....", "....#....", "..###....", ".####....", "..##.....", "........."],
  breath: [".........", ".....#...", "....#.#.#", ".....#...", ".......#.", "..##.....", ".#..#....", ".#..#....", "..##....."],
  other: ["....#....", "....#....", "...###...", "#########", ".#######.", "..#####..", "..##.##..", ".##...##.", "........."]
};

// typeKey -> icon. Uses the sport families of runpet-effort.js, with two refinements: trail running and swimming.
const BY_FAMILY = { running: 'run', strength: 'strength', 'cardio-gym': 'hiit', cycling: 'bike', breath: 'breath', water: 'water', walking: 'walk',
  climbing: 'climb', 'mind-body': 'mind', combat: 'combat', 'ball-racket': 'ball', dance: 'dance', 'snow-ice': 'snow', 'low-effort': 'other', other: 'other' };
function iconFor(typeKey) {
  const fam = F.family(typeKey);
  if (!fam) return null; // not a sport (steps, fall detected...)
  const k = String(typeKey || '');
  if (fam.name === 'running' && /trail/.test(k)) return 'trail';
  if (fam.name === 'water' && /swim/.test(k)) return 'swim';
  return BY_FAMILY[fam.name] || 'other';
}
// The icons of one day, in the order the activities started, each icon once, at most `max`.
function dayIcons(list, max) {
  const out = [];
  list.slice().sort((a, b) => String(a.start || '').localeCompare(String(b.start || ''))).forEach(a => {
    const i = iconFor(a.typeKey);
    if (i && !out.includes(i)) out.push(i);
  });
  return out.slice(0, max || 3);
}
if (typeof module !== 'undefined') module.exports = { ICONS, iconFor, dayIcons, BY_FAMILY };
