import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../src/model.js';
const json = n => JSON.parse(readFileSync(new URL(`../public/data/${n}`, import.meta.url)));
const communes = json('communes.geojson').features.map(f => f.properties), Q = json('quality.json').q;
const town = n => communes.find(c => c.nom === n);

test('budget : tiers des revenus, à deux si besoin', () => {
  const m = { ...M.DEFAULTS.money, income: [2400, 2100] };
  assert.equal(M.adviseRent(m, false), 800); assert.equal(M.adviseRent(m, true), 1500);
  assert.ok(Math.abs(M.commute('transit', 10, m) - 46.7) < .001);
  assert.equal(M.commute('bike', 10, m), 0);
  assert.ok(Math.abs(M.commute('car', 10, m) - 109.2) < .001);
});
test('reprise de l’état de la première version', () => {
  const s = M.restore({ work: { lon: 2.2, lat: 48.8, label: 'x' }, mode: 'car', type: 3, budget: 1400 });
  assert.equal(s.works[0].label, 'x'); assert.equal(s.modes[0], 'car'); assert.equal(s.type, 3); assert.deepEqual(s.favs, []);
  assert.equal(M.restore({ changes: 0 }).changes, 0); assert.equal(M.restore(null).max, 60);
});
test('encadrement : seules les communes concernées ont un plafond', () => {
  const n = Object.values(Q).filter(q => q.enc).length; assert.equal(n, 17);
  const [a, b] = M.capRange(Q[town('Montreuil').code].enc, 2); assert.ok(a > 12 && b < 40 && a <= b);
  const [c, d] = M.capRange(Q[town('Pantin').code].enc, 3, 'après 1990'); assert.equal(c, d);
  assert.equal(M.capRange(undefined, 2), null);
});
test('verdict d’annonce', () => {
  const c = town('Poissy');
  assert.equal(M.verdict({ rent: c.r12 * 40, surface: 40, rooms: 2 }, c).diff, 0);
  assert.equal(M.verdict({ rent: c.r12 * 40 * 1.2, surface: 40, rooms: 2 }, c).level, 'high');
  assert.equal(M.verdict({ rent: c.r3 * 60 * .85, surface: 60, rooms: 3 }, c).level, 'low');
  assert.equal(M.verdict({ rent: 0, surface: 40, rooms: 2 }, c), null);
});
const HTML = `<html><head><style>.a{width:600px}</style></head><body><a href="https://www.exemple.fr/desabonnement">x</a>
<table><tr><td><a href="https://www.exemple.fr/annonce/111">Appartement 2 pi&egrave;ces 41 m&sup2;</a><br>Poissy 78300<br><b>890&nbsp;&euro;</b> cc</td></tr>
<tr><td><a href="https://www.exemple.fr/annonce/222">Appartement T3 - 63,5 m<sup>2</sup></a><br>Saint-Germain-en-Laye (78100)<br><b>1 450 €</b></td></tr>
<tr><td><a href="https://www.exemple.fr/annonce/333">Appartement 4 pièces 80 m²</a><br>Bezons<br><b>1.320 €</b> (16 €/m²)</td></tr></table></body></html>`;
const check = ads => {
  assert.deepEqual(ads.map(a => [a.rent, a.surface, a.rooms, communes.find(c => c.code === a.code)?.nom, a.url.slice(-3)]),
    [[890, 41, 2, 'Poissy', '111'], [1450, 64, 3, 'Saint-Germain-en-Laye', '222'], [1320, 80, 4, 'Bezons', '333']]);
};
test('e-mail HTML, quoted-printable et base64', () => {
  check(M.findAds(M.emlToText(HTML), communes));
  const qp = [...Buffer.from(HTML)].map(b => b > 126 || b === 61 ? '=' + b.toString(16).toUpperCase().padStart(2, '0') : String.fromCharCode(b)).join('').replace(/(.{70})(?=[^=\n]{3})/g, '$1=\n');
  const eml = (enc, body) => `From: alerte@exemple.fr\nSubject: Alerte\nMIME-Version: 1.0\nContent-Type: multipart/alternative;\n boundary="BB"\n\n--BB\nContent-Type: text/plain; charset=utf-8\n\nVoir en HTML\n--BB\nContent-Type: text/html; charset=utf-8\nContent-Transfer-Encoding: ${enc}\n\n${body}\n--BB--\n`;
  check(M.findAds(M.emlToText(eml('quoted-printable', qp)), communes));
  check(M.findAds(M.emlToText(eml('base64', Buffer.from(HTML).toString('base64').replace(/.{76}/g, '$&\n'))), communes));
});
test('e-mail où les détails suivent le prix', () => {
  const t = '⟦https://a.fr/logo⟧ 890 € ⟦https://a.fr/1⟧ T2 41 m² Poissy\n1 450 € ⟦https://a.fr/2⟧ T3 64 m² Houilles\n1 320 € ⟦https://a.fr/3⟧ T4 80 m² Bezons';
  assert.deepEqual(M.findAds(t, communes).map(a => [a.surface, a.url.slice(-1)]), [[41, '1'], [64, '2'], [80, '3']]);
});
test('texte collé, et texte sans annonce', () => {
  const [a] = M.findAds('Bel appartement 3 pièces de 58 m² à Houilles, 1 180 € charges comprises\nhttps://www.exemple.fr/a/9', communes);
  assert.equal(a.rent, 1180); assert.equal(a.surface, 58); assert.equal(a.code, town('Houilles').code); assert.match(a.url, /a\/9$/);
  assert.deepEqual(M.findAds('Votre facture de 450 € est disponible.', communes), []);
});
test('lien de partage : aller-retour, sans revenus ni annonces, et entrées invalides', () => {
  const st = M.restore({ works: [{ lon: 2.24, lat: 48.89, label: 'Défense é' }, null], money: { income: [3000, 0] }, ads: [{ id: 1 }], favs: ['78498'], changes: 1 });
  const d = M.decodeShare(M.encodeShare(st));
  assert.equal(d.works[0].label, 'Défense é'); assert.equal(d.changes, 1); assert.deepEqual(d.favs, ['78498']);
  assert.ok(!('money' in d) && !('ads' in d));
  assert.equal(M.decodeShare('%%%'), null);
  const bad = M.decodeShare(btoa(JSON.stringify({ works: [{ lon: 999, lat: 0 }], type: 9, budget: -4, favs: ['<img>'] })));
  assert.equal(bad.works[0], null); assert.equal(bad.type, 2); assert.ok(!('budget' in bad)); assert.deepEqual(bad.favs, []);
});
test('CSV et liens', () => {
  assert.equal(M.toCsv([['a;b', 1.5, '=1+1', null]]), '\ufeff"a;b";1,5;\'=1+1;');
  assert.equal(M.safeUrl('javascript:alert(1)'), ''); assert.equal(M.safeUrl(' https://a.fr/x '), 'https://a.fr/x');
});
test('données de cadre de vie présentes et bornées', () => {
  assert.equal(Object.keys(Q).length, 1265);
  for (const q of Object.values(Q)) for (const k of ['com', 'expo', 'fibre', 'inond', 'avion']) assert.ok(q[k] >= 0 && q[k] <= 101, k);
});

test('les espaces verts tiennent dans la commune', () => {
  const v = n => Q[town(n).code].vert;
  assert.ok(v('Vigneux-sur-Seine') < 877 && v('Trappes') < 1347, `${v('Vigneux-sur-Seine')} ${v('Trappes')}`);
  assert.ok(v('Saint-Germain-en-Laye') > 1500 && v('Fontainebleau') > 8000);
});

test('écart F3 / F2 : sens, surcoût et classement', async () => {
  const { roomGap, byGap } = await import('../src/model.js');
  const a = { r12: 20, r3: 15, r12ok: true, r3ok: true }, b = { ...a, r3: 18 }, frail = { ...a, r3: 10, r3ok: false };
  assert.equal(Math.round(roomGap(a).pct), -25); assert.equal(Math.round(roomGap(a).extra), 90); assert.equal(roomGap({ r12: 20 }), null);
  assert.deepEqual([frail, b, a].sort(byGap), [a, b, frail]);
});

test('compromis : limites respectées, priorités et réglages conseillés', async () => {
  const { sweetSpot, suggest, choiceTable, restore, sweetInit } = await import('../src/model.js');
  const c = { r12: 24, r3: 18, r12n: 100, r3n: 100 }, o = { prio: 'even', size: 0, rent: 1200, time: 75 };
  const s = sweetSpot(c, 30, o);
  assert.ok(s.rent <= 1200 && s.score > 0 && s.score <= 100);
  assert.equal(sweetSpot(c, 80, o), null); assert.equal(sweetSpot(c, null, o), null); assert.equal(sweetSpot(c, 30, { ...o, rent: 500 }), null);
  assert.ok(sweetSpot(c, 30, { ...o, prio: 'room' }).surface >= s.surface && sweetSpot(c, 30, { ...o, prio: 'rent' }).rent <= s.rent);
  assert.equal(sweetSpot(c, 30, { ...o, size: 2 }).type, 2); assert.ok(sweetSpot(c, 30, o, 950).rent <= 950);
  const towns = Array.from({ length: 60 }, (_, i) => ({ ...c, r12: 15 + i / 4, r3: 11 + i / 5 })), times = towns.map((_, i) => 80 - i);
  const g = suggest(towns, times, o), ref = towns.filter((t, i) => t[g.type === 2 ? 'r12' : 'r3'] * g.surface <= g.rent && times[i] <= g.time).length;
  assert.equal(g.towns, ref); assert.equal(choiceTable(towns, times, g.surface, o, [g.rent], [g.time])[0][0].towns, ref);
  assert.equal(suggest(towns, times.map(() => null), o), null);
  assert.equal(restore({ sweet: { prio: 'x' } }).sweet, undefined); assert.equal(sweetInit(restore({ budget: 900 })).rent, 900); assert.equal(sweetInit(restore(null)).rent, 1500);
});

test('surface automatique', async () => {
  const { autoSize, restore, encodeShare, decodeShare } = await import('../src/model.js');
  assert.deepEqual(autoSize(20, 2, 900), { surface: 42, fits: true });
  assert.deepEqual(autoSize(23, 2, 900), { surface: 39, fits: true });
  assert.deepEqual(autoSize(30, 2, 900), { surface: 35, fits: false });
  assert.deepEqual(autoSize(25, 2, 875), { surface: 35, fits: true });
  assert.deepEqual(autoSize(40, 4, 3000), { surface: 80, fits: true });
  assert.equal(restore(null).auto, true); assert.equal(restore({ type: 3, surface: 62 }).auto, true); assert.equal(restore({ type: 3, surface: 70 }).auto, false);
  assert.equal(decodeShare(encodeShare(restore(null))).auto, true); assert.equal(decodeShare(encodeShare({ ...restore(null), auto: undefined })).auto, false);
});

test('trouvabilité', async () => {
  const { findable, levelOf } = await import('../src/model.js');
  const c = { r12: 20, r12lo: 15, r12hi: 26.67, r3: 16, r3lo: 12, r3hi: 21.3, m: [[500, [0, 0, 120, 0, 0, 0, 0]], [300, [0, 0, 60, 120, 0, 0, 0]], [0, [0, 0, 0, 0, 0, 0, 0]]] };
  const all = findable(c, 2, 3000); assert.equal(all.all, 10); assert.equal(all.fit, 10);
  const half = findable(c, 2, 20 * 46); assert.ok(Math.abs(half.share - .5) < .01);           // budget égal au loyer moyen : une chance sur deux
  assert.ok(findable(c, 2, 700).fit < half.fit); assert.equal(findable(c, 3, 3000, 40, 60).all, 5); assert.equal(findable(c, 4, 3000).fit, 0);
  assert.equal(findable({}, 2, 900), null); assert.deepEqual([.5, 1, 5, 12].map(levelOf), [0, 1, 2, 3]);
});
test("suivi d'une annonce", async () => {
  const { reprice, life, tracked } = await import('../src/model.js');
  const a = { code: 'x', rooms: 2, rent: 900, seen: '2026-12-01' }; reprice(a, 900); assert.equal(a.hist, undefined);
  reprice(a, 850, '2026-12-10'); assert.deepEqual(life(a, '2026-12-21'), { days: 20, drop: -50, gone: false });
  a.gone = '2026-12-13'; assert.equal(life(a, '2026-12-31').days, 12);
  assert.deepEqual(tracked([a, { code: 'x', rooms: 2, rent: 1200, seen: '2026-12-20' }], 'x', 2, 900, '2026-12-25'), { all: 2, recent: 2, under: 1, gone: 1, days: 12, drops: 1 });
});
test('adresse', async () => {
  const { lambert93, climb, along, airNoise, closest } = await import('../src/address.js');
  const [x, y] = lambert93(3, 46.5); assert.ok(Math.abs(x - 700000) < 1 && Math.abs(y - 6600000) < 1);
  assert.deepEqual(climb([10, 10, 10, 10, 10], 100), { up: 0, down: 0, steep: 0 });
  const hill = climb([0, 5, 10, 5, 0], 400); assert.equal(hill.up, 10); assert.equal(hill.down, 10); assert.equal(hill.steep, 5);
  assert.deepEqual(along([[0, 0], [0, 1]], 3).map(p => p[1]), [0, .5, 1]);
  const b = new ArrayBuffer(12 + 4), v = new DataView(b); v.setUint16(0, 2, true); v.setUint16(2, 2, true); v.setFloat32(4, 700000, true); v.setFloat32(8, 6600050, true); new Uint8Array(b, 12).set([12, 0, 0, 33]);
  assert.deepEqual(airNoise(b, 3.0001, 46.5003), { noise: 1, air: 2 }); assert.deepEqual(airNoise(b, 3.0005, 46.5001), { noise: 3, air: 3 }); assert.equal(airNoise(b, 2, 48), null);
  assert.equal(closest([[2, 48], [2.1, 48]], 2.09, 48, 1)[0].p[0], 2.1);
});
