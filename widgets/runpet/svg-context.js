// Node-only stand-in for Scriptable's DrawContext: records the rectangles and returns an SVG string.
// Lets the real widget layouts (runpet-ui.js) be drawn and tested on the computer.
class Color { constructor(hex) { this.hex = hex } }
class Rect { constructor(x, y, w, h) { this.x = x; this.y = y; this.w = w; this.h = h } }
class Size { constructor(w, h) { this.width = w; this.height = h } }
class DrawContext {
  constructor() { this.rects = []; this.fill = '#000000'; this.size = new Size(0, 0) }
  setFillColor(c) { this.fill = c.hex }
  fillRect(r) { this.rects.push({ x: r.x, y: r.y, w: r.w, h: r.h, c: this.fill }) }
  getImage() {
    const w = this.size.width, h = this.size.height;
    return { width: w, height: h, rects: this.rects, svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" shape-rendering="crispEdges">' +
      this.rects.map(r => '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" fill="' + r.c + '"/>').join('') + '</svg>' };
  }
}
function install() { Object.assign(global, { Color, Rect, Size, DrawContext }) }
module.exports = { install, Color, Rect, Size, DrawContext };
