// Draws the sport icon sheet with captions (preview-icons.svg, ignored by git). Usage: node design-icons.js
// The last row shows candidate icons that are NOT used yet (alternatives for MIND).
require('./svg-context.js').install();
const fs = require('fs');
const path = require('path');
const ui = require('./runpet-ui.js');
const { ICONS } = require('./runpet-icons.js');
const CAPTION = {
  run: ['CORRER', 'CARRERA CINTA PISTA'], trail: ['TRAIL', 'CARRERA DE MONTANA'], walk: ['ANDAR', 'SENDERISMO CAMINATA'], bike: ['BICI', 'CARRETERA MTB SPINNING'],
  swim: ['NATACION', 'PISCINA AGUAS ABIERTAS'], strength: ['FUERZA', 'GIMNASIO MOVILIDAD'], hiit: ['CARDIO', 'HIIT COMBA ELIPTICA'], mind: ['MENTE', 'YOGA PILATES MEDITACION'],
  water: ['AGUA', 'VELA REMO KAYAK SURF'], climb: ['ESCALADA', 'ROCODROMO BLOQUE'], ball: ['PELOTA', 'FUTBOL TENIS PADEL'], combat: ['COMBATE', 'BOXEO MMA'],
  snow: ['NIEVE', 'ESQUI SNOWBOARD PATINAJE'], dance: ['BAILE', 'DANZA'], breath: ['APNEA', 'BUCEO SNORKEL RESPIRACION'], other: ['OTROS', 'GOLF Y TODO LO DEMAS']
};
// Prototype of a bigger catalog (NOT used by the widget yet): icons per specific sport, like the Garmin app, and combat variants.
const MORE = [
  ['COMBATE 1', 'GUANTE HORIZONTAL', [".........", "..#####..", "#.#######", "#.#######", "#.#.....#", "#.#######", "#.#######", "..#####..", "........."]],
  ['COMBATE 2', 'GUANTE DE LADO', ["..#####..", ".#######.", "########.", "########.", "########.", ".#######.", ".#.#####.", ".#.#####.", ".#######."]],
  ['COMBATE 3', 'PATADA', ["...##....", "...##....", ".#####...", "...#.....", "...#####.", "..#......", "..#......", ".#.......", "........."]],
  ['FUTBOL', 'BALON', ["..#####..", ".#..#..#.", "#..###..#", "##.###.##", "#.#####.#", "#.#####.#", ".#.###.#.", "..#####..", "........."]],
  ['TENIS', 'RAQUETA', [".####....", "#.#.#.#..", "#######..", "#.#.#.#..", "#######..", ".####....", "...#.....", "....#....", ".....##.."]],
  ['GOLF', 'BANDERA', [".##......", ".####....", ".#.......", ".#.......", ".#.......", ".#....##.", ".#...####", "#####.##.", "........."]],
  ['SURF', 'TABLA Y OLA', [".......##", "......##.", ".....##..", "....##...", "...##....", "..##.....", "#########", ".#.#.#.#.", "........."]],
  ['KAYAK', 'BARCA Y REMO', ["......#..", ".....#...", "....#.#..", "...#...#.", "#########", ".#######.", "..#####..", "#.#.#.#.#", "........."]],
  ['ESQUI', 'ESQUIS Y BASTON', ["#........", ".#.....#.", "..#...#..", "...#.#...", "....#....", ".##.#.##.", "#...#...#", "#########", "........."]],
  ['PATINAJE', 'BOTA Y CUCHILLA', ["..##.....", "..##.....", "..##.....", "..###....", "..#####..", ".#######.", ".#######.", "#########", ".#.....#."]],
  ['YOGA', 'ARBOL', ["....#....", "...###...", "..#.#.#..", ".#..#..#.", "....#....", "..#.#....", "...##....", "....#....", "....#...."]]
];
const S = 7, cols = 4, cw = 150, ch = 112;
const names = Object.keys(ICONS);
const mainRows = Math.ceil(names.length / cols), rows = mainRows + Math.ceil(MORE.length / cols);
const W = cols * cw + 10, H = rows * ch + 40;
const ctx = new DrawContext();
ctx.size = new Size(W, H);
const box = (x, y, w, h, c) => { ctx.setFillColor(new Color(c)); ctx.fillRect(new Rect(x, y, w, h)) };
box(0, 0, W, H, '#14182a');
function cell(i, grid, title, sub, dy) {
  const ox = 10 + (i % cols) * cw, oy = 10 + Math.floor(i / cols) * ch + (dy || 0);
  box(ox, oy, cw - 10, ch - 10, '#1b2140');
  grid.forEach((row, r) => { for (let c = 0; c < 9; c++) if (row[c] === '#') { box(ox + 8 + c * S, oy + 8 + r * S, S, S, '#e8e8ff'); box(ox + 96 + c, oy + 8 + r, 1, 1, '#5ec6a0') } });
  ui.drawText(ctx, title, ox + 8, oy + 76, 2, '#ffd75e', 'l', cw - 24);
  ui.drawText(ctx, sub, ox + 8, oy + 94, 1, '#9aa0c8', 'l', cw - 24);
}
names.forEach((n, i) => cell(i, ICONS[n], CAPTION[n][0], CAPTION[n][1]));
ui.drawText(ctx, 'PROTOTIPO: CATALOGO POR DEPORTE ESPECIFICO (NO USADO TODAVIA)', 10, mainRows * ch + 12, 1, '#ff9f43', 'l');
MORE.forEach((m, i) => cell(mainRows * cols + i, m[2], m[0], m[1], 14));
fs.writeFileSync(path.join(__dirname, 'preview-icons.svg'), ctx.getImage().svg);
console.log('wrote preview-icons.svg');
