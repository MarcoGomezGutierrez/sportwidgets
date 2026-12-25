// A small stand-in for the Scriptable app, enough to run whole scripts in Node (no iPhone, no network).
// It checks our logic, not the real app: anything new must still be tried on an iPhone.
// createApp({ http, answers, ... }) -> { run(source), log, files, keychain, pasteboard, opened, images }
const AsyncFunction = (async () => {}).constructor;

// o.http(req) -> { status, body (Buffer or string), headers }.
// o.answer(alert) -> index of the chosen action (-1 = cancel); it may fill alert.values[i] for text fields.
function createApp(o = {}) {
  const app = { log: [], files: o.files || new Map(), keychain: o.keychain || new Map(), pasteboard: null, opened: [], images: [], alerts: [], widget: null, requests: [] };
  const LOCAL = '/local/Documents', CLOUD = '/icloud/Documents', self = o.filename || CLOUD + '/SportWidgets.js';
  class Data {
    constructor(buf) { this.buf = buf }
    static fromBase64String(s) { return new Data(Buffer.from(s, 'base64')) }
    static fromString(s) { return new Data(Buffer.from(s)) }
    getBytes() { return Array.from(this.buf) }
    toRawString() { return this.buf.toString('utf8') }
  }
  const manager = root => ({
    documentsDirectory: () => root,
    joinPath: (a, b) => a + '/' + b,
    fileExists: p => app.files.has(p),
    isFileStoredIniCloud: p => app.files.has(p) && p.startsWith(CLOUD),
    readString: p => app.files.get(p).toString('utf8'),
    writeString: (p, s) => { app.files.set(p, Buffer.from(s)) },
    write: (p, d) => { app.files.set(p, d.buf) }
  });
  class Request {
    constructor(url) { this.url = url; this.method = 'GET'; this.headers = {} }
    async load() {
      app.requests.push(this.url);
      const r = o.http ? await o.http(this) : { status: 404, body: '' };
      this.response = { statusCode: r.status, headers: r.headers || {} };
      return new Data(Buffer.from(r.body));
    }
    async loadString() { return (await this.load()).toRawString() }
  }
  class Alert {
    constructor() { this.actions = []; this.fields = []; this.values = [] }
    addAction(t) { this.actions.push(t) }
    addDestructiveAction(t) { this.actions.push(t) }
    addCancelAction(t) { this.cancel = t }
    addTextField(p) { this.fields.push(p) }
    addSecureTextField(p) { this.fields.push(p) }
    textFieldValue(i) { return this.values[i] || '' }
    async presentAlert() {
      app.alerts.push(this);
      if (app.alerts.length > 200) throw new Error('endless dialog loop: ' + this.title);
      return o.answer ? o.answer(this) : -1;
    }
    present() { return this.presentAlert() }
  }
  class Color { constructor(hex) { this.hex = hex } }
  class Rect { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }) } }
  class Size { constructor(w, h) { this.width = w; this.height = h } }
  class Path { addRoundedRect() {} }
  class DrawContext {
    constructor() { this.rects = []; this.fill = '#000000' }
    setFillColor(c) { this.fill = c.hex }
    fillRect(r) { this.rects.push({ x: r.x, y: r.y, w: r.w, h: r.h, c: this.fill }) }
    setTextAlignedLeft() {} addPath() {} setStrokeColor() {} setLineWidth() {} strokePath() {}
    getImage() { return { width: this.size.width, height: this.size.height, rects: this.rects } }
  }
  class ListWidget {
    constructor() { this.texts = [] }
    setPadding() {}
    addText(t) { this.texts.push(t); return {} }
    async presentSmall() { app.images.push(this.backgroundImage) }
    async presentMedium() { app.images.push(this.backgroundImage) }
    async presentLarge() { app.images.push(this.backgroundImage) }
  }
  const globals = {
    Data, Request, Alert, Color, Rect, Size, Path, DrawContext, ListWidget,
    FileManager: { local: () => manager(LOCAL), iCloud: () => { if (o.noCloud) throw new Error('iCloud is off'); return manager(CLOUD) } },
    Keychain: { contains: k => app.keychain.has(k), get: k => app.keychain.get(k), set: (k, v) => { app.keychain.set(k, v) }, remove: k => { app.keychain.delete(k) } },
    Pasteboard: { copy: s => { app.pasteboard = s } },
    Safari: { open: u => { app.opened.push(u) }, openInApp: async u => { app.opened.push(u) } },
    Device: { language: () => o.language || 'es' },
    Font: { systemFont: () => ({}) },
    Script: { complete: () => { app.completed = true }, setWidget: w => { app.widget = w } },
    Timer: { schedule: (ms, repeat, fn) => { fn() } },
    config: { runsInWidget: !!o.inWidget, widgetFamily: o.family || 'medium' },
    args: { widgetParameter: o.parameter || null },
    module: { filename: self, exports: {} },
    console: { log: x => app.log.push(String(x)), error: x => app.log.push(String(x)) },
    Date: o.Date || Date
  };
  app.self = self;
  app.run = source => { app.files.set(self, Buffer.from(source)); return new AsyncFunction(...Object.keys(globals), source)(...Object.values(globals)) };
  return app;
}
module.exports = { createApp };
