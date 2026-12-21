// Draws the prototype catalog of sport icons (runpet-icons-catalog.js) as preview-catalog.svg (ignored by git). Usage: node design-catalog.js
require('./svg-context.js').install();
const fs = require('fs');
const path = require('path');
const ui = require('./runpet-ui.js');
const { CATALOG } = require('./runpet-icons-catalog.js');
const S = 5, cols = 6, cw = 132, ch = 92, headH = 22;
let H = 10, layout = [];
for (const [title, items] of CATALOG) {
  items.forEach(([n, k, g, ex]) => { if (g.length !== 9 || g.some(r => r.length !== 9)) throw new Error('bad grid ' + n + ' ' + g.map(r => r.length)) });
  layout.push({ title, items, y: H });
  H += headH + Math.ceil(items.length / cols) * ch;
}
H += 6;
const W = cols * cw + 10;
const ctx = new DrawContext();
ctx.size = new Size(W, H);
const box = (x, y, w, h, c) => { ctx.setFillColor(new Color(c)); ctx.fillRect(new Rect(x, y, w, h)) };
box(0, 0, W, H, '#14182a');
for (const sec of layout) {
  ui.drawText(ctx, sec.title, 10, sec.y + 4, 1, '#ff9f43', 'l');
  sec.items.forEach(([name, key, g, ex], i) => {
    const ox = 10 + (i % cols) * cw, oy = sec.y + headH + Math.floor(i / cols) * ch;
    box(ox, oy, cw - 8, ch - 8, '#1b2140');
    g.forEach((row, r) => { for (let c = 0; c < 9; c++) if (row[c] === '#') { box(ox + 6 + c * S, oy + 6 + r * S, S, S, '#e8e8ff'); box(ox + 62 + c, oy + 6 + r, 1, 1, '#5ec6a0') } });
    (ex || []).forEach(([x, y, w, h]) => { box(ox + 6 + x * S, oy + 6 + y * S, w * S, h * S, '#e8e8ff'); box(ox + 62 + x, oy + 6 + y, w, h, '#5ec6a0') });
    ui.drawText(ctx, name, ox + 6, oy + 56, 1, '#ffd75e', 'l', cw - 20);
    ui.drawText(ctx, key.replace(/_/g, ' '), ox + 6, oy + 68, 1, '#9aa0c8', 'l', cw - 20);
  });
}
fs.writeFileSync(path.join(__dirname, 'preview-catalog.svg'), ctx.getImage().svg);
console.log('wrote preview-catalog.svg');
