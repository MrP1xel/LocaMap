import * as maplibregl from 'maplibre-gl';
import mapWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Briefcase, X, MapPin, TrainFront, Car, Bike, Euro, Clock, Layers, Footprints, ArrowUpRight, Heart, Share2, Download, Moon, Sun, Plus, Trash2, Pencil, Mail, Wallet, SlidersHorizontal, Columns3, Users, BookOpen, Target, Search } from 'lucide';
import { RENT, TIME, LAYERS, theme, colors, css, rgbAt, gradient, pct } from './scales.js';
import { mercX, mercY, meters } from './transit.js';
import { analyse, walkable, KINDS } from './address.js';
import { SURFACE, NO_BUDGET, NO_MAX, STATUS, restore, adviseRent, autoSize, roomGap, byGap, PRIORITIES, SIZES, sweetSpot, bySweet, sweetInit, suggest, choiceTable, incomeOf, commute, capRange, verdict, safeUrl, emlToText, findAds, findable, LEVELS, reprice, life, tracked, encodeShare, decodeShare, toCsv } from './model.js';

const ICONS = { Briefcase, X, MapPin, TrainFront, Car, Bike, Euro, Clock, Layers, Footprints, ArrowUpRight, Heart, Share2, Download, Moon, Sun, Plus, Trash2, Pencil, Mail, Wallet, SlidersHorizontal, Columns3, Users, BookOpen, Target, Search };
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n].map(([t, a]) => `<${t} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')}</svg>`;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fr = (n, d = 0) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const eur = n => fr(Math.round(n)) + '\u00a0€', dec = n => fr(n, 1), sign = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fr(Math.abs(n));
const dur = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const hour = s => `${Math.floor(s / 3600)} h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
for (const el of document.querySelectorAll('[data-i]')) el.insertAdjacentHTML('afterbegin', ic(el.dataset.i));

// ---------- état ----------
// « perimetre » est l'ancien nom du site : la clé reste la même pour ne pas perdre les réglages enregistrés
const read = () => { try { return JSON.parse(localStorage.getItem('perimetre')); } catch { return null; } };
const own = read(), linked = location.hash.startsWith('#s=') ? decodeShare(location.hash.slice(3)) : null;
const st = restore(linked ? { ...own, ...linked, favs: [...new Set([...(own?.favs ?? []), ...linked.favs])] } : own);
if (location.hash) history.replaceState(null, '', location.pathname);
let saveFailed = false;
const save = () => { try { localStorage.setItem('perimetre', JSON.stringify(st)); } catch { if (!saveFailed) toast('Le navigateur refuse d’enregistrer tes données.'); saveFailed = true; } };
let saveTimer;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = null; save(); }, 300); };
addEventListener('pagehide', () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; save(); } });
let toastTimer;
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 4500); }

const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(`${u} : ${r.status}`); return r.json(); });
const [grid, geo, quality, market] = await Promise.all(['/data/grid.json', '/data/communes.geojson', '/data/quality.json', '/data/market.json'].map(get));
const communes = geo.features.map(f => f.properties), byCode = new Map(communes.map(c => [c.code, c]));
for (const c of communes) { c.q = quality.q[c.code] ?? {}; c.m = market.towns[c.code]; }
const isParis = c => c.dep === '75', towns = communes.filter(c => !isParis(c));
st.favs = st.favs.filter(c => byCode.has(c)); if (!(st.view in LAYERS) && !['rent', 'time', 'both'].includes(st.view)) st.view = 'rent';
const rentKey = () => st.type === 2 ? 'r12' : 'r3', rent = c => c[rentKey()];
const evo = c => { const h = c.q[st.type === 2 ? 'h12' : 'h3']; return h ? (h[3] / h[0] - 1) * 100 : null; };
const median = k => { const v = towns.map(c => c[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, MED = { r12: median('r12'), r3: median('r3') };
const gapOf = c => { const g = roomGap(c); return g?.solid ? -g.pct : null; };
const gapMed = (v => v[v.length >> 1])(towns.map(gapOf).filter(v => v != null).sort((a, b) => a - b));
const placeName = s => `F${s.type} de ${s.surface} m²`;
/** Le compromis de chaque ville, avec les limites choisies dans la fenêtre « bons compromis ». */
let sweetRun = 0, sweetOpt = null;
const findSweet = () => { sweetRun++; sweetOpt = st.sweet ?? sweetInit(st); };
class Sweet {                              // calculé seulement pour les villes affichées ou triées, une fois par réglage
  run = -1; value = null;
  get(c) {
    if (this.run !== sweetRun) { this.run = sweetRun; this.value = ready ? sweetSpot(c, c.time, sweetOpt, st.budget < NO_BUDGET ? st.budget : Infinity) : null; }
    return this.value;
  }
}
for (const c of towns) { const memo = new Sweet(); Object.defineProperty(c, 'sweet', { get: () => memo.get(c) }); }
const pctText = g => `${g.solid ? '' : '≈ '}${sign(Math.round(g.pct))} %`, more = v => `${v < 0 ? '−' : '+'}${eur(Math.abs(v))}`;
const gapText = c => { const g = roomGap(c); return st.type === 2 ? `F3 : ${pctText(g)} au m²` : `${pctText(g)} au m² vs F2`; };
let ready = false, cells = null, selected = null, shown = 50, busy = false;

// ---------- règles d'affichage ----------
const people = () => (st.duo ? [0, 1] : [0]).filter(i => st.works[i]);
const who = i => st.duo ? ['Toi', 'Partenaire'][i] : '';
const HELD = { transit: 'Transports', bikerail: 'Vélo + train', bike: 'Vélo', car: 'Voiture' }, isTransit = i => ['transit', 'bikerail'].includes(st.modes[i]);
const timeText = v => v == null ? '–' : dur(v);
const travel = c => people().reduce((s, i) => s + commute(st.modes[i], meters(...c.centre, st.works[i].lon, st.works[i].lat) / 1000, st.money), 0);
const area = c => st.auto ? autoSize(rent(c), st.type, st.budget).surface : st.surface, month = c => rent(c) * area(c);
const cost = c => month(c) + travel(c);
/** Logements qui se libèrent chaque mois, avec le type, la surface et le budget choisis. */
const find = c => findable(c, st.type, st.budget, st.auto ? undefined : st.surface);
const okBudget = c => st.budget >= NO_BUDGET || (st.auto ? autoSize(rent(c), st.type, st.budget).fits : month(c) <= st.budget);
const okTime = c => !ready || st.max >= NO_MAX || (c.time != null && c.time <= st.max);
const okCrit = c => { const k = st.crit, q = c.q; return (!k.line || q.lig?.includes(k.line)) && q.com >= k.com && (!k.flood || q.inond <= 10) && (!k.plane || q.avion <= 10)
  && (!k.find || (find(c)?.fit ?? 0) >= k.find) && (!k.every || c.every === undefined || (c.every != null && c.every <= k.every))
  && (!k.expo || q.expo <= 50) && (!k.fibre || q.fibre >= 90) && (!k.enc || q.enc); };
const ok = c => okBudget(c) && okTime(c) && okCrit(c);
/** Sur la carte de rareté, une ville trop chère reste visible : c'est justement là que le logement est rare. */
const lit = c => st.view === 'find' ? okTime(c) && okCrit(c) : ok(c);
const critCount = () => Object.values(st.crit).filter(Boolean).length;

// ---------- calcul ----------
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const pending = new Map(); let seq = 0;
worker.onmessage = ({ data }) => { const p = pending.get(data.id); pending.delete(data.id); data.error ? p.no(new Error(data.error)) : p.ok(data); };
const call = (type, args) => new Promise((yes, no) => { pending.set(++seq, { ok: yes, no }); worker.postMessage({ id: seq, type, ...args }); });
let engine;
// 6 Mo d'horaires : chargés dès qu'un lieu de travail existe, sinon quand la page est au repos
function startEngine() {
  if (!engine) { engine = call('init', { communes: communes.map(c => ({ centre: c.centre })) }); engine.catch(err => { engine = null; status(`Le moteur de trajets n'a pas pu démarrer (${err.message}).`, true); }); }
  return engine;
}
const options = () => ({ period: st.period, hour: st[st.period], changes: st.changes });
let run = 0, clearing;
async function compute() {
  const id = ++run, list = people();
  const clear = () => { ready = false; cells = null; for (const c of communes) { c.time = null; c.times = []; c.every = undefined; } };
  clearTimeout(clearing);
  if (!list.length) { clear(); busy = false; defaultStatus(); return refresh(); }
  busy = true; status('Calcul des trajets…');
  // un calcul court remplace directement l'affichage ; au-delà, on efface les anciens temps
  clearing = setTimeout(() => { if (id === run && busy) { clear(); refresh(); } }, ready ? 180 : 0);
  try {
    await startEngine();
    const res = await Promise.all(list.map(i => call('times', { mode: st.modes[i], work: [st.works[i].lon, st.works[i].lat], options: options() })));
    if (id !== run) return;
    clearTimeout(clearing); clear();
    // à deux, on retient le trajet le plus long
    cells = res[0].cells;
    if (res[1]) cells = cells.map((v, i) => Number.isNaN(v) || Number.isNaN(res[1].cells[i]) ? NaN : Math.max(v, res[1].cells[i]));
    communes.forEach((c, k) => {
      res.forEach((r, j) => { c.times[list[j]] = r.communes[k]; });
      const v = list.map(i => c.times[i]); c.time = v.some(x => x == null) ? null : Math.max(...v);
    });
    ready = true; busy = false; defaultStatus();
  } catch (err) {
    if (id !== run) return;
    clearTimeout(clearing); clear(); busy = false; console.error('Calcul des trajets', err);
    status(list.some(i => st.modes[i] === 'car') ? "Le service d'itinéraires de l'IGN ne répond pas. Réessaie dans un instant ou choisis un autre moyen de transport." : `Calcul impossible : ${err.message}`, true);
  }
  refresh();
  if (id === run && ready) intervals(id, list);
}
/** Fréquence de chaque ville : calculée après l'affichage, pour ne pas le retarder. */
async function intervals(id, list) {
  const l = list.filter(isTransit); if (!l.length) return;
  try {
    const r = await Promise.all(l.map(i => call('intervals', { mode: st.modes[i], work: [st.works[i].lon, st.works[i].lat], options: options() })));
    if (id !== run) return;
    communes.forEach((c, k) => { const v = r.map(x => x.every[k]); c.every = v.some(x => x == null) ? null : Math.max(...v); });
    refresh();
  } catch (err) { console.error('Fréquences', err); }
}

// ---------- carte ----------
maplibregl.setWorkerUrl(mapWorker);
const setTheme = () => { theme.dark = st.theme === 'dark'; document.documentElement.dataset.theme = st.theme; $('theme').innerHTML = ic(theme.dark ? 'Sun' : 'Moon'); };
setTheme();
const styleUrl = () => `https://tiles.openfreemap.org/styles/${theme.dark ? 'dark' : 'positron'}`;
const map = new maplibregl.Map({
  container: 'map', style: styleUrl(), bounds: [[1.44, 48.12], [3.56, 49.24]],
  fitBoundsOptions: { padding: 20 }, minZoom: 6.5, maxZoom: 16, dragRotate: false, pitchWithRotate: false,
  attributionControl: { compact: true, customAttribution: 'Données : ANIL, Île-de-France Mobilités, IGN, Insee, Institut Paris Region, SSMSI, Arcep, Ademe, DGAC, Bruitparif, Airparif, SNCF, ministère des Sports' },
});
map.touchZoomRotate.disableRotation();
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
const pins = [0, 1].map(() => { const el = document.createElement('div'); el.className = 'pin'; el.innerHTML = ic('Briefcase'); return new maplibregl.Marker({ element: el }); });

const canvas = document.createElement('canvas'); canvas.width = grid.W * 5; canvas.height = grid.H * 5;
const small = document.createElement('canvas'); small.width = grid.W; small.height = grid.H;
const clip = new Path2D();
for (const f of geo.features) {
  if (isParis(f.properties)) continue;
  for (const poly of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) for (const ring of poly) {
    ring.forEach(([lo, la], i) => clip[i ? 'lineTo' : 'moveTo']((mercX(lo) - grid.x0) / grid.step * 5, (grid.y1 - mercY(la)) / grid.step * 5));
    clip.closePath();
  }
}
const lonOf = x => x / 6378137 * 180 / Math.PI, latOf = y => (2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2) * 180 / Math.PI;
const [w, e, n, s] = [lonOf(grid.x0), lonOf(grid.x0 + grid.W * grid.step), latOf(grid.y1), latOf(grid.y1 - grid.H * grid.step)];

const image = new ImageData(grid.W, grid.H), pixels = new Uint32Array(image.data.buffer), rgba = (c, a) => (a << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
let mask, heatKey = null, heatCells = null;
/** Contour de la région sans Paris, dessiné une seule fois. */
function regionMask() {
  if (!mask) { mask = document.createElement('canvas'); mask.width = canvas.width; mask.height = canvas.height; mask.getContext('2d').fill(clip); }
  return mask;
}
/** Vue « trajet » : dégradé de temps. Vue « superposés » : voile qui s'épaissit avec le temps. */
function paintHeat() {
  const veil = st.view === 'both', max = st.max >= NO_MAX ? Infinity : st.max, key = `${veil}|${max}|${theme.dark}`;
  if (key === heatKey && heatCells === cells) return;       // rien n'a changé : le dessin précédent reste bon
  heatKey = key; heatCells = cells;
  const fog = theme.dark ? [18, 23, 22] : [246, 248, 247], none = theme.dark ? [44, 51, 49] : [232, 235, 234], STEP = 4, last = 150 * STEP;
  // une couleur par quart de minute, préparée d'avance
  const table = Uint32Array.from({ length: last + 1 }, (_, i) => {
    const v = i / STEP;
    return veil ? rgba(fog, v > max ? 225 : Math.round(150 * Math.max(0, v - 15) / (Math.min(max, 120) - 14))) : rgba(rgbAt(TIME, v), v > max ? 150 : 255);
  }), empty = veil ? rgba(fog, 225) : rgba(none, 200);
  for (let i = 0; i < pixels.length; i++) { const v = cells[i]; pixels[i] = v === v ? table[Math.min(last, Math.ceil(v * STEP))] : empty; }
  small.getContext('2d').putImageData(image, 0, 0);
  const g = canvas.getContext('2d');
  g.globalCompositeOperation = 'copy'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, canvas.width, canvas.height);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(regionMask(), 0, 0);
  const src = map.getSource('heat'); src.play(); map.once('render', () => src.pause());
}
const layerValue = c => st.view in LAYERS ? LAYERS[st.view].get(c, rentKey(), { evo, gap: gapOf, find }) : rent(c);
const layerScale = () => st.view in LAYERS ? LAYERS[st.view].scale : RENT;
function paintMap() {
  if (!map.getLayer('sel')) return;
  const heat = ['time', 'both'].includes(st.view) && !!cells, sc = layerScale(), col = colors(sc), o = st.opacity / 100;
  const hiddenFill = st.view === 'time' && !!cells;
  if (!hiddenFill) for (const c of towns) {
    const v = layerValue(c), off = !lit(c), key = `${v}|${off}`;
    if (c.drawn !== key) { c.drawn = key; map.setFeatureState({ source: 'com', id: c.code }, { v: v ?? 0, has: v != null, off }); }
  }
  map.setPaintProperty('fill', 'fill-color', ['case', ['boolean', ['feature-state', 'has'], false],
    ['interpolate', ['linear'], ['number', ['feature-state', 'v'], 0], ...sc.stops.flatMap((x, i) => [x, col[i]])], theme.dark ? '#2c3331' : '#dfe4e2']);
  map.setPaintProperty('fill', 'fill-opacity', ['case', ['boolean', ['feature-state', 'off'], false], o * .12, o]);
  map.setLayoutProperty('fill', 'visibility', hiddenFill ? 'none' : 'visible');
  map.setLayoutProperty('heat', 'visibility', heat ? 'visible' : 'none');
  map.setPaintProperty('heat', 'raster-opacity', st.view === 'both' ? 1 : o);
  if (heat) paintHeat();
  paintRail();
}
let railData;
async function paintRail() {
  const on = st.rail || !!st.crit.line;
  if (on && !railData) {
    railData = Promise.all(['/data/lines.geojson', '/data/stations.json'].map(get));
    railData.catch(() => { railData = null; toast('Les lignes n’ont pas pu être chargées.'); });
  }
  if (!on && !map.getLayer('rail')) return;
  let data; try { data = await railData; } catch { return; }
  if (!map.getLayer('sel')) return;
  if (!map.getSource('rail')) {
    const color = Object.fromEntries(data[0].features.map(f => [f.properties.l, f.properties.c]));
    map.addSource('rail', { type: 'geojson', data: data[0] });
    map.addSource('stations', { type: 'geojson', data: { type: 'FeatureCollection', features: data[1].map(x => ({ type: 'Feature', geometry: { type: 'Point', coordinates: x.p }, properties: { n: x.n, l: x.l, c: color[x.l[0]] ?? '#666' } })) } });
    map.addLayer({ id: 'rail', type: 'line', source: 'rail', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 't'], ['RER', 'Train'], 1.8, .8], 13, ['match', ['get', 't'], ['RER', 'Train'], 4, 2.5]] } }, 'hit');
    map.addLayer({ id: 'stations', type: 'circle', source: 'stations', minzoom: 9.5, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.5, 2, 14, 5], 'circle-stroke-width': 1.5 } }, 'hit');
    map.addLayer({ id: 'station-names', type: 'symbol', source: 'stations', minzoom: 11.5, layout: { 'text-field': ['get', 'n'], 'text-size': 12, 'text-font': ['Noto Sans Regular'], 'text-offset': [0, .9], 'text-anchor': 'top' } }, 'hit');
  }
  const l = st.crit.line;
  for (const id of ['rail', 'stations', 'station-names']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  map.setFilter('rail', l && !st.rail ? ['==', ['get', 'l'], l] : null);
  for (const id of ['stations', 'station-names']) map.setFilter(id, l && !st.rail ? ['in', l, ['get', 'l']] : null);
  map.setPaintProperty('stations', 'circle-color', theme.dark ? '#121716' : '#fff'); map.setPaintProperty('stations', 'circle-stroke-color', ['get', 'c']);
  map.setPaintProperty('station-names', 'text-color', theme.dark ? '#e8eeec' : '#16211f'); map.setPaintProperty('station-names', 'text-halo-color', theme.dark ? '#121716' : '#fff'); map.setPaintProperty('station-names', 'text-halo-width', 1.4);
}
function addLayers() {
  if (map.getSource('com')) return;
  heatKey = null; hovered = null; for (const c of towns) c.drawn = undefined;   // nouveau fond : tout est à redessiner
  // au-dessus de tout le fond de carte, sous les noms de lieux
  const base = map.getStyle().layers, top = base.findLastIndex(l => l.type !== 'symbol'), before = base[top + 1]?.id;
  if (theme.dark) for (const l of base) if (l.type === 'symbol' && l.layout?.['text-field']) {
    map.setPaintProperty(l.id, 'text-color', '#dfe7e4'); map.setPaintProperty(l.id, 'text-halo-color', '#121716'); map.setPaintProperty(l.id, 'text-halo-width', 1.3);
  }
  const ink = theme.dark ? '#f1f5f3' : '#16211f';
  map.addSource('com', { type: 'geojson', data: { type: 'FeatureCollection', features: geo.features.map(f => ({ type: 'Feature', geometry: f.geometry, properties: { code: f.properties.code, dep: f.properties.dep } })) }, promoteId: 'code' });
  map.addSource('dep', { type: 'geojson', data: '/data/departements.geojson' });
  map.addSource('heat', { type: 'canvas', canvas, animate: false, coordinates: [[w, n], [e, n], [e, s], [w, s]] });
  const notParis = ['!=', ['get', 'dep'], '75'], paris = ['==', ['get', 'dep'], '75'];
  map.addLayer({ id: 'fill', type: 'fill', source: 'com', filter: notParis, paint: { 'fill-antialias': false } }, before);
  map.addLayer({ id: 'heat', type: 'raster', source: 'heat', paint: { 'raster-fade-duration': 0 } }, before);
  map.addLayer({ id: 'paris', type: 'fill', source: 'com', filter: paris, paint: { 'fill-color': theme.dark ? '#303836' : '#dfe4e2', 'fill-opacity': .92 } }, before);
  map.addLayer({ id: 'lines', type: 'line', source: 'com', filter: notParis, paint: { 'line-color': theme.dark ? '#121716' : '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .2, 12, 1.2], 'line-opacity': .7 } }, before);
  map.addLayer({ id: 'deps', type: 'line', source: 'dep', paint: { 'line-color': ink, 'line-width': 1, 'line-opacity': .4 } }, before);
  map.addLayer({ id: 'hit', type: 'fill', source: 'com', paint: { 'fill-opacity': 0 } });
  map.addLayer({ id: 'hover', type: 'line', source: 'com', paint: { 'line-color': ink, 'line-width': 1.5, 'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 1, 0] } });
  map.addLayer({ id: 'sel', type: 'line', source: 'com', filter: ['==', ['get', 'code'], selected ?? ''], paint: { 'line-color': ink, 'line-width': 3 } });
  paintMap();
}
map.on('style.load', addLayers);

const tip = $('tip');
let hovered = null;
function setHover(code) {
  if (code === hovered || !map.getSource('com')) return;
  if (hovered) map.setFeatureState({ source: 'com', id: hovered }, { hover: false });
  if (hovered = code) map.setFeatureState({ source: 'com', id: code }, { hover: true });
}
let picking = -1;
map.on('mousemove', 'hit', ev => {
  const c = byCode.get(ev.features[0].properties.code);
  setHover(isParis(c) ? null : c.code);
  map.getCanvas().style.cursor = picking >= 0 || !isParis(c) ? 'pointer' : '';
  const L = LAYERS[st.view], v = L && layerValue(c), f = L?.levels && find(c);
  tip.innerHTML = picking >= 0 ? '<b>Placer le lieu de travail ici</b>' : isParis(c) ? '<b>Paris</b>Exclu de la recherche'
    : `<b>${esc(c.nom)}</b>${f ? `F${st.type} : ${LEVELS[f.level].toLowerCase()}, ${perMonth(f)}` : L ? `${L.name} : ${v == null ? (st.view === 'gap' ? `${fr(-roomGap(c).pct)} ${L.unit}, estimation fragile` : 'non disponible') : (L.sign ? sign(Math.round(v)) : fr(v, v < 10 && v % 1 ? 1 : 0)) + ' ' + L.unit}`
      : `${dec(rent(c))} €/m²${ready ? ' · ' + (c.time == null ? 'trop loin ou non desservi' : dur(c.time)) : ''}${st.view === 'rent' ? ` · ${gapText(c)}` : ''}`}`;
  tip.hidden = false;
  const W = map.getContainer().clientWidth;
  tip.style.top = `${ev.point.y + 14}px`;
  tip.style.left = `${ev.point.x + 14 + tip.offsetWidth > W ? ev.point.x - tip.offsetWidth - 10 : ev.point.x + 14}px`;
});
// petit écran : les crédits se replient derrière leur bouton « i »
if (innerWidth <= 820) map.once('load', () => { const el = document.querySelector('.maplibregl-ctrl-attrib'); el?.classList.remove('maplibregl-compact-show'); el?.removeAttribute('open'); });
map.on('mouseleave', 'hit', () => { tip.hidden = true; setHover(null); map.getCanvas().style.cursor = ''; });
map.on('click', async ev => {
  if (picking >= 0) {
    const i = picking; setPicking(-1);
    const { lng, lat } = ev.lngLat;
    setWork(i, { lon: lng, lat, label: 'Point choisi sur la carte' });
    const at = st.works[i];
    try {
      const r = await get(`https://data.geopf.fr/geocodage/reverse?lon=${lng.toFixed(5)}&lat=${lat.toFixed(5)}&limit=1`);
      const label = r.features?.[0]?.properties.label;
      if (label && st.works[i] === at) { at.label = label; $(`w${i}`).value = label; save(); }
    } catch { /* le libellé générique suffit */ }
    return;
  }
  const f = map.getLayer('hit') && map.queryRenderedFeatures(ev.point, { layers: ['hit'] })[0];
  if (f && f.properties.dep !== '75') select(f.properties.code);
});

// ---------- lieux de travail ----------
function status(t, err = false) { $('status').textContent = t; $('status').classList.toggle('err', err); }
function defaultStatus() {
  const l = people(), m = new Set(l.map(i => st.modes[i]));
  const at = st.period === 'am' ? `Arrivée vers ${hour(st.am * 3600)}` : `Départ du travail vers ${hour(st.pm * 3600)}`;
  status(!l.length ? 'Indique ton lieu de travail pour calculer les trajets.'
    : st.duo && l.length < 2 ? 'Ajoute le deuxième lieu de travail pour comparer les deux trajets.'
    : m.has('transit') || m.has('bikerail') ? `${at} un mardi, marche comprise.${st.duo ? ' Le trajet le plus long des deux compte.' : ''}`
    : m.has('car') ? 'Temps en voiture hors embouteillages, à 5 min près environ.' : 'Temps à vélo estimé à 15 km/h, détours compris.');
}
function setPicking(i) {
  picking = i; for (const k of [0, 1]) $(`pick${k}`)?.setAttribute('aria-pressed', k === i); $('map').classList.toggle('picking', i >= 0);
  if (i >= 0) status('Clique sur la carte pour placer le lieu de travail.'); else if (!busy) defaultStatus();
}
const box = (l, center = {}) => map.easeTo({ center: l, zoom: Math.max(9.3, map.getZoom()), ...center });
function geocoder(input, list, onPick, onError) {
  let opts = [], active = -1, timer, q = 0;
  const show = () => {
    list.hidden = !opts.length; input.setAttribute('aria-expanded', !list.hidden);
    list.innerHTML = opts.map((o, i) => `<li role="option" id="${list.id}-${i}" data-n="${i}" aria-selected="${i === active}">${esc(o.name)}<small>${esc(o.sub)}</small></li>`).join('');
    active >= 0 ? input.setAttribute('aria-activedescendant', `${list.id}-${active}`) : input.removeAttribute('aria-activedescendant');
  };
  const close = () => { clearTimeout(timer); q++; opts = []; active = -1; show(); };
  const choose = i => { const o = opts[i]; if (o) { close(); onPick(o); } };
  const lookup = async text => {
    const id = ++q;
    try {
      const r = await get(`https://data.geopf.fr/geocodage/search?${new URLSearchParams({ q: text, limit: 12, lat: 48.86, lon: 2.35, index: 'address,poi' })}`);
      if (id !== q) return;
      const one = x => Array.isArray(x) ? x[0] : x;
      opts = r.features.map(f => {
        const p = f.properties, [lon, lat] = f.geometry.coordinates, name = one(p.name) || p.label, city = one(p.city) || '';
        return { lon, lat, name, code: String(one(p.citycode) || one(p.postcode) || ''), sub: [one(p.postcode), city].filter(Boolean).join(' '), label: p.label || [name, city].filter(Boolean).join(', ') };
      }).filter(o => /^(75|77|78|91|92|93|94|95)/.test(o.code))
        .filter((o, i, a) => a.findIndex(x => x.name.toLowerCase() === o.name.toLowerCase() && x.sub === o.sub) === i).slice(0, 6);
      active = opts.length ? 0 : -1; show();
      onError(opts.length ? '' : 'Aucune adresse trouvée en Île-de-France.');
    } catch { if (id === q) onError("La recherche d'adresse ne répond pas."); }
  };
  input.oninput = () => { clearTimeout(timer); const v = input.value.trim(); if (v.length < 3) return close(); timer = setTimeout(() => lookup(v), 220); };
  input.onkeydown = ev => {
    if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && opts.length) { ev.preventDefault(); active = (active + (ev.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; show(); }
    else if (ev.key === 'Enter' && opts.length) { ev.preventDefault(); choose(active); }
    else if (ev.key === 'Escape' && opts.length) { ev.stopPropagation(); ev.preventDefault(); close(); }
  };
  list.onmousedown = ev => { ev.preventDefault(); const li = ev.target.closest('li'); if (li) choose(+li.dataset.n); };
  return close;
}
const MODES = [['transit', 'TrainFront', 'Transports'], ['bikerail', 'Bike', 'Vélo + train'], ['bike', 'Bike', 'Vélo'], ['car', 'Car', 'Voiture']];
function places() {
  $('places').innerHTML = (st.duo ? [0, 1] : [0]).map(i => `<div class="place">
    ${st.duo ? `<label class="who" for="w${i}">${who(i)}</label>` : ''}
    <div class="search">${ic('Briefcase')}
      <input id="w${i}" type="text" placeholder="Adresse, gare, quartier" autocomplete="off" role="combobox" ${st.duo ? '' : 'aria-label="Lieu de travail"'} aria-expanded="false" aria-controls="sg${i}" aria-autocomplete="list" value="${esc(st.works[i]?.label)}">
      <button id="clear${i}" class="icon" aria-label="Effacer ce lieu de travail" ${st.works[i] ? '' : 'hidden'}>${ic('X')}</button>
      <button id="pick${i}" class="icon" aria-label="Choisir sur la carte" title="Choisir sur la carte" aria-pressed="false">${ic('MapPin')}</button>
      <ul id="sg${i}" class="suggest" role="listbox" aria-label="Adresses proposées" hidden></ul></div>
    <div class="seg modes" id="m${i}" role="group" aria-label="Moyen de transport${st.duo ? `, ${who(i)}` : ''}">${MODES.map(([v, icon, l]) => `<button data-v="${v}" aria-pressed="${st.modes[i] === v}">${ic(icon)}${l}</button>`).join('')}</div></div>`).join('');
  $('duo').innerHTML = st.duo ? `${ic('X')}Retirer le deuxième lieu de travail` : `${ic('Users')}Ajouter un deuxième lieu de travail`;
  for (const i of st.duo ? [0, 1] : [0]) {
    const input = $(`w${i}`);
    const close = geocoder(input, $(`sg${i}`), o => { setWork(i, { lon: o.lon, lat: o.lat, label: o.label }); box([o.lon, o.lat]); }, t => t ? status(t, true) : !busy && defaultStatus());
    input.onblur = () => setTimeout(() => { close(); input.value = st.works[i]?.label ?? ''; }, 120);
    $(`clear${i}`).onclick = () => { setWork(i, null); input.focus(); };
    $(`pick${i}`).onclick = () => setPicking(picking === i ? -1 : i);
    onSeg(`m${i}`, v => { st.modes[i] = v; compute(); });
  }
}
function drawPins() { pins.forEach((p, i) => people().includes(i) ? p.setLngLat([st.works[i].lon, st.works[i].lat]).addTo(map) : p.remove()); }
function setWork(i, work) {
  st.works[i] = work; $(`w${i}`).value = work?.label ?? ''; $(`clear${i}`).hidden = !work;
  if (work && st.view === 'rent') st.view = 'time';
  if (!people().length && ['time', 'both', 'sweet'].includes(st.view)) st.view = 'rent';
  save(); drawPins(); compute();
}
$('duo').onclick = () => { st.duo = !st.duo; setPicking(-1); save(); places(); drawPins(); compute(); if (st.duo) $('w1').focus(); };

// ---------- commandes ----------
function setSeg(id, v) { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === String(v)); }
function onSeg(id, fn) { $(id).onclick = ev => { const b = ev.target.closest('button'); if (b) { setSeg(id, b.dataset.v); fn(b.dataset.v); save(); } }; }
onSeg('type', v => { st.type = +v; st.surface = SURFACE[v]; refresh(); });
onSeg('period', v => { st.period = v; if (people().some(i => st.modes[i] !== 'bike')) compute(); else refresh(); });
const setView = v => {
  if (['time', 'both', 'sweet'].includes(v) && !people().length) { status("Indique d'abord ton lieu de travail pour afficher les trajets.", true); setTab('search'); refresh(); $('w0').focus(); return; }
  st.view = v; save(); refresh();
};
onSeg('view', setView);
$('layer').insertAdjacentHTML('beforeend', Object.entries(LAYERS).filter(([k]) => k !== 'find').map(([k, l]) => `<option value="${k}">${l.name}</option>`).join(''));
$('layer').onchange = ev => setView(ev.target.value || 'rent');
const gapOn = () => st.view === 'gap' && st.sort === 'gap';
$('gap').onclick = () => { const on = gapOn(); st.view = on ? 'rent' : 'gap'; st.sort = on ? 'mix' : 'gap'; shown = 50; save(); refresh(); };
$('rail').onclick = () => { st.rail = !st.rail; save(); refresh(); };
const LINE_ORDER = ['RER', 'Train', 'Métro', 'Tram', 'Câble'], num = l => l.split(' ')[1];
const lineList = [...new Set(towns.flatMap(c => c.q.lig ?? []))].sort((a, b) => LINE_ORDER.indexOf(a.split(' ')[0]) - LINE_ORDER.indexOf(b.split(' ')[0]) || num(a).localeCompare(num(b), 'fr', { numeric: true }));
$('c-line').insertAdjacentHTML('beforeend', lineList.map(l => `<option>${l}</option>`).join(''));

let frame, slow;
const RANGES = { surface: v => st.auto ? 'Automatique' : `${v} m²`, budget: v => v >= NO_BUDGET ? 'Sans limite' : eur(v), max: v => !people().length ? 'Lieu de travail requis' : v >= NO_MAX ? 'Sans limite' : dur(v) };
const fill = r => r.style.setProperty('--p', `${(r.value - r.min) / (r.max - r.min) * 100}%`);
for (const id in RANGES) $(id).oninput = ev => { st[id] = +ev.target.value; later(); };
// au plus une mise à jour par image pendant qu'un curseur bouge ; l'enregistrement attend la fin du geste
const later = () => { controls(); shown = 50; frame ??= setTimeout(() => { frame = null; refresh(); }, 16); saveSoon(); };
$('auto').onchange = ev => { st.auto = ev.target.checked; if (!st.auto) st.surface = SURFACE[st.type]; later(); };
$('hour').oninput = ev => { st[st.period] = +ev.target.value; controls(); clearTimeout(slow); slow = setTimeout(() => { save(); if (people().some(isTransit)) compute(); }, 250); };
$('changes').onchange = ev => { st.changes = ev.target.value === '' ? null : +ev.target.value; save(); if (people().some(isTransit)) compute(); else refresh(); };
for (const i of [0, 1]) $(`inc${i}`).oninput = ev => { st.money.income[i] = Math.min(50000, Math.max(0, +ev.target.value || 0)); later(); };
$('employer').onchange = ev => { st.money.employer = +ev.target.value; later(); };
$('km').oninput = ev => { st.money.km = Math.min(2, Math.max(0, +ev.target.value || 0)); later(); };
$('apply').onclick = () => { st.budget = Math.min(NO_BUDGET, Math.max(500, Math.floor(adviseRent(st.money, st.duo) / 50) * 50)); later(); };
const CHECKS = { flood: 'c-flood', plane: 'c-plane', expo: 'c-expo', fibre: 'c-fibre', enc: 'c-enc' };
for (const [k, id] of Object.entries(CHECKS)) $(id).onchange = ev => { st.crit[k] = ev.target.checked; later(); };
for (const k of ['find', 'every']) $(`c-${k}`).onchange = ev => { st.crit[k] = +ev.target.value; later(); };
$('c-line').onchange = ev => { st.crit.line = ev.target.value; later(); };
$('c-com').oninput = ev => { st.crit.com = +ev.target.value; later(); };
$('c-reset').onclick = () => { st.crit = restore(null).crit; later(); };
$('sort').onchange = ev => { st.sort = ev.target.value; shown = 50; save(); list(); };
$('theme').onclick = () => { st.theme = theme.dark ? 'light' : 'dark'; save(); setTheme(); map.setStyle(styleUrl(), { diff: false }); refresh(); };
function setTab(v) { st.tab = v; setSeg('tab', v); for (const t of ['search', 'favs', 'ads']) $(`p-${t}`).hidden = t !== v; }
onSeg('tab', v => { setTab(v); if (v === 'search') list(); side(); });

function controls() {
  setSeg('type', st.type); setSeg('period', st.period); setSeg('view', st.view);
  const other = st.view in LAYERS && st.view !== 'find'; $('layer').value = other ? st.view : ''; $('layer').parentElement.classList.toggle('on', other); $('rail').setAttribute('aria-pressed', st.rail);
  $('gap').innerHTML = gapOn() ? `${ic('X')}Revenir à la carte des loyers` : `${ic('Columns3')}Voir où un F3 est plus avantageux`; $('gap').setAttribute('aria-pressed', gapOn());
  for (const id in RANGES) { $(id).value = st[id]; fill($(id)); $(`${id}-o`).textContent = RANGES[id](st[id]); }
  $('auto').checked = st.auto; $('surface').disabled = st.auto; if (st.auto) { $('surface').value = SURFACE[st.type]; fill($('surface')); }
  $('autonote').hidden = !st.auto; $('autonote').textContent = `${SURFACE[st.type]} m², ou moins si ton budget l’exige, sans descendre sous ${SIZES[st.type][0]} m².`;
  $('max').disabled = !people().length;
  const am = st.period === 'am', h = $('hour'); h.min = am ? 7 : 16.5; h.max = am ? 10 : 20; h.value = st[st.period]; fill(h);
  $('hour-l').textContent = am ? 'Arrivée au travail' : 'Départ du travail'; $('hour-o').textContent = `vers ${hour(st[st.period] * 3600)}`;
  $('changes').value = st.changes ?? '';
  $('s-time').textContent = `${am ? 'Aller' : 'Retour'}, ${hour(st[st.period] * 3600)}${st.changes == null ? '' : st.changes ? `, ${st.changes} corresp.` : ', direct'}`;
  const m = st.money, max = adviseRent(m, st.duo);
  for (const i of [0, 1]) if (document.activeElement !== $(`inc${i}`)) $(`inc${i}`).value = m.income[i] || '';
  if (document.activeElement !== $('km')) $('km').value = m.km;
  $('employer').value = m.employer; $('inc1-w').hidden = !st.duo;
  $('advice').textContent = max ? `Un tiers de ${st.duo ? 'vos revenus' : 'tes revenus'} : ${eur(max)} de loyer par mois.` : 'Saisis un revenu pour obtenir le loyer conseillé.';
  $('apply').hidden = !max; $('apply').textContent = `Limiter la recherche à ${eur(Math.min(NO_BUDGET, Math.max(500, Math.floor(max / 50) * 50)))}`; $('s-money').textContent = max ? `${eur(max)} conseillés` : '';
  const k = st.crit, nb = critCount();
  $('c-find').value = k.find; $('c-every').value = k.every; $('c-line').value = k.line; $('c-com').value = k.com; fill($('c-com')); $('c-com-o').textContent = k.com ? `${k.com} sur 100` : 'Indifférent';
  for (const [x, id] of Object.entries(CHECKS)) $(id).checked = k[x];
  $('s-crit').textContent = nb ? `${nb} actif${nb > 1 ? 's' : ''}` : ''; $('c-reset').hidden = !nb;
  $('nfav').textContent = st.favs.length || ''; $('nads').textContent = st.ads.length || '';
}

// ---------- liste ----------
function matches() {
  const m = towns.filter(ok), t = c => c.time ?? 1e9;
  // compromis : rang de loyer + rang de trajet, à poids égal
  const rank = f => new Map([...m].sort((a, b) => f(a) - f(b)).map((c, i) => [c, i]));
  if (st.sort === 'name') return m.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  if (st.sort === 'sweet' && ready) return m.sort(bySweet);
  if (st.sort === 'gap') return m.sort(byGap);
  if (st.sort === 'find') { const n = new Map(m.map(c => [c, find(c)?.fit ?? -1])); return m.sort((a, b) => n.get(b) - n.get(a)); }
  if (st.sort === 'cost') return m.sort((a, b) => cost(a) - cost(b));
  if (st.sort === 'time' && ready) return m.sort((a, b) => t(a) - t(b));
  if (st.sort === 'mix' && ready) { const a = rank(rent), b = rank(t); return m.sort((x, y) => a.get(x) + b.get(x) - a.get(y) - b.get(y)); }
  return m.sort((a, b) => rent(a) - rent(b));
}
const heart = c => `<button class="icon fav" data-fav="${c.code}" aria-pressed="${st.favs.includes(c.code)}" aria-label="${st.favs.includes(c.code) ? 'Retirer' : 'Ajouter'} ${esc(c.nom)} ${st.favs.includes(c.code) ? 'des' : 'aux'} favoris">${ic('Heart')}</button>`;
const timesText = c => !ready ? '' : ' · ' + (st.duo && people().length > 1 ? people().map(i => timeText(c.times[i])).join(' / ') : c.time == null ? 'trop loin ou non desservi' : dur(c.time));
/** N'écrit dans la page que si le contenu a changé. */
const written = {}, put = (id, html) => { if (written[id] === html) return false; written[id] = html; $(id).innerHTML = html; return true; };
const perMonth = f => !f ? '–' : f.fit < 1 ? 'moins de 1 par mois' : `≈ ${fr(f.fit)} par mois`;
const row = c => `<li><button class="row" data-c="${c.code}" aria-current="${c.code === selected}">
  <span class="sw" style="background:${css(RENT, rent(c))}"></span>
  <span><b>${esc(c.nom)}</b><small>${c.dep}${timesText(c)}</small></span>
  <span class="r">${st.sort === 'sweet' && ready ? (c.sweet ? `<b>${placeName(c.sweet)}</b><small>≈ ${eur(c.sweet.rent)}</small><small>${c.sweet.few ? 'peu de choix' : `score ${c.sweet.score} / 100`}</small>` : '<small>hors de tes limites</small>')
    : st.sort === 'find' ? `<b>${perMonth(find(c))}</b><small>${LEVELS[find(c)?.level ?? 0].toLowerCase()}</small><small>≈ ${eur(month(c))}</small>`
    : st.sort === 'gap' ? `<b>${pctText(roomGap(c))} au m²</b><small>F3 : ${more(roomGap(c).extra)} par mois</small>`
    : `<b>≈ ${eur(st.sort === 'cost' ? cost(c) : month(c))}</b><small>${st.sort === 'cost' ? 'trajet compris' : `${st.auto ? `${area(c)} m² · ` : ''}${dec(rent(c))} €/m²`}</small><small>${gapText(c)}</small>`}</span></button>${heart(c)}</li>`;
function list() {
  const m = matches();
  for (const o of $('sort').options) if (['sweet', 'mix', 'time', 'cost'].includes(o.value)) o.disabled = !ready;
  $('sort').value = !ready && !['name', 'gap', 'find'].includes(st.sort) ? 'rent' : st.sort;
  $('gapnote').hidden = st.sort !== 'gap';
  $('count').textContent = `${fr(m.length)} commune${m.length > 1 ? 's' : ''}`;
  put('list', m.slice(0, shown).map(row).join('') + (m.length > shown ? '<li><button class="more">Afficher plus</button></li>' : '')
    + (!m.length ? '<li class="empty">Aucune commune ne correspond. Augmente le loyer ou le trajet maximum, ou retire un critère.</li>' : ''));
}
const open = code => { select(code); map.easeTo({ center: byCode.get(code).centre, zoom: Math.max(map.getZoom(), 10.5) }); };
document.addEventListener('click', ev => {
  const f = ev.target.closest('[data-fav]'), c = ev.target.closest('[data-c]');
  if (f) {
    const code = f.dataset.fav, on = st.favs.includes(code), inDialog = $('dlg').open;
    st.favs = on ? st.favs.filter(x => x !== code) : [...st.favs, code]; save(); controls(); list(); favs();
    for (const b of document.querySelectorAll(`[data-fav="${code}"]`)) b.setAttribute('aria-pressed', !on);
    if (inDialog) st.favs.length ? compare() : $('dlg').close();
  } else if (c) open(c.dataset.c);
  else if (ev.target.closest('.more')) { shown += 100; list(); }
});

// ---------- légende ----------
function legend() {
  const t = st.view === 'time' && cells, L = LAYERS[st.view], sc = t ? TIME : layerScale(), last = sc.stops.length - 1;
  let scale = `<div class="bar" style="background:${gradient(sc)}"></div>
    <div class="ticks">${sc.stops.map((v, i) => L && i % 2 ? '' : `<span style="left:${pct(sc, v)}%">${fr(Math.round(v))}${i === last && !(L && v === 100) ? '+' : ''}</span>`).join('')}</div>`;
  if (L?.levels) {
    const n = [0, 0, 0, 0]; for (const c of towns) if (lit(c)) { const f = find(c); if (f) n[f.level]++; }
    scale = `<ul class="levels">${LEVELS.map((x, i) => `<li><i style="background:${colors(sc)[i]}"></i><span>${x}<small>${['moins de 1 par mois', '1 à 4 par mois', '4 à 12 par mois', '12 et plus par mois'][i]}</small></span><em>${fr(n[i])} ville${n[i] > 1 ? 's' : ''}</em></li>`).join('')}</ul>`;
  }
  const title = L?.levels ? `F${st.type} ${st.budget >= NO_BUDGET ? 'sans limite de loyer' : `à ${eur(st.budget)} maximum`}` : t ? `Temps de trajet${st.duo && people().length > 1 ? ', le plus long des deux' : ''} (min)` : L ? `${L.name}, ${L.unit}` : `Loyer charges comprises, F${st.type} (€/m²)`;
  const note = L ? L.note : st.view === 'both' && cells ? 'Plus la couleur est voilée, plus le trajet est long.' : t ? 'Gris : trop loin ou non desservi. Estompé : au-delà du maximum.' : '';
  if (!put('legend', `<b>${title}</b>${scale}
    ${note ? `<p>${note}</p>` : ''}
    <div class="range"><label for="opacity">Opacité</label><input id="opacity" type="range" min="20" max="100" value="${st.opacity}"></div>`)) return;
  const o = $('opacity'); fill(o); o.oninput = () => { st.opacity = +o.value; fill(o); paintMap(); save(); };
}

// ---------- fiche commune ----------
const slug = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/gi, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, '-');
function adLinks(c) {
  const cap = st.budget < NO_BUDGET ? st.budget : null;
  const l = new URLSearchParams({ category: 10, locations: `${c.nom}_${c.cp}`, real_estate_type: 2, rooms: `${st.type}-${st.type}` });
  if (cap) l.set('price', `min-${cap}`);
  // SeLoger : cette adresse redirige vers la commune ; le loyer maximum demanderait leur code interne de commune.
  const sl = `https://www.seloger.com/immobilier/locations/immo-${slug(c.nom)}-${c.dep}/bien-appartement/type-${st.type}-pieces/`;
  return [["Bien'ici", `https://www.bienici.com/recherche/location/${slug(c.nom)}-${c.cp}/appartement/${st.type}-pieces${cap ? `?prix-max=${cap}` : ''}`],
    ['Leboncoin', `https://www.leboncoin.fr/recherche?${l}`], ['SeLoger', sl]];
}
const EQ = ['écoles', 'collèges et lycées', 'supermarchés', 'boulangeries', 'médecins', 'pharmacies'];
const capText = (c, rooms, epoch) => { const r = capRange(c.q.enc, rooms, epoch); return r && (r[0] === r[1] ? `${dec(r[0])} €/m²` : `${dec(r[0])} à ${dec(r[1])} €/m²`); };
function spark(h) {
  const a = Math.min(...h), b = Math.max(...h), y = v => 20 - (v - a) / (b - a || 1) * 16;
  return `<svg class="spark" viewBox="0 0 64 24" role="img" aria-label="${h.map((v, i) => `${2022 + i} : ${dec(v)} €/m²`).join(', ')}"><polyline points="${h.map((v, i) => `${3 + i * 19},${y(v)}`).join(' ')}"/><circle cx="60" cy="${y(h[3])}" r="3"/></svg>`;
}
function facts(c) {
  const q = c.q, h = q[st.type === 2 ? 'h12' : 'h3'], v = evo(c), bad = q.dpe && q.dpe[5] + q.dpe[6];
  const est = q.volsE || q.cambE ? ' Une partie des chiffres est estimée, la commune étant trop petite.' : '';
  return [['Loyer depuis 2022', h ? `${sign(Math.round(v))} % ${spark(h)}` : 'Non comparable'],
    ['Lignes en gare', q.lig?.length ? q.lig.map(l => `<span class="tag">${l}</span>`).join(' ') : 'Aucune'],
    ['À moins de 1,5 km du centre', q.eq.map((n, i) => `${n} ${EQ[i]}`).join(', ')],
    ['Espaces verts ouverts', `${fr(q.vert, q.vert < 10 ? 1 : 0)} ha`],
    ['Zones inondables', q.inond ? `${q.inond} % du territoire` : 'Aucune repérée'], ['Bruit des avions', q.avion ? `${q.avion} % du territoire` : 'Hors zone'],
    ['Cumul de nuisances', `${q.expo} % du territoire`], ['Vols et violences', `${dec(q.vols)} pour 1 000 habitants`], ['Cambriolages', `${dec(q.camb)} pour 1 000 logements`],
    ['Fibre', `${Math.min(100, q.fibre)} % des locaux`], ['Passoires thermiques', bad == null ? 'Trop peu de diagnostics' : `${bad} % classés F ou G`]]
    .map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`).join('') + `<p class="fine">Délinquance : ${quality.crimeYear}.${est}</p>`;
}
function sweetBox(c) {
  if (!ready) return '';
  const s = c.sweet; if (!s) return '<h3>Le bon compromis ici</h3><p class="fine">Aucun logement dans tes limites de loyer et de trajet.</p>';
  const bar = (t, v, x) => `<div><dt>${t}</dt><dd><span class="meter"><i style="width:${Math.round(x * 100)}%"></i></span>${v}</dd></div>`;
  return `<h3>Le bon compromis ici</h3><p><b>${placeName(s)}</b>, environ ${eur(s.rent)} par mois. Score : ${s.score} sur 100.${s.few ? ' Mais ce type de logement y est rare.' : ''}</p>
    <dl class="facts meters">${bar('Loyer', eur(s.rent), s.notes[0])}${bar('Trajet', dur(c.time), s.notes[1])}${bar('Surface', `${s.surface} m²`, s.notes[2])}</dl>`;
}
/** Offre réelle : à lire à côté du score, jamais mélangée avec lui. */
function findBox(c) {
  const f = find(c); if (!f) return '';
  const big = findable(c, 2, st.budget, 40), small = findable(c, 3, st.budget, 40, 60), n = v => v < 1 ? 'moins de 1' : `≈ ${fr(v)}`;
  const t = tracked(st.ads, c.code, st.type, st.budget), size = st.auto ? SIZES[st.type][0] : st.surface;
  return `<h3>Trouvabilité</h3><p><span class="lvl l${f.level}">${LEVELS[f.level]}</span></p>
    <dl class="facts"><div><dt>F${st.type} dans ton budget</dt><dd><b>${n(f.fit)}</b> par mois</dd></div>
      <div><dt>Part sous ${st.budget >= NO_BUDGET ? 'ta limite' : eur(st.budget)}</dt><dd>${st.budget >= NO_BUDGET ? 'pas de limite fixée' : f.all < .5 ? 'trop peu de logements' : `${fr(f.share * 100)} % des F${st.type} de ${size} m² et plus`}</dd></div>
      <div><dt>Parc locatif privé</dt><dd>${fr(f.stock)} F${st.type} loués vides</dd></div>
      <div><dt>Grand F2 ou petit F3</dt><dd>${n(big.fit)} F2 de 40 m² et plus, ${n(small.fit)} F3 de moins de 60 m², par mois</dd></div>
      ${t.all ? `<div><dt>Tes annonces suivies</dt><dd>${t.recent} depuis 30 jours${st.budget < NO_BUDGET && t.recent ? `, dont ${t.under} dans ton budget` : ''}${t.drops ? `<br>${t.drops} avec baisse de prix` : ''}${t.days != null ? `<br>retirées après ${t.days} jour${t.days > 1 ? 's' : ''} (${t.gone} vue${t.gone > 1 ? 's' : ''})` : ''}</dd></div>` : ''}</dl>
    <p class="fine">Estimé avec le recensement ${market.year} et la carte des loyers. Ce n'est pas le nombre d'annonces en ligne.</p>`;
}
const every = v => v == null ? 'aucun direct' : v >= 120 ? 'très rare' : `${v} min`;
const badge = l => `<span class="badge" style="background:#${esc(l.color || '56635f')};color:#${esc(l.text || 'ffffff')}">${esc(l.line)}</span>`;
let placesFile;
const getPlaces = () => placesFile ??= get('/data/places.json').catch(e => { placesFile = null; throw e; });
const reports = new Map();
async function reliable(i, home) {
  const q = { home, work: [st.works[i].lon, st.works[i].lat], mode: st.modes[i], options: options() }, key = JSON.stringify(q);
  if (!reports.has(key)) {
    if (reports.size > 100) reports.clear();
    const p = await getPlaces();
    reports.set(key, { ...(await call('reliability', { ...q, punct: Object.fromEntries(Object.entries(p.punct).map(([k, v]) => [k, v[0]])) })).result, to: p.punctTo, low: p.punct });
  }
  return reports.get(key);
}
function relBox(r, title = 'Fiabilité du trajet') {
  if (!r?.legs) return '';
  const hh = x => x ? `${hour(x.start % 86400)}, arrivée ${hour(x.end % 86400)}` : 'aucun entre 20 h 30 et 2 h 30', worst = Math.max(0, ...r.missed.filter(v => v != null)), j = r.journey;
  const bus = r.legs.some(l => l.punct == null), rows = [['peak', 'Pointe'], ['mid', 'Journée'], ['eve', 'Soirée'], ['sat', 'Samedi'], ['sun', 'Dimanche']];
  const late = r.legs.filter(l => l.punct != null);
  return `<h3>${title}</h3><dl class="facts"><div><dt>Trajet prévu</dt><dd><b>${dur(j.minutes)}</b></dd></div>
      <div><dt>8 jours sur 10</dt><dd>${dur(r.p80)} au plus</dd></div><div><dt>9 jours sur 10</dt><dd>${dur(r.p90)} au plus</dd></div>
      <div><dt>${r.legs.length > 1 ? 'Correspondance ratée' : 'Départ raté'}</dt><dd>${worst ? `jusqu'à ${worst} min de plus` : 'moins d’une minute de plus'}</dd></div>
      <div><dt>Sans la ligne ${esc(r.main)}</dt><dd>${r.backup ? `${dur(r.backup.minutes)} par ${esc([...new Set(r.backup.lines)].join(', '))}` : 'aucun autre itinéraire'}</dd></div>
      <div><dt>Dernier retour, semaine</dt><dd>${hh(r.last.week)}</dd></div><div><dt>Dernier retour, samedi</dt><dd>${hh(r.last.sat)}</dd></div>
      ${late.map(l => `<div><dt>Trains à l'heure, ${esc(l.line)}</dt><dd>${dec(l.punct)} % sur un an<br>${dec(r.low[l.line][1])} % le pire mois</dd></div>`).join('')}</dl>
    <div class="scroll"><table class="every"><caption>Un départ toutes les…</caption><thead><tr><td></td>${r.legs.map(l => `<th scope="col">${badge(l)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(([k, t]) => `<tr><th scope="row">${t}</th>${r.legs.map(l => `<td>${every(l.every[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="fine">Les durées « 8 et 9 jours sur 10 » sont simulées.${bus ? ' La ponctualité des bus, trams et métros n’est pas publiée ligne par ligne : une hypothèse la remplace.' : ''} Les suppressions de trains ne sont pas comptées à part.</p>`;
}
function gapBox(c) {
  const g = roomGap(c), a = c.r12 * SURFACE[2], b = c.r3 * SURFACE[3], than = Math.round(-g.pct - gapMed);
  return `<h3>F3 plutôt que F2</h3><dl class="facts"><div><dt>Prix au m²</dt><dd><b>${pctText(g)}</b><br>${dec(c.r3)} € contre ${dec(c.r12)} €</dd></div>
    <div><dt>Loyer du mois</dt><dd><b>${more(g.extra)}</b> pour ${SURFACE[3] - SURFACE[2]} m² de plus<br>${eur(b)} en ${SURFACE[3]} m², ${eur(a)} en ${SURFACE[2]} m²</dd></div></dl>
    <p class="fine">${!g.solid ? "Estimation fragile : trop peu d'annonces ici pour l'une des deux tailles." : Math.abs(than) < 2 ? 'Avantage proche de la médiane de la région.' : `Le F3 est ${than > 0 ? 'plus' : 'moins'} avantageux ici que la médiane de la région (−${fr(gapMed)} %).`}${st.type > 2 ? ' L’écart entre F3 et F4 n’est pas publié.' : ''}</p>`;
}
let jseq = 0;
const journeys = new Map();
async function select(code) {
  const changed = selected !== code; selected = code;
  if (map.getLayer('sel')) map.setFilter('sel', ['==', ['get', 'code'], code ?? '']);
  for (const b of document.querySelectorAll('.row')) b.setAttribute('aria-current', b.dataset.c === code);
  const el = $('detail'), id = ++jseq, wasOpen = !changed && el.querySelector('details')?.open; el.hidden = !code;
  if (!code) return;
  const c = byCode.get(code), k = rentKey(), diff = Math.round((rent(c) / MED[k] - 1) * 100), l = people(), duo = l.length > 1, inc = incomeOf(st.money, st.duo), cap = capText(c, st.type);
  const tt = i => busy ? '…' : !ready ? '–' : timeText(c.times[i]);
  el.innerHTML = `<header><div><h2>${esc(c.nom)}</h2><p class="sub">${c.cp} · ${fr(c.pop)} habitants</p></div>
      <div class="acts">${heart(c)}<button class="icon" id="close" aria-label="Fermer la fiche">${ic('X')}</button></div></header>
    <div class="stats"><div><strong>${eur(month(c))}</strong><span>par mois pour ${area(c)} m²</span></div>
      <div>${duo ? l.map(i => `<p class="two"><b>${tt(i)}</b> <span>${who(i)}</span></p>`).join('') : `<strong>${l.length ? tt(l[0]) : '–'}</strong><span>${!l.length ? 'lieu de travail à indiquer' : busy ? 'calcul en cours' : !ready ? 'trajet indisponible' : c.time == null ? 'trop loin ou non desservi' : 'de trajet moyen'}</span>`}</div></div>
    <p class="sub">${dec(rent(c))} €/m², ${diff === 0 ? 'égal à' : `${Math.abs(diff)} % ${diff > 0 ? 'au-dessus de' : 'sous'}`} la médiane des communes. Fourchette : ${dec(c[k + 'lo'])} à ${dec(c[k + 'hi'])} €/m².</p>
    ${l.length ? `<p class="total"><span>Loyer et trajet</span><b>${eur(cost(c))} par mois</b></p>` : ''}
    ${inc ? `<p class="total"><span>Part des revenus pour le loyer</span><b>${fr(month(c) / inc * 100)} %</b></p>` : ''}
    ${sweetBox(c)}
    ${findBox(c)}
    ${gapBox(c)}
    ${cap ? `<p class="cap"><b>Loyers encadrés.</b> Plafond ${quality.encYear} pour un F${st.type} vide : ${cap} hors charges, selon le secteur et l'époque de l'immeuble.</p>` : ''}
    <div id="trip"></div><div id="rel"></div>
    <h3>Voir les annonces F${st.type}</h3>
    <div class="ads">${adLinks(c).map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}${ic('ArrowUpRight')}</a>`).join('')}</div>
    ${st.budget < NO_BUDGET ? '<p class="fine">Sur SeLoger, le loyer maximum est à remettre à la main.</p>' : ''}
    <button class="link" id="addhere">${ic('Plus')}Suivre une annonce ici</button>
    <details class="fold life" ${wasOpen ? 'open' : ''}><summary><b>Cadre de vie</b></summary><dl class="facts">${facts(c)}</dl></details>
    <p class="fine">${c[k + 'ok'] ? `Loyer établi sur ${fr(c[k + 'n'])} annonces de la commune.` : "Trop peu d'annonces ici : loyer estimé avec des communes voisines comparables."}${st.type > 2 ? " L'indicateur officiel regroupe les 3 pièces et plus, donc F3 et F4 ont le même prix au m²." : ''}</p>`;
  $('close').onclick = () => select(null); $('addhere').onclick = () => editAd({ code, rooms: st.type });
  if (changed) el.scrollTop = 0;
  if (!ready) return;
  const wanted = l.filter(isTransit).map(i => [i, { home: c.centre, work: [st.works[i].lon, st.works[i].lat], mode: st.modes[i], options: options() }]).map(([i, q]) => [i, q, JSON.stringify(q)]);
  if (wanted.some(x => !journeys.has(x[2]))) {
    await Promise.all(wanted.filter(x => !journeys.has(x[2])).map(([, q, key]) => call('journey', q).then(r => journeys.set(key, r.journey)).catch(() => {})));
    if (id !== jseq) return;
  }
  const l2 = l.filter(isTransit);
  if (l2.length) {
    $('rel').innerHTML = '<p class="fine">Calcul de la fiabilité…</p>';
    Promise.all(l2.map(i => reliable(i, c.centre))).then(r => { if (id === jseq) { $('trip').innerHTML = r.map((x, k) => tripHtml(l2[k], x.journey, duo)).join(''); $('rel').innerHTML = r.map((x, k) => relBox(x, duo ? `Fiabilité, ${who(l2[k]).toLowerCase()}` : undefined)).join(''); } })
      .catch(err => { console.error('Fiabilité', err); if (id === jseq) $('rel').innerHTML = '<p class="fine">La fiabilité du trajet n’a pas pu être calculée.</p>'; });
  }
  const trips = wanted.map(([i, , key]) => [i, journeys.get(key)]);
  if (journeys.size > 200) journeys.clear();
  $('trip').innerHTML = trips.map(([i, j]) => tripHtml(i, j, duo)).join('');
}
const step = (t, m, x) => m < .5 ? '' : `<li>${ic(t)}<span>${Math.max(1, Math.round(m))} min ${x}</span></li>`;
const tripHtml = (i, j, duo) => !j ? '' : `<h3>${duo ? `${who(i)}, d` : 'D'}${st.period === 'am' ? 'epuis' : 'u travail jusqu’à'} la mairie${j.walkOnly ? '' : `, ${hour(j.start)} à ${hour(j.end)}`}</h3>
    <ul class="legs">${j.legs.map(x => x.line ? `<li><span class="badge" style="background:#${esc(x.color || '56635f')};color:#${esc(x.text || 'ffffff')}">${esc(x.line)}</span><span>${esc(x.from)}<small>jusqu'à ${esc(x.to)}, ${dur((x.arr - x.dep) / 60)}</small></span></li>`
      : x.bike ? step('Bike', x.bike, 'à vélo, stationnement compris') : step('Footprints', x.walk, 'à pied')).join('')}</ul>`;

// ---------- favoris et comparateur ----------
function favs() {
  const f = st.favs.map(c => byCode.get(c));
  $('p-favs').innerHTML = f.length ? `<div class="block"><button class="btn" id="cmp" ${f.length < 2 ? 'disabled' : ''}>${ic('Columns3')}Comparer</button>${f.length < 2 ? '<p class="note">Ajoute une deuxième commune pour comparer.</p>' : ''}</div><ol class="rows">${f.map(row).join('')}</ol>`
    : '<div class="block"><p class="note">Aucun favori. Ajoute une commune avec le cœur, dans la liste ou sur sa fiche.</p></div>';
  if ($('cmp')) $('cmp').onclick = compare;
}
function compare() {
  const f = st.favs.map(c => byCode.get(c)), l = people(), two = l.length > 1;
  const R = [...(st.auto ? [['Surface', area, v => `${v} m²`, 1]] : []), ['Loyer estimé', c => month(c), eur, -1], ['Prix au m²', rent, v => `${dec(v)} €`, -1]];
  R.push(['F3 par rapport au F2, au m²', c => roomGap(c).pct, v => `${sign(Math.round(v))} %`, -1], ['Surcoût d’un F3', c => roomGap(c).extra, v => `${more(v)} par mois`, -1]);
  R.push([`F${st.type} dans ton budget, par mois`, c => { const f = find(c); return f && Math.round(f.fit * 10) / 10; }, v => fr(v, v < 10 ? 1 : 0), 1]);
  if (ready) { for (const i of l) R.push([`Trajet${two ? ` (${who(i).toLowerCase()})` : ''}`, c => c.times[i], dur, -1]); R.push(['Attente entre deux départs', c => c.every ?? null, v => `${v} min`, -1], ['Loyer et trajet', cost, eur, -1], ['Bon compromis', c => c.sweet && placeName(c.sweet), esc, 0], ['Score du compromis', c => c.sweet?.score, v => `${v} / 100`, 1]); }
  const Q = (n, k, d, sfx) => [n, c => c.q[k], v => `${fr(v, d)}${sfx}`, k === 'com' || k === 'vert' || k === 'fibre' ? 1 : -1];
  R.push(['Loyer depuis 2022', evo, v => `${sign(Math.round(v))} %`, 0], ['Lignes en gare', c => c.q.lig?.join(', ') || null, esc, 0],
    Q('Commerces, écoles, santé', 'com', 0, ' / 100'), Q('Espaces verts ouverts', 'vert', 0, ' ha'), Q('Zones inondables', 'inond', 0, ' %'), Q('Bruit des avions', 'avion', 0, ' %'),
    Q('Cumul de nuisances', 'expo', 0, ' %'), Q('Vols et violences', 'vols', 1, ' ‰'), Q('Cambriolages', 'camb', 1, ' ‰'), Q('Fibre', 'fibre', 0, ' %'),
    ['Passoires thermiques', LAYERS.dpe.get, v => `${v} %`, -1], [`Plafond légal F${st.type}`, c => capText(c, st.type), esc, 0]);
  dialog(`<h2 id="dlg-t">Comparer mes favoris</h2><p class="note">F${st.type}${st.auto ? ', surface automatique' : ` de ${st.surface} m²`}. La meilleure valeur de chaque ligne est surlignée.</p>
    <div class="scroll"><table><thead><tr><td></td>${f.map(c => `<th scope="col">${esc(c.nom)}${heart(c)}</th>`).join('')}</tr></thead><tbody>${R.map(([t, get, fmt, dir]) => {
    const v = f.map(get), nums = v.filter(x => typeof x === 'number'), top = dir && nums.length > 1 && Math.min(...nums) !== Math.max(...nums) ? (dir > 0 ? Math.max(...nums) : Math.min(...nums)) : null;
    return `<tr><th scope="row">${t}</th>${v.map(x => `<td ${top != null && x === top ? 'class="top1"' : ''}>${x == null ? '–' : fmt(x)}</td>`).join('')}</tr>`;
  }).join('')}</tbody></table></div>`, 'wide');
}

// ---------- bons compromis ----------
const PROFILE = { even: ['Équilibré', 'Layers'], time: ['Trajet court', 'Clock'], rent: ['Loyer bas', 'Euro'], room: ['Plus d’espace', 'Columns3'] };
let sweetPick = null;
function applySweet(x) {
  Object.assign(st, { type: x.type, surface: x.surface, auto: false, budget: x.rent, max: x.time, sort: 'sweet', view: 'sweet' });
  shown = 50; setTab('search'); save(); $('dlg').close(); refresh(); $('count').scrollIntoView({ block: 'center' });
  toast(`Réglages appliqués : F${x.type} de ${x.surface} m², ${eur(x.rent)}, ${dur(x.time)}.`);
}
function sweetDialog() {
  st.sweet ??= sweetInit(st);
  const o = st.sweet, list = towns.filter(okCrit), times = list.map(c => c.time), opt = (vals, v, f) => [...new Set([...vals, v])].sort((a, b) => a - b).map(x => `<option value="${x}" ${x === v ? 'selected' : ''}>${f(x)}</option>`).join('');
  const steps = (a, b, s) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
  // deux priorités peuvent mener aux mêmes réglages : une seule carte suffit alors
  const found = []; for (const prio in PRIORITIES) { const x = suggest(list, times, { ...o, prio }), same = x && found.find(f => ['surface', 'rent', 'time'].every(k => f.x[k] === x[k])); if (same) same.names.push(PROFILE[prio][0]); else if (x) found.push({ prio, x, names: [PROFILE[prio][0]] }); }
  const cur = found.find(f => f.prio === sweetPick) ?? found[0], n = v => `${fr(v)} ville${v > 1 ? 's' : ''}`, share = v => v < .01 ? 'moins de 1 %' : `${fr(v * 100)} %`;
  let table = '';
  if (cur) {
    const near = (v, d, k, lo, hi) => { let a = Math.max(lo, v - 3 * d); a = Math.min(a, hi - k * d); a = Math.max(a, lo); return steps(a, Math.min(hi, a + k * d), d); };
    const R = near(cur.x.rent, 100, 6, 500 + cur.x.rent % 100, o.rent), T = near(cur.x.time, 10, 5, 15 + (cur.x.time % 10 === 5 ? 0 : 5), o.time), rows = choiceTable(list, times, cur.x.surface, o, R, T), top = Math.max(1, ...rows.flat().map(v => v.towns));
    table = `<h3>Et si tu bouges un peu ?</h3><p class="note">Nombre de villes pour un F${cur.x.type} de ${cur.x.surface} m². Clique sur une case pour l'appliquer.</p>
      <div class="scroll"><table class="choices"><thead><tr><td>Loyer maximum</td>${T.map(t => `<th scope="col">${dur(t)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr><th scope="row">${eur(R[i])}</th>${r.map((v, j) => `<td><button data-r="${R[i]}" data-t="${T[j]}" ${v.towns ? '' : 'disabled'} class="${R[i] === cur.x.rent && T[j] === cur.x.time ? 'best' : ''}" style="--v:${Math.round(Math.sqrt(v.towns / top) * 45)}%" aria-label="${n(v.towns)}, ${eur(R[i])}, ${dur(T[j])}">${fr(v.towns)}</button></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  dialog(`<h2 id="dlg-t">Bons compromis</h2><p class="note">Des réglages tout prêts, qui laissent le plus de choix sans trop céder sur le loyer, le trajet ou la surface. Le pourcentage compare avec toutes les annonces de cette taille en Île-de-France, hors Paris.</p>
    <div class="limits"><label class="f">Logement<select id="sw-size">${opt([0, 2, 3, 4], o.size, x => x ? `F${x}` : 'Toutes les tailles')}</select></label>
      <label class="f">Loyer à ne pas dépasser<select id="sw-rent">${opt(steps(500, 3000, 100), o.rent, eur)}</select></label>
      <label class="f">Trajet à ne pas dépasser<select id="sw-time">${opt(steps(30, 120, 15), o.time, dur)}</select></label></div>
    ${found.length ? `<ul class="picks">${found.map(f => `<li class="${f === cur ? 'on' : ''}"><button class="pick" data-p="${f.prio}" aria-pressed="${f === cur}">
        <span class="name">${ic(PROFILE[f.prio][1])}${f.names.join(', ')}</span><b>F${f.x.type} de ${f.x.surface} m²</b><span>${eur(f.x.rent)} maximum</span><span>${dur(f.x.time)} maximum</span>
        <small>${n(f.x.towns)}, ${share(f.x.share)} des annonces</small></button><button class="btn ${f === cur ? '' : 'alt'}" data-apply="${f.prio}">Appliquer</button></li>`).join('')}</ul>` : '<p class="note err">Aucun compromis avec ces limites. Augmente le loyer ou le trajet, ou retire un critère de secteur.</p>'}
    ${table}`, 'wide');
  const change = (id, k) => { $(id).onchange = ev => { o[k] = +ev.target.value; save(); findSweet(); sweetDialog(); $(id).focus(); refresh(); }; };
  change('sw-size', 'size'); change('sw-rent', 'rent'); change('sw-time', 'time');
  for (const b of $('dlg').querySelectorAll('[data-p]')) b.onclick = () => { sweetPick = b.dataset.p; sweetDialog(); $('dlg').querySelector(`[data-p="${sweetPick}"]`)?.focus(); };
  for (const b of $('dlg').querySelectorAll('[data-apply]')) b.onclick = () => { const f = found.find(x => x.prio === b.dataset.apply); o.prio = sweetPick = f.prio; applySweet(f.x); };
  for (const b of $('dlg').querySelectorAll('[data-r]')) b.onclick = () => { o.prio = cur.prio; applySweet({ ...cur.x, rent: +b.dataset.r, time: +b.dataset.t }); };
}
$('sweet').onclick = () => {
  if (!people().length) { status("Indique d'abord ton lieu de travail : le compromis dépend du trajet.", true); $('w0').focus(); return; }
  if (!ready) { toast(busy ? 'Les trajets sont en cours de calcul, réessaie dans un instant.' : 'Les trajets ne sont pas disponibles pour le moment.'); return; }
  sweetDialog();
};

// ---------- annonces suivies ----------
const VERDICT = { low: 'sous le secteur', mid: 'dans la moyenne du secteur', high: 'au-dessus du secteur' };
const verdictText = v => v.level === 'mid' ? 'Dans la moyenne du secteur' : `${Math.abs(v.diff)} % ${VERDICT[v.level]}`;
let filter = '';
function ads() {
  const l = st.ads.filter(a => filter === '' || a.status === +filter);
  $('p-ads').innerHTML = `<div class="block"><button class="btn" id="newad">${ic('Plus')}Ajouter une annonce</button><button class="btn alt" id="mailad">${ic('Mail')}Importer un e-mail d'alerte</button><button class="btn alt" id="testaddr">${ic('MapPin')}Tester une adresse</button>
    ${st.ads.length ? `<label class="line"><span>Afficher</span><select id="adfilter"><option value="">Toutes (${st.ads.length})</option>${STATUS.map((x, i) => `<option value="${i}" ${filter === String(i) ? 'selected' : ''}>${x} (${st.ads.filter(a => a.status === i).length})</option>`).join('')}</select></label>` : '<p class="note">Aucune annonce suivie. Colle le lien d’une annonce avec son prix : tu verras si elle est chère pour le secteur.</p>'}</div>
    <ul class="cards">${l.map(a => {
    const c = byCode.get(a.code), v = verdict(a, c), cap = c && capText(c, a.rooms, a.epoch), r = cap && capRange(c.q.enc, a.rooms, a.epoch);
    const lf = life(a);
    return `<li class="card ${a.gone ? 'gone' : ''}" data-ad="${a.id}"><header><b>${eur(a.rent)}</b><span>F${a.rooms}, ${a.surface} m²</span><button class="icon" data-act="edit" aria-label="Modifier l'annonce">${ic('Pencil')}</button><button class="icon" data-act="del" aria-label="Supprimer l'annonce">${ic('Trash2')}</button></header>
      <p>${c ? `<button class="link" data-c="${c.code}">${esc(c.nom)}</button>` : ''}${c && ready ? `<span class="sub">${timesText(c).slice(3)}</span>` : ''}</p>
      ${v ? `<p class="v ${v.level}">${verdictText(v)} <span>${dec(v.m2)} €/m²</span></p>` : ''}
      ${lf.days != null || lf.drop ? `<p class="sub">${[lf.days == null ? '' : a.gone ? `Retirée après ${lf.days} jour${lf.days > 1 ? 's' : ''} de suivi` : lf.days ? `Suivie depuis ${lf.days} jour${lf.days > 1 ? 's' : ''}` : 'Suivie depuis aujourd’hui', lf.drop ? `${lf.drop < 0 ? 'baisse' : 'hausse'} de ${eur(Math.abs(lf.drop))}` : ''].filter(Boolean).join(', ')}.</p>` : ''}
      ${a.lon ? `<button class="link" data-act="addr">${ic('Search')}${a.report ? 'Revoir l’analyse de l’adresse' : 'Analyser l’adresse'}</button>${a.report ? `<span class="sub">${walkable(a.report)} services sur 6 à 10 min à pied</span>` : ''}` : '<p class="sub">Ajoute l’adresse pour analyser le quartier.</p>'}
      <button class="link" data-act="gone">${a.gone ? 'Remettre en ligne' : 'Elle n’est plus en ligne'}</button>
      ${cap ? `<p class="sub">Plafond légal : ${r[0] === r[1] ? eur(r[1] * a.surface) : `${eur(r[0] * a.surface)} à ${eur(r[1] * a.surface)}`} hors charges.</p>` : ''}
      ${a.note ? `<p class="sub">${esc(a.note)}</p>` : ''}
      <footer><select data-act="status" aria-label="Statut">${STATUS.map((x, i) => `<option value="${i}" ${a.status === i ? 'selected' : ''}>${x}</option>`).join('')}</select>${safeUrl(a.url) ? `<a href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener noreferrer">Ouvrir${ic('ArrowUpRight')}</a>` : ''}</footer></li>`;
  }).join('')}</ul>`;
  $('newad').onclick = () => editAd({}); $('mailad').onclick = importMail; $('testaddr').onclick = askAddress;
  if ($('adfilter')) $('adfilter').onchange = ev => { filter = ev.target.value; ads(); };
  adPins();
}
$('p-ads').addEventListener('click', ev => {
  const act = ev.target.closest('[data-act]')?.dataset.act, a = st.ads.find(x => x.id === ev.target.closest('[data-ad]')?.dataset.ad);
  if (act === 'edit') editAd(a);
  if (act === 'addr') report(a);
  if (act === 'gone') { if (a.gone) delete a.gone; else a.gone = new Date().toISOString().slice(0, 10); save(); ads(); }
  if (act === 'del') { const i = st.ads.indexOf(a); dialog(`<h2 id="dlg-t">Supprimer cette annonce ?</h2><p class="note">${eur(a.rent)}, F${a.rooms} de ${a.surface} m² à ${esc(byCode.get(a.code)?.nom)}. Tes notes seront perdues.</p><div class="end"><button class="btn alt" data-close>Garder</button><button class="btn" id="yes">Supprimer</button></div>`); $('yes').onclick = () => { st.ads.splice(i, 1); save(); $('dlg').close(); side(); }; }
});
$('p-ads').addEventListener('change', ev => { if (ev.target.dataset.act !== 'status') return; st.ads.find(x => x.id === ev.target.closest('[data-ad]').dataset.ad).status = +ev.target.value; save(); ads(); });
let adMarkers = [];
function adPins() {
  for (const m of adMarkers) m.remove();
  adMarkers = st.ads.filter(a => a.status !== 4 && !a.gone && (a.lon || byCode.has(a.code))).map(a => {
    const el = document.createElement('button'), c = byCode.get(a.code), v = verdict(a, c); el.className = `price ${v?.level ?? ''}`; el.textContent = eur(a.rent);
    el.setAttribute('aria-label', `Annonce ${eur(a.rent)}, ${c?.nom ?? ''}`);
    el.onclick = ev => { ev.stopPropagation(); filter = ''; setTab('ads'); side(); save(); document.querySelector(`[data-ad="${a.id}"]`)?.scrollIntoView({ block: 'center' }); };
    return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(a.lon ? [a.lon, a.lat] : c.centre).addTo(map);
  });
}
const townByName = v => { const f = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), [name, cp] = v.split(/ \((\d{5})\)$/); return towns.find(c => f(c.nom) === f(name) && (!cp || c.cp === cp)) ?? towns.find(c => f(c.nom) === f(v)); };
const townLabel = c => c ? `${c.nom} (${c.cp})` : '';
const townOptions = () => { if (!$('towns')) document.body.insertAdjacentHTML('beforeend', `<datalist id="towns">${towns.map(c => `<option value="${esc(townLabel(c))}">`).join('')}</datalist>`); };
function editAd(a) {
  townOptions();
  const EPOCHS = ['avant 1946', '1946-1970', '1971-1990', 'après 1990'];
  dialog(`<h2 id="dlg-t">${a.id ? 'Modifier l’annonce' : 'Ajouter une annonce'}</h2><form id="adf" novalidate>
    <label class="f full">Lien de l'annonce<input name="url" type="url" value="${esc(a.url)}" placeholder="https://"></label>
    <label class="f">Loyer charges comprises (€)<input name="rent" type="number" min="100" max="20000" value="${a.rent || ''}" required></label>
    <label class="f">Surface (m²)<input name="surface" type="number" min="8" max="500" value="${a.surface || ''}" required></label>
    <label class="f">Type<select name="rooms">${[1, 2, 3, 4, 5].map(i => `<option value="${i}" ${(a.rooms || st.type) === i ? 'selected' : ''}>F${i}${i === 5 ? ' et plus' : ''}</option>`).join('')}</select></label>
    <label class="f">Époque de l'immeuble<select name="epoch"><option value="">Inconnue</option>${EPOCHS.map(x => `<option ${a.epoch === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="f full">Commune<input name="town" list="towns" value="${esc(townLabel(byCode.get(a.code)))}" autocomplete="off" required></label>
    <div class="f full"><label for="adaddr">Adresse, si tu la connais</label><div class="search"><input id="adaddr" type="text" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="adsg" value="${esc(a.addr)}"><ul id="adsg" class="suggest" role="listbox" aria-label="Adresses proposées" hidden></ul></div></div>
    <label class="f full">Notes<textarea name="note" rows="2">${esc(a.note)}</textarea></label>
    <p class="note err full" id="aderr" role="alert"></p><div class="end full"><button type="button" class="btn alt" data-close>Annuler</button><button class="btn">Enregistrer</button></div></form>`);
  const f = $('adf'), addr = $('adaddr'); let at = a.lon ? { lon: a.lon, lat: a.lat, label: a.addr } : null;
  geocoder(addr, $('adsg'), o => { at = o; addr.value = o.label; const c = byCode.get(o.code); if (c && !isParis(c)) f.town.value = townLabel(c); }, () => {});
  f.onsubmit = ev => {
    ev.preventDefault();
    const c = townByName(f.town.value), r = +f.rent.value, sf = +f.surface.value, url = f.url.value.trim();
    const err = url && !safeUrl(url) ? 'Le lien doit commencer par https://.' : !(r >= 100) ? 'Indique le loyer en euros.' : !(sf >= 8) ? 'Indique la surface en m².' : !c ? 'Choisis une commune de la liste, hors Paris.' : '';
    if (err) { $('aderr').textContent = err; return; }
    const keep = at && addr.value === at.label ? { lon: at.lon, lat: at.lat, addr: at.label } : { lon: null, lat: null, addr: '' };
    const ad = { status: 0, ...a, url: safeUrl(url), surface: sf, rooms: +f.rooms.value, epoch: f.epoch.value, code: c.code, note: f.note.value.trim(), ...keep };
    if (ad.lon !== a.lon || ad.lat !== a.lat) delete ad.report;
    if (a.id) { const o = st.ads.find(x => x.id === a.id); delete o.report; reprice(Object.assign(o, ad), r); } else st.ads.unshift({ ...ad, rent: r, seen: new Date().toISOString().slice(0, 10), id: crypto.randomUUID() });
    save(); $('dlg').close(); filter = ''; setTab('ads'); side();
  };
}
function importMail() {
  townOptions();
  dialog(`<h2 id="dlg-t">Importer un e-mail d'alerte</h2><p class="note">Colle le texte de l'e-mail, ou choisis le fichier .eml enregistré depuis ta messagerie. Tout reste sur ton ordinateur.</p>
    <label class="f full">Texte de l'e-mail<textarea id="mailt" rows="7"></textarea></label><label class="f full">Fichier<input id="mailf" type="file" accept=".eml,.html,.htm,.txt"></label>
    <div id="found" aria-live="polite"></div><div class="end"><button class="btn alt" data-close>Annuler</button><button class="btn" id="mailgo">Chercher les annonces</button></div>`, 'wide');
  let found = null;
  const scan = raw => {
    found = findAds(emlToText(raw), communes);
    $('found').innerHTML = found.length ? `<p class="note">Vérifie les valeurs avant d'ajouter. Décoche ce qui n'est pas une annonce.</p><div class="scroll"><table class="edit"><thead><tr><td></td><th>Loyer (€)</th><th>Surface (m²)</th><th>Pièces</th><th>Commune</th></tr></thead><tbody>${found.map((a, i) => `<tr data-n="${i}"><td><input type="checkbox" checked aria-label="Ajouter l'annonce ${i + 1}"></td><td><input type="number" value="${a.rent}" aria-label="Loyer"></td><td><input type="number" value="${a.surface || ''}" aria-label="Surface"></td><td><input type="number" min="1" max="9" value="${a.rooms || st.type}" aria-label="Pièces"></td><td><input list="towns" value="${esc(townLabel(byCode.get(a.code)))}" aria-label="Commune"></td></tr>`).join('')}</tbody></table></div><p class="note err" id="mailerr" role="alert"></p>`
      : '<p class="note err">Aucune annonce repérée. Vérifie que le texte contient des prix et des surfaces, ou ajoute l’annonce à la main.</p>';
    $('mailgo').textContent = found.length ? 'Ajouter la sélection' : 'Chercher les annonces';
  };
  $('mailt').oninput = () => { found = null; $('found').innerHTML = ''; $('mailgo').textContent = 'Chercher les annonces'; };
  $('mailf').onchange = async ev => { const x = ev.target.files[0]; if (x) scan(new TextDecoder('utf-8').decode(await x.arrayBuffer())); };
  $('mailgo').onclick = () => {
    if (!found?.length) return scan($('mailt').value);
    const add = [], bare = u => u.replace(/[?#].*$/, ''); let moved = 0;
    for (const tr of $('found').querySelectorAll('tbody tr')) {
      const [on, r, sf, p, t] = tr.querySelectorAll('input'); if (!on.checked) continue;
      const c = townByName(t.value); if (!(+r.value >= 100 && +sf.value >= 8 && c)) { $('mailerr').textContent = `Ligne ${+tr.dataset.n + 1} : complète le loyer, la surface et une commune hors Paris, ou décoche-la.`; return; }
      const url = found[tr.dataset.n].url, old = url && st.ads.find(a => a.url && bare(a.url) === bare(url) && a.code === c.code && a.surface === +sf.value);
      if (old) { if (old.rent !== +r.value) { reprice(old, +r.value); moved++; } delete old.gone; continue; }      // même annonce : on garde l'historique du prix
      if (!st.ads.some(a => a.rent === +r.value && a.surface === +sf.value && a.code === c.code)) add.push({ id: crypto.randomUUID(), seen: new Date().toISOString().slice(0, 10), status: 0, url, rent: +r.value, surface: +sf.value, rooms: Math.min(5, Math.max(1, +p.value || st.type)), code: c.code, epoch: '', note: '', lon: null, lat: null, addr: '' });
    }
    st.ads.unshift(...add); save(); $('dlg').close(); filter = ''; side(); toast(add.length || moved ? [add.length && `${add.length} annonce${add.length > 1 ? 's ajoutées' : ' ajoutée'}`, moved && `${moved} prix mis à jour`].filter(Boolean).join(', ') + '.' : 'Ces annonces étaient déjà suivies.');
  };
}

// ---------- analyse d'une adresse ----------
let stationFile, gridFile, checking = 0;
const airGrid = () => gridFile ??= fetch('/data/airnoise.bin.gz').then(async r => {
  if (!r.ok) throw new Error(`airnoise : ${r.status}`);
  const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2);
  return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;
}).catch(e => { gridFile = null; throw e; });
function askAddress() {
  dialog(`<h2 id="dlg-t">Tester une adresse</h2><p class="note">Marche, services, bruit, air, chaleur et trajet depuis cette adresse, sans enregistrer d'annonce.</p>
    <div class="f full"><label for="taddr">Adresse</label><div class="search"><input id="taddr" type="text" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="tsg"><ul id="tsg" class="suggest" role="listbox" aria-label="Adresses proposées" hidden></ul></div></div><p class="note err" id="terr" role="alert"></p><div class="room"></div>`);
  geocoder($('taddr'), $('tsg'), o => report({ lon: o.lon, lat: o.lat, addr: o.label }), t => { $('terr').textContent = t; }); $('taddr').focus();
}
const NOISE = [, 'Calme : sous les recommandations de l’OMS', 'Bruyant : au-dessus des recommandations de l’OMS', 'Très bruyant : au-dessus des limites légales'];
const AIR = [, 'Bon : sous les recommandations de l’OMS', 'Moyen : au-dessus des recommandations de l’OMS', 'Mauvais : au-dessus des limites légales'];
const HEAT = v => ({ 1: 'faible', 2: 'moyenne', 3: 'forte' })[v] ?? 'non classée (secteur peu bâti)';
async function report(a, again = false) {
  const id = ++checking, from = [a.lon, a.lat], head = `<h2 id="dlg-t">${esc(a.addr || 'Adresse')}</h2>`;
  dialog(`${head}<p class="note" id="wait" role="status">Analyse en cours…</p>`, 'mid');
  const alive = () => id === checking && $('dlg').open && $('wait'), l = people().filter(isTransit);
  try {
    let r = !again && a.report;
    if (!r) {
      const [p, s, g] = await Promise.all([getPlaces(), stationFile ??= get('/data/stations.json'), airGrid()]);
      r = await analyse(from, p.places, s, g, t => { if (alive()) $('wait').textContent = t; });
      if (a.id) { const o = st.ads.find(x => x.id === a.id); if (o && o.lon === a.lon && o.lat === a.lat) { o.report = r; save(); if (st.tab === 'ads') ads(); } }
    }
    if (!alive()) return;
    if (l.length) $('wait').textContent = 'Trajet depuis cette adresse…';
    const trips = l.length ? await startEngine().then(() => Promise.all(l.map(i => reliable(i, from)))).catch(err => { console.error('Trajet', err); return []; }) : [];
    if (!alive()) return;
    const s = r.station, w = r.streets, c = r.climb, line = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`, none = 'donnée indisponible';
    $('dlg').innerHTML = `<button class="icon x" data-close aria-label="Fermer">${ic('X')}</button>${head}
      <h3>À pied : ${walkable(r)} services sur 6 à moins de 10 min</h3><dl class="facts">${Object.entries(KINDS).map(([k, t]) => line(t, r.near[k] ? `<b>${dur(Math.max(1, r.near[k].min))}</b>, ${fr(Math.round(r.near[k].m / 10) * 10)} m` : r.failed.includes('services') ? none : 'aucun à moins de 4 km')).join('')}</dl>
      <h3>Jusqu'à la gare</h3><dl class="facts">${s ? line(esc(s.name), `<b>${dur(Math.max(1, s.min))}</b> à pied, ${fr(Math.round(s.m / 10) * 10)} m<br>${esc(s.lines.join(', '))}`)
        + line('Relief', c ? `${c.up} m de montée, ${c.down} m de descente<br>pente la plus forte : ${c.steep} %` : s.m <= 60 ? 'gare sur place' : none)
        + line('Éclairage', !w ? none : w.known ? `${w.lit} rues sur ${w.known} signalées éclairées${w.ways > w.known ? `<br>${w.ways - w.known} sans information` : ''}` : 'aucune information')
        + line('À vélo', !w ? none : w.road ? `${w.calm} rues sur ${w.road} à 30 km/h ou avec piste` : 'aucune information')
        + line('Parking vélo à la gare', s.secure || s.open ? [s.secure && `<b>${fr(s.secure)} places sécurisées</b>`, s.open && `${fr(s.open)} places en accès libre`].filter(Boolean).join('<br>') : 'aucun parking recensé') : line('Gare', r.failed.includes('gare') ? none : 'aucune à moins de 4 km')}</dl>
      <h3>Environnement</h3><dl class="facts">${line('Bruit des transports', r.env ? NOISE[r.env.noise] : none)}${line('Qualité de l’air', r.env ? AIR[r.env.air] : none)}${line('Chaleur', r.heat ? `le jour : ${HEAT(r.heat.day)}<br>la nuit : ${HEAT(r.heat.night)}` : none)}</dl>
      ${trips.map((t, k) => t.journey?.walkOnly ? `<h3>Trajet</h3><p>${dur(t.journey.minutes)} à pied jusqu'au travail.</p>` : relBox(t, l.length > 1 ? `Trajet, ${who(l[k]).toLowerCase()}` : 'Trajet depuis cette adresse')).join('') || (people().length ? '' : '<p class="fine">Indique ton lieu de travail pour voir le trajet depuis cette adresse.</p>')}
      <p class="fine">Le bruit réunit route, train et avion, lu dans un carré de 25 m : un côté cour peut être bien plus calme.${r.failed.length ? ' Certaines sources n’ont pas répondu.' : ''}</p>
      <div class="end"><button class="btn alt" id="redo">Refaire l'analyse</button><button class="btn" data-close>Fermer</button></div>`;
    $('redo').onclick = () => report(a, true); $('dlg').scrollTop = 0;
  } catch (err) { console.error('Analyse', err); if (alive()) $('wait').textContent = 'L’analyse n’a pas pu se faire. Vérifie ta connexion et réessaie.'; }
}

// ---------- fenêtre, partage, export ----------
function dialog(html, cls = '') { const d = $('dlg'); d.className = cls; d.innerHTML = `<button class="icon x" data-close aria-label="Fermer">${ic('X')}</button>${html}`; if (!d.open) d.showModal(); }
$('dlg').addEventListener('click', ev => { if (ev.target === $('dlg') || ev.target.closest('[data-close]')) $('dlg').close(); });
$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}#s=${encodeShare(st)}`;
  try { await navigator.clipboard.writeText(url); toast(people().length ? 'Lien copié. Il contient ton lieu de travail.' : 'Lien copié.'); }
  catch { dialog(`<h2 id="dlg-t">Lien de partage</h2><p class="note">Copie ce lien. Il contient tes filtres${people().length ? ' et ton lieu de travail' : ''}.</p><label class="f full">Lien<input id="url" readonly value="${esc(url)}"></label>`); $('url').select(); }
};
function csvRows() {
  const l = people();
  return [['Commune', 'Code postal', 'Département', `Loyer F${st.type} €/m²`, 'Surface m²', 'Loyer estimé €', ...l.map(i => `Trajet ${who(i)} min`.replace('  ', ' ')), 'Attente entre départs min', 'Loyer et trajet €', 'Logements par mois dans le budget', 'F3 / F2 au m² %', 'Surcoût F3 € par mois', 'Écart F3 / F2 fiable', 'Bon compromis', 'Score du compromis /100', 'Évolution 2022-2025 %', 'Lignes', 'Commerces écoles santé /100', 'Espaces verts ha', 'Inondable %', 'Bruit avions %', 'Nuisances %', 'Vols et violences ‰', 'Cambriolages ‰', 'Fibre %', 'DPE F-G %'],
    ...matches().map(c => { const v = evo(c); return [c.nom, c.cp, c.dep, rent(c), area(c), Math.round(month(c)), ...l.map(i => c.times?.[i] == null ? null : Math.round(c.times[i])), c.every ?? null, Math.round(cost(c)), Math.round((find(c)?.fit ?? 0) * 10) / 10, Math.round(roomGap(c).pct), Math.round(roomGap(c).extra), roomGap(c).solid ? 'oui' : 'non', c.sweet ? placeName(c.sweet) : null, c.sweet?.score, v == null ? null : Math.round(v), c.q.lig?.join(', '), c.q.com, c.q.vert, c.q.inond, c.q.avion, c.q.expo, c.q.vols, c.q.camb, c.q.fibre, LAYERS.dpe.get(c)]; })];
}
$('csv').onclick = () => {
  const rows = csvRows(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' })); a.download = 'communes.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast(`${fr(rows.length - 1)} communes exportées.`);
};
addEventListener('keydown', ev => { if (ev.key === 'Escape' && !$('dlg').open) { if (picking >= 0) setPicking(-1); else if (selected && !/INPUT|SELECT/.test(document.activeElement.tagName)) select(null); } });

// ---------- rendu ----------
function side() { controls(); favs(); ads(); }
// seul l'onglet visible est reconstruit ; les autres le sont à leur ouverture
function refresh() { findSweet(); controls(); paintMap(); legend(); if (st.tab === 'search') list(); else if (st.tab === 'favs') favs(); else ads(); if (selected) select(selected); }
places(); setTab(st.tab); drawPins(); save();
compute();
adPins();
if (!people().length) (window.requestIdleCallback ?? setTimeout)(startEngine, { timeout: 4000 });
