import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Engine } from '../src/transit.js';
const f = n => readFileSync(new URL(`../public/data/${n}`, import.meta.url));
const json = n => JSON.parse(f(n));
const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const communes = json('communes.geojson').features.map(x => x.properties);
const e = new Engine(json('network.json'), json('grid.json'), new Uint16Array(ab(f('grid.bin'))), communes);
for (const k of ['am', 'pm']) e.addPeriod(k, ab(gunzipSync(f(`network-${k}.bin.gz`))));
const DEFENSE = [2.2385, 48.8918];
const at = n => communes.findIndex(c => c.nom === n);
let times;

test('temps plausibles vers La Défense', () => {
  const t = performance.now(); times = e.communeTimes(e.transit(...DEFENSE));
  console.log('calcul', Math.round(performance.now() - t), 'ms');
  const show = {};
  for (const n of ['Puteaux', 'Nanterre', 'Houilles', 'Poissy', 'Montreuil', 'Vincennes', 'Versailles', 'Créteil', 'Cergy', 'Melun', 'Meaux', 'Provins']) show[n] = Math.round(times[at(n)]);
  console.log(show);
  assert.ok(show.Puteaux < 25 && show.Nanterre < 35);
  assert.ok(show.Houilles > 12 && show.Houilles < 40);
  assert.ok(show.Melun > 55 && show.Melun < 110);
  assert.ok(show.Provins > show.Meaux);
});
test('un itinéraire est chronologique et arrive avant 9 h', () => {
  for (const n of ['Houilles', 'Melun', 'Créteil', 'Versailles', 'Sarcelles']) {
    const j = e.journey(communes[at(n)].centre, DEFENSE);
    console.log(n, Math.round(j.minutes), j.legs.map(l => l.line ? `${l.line} ${l.from}>${l.to}` : `${Math.round(l.walk)}' à pied`).join(' | '));
    assert.ok(j.end <= 9 * 3600);
    let t = j.start;
    for (const l of j.legs) if (l.line) { assert.ok(l.dep >= t && l.arr >= l.dep); t = l.arr; }
    assert.ok(Math.abs(j.minutes - times[at(n)]) < 30);
  }
});
test('les isochrones emboîtées donnent des temps croissants', () => {
  const sq = r => ({ type: 'Polygon', coordinates: [[[2.35 - r, 48.8 - r], [2.35 + r, 48.8 - r], [2.35 + r, 48.8 + r], [2.35 - r, 48.8 + r], [2.35 - r, 48.8 - r]]] });
  const c = e.communeTimes(e.fromIsochrones([{ minutes: 20, geometry: sq(.05) }, { minutes: 60, geometry: sq(.3) }]));
  assert.ok(c[at('Villejuif')] < c[at('Versailles')]);
  assert.equal(c[at('Provins')], null);
});
test('chaque commune hors Paris a un loyer', () => {
  const l = communes.filter(c => c.dep !== '75');
  assert.equal(l.length, 1265);
  assert.ok(l.every(c => c.r12 > 5 && c.r3 > 5));
});

const names = ['Houilles', 'Melun', 'Créteil', 'Versailles', 'Sarcelles', 'Meaux', 'Étampes'];
const timed = o => { const t = performance.now(), r = e.communeTimes(e.transit(...DEFENSE, o)); return [r, Math.round(performance.now() - t)]; };
test('le retour du soir est cohérent avec l’aller', () => {
  const [pm, ms] = timed({ period: 'pm', hour: 18 });
  console.log('soir', ms, 'ms', names.map(n => `${n} ${Math.round(times[at(n)])}/${Math.round(pm[at(n)])}`).join(', '));
  for (const n of names) assert.ok(Math.abs(pm[at(n)] - times[at(n)]) < 25, n);
  for (const n of names) {
    const j = e.journey(communes[at(n)].centre, DEFENSE, { period: 'pm', hour: 18 });
    assert.ok(j.start >= 18 * 3600 && j.end > j.start, n);
    let t = j.start;
    for (const l of j.legs) if (l.line) { assert.ok(l.dep >= t && l.arr >= l.dep, n); t = l.arr; }
    if (n === 'Melun') console.log(j.legs.map(l => l.line ? `${l.line} ${l.from}>${l.to}` : `${Math.round(l.walk)}'`).join(' | '));
  }
});
test('la limite de correspondances est respectée et ne raccourcit rien', () => {
  const r = [0, 1, 2, null].map(changes => timed({ changes }));
  console.log('correspondances, ms :', r.map(x => x[1]).join(' '), 'desservies :', r.map(x => x[0].filter(v => v != null).length).join(' '));
  const count = r.map(x => x[0].filter(v => v != null).length);
  assert.ok(count[0] < count[1] && count[1] <= count[2] && count[2] <= count[3]);
  for (const n of names) for (const changes of [0, 1, 2]) {
    const j = e.journey(communes[at(n)].centre, DEFENSE, { changes });
    if (j) { assert.ok(j.changes <= changes, `${n} ${changes}`); let t = 0; for (const l of j.legs) if (l.line) { assert.ok(l.dep >= t); t = l.arr; } }
  }
});
test('vélo + train n’est jamais plus lent que la marche + transports', () => {
  const [b, ms] = timed({ bike: true });
  console.log('vélo + train', ms, 'ms', names.map(n => `${n} ${Math.round(b[at(n)])}`).join(', '));
  const walk = e.transit(...DEFENSE), bike = e.transit(...DEFENSE, { bike: true });
  for (let c = 0; c < walk.length; c++) if (!Number.isNaN(walk[c])) assert.ok(bike[c] <= walk[c] + .01);
  const v = e.communeTimes(e.bike(...DEFENSE));
  assert.ok(v[at('Nanterre')] < 25 && v[at('Provins')] === null);
});
test('l’heure choisie change le calcul', () => {
  const [a] = timed({ hour: 7.5 }), [b] = timed({ hour: 10 });
  assert.ok(a.some((v, i) => v != null && b[i] != null && Math.abs(v - b[i]) > 3));
});
test('fiabilité : fréquences, correspondance ratée, secours et dernier retour', () => {
  for (const k of ['nt', 'ns']) e.addPeriod(k, ab(gunzipSync(f(`network-${k}.bin.gz`))));
  e.addFreq(ab(gunzipSync(f('freq.bin.gz'))));
  const punct = Object.fromEntries(Object.entries(json('places.json').punct).map(([k, v]) => [k, v[0]]));
  for (const n of ['Sartrouville', 'Melun', 'Provins']) for (const o of [{ period: 'am', hour: 9 }, { period: 'pm', hour: 18 }]) {
    const r = e.reliability(communes[at(n)].centre, DEFENSE, o, punct), j = r.journey;
    let t = j.start; for (const l of j.legs) if (l.line) { assert.ok(l.dep >= t && l.arr >= l.dep, `${n} ${o.period}`); t = l.arr; }
    assert.ok(j.minutes <= r.p80 + 1 && r.p80 <= r.p90 && r.p90 < 200);
    assert.ok(r.legs.every(l => l.every.peak > 0)); assert.ok(r.missed.every(m => m == null || m >= 0));
    assert.ok(!r.backup || !r.backup.lines.includes(r.main)); assert.ok(r.last.week.start > 20.5 * 3600 && r.last.week.end <= 26.5 * 3600);
  }
  const v = e.intervals(DEFENSE, { period: 'am', hour: 9 });
  assert.ok(v[at('Sartrouville')] < 12 && v[at('Provins')] >= 30);
});
