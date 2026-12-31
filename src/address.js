// Analyse d'une adresse : marche réelle, services, bruit, air, chaleur, relief, éclairage. Sans DOM.
import { meters } from './transit.js';
const PACE = 75;                                      // 4,5 km/h, en mètres par minute
export const KINDS = { bou: 'Boulangerie', sup: 'Supermarché', med: 'Médecin généraliste', pha: 'Pharmacie', gym: 'Salle de sport', pis: 'Piscine' };
const IGN = 'https://data.geopf.fr', FAR = 4000;

/** Lambert 93, pour lire la grille air et bruit. */
export function lambert93(lon, lat) {
  const e = .0818191910428158, n = .725607765053267, p = lat * Math.PI / 180;
  const L = Math.log(Math.tan(Math.PI / 4 + p / 2) * ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2)), r = 11754255.426096 * Math.exp(-n * L), g = n * (lon - 3) * Math.PI / 180;
  return [700000 + r * Math.sin(g), 12655612.049876 - r * Math.cos(g)];
}
/** Classes de 1 à 3, null hors carte. */
export function airNoise(buf, lon, lat) {
  const v = new DataView(buf), W = v.getUint16(0, true), H = v.getUint16(2, true), [x, y] = lambert93(lon, lat);
  const i = Math.floor((x - v.getFloat32(4, true)) / 25), j = Math.floor((v.getFloat32(8, true) - y) / 25);
  const c = i < 0 || j < 0 || i >= W || j >= H ? 0 : new Uint8Array(buf, 12)[j * W + i];
  return c ? { noise: Math.floor(c / 10), air: c % 10 } : null;
}
/** Les `n` points les plus proches à vol d'oiseau. */
export function closest(list, lon, lat, n) {
  return list.map(p => ({ p, d: meters(lon, lat, p[0], p[1]) })).sort((a, b) => a.d - b.d).slice(0, n);
}
/** Montée totale et pente la plus forte sur 100 m environ. `z` : altitudes régulièrement espacées sur `len` mètres. */
export function climb(z, len) {
  const step = len / (z.length - 1), w = Math.max(1, Math.round(100 / step)); let up = 0, down = 0, low = z[0], high = z[0], steep = 0;
  // on ignore les ondulations de moins de 2 m, sous la précision du relevé
  for (const v of z) { if (v - low >= 2) { up += v - low; low = v; high = v; } else if (v < low) low = v; if (high - v >= 2) { down += high - v; high = v; low = Math.min(low, v); } else if (v > high) high = v; }
  for (let i = w; i < z.length; i++) steep = Math.max(steep, Math.abs(z[i] - z[i - w]) / (w * step) * 100);
  return { up: Math.round(up), down: Math.round(down), steep: Math.round(steep) };
}
/** Points régulièrement espacés le long d'un tracé. */
export function along(line, n) {
  const at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + meters(...line[i - 1], ...line[i]));
  const out = []; let k = 1;
  for (let i = 0; i < n; i++) {
    const t = at.at(-1) * i / (n - 1); while (k < at.length - 1 && at[k] < t) k++;
    const f = at[k] > at[k - 1] ? (t - at[k - 1]) / (at[k] - at[k - 1]) : 0;
    out.push(line[k].map((v, j) => +(line[k - 1][j] + (v - line[k - 1][j]) * f).toFixed(6)));
  }
  return out;
}

let slot = 0;
const wait = () => { const at = Math.max(Date.now(), slot); slot = at + 230; return new Promise(ok => setTimeout(ok, at - Date.now())); };
async function json(url, opt = {}, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      return await r.json();
    } catch (e) { if (i >= tries) throw e; await new Promise(ok => setTimeout(ok, 700 * i)); }
  }
}
async function walk(a, b, geometry = false) {
  await wait();
  const r = await json(`${IGN}/navigation/itineraire?${new URLSearchParams({ resource: 'bdtopo-osrm', start: a.join(), end: b.join(), profile: 'pedestrian', optimization: 'shortest', getSteps: 'false', getBbox: 'false' })}`);
  return { m: r.distance, min: r.distance / PACE, line: geometry ? r.geometry.coordinates : null };
}
/** Le plus proche en marchant, parmi les deux plus proches à vol d'oiseau. */
async function nearest(list, from, geometry) {
  const c = closest(list, ...from, 2).filter((x, i, a) => x.d < FAR && (!i || x.d < a[0].d * 1.4)); if (!c.length) return null;
  const r = await Promise.all(c.map(x => walk(from, x.p.slice(0, 2), geometry).then(w => ({ ...w, p: x.p }))));
  return r.sort((a, b) => a.m - b.m)[0];
}
const heat = ([lon, lat]) => json(`https://data.iledefrance.fr/api/explore/v2.1/catalog/datasets/ilots-de-chaleur-urbains-icu-classification-des-imu-en-zone-climatique-locale-lc/records?${new URLSearchParams({ select: 'alea_j_cl,alea_n_cl', where: `intersects(geo_shape, geom'POINT(${lon} ${lat})')`, limit: 1 })}`)
  .then(r => r.results[0] ? { day: r.results[0].alea_j_cl, night: r.results[0].alea_n_cl } : { day: -1, night: -1 });
async function relief(line, len) {
  const p = along(line, Math.min(100, Math.max(5, Math.round(len / 25) + 1))); await wait();
  const r = await json(`${IGN}/altimetrie/1.0/calcul/alti/rest/elevation.json?${new URLSearchParams({ lon: p.map(x => x[0]).join('|'), lat: p.map(x => x[1]).join('|'), resource: 'ign_rge_alti_wld', zonly: 'true' })}`);
  return r.elevations.some(z => z < -100) ? null : climb(r.elevations, len);
}
/** Rues longées, d'après OpenStreetMap : éclairage et confort à vélo. */
async function streets(line, len) {
  const p = along(line, Math.min(60, Math.max(3, Math.round(len / 40) + 1))).map(x => `${x[1]},${x[0]}`).join();
  const r = await json('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:15];way(around:12,${p})[highway];out tags;` }) }, 2);
  const w = r.elements.map(e => e.tags), known = w.filter(t => t.lit), road = w.filter(t => !/^(footway|steps|corridor|platform|elevator|proposed|construction|motorway|motorway_link)$/.test(t.highway));
  const calm = road.filter(t => /^(cycleway|living_street|pedestrian|path|track)$/.test(t.highway) || /lane|track|share_busway/.test([t.cycleway, t['cycleway:both'], t['cycleway:left'], t['cycleway:right']].join()) || +t.maxspeed <= 30);
  return { ways: w.length, known: known.length, lit: known.filter(t => t.lit !== 'no').length, road: road.length, calm: calm.length };
}
/** Chaque partie échoue seule : une source muette n'efface pas les autres. */
export async function analyse(from, places, stations, grid, progress = () => {}) {
  const failed = [], safe = (name, p) => p.catch(() => { failed.push(name); return null; });
  const out = { at: new Date().toISOString().slice(0, 10), from, env: airNoise(grid, ...from), near: {} };
  progress('Marche jusqu’à la gare et aux services…');
  const st = stations.map(s => [...s.p, s]);
  const [gare, hot] = await Promise.all([safe('gare', nearest(st, from, true)), safe('chaleur', heat(from)),
    ...Object.keys(KINDS).map(async k => { const r = await safe('services', nearest(places[k], from)); out.near[k] = r && { min: r.min, m: r.m }; })]);
  out.heat = hot;
  if (gare) {
    const s = gare.p[2], racks = places.velo.filter(v => meters(v[0], v[1], ...s.p) < 350);
    out.station = { name: s.n, lines: s.l, min: gare.min, m: gare.m, secure: racks.filter(v => v[3]).reduce((n, v) => n + v[2], 0), open: racks.filter(v => !v[3]).reduce((n, v) => n + v[2], 0) };
    progress('Relief et rues jusqu’à la gare…');
    if (gare.m > 60) [out.climb, out.streets] = await Promise.all([safe('relief', relief(gare.line, gare.m)), safe('rues', streets(gare.line, gare.m))]);
  }
  out.failed = [...new Set(failed)];
  return out;
}
/** Services atteints en dix minutes à pied. */
export const walkable = r => Object.values(r.near).filter(x => x && x.min <= 10).length;
