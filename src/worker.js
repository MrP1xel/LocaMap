import { Engine } from './transit.js';
let ready;
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} : ${r.status}`); return r; };

const unzip = async r => {
  const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2);
  // certains serveurs décompressent déjà le .gz à la volée
  return h[0] === 0x1f && h[1] === 0x8b
    ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;
};
const loading = {};
const load = name => loading[name] ??= get(`/data/network-${name}.bin.gz`).then(unzip)
  .catch(e => { delete loading[name]; throw e; });

async function init(communes) {
  const [meta, am, grid, cells] = await Promise.all([
    get('/data/network.json').then(r => r.json()), load('am'),
    get('/data/grid.json').then(r => r.json()), get('/data/grid.bin').then(r => r.arrayBuffer()),
  ]);
  const e = new Engine(meta, grid, new Uint16Array(cells), communes);
  e.addPeriod('am', am);
  return e;
}
async function need(e, period = 'am') { if (!e.periods[period]) { const b = await load(period); if (!e.periods[period]) e.addPeriod(period, b); } }

async function freq(e) { if (!e.freq) { const b = await (loading.freq ??= get('/data/freq.bin.gz').then(unzip).catch(err => { delete loading.freq; throw err; })); if (!e.freq) e.addFreq(b); } }

// L'IGN limite le nombre d'appels par seconde (réponse 429) : un départ toutes les 260 ms au plus.
let slot = 0;
const turn = () => { const at = Math.max(Date.now(), slot); slot = at + 260; return new Promise(ok => setTimeout(ok, at - Date.now())); };
async function isochrone([lon, lat], minutes, direction) {
  const q = new URLSearchParams({ resource: 'bdtopo-valhalla', point: `${lon},${lat}`, direction, costType: 'time',
    costValue: minutes * 60, timeUnit: 'second', profile: 'car', geometryFormat: 'geojson' });
  for (let attempt = 1; ; attempt++) {
    await turn();
    try {
      const r = await get(`https://data.geopf.fr/navigation/isochrone?${q}`);
      return { minutes, geometry: (await r.json()).geometry };
    } catch (err) {
      if (attempt === 5) throw err;
      slot = Math.max(slot, Date.now() + 700 * attempt);
    }
  }
}
const carCache = new Map();
function car(work, direction) {
  const key = `${work}|${direction}`;
  if (!carCache.has(key)) {
    const p = Promise.all([10, 20, 30, 40, 50, 60, 75, 90].map(m => isochrone(work, m, direction)));
    p.catch(() => carCache.delete(key)); carCache.set(key, p);
  }
  return carCache.get(key);
}

// Derniers résultats gardés : revenir à un réglage déjà vu est immédiat.
const done = new Map();
async function times(e, { mode, work, options: o }) {
  const key = [mode, work, ...(mode === 'bike' ? [] : mode === 'car' ? [o.period] : [o.period, o.hour, o.changes])].join('|');
  let r = done.get(key);
  if (r) done.delete(key);
  else {
    if (mode === 'transit' || mode === 'bikerail') await need(e, o.period);
    const cells = mode === 'car' ? e.fromIsochrones(await car(work, o.period === 'pm' ? 'departure' : 'arrival'))
      : mode === 'bike' ? e.bike(...work) : e.transit(...work, { ...o, bike: mode === 'bikerail' });
    r = { cells, communes: e.communeTimes(cells) };
  }
  done.set(key, r);
  if (done.size > 16) done.delete(done.keys().next().value);
  return r;
}

onmessage = async ({ data: { id, type, ...a } }) => {
  try {
    if (type === 'init') { ready = init(a.communes); const e = await ready; return postMessage({ id, day: e.meta.day }); }
    const e = await ready;
    if (type === 'times') return postMessage({ id, ...await times(e, a) });
    if (type === 'intervals') {
      await Promise.all([need(e, a.options.period), freq(e)]);
      return postMessage({ id, every: e.intervals(a.work, { ...a.options, bike: a.mode === 'bikerail' }) });
    }
    if (type === 'reliability') {
      await Promise.all([need(e, a.options.period), need(e, 'nt'), need(e, 'ns'), freq(e)]);
      return postMessage({ id, result: e.reliability(a.home, a.work, { ...a.options, bike: a.mode === 'bikerail' }, a.punct) });
    }
    if (type === 'journey') {
      await need(e, a.options.period);
      postMessage({ id, journey: e.journey(a.home, a.work, { ...a.options, bike: a.mode === 'bikerail' }) });
    }
  } catch (err) { postMessage({ id, error: String(err.message || err) }); }
};
