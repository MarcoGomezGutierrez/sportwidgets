// Sport icons: every icon is a clean 9x9 grid, typeKeys map to the right icon, a day lists its sports in order (each once, at most 3).
const { ICONS, iconFor, dayIcons, BY_FAMILY } = require('./runpet-icons.js');
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };
ok('every icon is 9x9 and uses only # and .', Object.values(ICONS).every(g => g.length === 9 && g.every(r => /^[#.]{9}$/.test(r))));
ok('every icon has pixels', Object.values(ICONS).every(g => g.join('').includes('#')));
ok('every icon the mapping can return exists', Object.values(BY_FAMILY).concat(['trail', 'swim']).every(n => ICONS[n]));
const map = { running: 'run', treadmill_running: 'run', trail_running: 'trail', road_biking: 'bike', mountain_biking: 'bike', lap_swimming: 'swim', open_water_swimming: 'swim', strength_training: 'strength',
  hiking: 'walk', walking: 'walk', yoga: 'mind', surfing: 'water', apnea_diving: 'breath', tennis: 'ball', resort_skiing: 'snow', rock_climbing: 'climb', indoor_cardio: 'hiit', golf: 'other', some_new_sport: 'other' };
ok('typeKeys map to the expected icons', Object.entries(map).every(([k, v]) => iconFor(k) === v), JSON.stringify(Object.entries(map).filter(([k, v]) => iconFor(k) !== v)));
ok('non-sports have no icon', iconFor('steps') === null && iconFor('fall_detected') === null);
const day = [{ typeKey: 'strength_training', start: '2026-12-20 18:00:00' }, { typeKey: 'running', start: '2026-12-20 07:00:00' }, { typeKey: 'running', start: '2026-12-20 12:00:00' },
  { typeKey: 'road_biking', start: '2026-12-20 09:00:00' }, { typeKey: 'yoga', start: '2026-12-20 21:00:00' }, { typeKey: 'steps', start: '2026-12-20 06:00:00' }];
ok('a day lists the sports in the order they started, each once', JSON.stringify(dayIcons(day, 5)) === JSON.stringify(['run', 'bike', 'strength', 'mind']));
ok('at most 3 icons', dayIcons(day, 3).length === 3 && dayIcons(day).length === 3);
console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
