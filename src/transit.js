// Moteur de calcul des trajets. Sans DOM : utilisé par le worker et par les tests.
const R = 6378137, RAD = Math.PI / 180;
export const mercX = lon => lon * RAD * R;
export const mercY = lat => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) * R;
export function meters(lon1, lat1, lon2, lat2) {
  const x = (lon2 - lon1) * RAD * Math.cos((lat1 + lat2) / 2 * RAD), y = (lat2 - lat1) * RAD;
  return Math.hypot(x, y) * R;
}

// Marche : 4,5 km/h avec 25 % de détour, soit 1 m à vol d'oiseau par seconde.
export const MAX_WALK = 1200;          // 20 min pour rejoindre ou quitter un arrêt
const MAX_DIRECT = 2700;               // trajet entièrement à pied
const BOARD = 60;                      // marge avant de monter
const CENTER_RADIUS = 1200;            // « autour du centre » de la commune
// Cinq horaires autour de l'heure choisie ; on garde la médiane.
const SPREAD = [-30, -15, 0, 15, 30].map(m => m * 60);
const BIKE = 3.2;                      // 15 km/h avec 30 % de détour, en mètres à vol d'oiseau par seconde
const PARK = 180;                      // attacher le vélo et rejoindre le quai
const BIKE_TO_STATION = 5000;
const MAX_BIKE = 25000;
const NONE = 0xffffffff;

/** Valeur centrale de cinq nombres, sans tri. */
function median5(a, b, c, d, e) {
  let t;
  if (a > b) { t = a; a = b; b = t; }
  if (c > d) { t = c; c = d; d = t; }
  if (a > c) { t = b; b = d; d = t; c = a; }              // a était le plus petit des quatre ou c : il est écarté
  a = e;
  if (a > b) { t = a; a = b; b = t; }
  if (c > a) { return c < b ? c : b; }
  return a < d ? a : d;
}
const rail = l => l.type === 2;
const PEAK = { am: [0, 7, 9.5], pm: [0, 16.5, 19.5] };
/** Minutes entre deux départs, en moyenne, entre deux heures. */
function every(list, h0, h1) {
  let n = 0, last = -1;
  for (const [d] of list) if (d >= h0 * 3600 && d < h1 * 3600 && d !== last) { n++; last = d; }
  return n ? Math.max(1, Math.round((h1 - h0) * 60 / n)) : null;
}
/** Un sens de trajet : « am » vers le travail, « pm » vers le domicile (temps inversé, voir build_network.py). */
class Period {
  constructor(p, buf, ns) {
    Object.assign(this, p);
    let o = 0;
    const take = (T, n) => { const a = new T(buf, o, n); o += n * T.BYTES_PER_ELEMENT; return a; };
    const { nc, nt, nx } = p;
    this.trip = take(Uint32Array, nc); this.tripRoute = take(Uint32Array, nt);
    this.dep = take(Uint16Array, nc); this.arr = take(Uint16Array, nc);
    this.from = take(Uint16Array, nc); this.to = take(Uint16Array, nc);
    const tf = take(Uint16Array, nx), tt = take(Uint16Array, nx), tw = take(Uint16Array, nx);
    // correspondances indexées par arrêt d'arrivée (on parcourt le temps à rebours)
    this.xStart = new Uint32Array(ns + 1);
    for (let i = 0; i < nx; i++) this.xStart[tt[i] + 1]++;
    for (let i = 0; i < ns; i++) this.xStart[i + 1] += this.xStart[i];
    const pos = this.xStart.slice(); this.xFrom = new Uint16Array(nx); this.xW = new Uint16Array(nx);
    for (let i = 0; i < nx; i++) { const q = pos[tt[i]]++; this.xFrom[q] = tf[i]; this.xW[q] = tw[i]; }
  }
}

export class Engine {
  /** options d'un calcul : { period: 'am'|'pm', hour: 9, changes: null|0|1|2, bike: false } */
  constructor(meta, grid, cellCommune, communes) {
    Object.assign(this, { meta, grid, cellCommune, communes, ns: meta.stops.length, periods: {}, slat: Float64Array.from(meta.stops, s => s[1]) });
    this.#indexGrid();
  }

  addPeriod(name, buf) { this.periods[name] = new Period(this.meta.periods[name], buf, this.ns); }

  #indexGrid() {
    const { W, H, x0, y1, step } = this.grid, stops = this.meta.stops;
    this.lon = Float64Array.from({ length: W }, (_, i) => (x0 + (i + .5) * step) / R / RAD);
    this.lat = Float64Array.from({ length: H }, (_, j) => (2 * Math.atan(Math.exp((y1 - (j + .5) * step) / R)) - Math.PI / 2) / RAD);
    this.walk = this.#access(stops.map((_, i) => i), MAX_WALK);
    // cellules de référence de chaque commune
    this.center = this.communes.map(() => []); this.all = this.communes.map(() => []);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = this.cellCommune[j * W + i];
      if (k === 65535) continue;
      this.all[k].push(j * W + i);
      const [lon, lat] = this.communes[k].centre;
      if (meters(lon, lat, this.lon[i], this.lat[j]) <= CENTER_RADIUS) this.center[k].push(j * W + i);
    }
  }

  /** Pour chaque cellule, les arrêts accessibles et leur distance à vol d'oiseau. */
  #access(list, max) {
    const { W, H, x0, y1, step } = this.grid, stops = this.meta.stops;
    const start = new Uint32Array(W * H + 1), r = Math.ceil(max / 400) + 1;
    let pairs = new Uint32Array(3 << 18), size = 0;
    for (const s of list) {
      const [lon, lat] = stops[s];
      const ci = Math.floor((mercX(lon) - x0) / step), cj = Math.floor((y1 - mercY(lat)) / step);
      for (let j = Math.max(0, cj - r); j <= Math.min(H - 1, cj + r); j++)
        for (let i = Math.max(0, ci - r); i <= Math.min(W - 1, ci + r); i++) {
          const c = j * W + i;
          if (this.cellCommune[c] === 65535) continue;
          const d = meters(lon, lat, this.lon[i], this.lat[j]);
          if (d > max) continue;
          if (size + 3 > pairs.length) { const bigger = new Uint32Array(pairs.length * 2); bigger.set(pairs); pairs = bigger; }
          pairs[size++] = c; pairs[size++] = s; pairs[size++] = d; start[c + 1]++;
        }
    }
    for (let c = 0; c < W * H; c++) start[c + 1] += start[c];
    const pos = start.slice(), n = size / 3, stop = new Uint16Array(n), dist = new Uint16Array(n);
    for (let k = 0; k < n; k++) { const p = pos[pairs[3 * k]]++; stop[p] = pairs[3 * k + 1]; dist[p] = pairs[3 * k + 2]; }
    return { start, stop, dist };
  }

  /** Quais de train, RER et métro, atteignables à vélo. */
  #rail() {
    if (this.railAccess) return this.railAccess;
    const is = this.isRail = new Uint8Array(this.ns);
    for (const p of Object.values(this.periods))
      for (let c = 0; c < p.nc; c++) {
        const t = this.meta.routes[p.tripRoute[p.trip[c] & 0x3fffffff]][1];
        if (t === 1 || t === 2) is[p.from[c]] = is[p.to[c]] = 1;
      }
    return this.railAccess = this.#access([...is.keys()].filter(s => is[s]), BIKE_TO_STATION);
  }

  /**
   * Balayage inverse des connexions : départ le plus tardif de chaque arrêt pour arriver avant `target`.
   * `rides` limite le nombre de véhicules : une couche d'étiquettes par véhicule restant. null = sans limite.
   */
  scan(p, lon, lat, T, rides = null, trace = false, ban = null) {
    const { ns } = this, { stops } = this.meta, { nc, nt, dep, arr, from, to, trip, xStart, xFrom, xW } = p;
    const eg = new Int32Array(ns).fill(-1);
    for (let s = 0; s < ns; s++) {
      const d = meters(lon, lat, stops[s][0], stops[s][1]);
      if (d <= MAX_WALK) eg[s] = d;
    }
    // Les couches sont rangées bout à bout dans des tableaux uniques : couche k, arrêt s -> k * ns + s.
    const K = rides ?? 1, free = rides == null, S = new Int32Array(K * ns).fill(-1), A = new Int32Array(K * ns), tArr = new Int32Array(K * nt).fill(-1);
    const tExit = trace && new Uint32Array(K * nt), board = trace && new Uint32Array(K * ns).fill(NONE), exit = trace && new Uint32Array(K * ns);
    // les connexions sont triées par départ : celles qui partent après l'heure visée sont sautées d'un coup
    let lo = 0, hi = nc;
    while (lo < hi) { const m = (lo + hi) >> 1; if (dep[m] > T) hi = m; else lo = m + 1; }
    for (let c = lo - 1; c >= 0; c--) {
      const ac = arr[c];
      if (ac > T) continue;
      if (ban && ban[p.tripRoute[trip[c] & 0x3fffffff]]) continue;
      const raw = trip[c], t = raw & 0x3fffffff, v = to[c], u = from[c], d = dep[c] - BOARD;
      const canExit = !(raw & 0x40000000), canBoard = !(raw >>> 31) && d >= 0;
      const direct = canExit && eg[v] >= 0 && ac + eg[v] <= T ? ac + eg[v] : -1;
      for (let k = 0; k < K; k++) {
        const ks = k * ns, kt = k * nt + t;
        let a = tArr[kt];
        if (canExit) {
          let x = direct;
          const nv = free ? v : k ? ks - ns + v : -1;
          if (nv >= 0 && S[nv] >= ac && (x < 0 || A[nv] < x)) x = A[nv];
          if (x >= 0 && (a < 0 || x < a)) { tArr[kt] = a = x; if (trace) tExit[kt] = c; }
        }
        const ku = ks + u;
        if (a < 0 || !canBoard || d < S[ku] || (d === S[ku] && a >= A[ku])) continue;
        S[ku] = d; A[ku] = a;
        if (trace) { board[ku] = c; exit[ku] = tExit[kt]; }
        for (let q = xStart[u], end = xStart[u + 1]; q < end; q++) {
          const s = ks + xFrom[q], x = d - xW[q];
          if (x < 0 || x < S[s] || (x === S[s] && a >= A[s])) continue;
          S[s] = x; A[s] = a;
          if (trace) { board[s] = c; exit[s] = tExit[kt]; }
        }
      }
    }
    const L = Array.from({ length: K }, (_, k) => { const cut = x => x && x.subarray(k * ns, (k + 1) * ns); return { S: cut(S), A: cut(A), board: cut(board), exit: cut(exit) }; });
    return { L, eg, ...L.at(-1) };
  }

  #target(p, period, hour, shift = 0) { return period === 'pm' ? p.t0 - hour * 3600 - shift : hour * 3600 + shift - p.t0; }

  transit(lon, lat, { period = 'am', hour = 9, changes = null, bike = false } = {}) {
    const p = this.periods[period], n = this.cellCommune.length, rail = bike && this.#rail();
    const runs = SPREAD.map(shift => {
      const { S, A } = this.scan(p, lon, lat, this.#target(p, period, hour, shift), changes == null ? null : changes + 1);
      const ride = this.ride ??= new Float64Array(this.ns), out = new Float32Array(n).fill(Infinity);
      for (let s = 0; s < ride.length; s++) ride[s] = S[s] < 0 ? Infinity : A[s] - S[s];
      const relax = ({ start, stop, dist }, speed, extra) => {
        for (let c = 0; c < n; c++) {
          const from = start[c], to = start[c + 1];
          if (from === to) continue;
          let best = out[c];
          for (let k = from; k < to; k++) {
            const d = ride[stop[k]] + dist[k] / speed + extra;
            if (d < best) best = d;
          }
          out[c] = best;
        }
      };
      relax(this.walk, 1, 0);
      if (rail) relax(rail, BIKE, PARK);
      return out;
    });
    const cells = new Float32Array(n).fill(NaN), W = this.grid.W, [r0, r1, r2, r3, r4] = runs;
    for (let c = 0; c < n; c++) {
      if (this.cellCommune[c] === 65535) continue;
      const m = median5(r0[c], r1[c], r2[c], r3[c], r4[c]);
      if (m < Infinity) cells[c] = m / 60;
    }
    // tout près du travail, la marche seule peut être plus rapide
    const reach = MAX_DIRECT / 60000;                    // en degrés, largement au-dessus de 2,7 km
    for (let j = 0; j < this.lat.length; j++) {
      if (Math.abs(this.lat[j] - lat) > reach) continue;
      for (let i = 0; i < W; i++) {
        const c = j * W + i;
        if (Math.abs(this.lon[i] - lon) > reach || this.cellCommune[c] === 65535) continue;
        const w = meters(lon, lat, this.lon[i], this.lat[j]);
        if (w <= MAX_DIRECT && w < median5(r0[c], r1[c], r2[c], r3[c], r4[c])) cells[c] = w / 60;
      }
    }
    return cells;
  }

  bike(lon, lat) {
    const { W } = this.grid;
    return Float32Array.from(this.cellCommune, (k, c) => {
      if (k === 65535) return NaN;
      const d = meters(lon, lat, this.lon[c % W], this.lat[(c / W) | 0]);
      return d <= MAX_BIKE ? d / BIKE / 60 : NaN;
    });
  }

  /** Temps moyen par commune : autour de la mairie, sinon sur toute la partie desservie. */
  communeTimes(cells) {
    const mean = list => {
      let s = 0, n = 0;
      for (const c of list) if (!Number.isNaN(cells[c])) { s += cells[c]; n++; }
      return n ? s / n : null;
    };
    return this.communes.map((_, k) => mean(this.center[k]) ?? mean(this.all[k]));
  }

  /** Itinéraire concret entre domicile et travail, dans le sens réel de circulation. */
  journey(home, work, o = {}) { return this.#path(this.#trace(work, o), home, work, o); }
  #trace(work, { period = 'am', hour = 9, changes = null, bike = false, ban = null } = {}) {
    if (bike) this.#rail();
    return this.scan(this.periods[period], ...work, this.#target(this.periods[period], period, hour), changes == null ? null : changes + 1, true, ban);
  }
  #path({ L, S, A, eg }, home, work, { period = 'am', changes = null, bike = false, ban = null, latest = false } = {}) {
    const { stops, routes } = this.meta, p = this.periods[period], pm = period === 'pm';
    const direct = meters(...home, ...work);
    let best = -1, dur = Infinity, access = 0, byBike = false, late = -1;
    const near = (bike ? BIKE_TO_STATION : MAX_WALK) / 1e5;      // en degrés de latitude, large
    for (let s = 0; s < this.ns; s++) {
      if (S[s] < 0 || Math.abs(this.slat[s] - home[1]) > near) continue;
      const m = meters(...home, stops[s][0], stops[s][1]);
      const options = [[m <= MAX_WALK ? m : Infinity, false], [bike && this.isRail[s] && m <= BIKE_TO_STATION ? m / BIKE + PARK : Infinity, true]];
      for (const [w, b] of options) if (latest ? w < Infinity && S[s] - w > late : A[s] - S[s] + w < dur) { late = S[s] - w; dur = A[s] - S[s] + w; best = s; access = w; byBike = b; }
    }
    if (!latest && !ban && direct <= MAX_DIRECT && direct <= dur) return { walkOnly: true, minutes: direct / 60, changes: 0, legs: [{ walk: direct / 60 }] };
    if (best < 0) return null;
    const clock = t => pm ? p.t0 - t : t + p.t0;
    const legs = [{ [byBike ? 'bike' : 'walk']: access / 60 }];
    let s = best, end = 0;
    for (let k = L.length - 1, guard = 0; guard < 12; guard++) {
      const l = L[k], b = l.board[s], e = l.exit[s], r = routes[p.tripRoute[p.trip[b] & 0x3fffffff]];
      const x = [p.from[b], clock(p.dep[b])], y = [p.to[e], clock(p.arr[e])], [i, o] = pm ? [y, x] : [x, y];
      legs.push({ line: r[0], type: r[1], color: r[2], text: r[3], from: stops[i[0]][2], to: stops[o[0]][2], dep: i[1], arr: o[1], a: i[0], b: o[0] });
      const v = p.to[e], next = changes == null ? l : L[k - 1];
      const viaWalk = eg[v] >= 0 ? p.arr[e] + eg[v] : Infinity;
      const viaRide = next && next.S[v] >= p.arr[e] ? next.A[v] : Infinity;
      if (viaWalk <= viaRide) { end = viaWalk; legs.push({ walk: eg[v] / 60 }); break; }
      s = v; if (changes != null) k--;
    }
    const start = S[best] - access, t = [clock(start), clock(end)];
    if (pm) { legs.reverse(); t.reverse(); }
    return { start: t[0], end: t[1], minutes: (end - start) / 60, changes: legs.filter(l => l.line).length - 1, legs };
  }

  /** Tous les passages : parcours types et minutes de départ, mardi, samedi et dimanche. */
  addFreq(buf) {
    const { np, ns } = this.meta.freq, u = new Uint16Array(buf);
    let o = 0; const take = n => u.subarray(o, o += n);
    const route = take(np), len = take(np), count = take(np * 3), stop = take(ns), off = take(ns), start = take(u.length - o);
    const at = new Uint32Array(np + 1), first = new Uint32Array(np * 3 + 1);
    for (let i = 0; i < np; i++) at[i + 1] = at[i] + len[i];
    for (let i = 0; i < np * 3; i++) first[i + 1] = first[i] + count[i];
    const byName = new Map();                               // un même arrêt a plusieurs quais : on les réunit par nom
    for (let i = 0; i < np; i++) for (let k = at[i]; k < at[i + 1]; k++) {
      const n = this.meta.stops[stop[k]][2]; if (!byName.has(n)) byName.set(n, []);
      const l = byName.get(n); if (l.at(-1) !== i) l.push(i);
    }
    this.freq = { route, at, first, stop, off, start, byName };
  }

  between(s, t) { const a = this.meta.stops[s], b = this.meta.stops[t]; return meters(a[0], a[1], b[0], b[1]); }

  /** Départs de a vers b sans correspondance, toutes lignes confondues : [départ, arrivée] en secondes, triés. `day` : 0 mardi, 1 samedi, 2 dimanche. */
  departures(a, b, day, maxRide = Infinity) {
    const f = this.freq, { stops } = this.meta, same = (s, t) => s === t || stops[s][2] === stops[t][2] && this.between(s, t) < 500;
    const out = [];
    for (const i of f.byName.get(stops[a][2]) ?? []) {
      let x = -1, y = -1;
      for (let k = f.at[i]; k < f.at[i + 1]; k++) { if (same(f.stop[k], a)) x = k; else if (x >= 0 && same(f.stop[k], b)) { y = k; break; } }
      if (y < 0 || f.off[y] - f.off[x] > maxRide) continue;
      for (let q = f.first[i * 3 + day]; q < f.first[i * 3 + day + 1]; q++) out.push([f.start[q] * 60 + f.off[x], f.start[q] * 60 + f.off[y]]);
    }
    return out.sort((p, q) => p[0] - q[0]);
  }

  /** Pour chaque commune, l'intervalle aux heures de pointe sur le tronçon le moins fréquent de son itinéraire. */
  intervals(work, o) {
    const t = this.#trace(work, o), [, h0, h1] = PEAK[o.period], memo = new Map();
    return this.communes.map(c => {
      const j = this.#path(t, c.centre, work, o); if (!j) return null;
      return j.legs.filter(l => l.line).reduce((worst, l) => {
        const k = `${l.a}|${l.b}`; if (!memo.has(k)) memo.set(k, every(this.departures(l.a, l.b, 0, (l.arr - l.dep) * 1.4 + 180), h0, h1) ?? 150);
        return Math.max(worst, memo.get(k));
      }, 0);
    });
  }

  /** Lignes à écarter pour l'itinéraire de secours : toutes celles qui portent ce nom et ce type. */
  #ban(leg) { return Uint8Array.from(this.meta.routes, r => r[0] === leg.line && r[1] === leg.type ? 1 : 0); }

  /**
   * Fiabilité d'un trajet : fréquences, correspondance ratée, durée des mauvais jours, secours, dernier retour.
   * `punct` : { ligne: part des trains à l'heure, en % } ; sans chiffre publié, une hypothèse est prise.
   */
  reliability(home, work, options, punct = {}) {
    const j = this.journey(home, work, options);
    if (!j || j.walkOnly) return { journey: j };
    const rides = j.legs.filter(l => l.line), pm = options.period === 'pm';
    const windows = { peak: PEAK[pm ? 'pm' : 'am'], mid: [0, 10, 16], eve: [0, 21, 24], sat: [1, 9, 20], sun: [2, 9, 20] };
    const legs = rides.map(l => {
      const ride = l.arr - l.dep, days = [0, 1, 2].map(d => this.departures(l.a, l.b, d, ride * 1.4 + 180));
      const each = Object.fromEntries(Object.entries(windows).map(([k, [d, h0, h1]]) => {
        return [k, every(days[d], h0, h1)];
      }));
      const known = rail(l) ? punct[l.line] : undefined;
      return { line: l.line, type: l.type, color: l.color, text: l.text, from: l.from, to: l.to, every: each, punct: known ?? null, days };
    });
    // marche entre deux véhicules : la distance entre les quais, sans dépasser ce que l'horaire prévoit
    const gap = rides.map((l, i) => i ? Math.max(0, Math.min(l.dep - rides[i - 1].arr, this.between(rides[i - 1].b, l.a) + BOARD)) : 0);
    // Le balayage part au plus tard (ou arrive au plus tôt le soir) et laisse parfois une attente inutile entre deux véhicules : on la retire.
    const head = rides[0].dep - j.start, tail = j.end - rides.at(-1).arr;
    if (pm) for (let i = rides.length - 2; i >= 0; i--) { const x = legs[i].days[0].findLast(x => x[1] + gap[i + 1] <= rides[i + 1].dep); if (x && x[0] > rides[i].dep) [rides[i].dep, rides[i].arr] = x; }
    else for (let i = 1; i < rides.length; i++) { const x = legs[i].days[0].find(x => x[0] >= rides[i - 1].arr + gap[i]); if (x && x[1] < rides[i].arr) [rides[i].dep, rides[i].arr] = x; }
    j.start = rides[0].dep - head; j.end = rides.at(-1).arr + tail; j.minutes = (j.end - j.start) / 60;
    const next = (i, t) => { const d = legs[i].days[0]; let lo = 0, hi = d.length; while (lo < hi) { const m = (lo + hi) >> 1; if (d[m][0] < t) lo = m + 1; else hi = m; } return d[lo] ?? null; };
    /** Arrivée finale en partant du véhicule i, avec un retard éventuel par véhicule. */
    const run = (i, t, late = () => 0) => {
      for (let k = i; k < rides.length; k++) {
        const x = k === 0 && t <= rides[0].dep ? [rides[0].dep, rides[0].arr] : t <= rides[k].dep ? [rides[k].dep, rides[k].arr] : next(k, t);
        if (!x) return null;
        t = x[1] + late(k) + (k + 1 < rides.length ? gap[k + 1] : 0);
      }
      return t + tail;
    };
    // véhicule manqué : on prend le suivant et on déroule la suite
    const missed = rides.map((l, i) => { const x = next(i, l.dep + 31), e = x && run(i + 1, x[1] + (i + 1 < rides.length ? gap[i + 1] : 0)); return e == null ? null : Math.max(0, Math.round((e - j.end) / 60)); });
    if (rides.length) { const i = rides.length - 1, x = next(i, rides[i].dep + 31); missed[i] = x ? Math.max(0, Math.round((x[1] + tail - j.end) / 60)) : null; }
    // tirages reproductibles : un train à l'heure a moins de 5 min de retard ; au-delà, la durée du retard est une hypothèse
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const draw = k => { const l = legs[k], p = (l.punct ?? (l.type === 3 ? 80 : 95)) / 100; return rnd() < p ? rnd() * (rail(l) ? 180 : 60) : 300 - Math.log(1 - rnd()) * (rail(l) ? 480 : 240); };
    const sims = Array.from({ length: 1500 }, () => { const e = run(0, 0, draw); return e == null ? 7200 : e - j.start; }).sort((a, b) => a - b);
    const main = rides.reduce((a, b) => b.arr - b.dep > a.arr - a.dep ? b : a), back = this.journey(home, work, { ...options, ban: this.#ban(main) });
    const last = Object.fromEntries([['week', 'nt'], ['sat', 'ns']].filter(([, k]) => this.periods[k]).map(([k, p]) => {
      const x = this.journey(work, home, { period: p, hour: 26.5, latest: true });
      return [k, x && { start: x.start, end: x.end, lines: x.legs.filter(l => l.line).map(l => l.line) }];
    }));
    return { journey: j, legs: legs.map(({ days, ...l }) => l), missed, p80: sims[1200] / 60, p90: sims[1350] / 60, main: main.line,
      backup: back && { minutes: back.minutes, changes: back.changes, lines: back.legs.filter(l => l.line).map(l => l.line) }, last };
  }

  /** Isochrones emboîtées [{minutes, geometry}] -> minutes par cellule (milieu de tranche, lissé). */
  fromIsochrones(bands) {
    const { W, H, x0, y1, step } = this.grid, n = W * H;
    const raw = new Float32Array(n).fill(NaN), sorted = [...bands].sort((a, b) => b.minutes - a.minutes);
    sorted.forEach((b, i) => {
      const mid = (b.minutes + (sorted[i + 1]?.minutes ?? 0)) / 2;
      const polys = b.geometry.type === 'Polygon' ? [b.geometry.coordinates] : b.geometry.coordinates;
      for (const poly of polys) {
        const rings = poly.map(r => r.map(([lo, la]) => [(mercX(lo) - x0) / step - .5, (y1 - mercY(la)) / step - .5]));
        for (let j = 0; j < H; j++) {
          const xs = [];
          for (const r of rings) for (let k = 1; k < r.length; k++) {
            const [ax, ay] = r[k - 1], [bx, by] = r[k];
            if ((ay > j) !== (by > j)) xs.push(ax + (j - ay) * (bx - ax) / (by - ay));
          }
          xs.sort((a, b2) => a - b2);
          for (let k = 0; k + 1 < xs.length; k += 2)
            for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(W - 1, xs[k + 1]); x++) raw[j * W + x] = mid;
        }
      }
    });
    const out = new Float32Array(n).fill(NaN);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const c = j * W + i;
      if (this.cellCommune[c] === 65535 || Number.isNaN(raw[c])) continue;
      let s = 0, m = 0;
      for (let q = Math.max(0, j - 3); q <= Math.min(H - 1, j + 3); q++) for (let p = Math.max(0, i - 3); p <= Math.min(W - 1, i + 3); p++) {
        const v = raw[q * W + p];
        if (!Number.isNaN(v)) { s += v; m++; }
      }
      out[c] = s / m;
    }
    return out;
  }
}
