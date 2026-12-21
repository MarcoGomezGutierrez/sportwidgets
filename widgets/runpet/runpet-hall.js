// Hall of fame page (HTML) for runpet v2: every creature of the user, in order, with how it ended. Pure function.
// Used by the computer runner and, through runpet2-hall-widget.js, shown in a Scriptable WebView on the iPhone.
// data: { pet (engine2 summary), userKey, birth }. lang: 'en' | 'es'.
const G = require('./creature-gen.js');
const C = require('./runpet-creature.js');

const TX = {
  en: { title: 'Hall of fame', now: 'Living now', glory: 'GLORY: reached level 50', death: 'Died', born: 'Born', ended: 'Ended', days: 'days', km: 'km', level: 'Level',
        active: 'active days', sick: 'sick days', critical: 'critical days', tired: 'tired days', top: 'Main sports', total: 'creatures so far', gen: 'No.',
        stats: { strength: 'Strength', speed: 'Speed', endurance: 'Endurance', agility: 'Agility', aqua: 'Aqua', mind: 'Mind' }, mood: 'Mood', health: 'Health', streak: 'Streak' },
  es: { title: 'Salón de la fama', now: 'Viva ahora', glory: 'GLORIA: llegó al nivel 50', death: 'Murió', born: 'Nació', ended: 'Terminó', days: 'días', km: 'km', level: 'Nivel',
        active: 'días activos', sick: 'días enferma', critical: 'días crítica', tired: 'días cansada', top: 'Deportes principales', total: 'criaturas hasta ahora', gen: 'N.º',
        stats: { strength: 'Fuerza', speed: 'Velocidad', endurance: 'Resistencia', agility: 'Agilidad', aqua: 'Acuático', mind: 'Mente' }, mood: 'Estado', health: 'Salud', streak: 'Racha' }
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function bars(stats, t) {
  const max = Math.max(1, ...Object.values(stats));
  return Object.keys(t.stats).map(k => '<div class="row"><span>' + t.stats[k] + '</span><i><b style="width:' + Math.round((stats[k] || 0) / max * 100) + '%"></b></i><em>' + (stats[k] || 0) + '</em></div>').join('');
}
function card(svg, cls, head, lines, stats, t) {
  return '<div class="card ' + cls + '"><div class="pic">' + svg + '</div><div class="txt"><h3>' + head + '</h3>' + lines.map(l => '<p>' + l + '</p>').join('') + bars(stats, t) + '</div></div>';
}

function buildHallHtml(data, lang) {
  const t = TX[lang] || TX.en, pet = data.pet, grave = pet.graveyard || [];
  const svgOf = (entry, gen) => G.toSvg(C.forPet(data.userKey, entry, entry.born, grave, gen), 5);
  let cards = '';
  grave.slice().reverse().forEach(e => { // newest first (the seeds still use the original order)
    const win = e.kind === 'glory';
    cards += card(svgOf(e, e.gen), win ? 'glory' : 'dead',
      t.gen + ' ' + e.gen + ' · ' + (win ? '★ ' + t.glory : '✝ ' + t.death) + ' · ' + t.level + ' ' + e.level,
      [t.born + ' ' + e.born + ' → ' + t.ended + ' ' + e.ended + ' (' + e.days + ' ' + t.days + ')', e.km + ' ' + t.km + ' · ' + e.activeDays + ' ' + t.active,
       e.sickDays + ' ' + t.sick + ' · ' + e.criticalDays + ' ' + t.critical + ' · ' + e.tiredDays + ' ' + t.tired, t.top + ': ' + esc((e.topDisciplines || []).join(', ') || '-')], e.stats, t);
  });
  const now = card(G.toSvg(C.forPet(data.userKey, pet, pet.born, grave, pet.generation), 5), 'live',
    t.gen + ' ' + pet.generation + ' · ' + t.now + ' · ' + t.level + ' ' + pet.level,
    [t.born + ' ' + pet.born + ' · ' + t.mood + ': ' + pet.mood + ' · ' + t.health + ' ' + pet.health + ' · ' + t.streak + ' ' + pet.streak,
     pet.km + ' ' + t.km + ' · ' + pet.activeDays + ' ' + t.active, pet.sickDays + ' ' + t.sick + ' · ' + pet.criticalDays + ' ' + t.critical + ' · ' + pet.tiredDays + ' ' + t.tired], pet.stats, t);
  const css = 'body{background:#14182a;color:#e8e8ff;font:14px system-ui,sans-serif;margin:16px}h1{color:#ffd75e}.sub{color:#9aa0c8;margin-bottom:12px}' +
    '.card{display:flex;gap:14px;background:#1c2240;border-radius:10px;padding:12px;margin:10px 0;border-left:6px solid #5ec6a0}.card.glory{border-color:#ffd75e}.card.dead{border-color:#777}.card.live{border-color:#7dffb0}' +
    '.pic svg{width:160px;height:160px;image-rendering:pixelated}@media(max-width:520px){.card{flex-direction:column;align-items:center}.pic svg{width:200px;height:200px}.txt{width:100%}}.txt{flex:1}h3{margin:0 0 6px;color:#ffd75e}p{margin:2px 0;color:#c8ccf0}' +
    '.row{display:flex;align-items:center;gap:8px;margin:1px 0;font-size:12px}.row span{width:84px;color:#9aa0c8}.row i{flex:1;height:7px;background:#2a3050}.row b{display:block;height:7px;background:#5ec6a0}.row em{width:60px;font-style:normal}';
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + t.title + '</title><style>' + css + '</style></head><body>' +
    '<h1>' + t.title + '</h1><div class="sub">' + pet.creatures + ' ' + t.total + '</div>' + now + cards + '</body></html>';
}
// The data of the page from a saved checkpoint (no network): the last result plus the full hall of fame kept in the engine state.
function fromCheckpoint(cp) {
  const r = JSON.parse(JSON.stringify(cp.last.res)), have = (cp.state && cp.state.graveyard) || [], seen = new Set(have.map(g => g.gen + g.kind));
  r.pet.graveyard = have.concat((r.pet.graveyardExtra || []).filter(g => !seen.has(g.gen + g.kind)));
  delete r.pet.graveyardExtra;
  return r;
}
if (typeof module !== 'undefined') module.exports = { buildHallHtml, fromCheckpoint, TX };
