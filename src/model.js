// Règles de calcul et de lecture, sans DOM : tout ce fichier est couvert par test/model.test.js.
export const SURFACE = { 2: 42, 3: 62, 4: 80 };
export const NO_BUDGET = 3000, NO_MAX = 120, WORK_DAYS = 21;
export const NAVIGO = 93.4;            // forfait mensuel toutes zones au 1er janvier 2027
export const STATUS = ['À contacter', 'Contacté', 'Visite prévue', 'Dossier envoyé', 'Refusé'];

export const DEFAULTS = {
  works: [null, null], modes: ['transit', 'transit'], duo: false, period: 'am', am: 9, pm: 18, changes: null,
  type: 2, surface: 42, auto: true, budget: NO_BUDGET, max: 60, view: 'rent', sort: 'mix', opacity: 80, rail: false, theme: 'light', tab: 'search',
  crit: { line: '', com: 0, flood: false, plane: false, expo: false, fibre: false, enc: false, find: 0, every: 0 },
  money: { income: [0, 0], employer: 50, km: 0.2, navigo: NAVIGO }, favs: [], ads: [],
};
/** Fusionne un état enregistré, y compris celui de la première version (`work`, `mode`). */
export function restore(raw) {
  const s = structuredClone(DEFAULTS);
  if (!raw || typeof raw !== 'object') return s;
  for (const k of Object.keys(s)) if (k in raw && typeof raw[k] === typeof s[k] || k === 'changes' && k in raw) s[k] = raw[k];
  if (okSweet(raw.sweet)) s.sweet = { prio: raw.sweet.prio, size: raw.sweet.size, rent: raw.sweet.rent, time: raw.sweet.time };
  s.crit = { ...DEFAULTS.crit, ...raw.crit }; s.money = { ...DEFAULTS.money, ...raw.money };
  // un réglage enregistré avant la surface automatique garde sa surface si elle avait été choisie à la main
  if (!('auto' in raw) && 'surface' in raw) s.auto = s.surface === SURFACE[s.type];
  if (raw.work) s.works = [raw.work, null];
  if (raw.mode) s.modes = [raw.mode, 'transit'];
  return s;
}

// ---------- argent ----------
export const incomeOf = (m, duo) => m.income[0] + (duo ? m.income[1] : 0);
export const adviseRent = (m, duo) => Math.floor(incomeOf(m, duo) / 3 / 10) * 10;
/** Coût mensuel du trajet d'une personne ; `km` à vol d'oiseau. */
export function commute(mode, km, m) {
  if (mode === 'bike') return 0;
  if (mode === 'car') return 2 * km * 1.3 * WORK_DAYS * m.km;
  return m.navigo * (1 - m.employer / 100);
}

// ---------- F2 ou F3 ----------
/**
 * Écart de prix au m² entre un F3 et un F2, et ce que coûte en plus un F3 de taille courante.
 * La source ne distingue pas F3 et F4. `solid` : la commune a sa propre estimation pour les deux tailles.
 */
export function roomGap(c) {
  if (!c?.r12 || !c.r3) return null;
  return { pct: (c.r3 / c.r12 - 1) * 100, extra: c.r3 * SURFACE[3] - c.r12 * SURFACE[2], solid: !!(c.r12ok && c.r3ok) };
}
/** Les écarts solides d'abord, puis du F3 le plus avantageux au moins avantageux. */
export const byGap = (a, b) => { const x = roomGap(a), y = roomGap(b); return y.solid - x.solid || x.pct - y.pct; };

// ---------- compromis loyer / trajet / surface ----------
export const PRIORITIES = { even: [1, 1, 1], time: [1, 2.5, 1], rent: [2.5, 1, 1], room: [1, 1, 2.5] };   // poids : loyer, trajet, surface
export const SIZES = { 2: [35, 50], 3: [55, 72], 4: [75, 95] };
/**
 * Surface automatique : la taille courante si elle rentre dans le budget, sinon la plus grande qui y rentre.
 * `fits` est faux quand même la plus petite taille correcte dépasse le budget.
 */
export function autoSize(m2, type, budget) {
  const [lo] = SIZES[type], max = budget >= NO_BUDGET ? Infinity : Math.floor(budget / m2 + 1e-9);
  return { surface: Math.max(lo, Math.min(SURFACE[type], max)), fits: max >= lo };
}
const typeOf = s => s <= SIZES[2][1] ? 2 : s <= SIZES[3][1] ? 3 : 4, real = s => Object.values(SIZES).some(([a, b]) => s >= a && s <= b);
const clamp = v => Math.min(1, Math.max(0, v));
// Chaque note va de 1 (confortable) à 0,2 (à la limite fixée) ; au-delà de la limite, la ville est écartée.
const rentNote = (r, max) => 1 - .8 * clamp((r / max - .5) / .5);
const timeNote = (t, max) => 1 - .8 * clamp((t - 15) / Math.max(1, max - 15));
const roomNote = s => .2 + .8 * clamp((s - 30) / 60);
const blend = (n, w) => Math.exp((w[0] * Math.log(n[0]) + w[1] * Math.log(n[1]) + w[2] * Math.log(n[2])) / (w[0] + w[1] + w[2]));
const sizes = o => o.size ? SIZES[o.size] : [SIZES[2][0], SIZES[4][1]];

const FEW = 100;   // annonces vues de 2019 à 2025 : en dessous, trop peu de choix réel
/** Les villes où il y a du choix d'abord, puis par score. */
export const bySweet = (a, b) => !a.sweet - !b.sweet || (a.sweet && (a.sweet.few - b.sweet.few || b.sweet.score - a.sweet.score)) || 0;
/** Meilleur logement d'une ville : la surface qui équilibre le mieux loyer, trajet et espace. `o` : { prio, size, rent, time } ; `cap` : loyer maximum des curseurs. */
export function sweetSpot(c, time, o, cap = Infinity) {
  if (time == null || time > o.time) return null;
  const [lo, hi] = sizes(o), w = PRIORITIES[o.prio]; let best = null;
  for (let s = lo; s <= hi; s++) {
    if (!real(s)) continue;
    const type = typeOf(s), rent = c[type === 2 ? 'r12' : 'r3'] * s;
    if (rent > Math.min(o.rent, cap)) continue;
    const notes = [rentNote(rent, o.rent), timeNote(time, o.time), roomNote(s)], score = blend(notes, w);
    if (!best || score > best.score) best = { type, surface: s, rent, score, notes };
  }
  return best && { ...best, score: Math.round(best.score * 100), few: (c[best.type === 2 ? 'r12n' : 'r3n'] || 0) < FEW || (findable(c, best.type, Math.min(o.rent, cap))?.fit ?? 1) < STEPS[0] };
}

/** Pour une surface : villes et part des annonces de la région sous chaque loyer (pas de 50 €) et chaque trajet (pas de 5 min). */
function choices(towns, times, surface, o) {
  const k = typeOf(surface) === 2 ? 'r12' : 'r3', R = Math.floor(o.rent / 50), T = Math.floor(o.time / 5), W = T + 1;
  const towns2 = new Float64Array((R + 1) * W), ads = new Float64Array((R + 1) * W); let all = 0;
  towns.forEach((c, i) => {
    all += c[k + 'n'] || 0;
    const r = Math.ceil(c[k] * surface / 50), t = times[i] == null ? 99 : Math.ceil(times[i] / 5);
    if (r <= R && t <= T) { towns2[r * W + t]++; ads[r * W + t] += c[k + 'n'] || 0; }
  });
  for (const a of [towns2, ads]) for (let r = 0; r <= R; r++) for (let t = 0; t <= T; t++)
    a[r * W + t] += (r ? a[(r - 1) * W + t] : 0) + (t ? a[r * W + t - 1] : 0) - (r && t ? a[(r - 1) * W + t - 1] : 0);
  return (rent, time) => { const i = Math.min(R, Math.floor(rent / 50)) * W + Math.min(T, Math.floor(time / 5)); return { towns: towns2[i], share: all ? ads[i] / all : 0 }; };
}
/** Réglages conseillés : le point où assouplir encore un critère n'apporte plus assez de choix pour ce qu'il coûte. */
export function suggest(towns, times, o) {
  const [lo, hi] = sizes(o), w = PRIORITIES[o.prio]; let best = null;
  for (let s = Math.ceil(lo / 5) * 5; s <= hi; s += 5) {
    if (!real(s)) continue;
    const at = choices(towns, times, s, o);
    for (let rent = 500; rent <= o.rent; rent += 50) for (let time = 15; time <= o.time; time += 5) {
      const n = at(rent, time); if (n.towns < 3 || !n.share) continue;
      const score = blend([rentNote(rent, o.rent), timeNote(time, o.time), roomNote(s)], w) * n.share ** CHOICE;
      if (!best || score > best.score) best = { type: typeOf(s), surface: s, rent, time, ...n, score };
    }
  }
  return best;
}
export const CHOICE = .25;
/** Limites de départ : le budget déjà choisi, sinon le tiers des revenus, sinon 1 500 €. */
export const sweetInit = st => ({ prio: 'even', size: 0, rent: st.budget < NO_BUDGET ? st.budget : Math.min(NO_BUDGET, Math.max(500, Math.floor(adviseRent(st.money, st.duo) / 50) * 50 || 1500)), time: 75 });
export function okSweet(o) {
  return !!o && o.prio in PRIORITIES && [0, 2, 3, 4].includes(o.size) && o.rent >= 500 && o.rent <= NO_BUDGET && o.time >= 20 && o.time <= NO_MAX;
}
export const choiceTable = (towns, times, surface, o, rents, limits) => { const at = choices(towns, times, surface, o); return rents.map(r => limits.map(t => at(r, t))); };

// ---------- trouvabilité ----------
const FROM = [15, 30, 40, 60, 80, 100, 120, 160];                    // bornes des tranches de surface du recensement
const AREA = { 2: [26, 36, 46, 66, 88, 108, 130], 3: [27, 36, 53, 67, 87, 108, 130], 4: [27, 36, 55, 73, 87, 107, 130] };   // surface courante dans chaque tranche
const normal = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), p = Math.exp(-z * z / 2) * .3989422804 * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
/**
 * Logements qui se libèrent chaque mois dans une ville : total du type, et part qui tient dans la surface et le budget.
 * Flux : emménagements d'une année dans le privé (recensement). Prix : dispersion publiée avec la carte des loyers.
 */
export function findable(c, type, budget, from = SIZES[type][0], to = Infinity) {
  const m = c.m?.[type - 2]; if (!m) return null;
  const k = type === 2 ? 'r12' : 'r3', sd = Math.max(.05, Math.log(c[k + 'hi'] / c[k + 'lo']) / 3.92), mid = Math.log(c[k]);
  let big = 0, fit = 0;
  m[1].forEach((n, i) => {
    const a = Math.max(from, FROM[i]), b = Math.min(to, FROM[i + 1]); if (b <= a || !n) return;
    const part = n * (b - a) / (FROM[i + 1] - FROM[i]) / 12, size = Math.min(b, Math.max(a, AREA[type][i]));
    big += part; fit += part * (budget >= NO_BUDGET ? 1 : normal((Math.log(budget / size) - mid) / sd));
  });
  return { stock: m[0], all: big, fit, share: big ? fit / big : 0, level: levelOf(fit) };
}
export const LEVELS = ['Presque introuvable', 'Rare', 'Du choix', 'Beaucoup de choix'], STEPS = [1, 4, 12];
export const levelOf = n => STEPS.filter(s => n >= s).length;

// ---------- encadrement ----------
/** Loyer de référence majoré (€/m² hors charges) : [min, max] sur les secteurs et époques possibles. */
export function capRange(enc, rooms, epoch = '') {
  if (!enc) return null;
  const v = Object.values(enc).flatMap(z => Object.entries(z[Math.min(4, Math.max(2, rooms))] ?? {}).filter(([e]) => !epoch || e === epoch).map(([, x]) => x));
  return v.length ? [Math.min(...v), Math.max(...v)] : null;
}

// ---------- annonces ----------
/** Compare une annonce au secteur : écart en % et classement selon la fourchette officielle. */
export function verdict(ad, c) {
  const k = ad.rooms <= 2 ? 'r12' : 'r3';
  if (!c?.[k] || !ad.rent || !ad.surface) return null;
  const m2 = ad.rent / ad.surface, diff = Math.round((m2 / c[k] - 1) * 100);
  return { m2, diff, level: diff <= -8 ? 'low' : diff < 8 ? 'mid' : 'high', out: m2 > c[k + 'hi'] };
}
export const safeUrl = u => { try { const x = new URL(String(u).trim()); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

const ENT = { nbsp: ' ', amp: '&', euro: '€', sup2: '²', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', ocirc: 'ô', icirc: 'î', quot: '"', apos: "'", lt: '<', gt: '>', rsquo: '’' };
const entities = s => s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
  .replace(/&([a-z0-9]+);/gi, (m, n) => ENT[n] ?? ENT[n.toLowerCase()] ?? m);
export function htmlToText(h) {
  return entities(h.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>/gi, ' ⟦$1⟧ ').replace(/<sup>\s*2\s*<\/sup>/gi, '²')
    .replace(/<(br|\/p|\/div|\/tr|\/td|\/h\d|\/li)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '));
}
/** Lit un e-mail brut (.eml) : multipart, base64, quoted-printable. Un texte simple ressort inchangé. */
export function emlToText(raw) {
  const cut = raw.search(/\r?\n\r?\n/), head = cut < 0 ? '' : raw.slice(0, cut).replace(/\r?\n[ \t]+/g, ' ');
  if (!/^(content-type|mime-version|received|from|subject|return-path|delivered-to):/im.test(head)) return /<(a|td|div|p)\b/i.test(raw) ? htmlToText(raw) : raw;
  const get = n => head.match(new RegExp(`^${n}:\\s*(.*)$`, 'im'))?.[1] ?? '', type = get('content-type') || 'text/plain';
  let body = raw.slice(cut).replace(/^\r?\n\r?\n/, '');
  const b = type.match(/boundary="?([^";]+)"?/i)?.[1];
  if (/^multipart/i.test(type) && b) {
    const parts = body.split(`--${b}`).slice(1).filter(p => !p.startsWith('--')).map(p => p.replace(/^\r?\n/, ''));
    const html = parts.find(p => /content-type:\s*(text\/html|multipart)/i.test(p));
    return emlToText(html ?? parts[0] ?? '');
  }
  if (!/^text/i.test(type)) return '';
  const enc = get('content-transfer-encoding').trim().toLowerCase(), cs = type.match(/charset="?([^";\s]+)/i)?.[1] ?? 'utf-8';
  const decode = bytes => { try { return new TextDecoder(cs).decode(bytes); } catch { return new TextDecoder().decode(bytes); } };
  if (enc === 'base64') { try { body = decode(Uint8Array.from(atob(body.replace(/[^A-Za-z0-9+/=]/g, '')), c => c.charCodeAt(0))); } catch { return ''; } }
  else if (enc === 'quoted-printable') {
    const out = [], s = body.replace(/=\r?\n/g, ''), te = new TextEncoder();
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '=' && /^[0-9a-f]{2}$/i.test(s.substr(i + 1, 2))) { out.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; } else out.push(...te.encode(s[i]));
    }
    body = decode(new Uint8Array(out));
  }
  return /html/i.test(type) ? htmlToText(body) : body;
}
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").toLowerCase();
/** Repère les annonces d'un texte d'alerte. Un loyer sert d'ancre, le reste est cherché autour. */
export function findAds(text, communes) {
  const t = text.replace(/[\u00a0\u202f\u2009]/g, ' '), low = fold(t);
  const same = low.length === t.length ? low : t.toLowerCase();       // les positions doivent coïncider
  const prices = [...t.matchAll(/(?<![\d.,])(\d{1,2}[ .]\d{3}|\d{3,4})(?:[.,]\d{2})?\s*(?:€|EUR\b|euros?\b)(?!\s*(?:\/|par)\s*m)/gi)]
    .map(m => ({ i: m.index, end: m.index + m[0].length, v: +m[1].replace(/[ .]/g, '') })).filter(p => p.v >= 300 && p.v <= 6000);
  const towns = communes.filter(c => c.dep !== '75' && c.nom.length > 3).map(c => ({ c, n: fold(c.nom) })).sort((a, b) => b.n.length - a.n.length);
  const near = (re, a, b, p, ok = () => true) => {
    let best = null;
    for (const m of t.slice(a, b).matchAll(re)) { if (!ok(m)) continue; const d = Math.abs(a + m.index - p); if (!best || d < best.d) best = { d, m }; }
    return best?.m;
  };
  // Dans un même e-mail, les détails sont toujours du même côté du prix : on retient le côté le mieux rempli.
  const SURF = /(\d{2,3}(?:[.,]\d{1,2})?)\s*m(?:²|2\b)/gi, LINK = /⟦https?:|https?:\/\//g;
  const before = (p, k) => [Math.max(prices[k - 1]?.end ?? 0, p.i - 900), p.end], after = (p, k) => [p.i, Math.min(prices[k + 1]?.i ?? t.length, p.end + 900)];
  const score = w => prices.reduce((n, p, k) => { const x = t.slice(...w(p, k)); return n + (x.search(SURF) >= 0) + (x.search(LINK) >= 0); }, 0);
  const sb = score(before), sa = score(after), window = prices.length < 2 || sa === sb ? (p, k) => [before(p, k)[0], after(p, k)[1]] : sb > sa ? before : after;
  const out = [];
  prices.forEach((p, k) => {
    const [a, b] = window(p, k);
    const s = near(SURF, a, b, p.i), r = near(/\b(\d)\s*pi[eè]ces?|\b[TF](\d)\b/gi, a, b, p.i);
    let town = null;
    const cp = near(/\b(7[78]\d{3}|9[1-5]\d{3})\b/g, a, b, p.i, m => communes.some(c => c.cp === m[1]));
    const part = same.slice(a, b); let bd = Infinity;
    for (const { c, n } of towns) for (let i = part.indexOf(n); i >= 0; i = part.indexOf(n, i + 1)) {
      if (/[a-z0-9-]/.test(part[i - 1] ?? ' ') || /[a-z0-9-]/.test(part[i + n.length] ?? ' ')) continue;
      const d = Math.abs(a + i - p.i) - (cp && c.cp === cp[1] ? 1e4 : 0);
      if (d < bd) { bd = d; town = c; }
    }
    if (!town && cp) town = communes.find(c => c.cp === cp[1]);
    const u = near(/⟦([^⟧]+)⟧|(https?:\/\/[^\s<>"⟦⟧]+)/g, a, b, p.i, m => /^https?:/.test(m[1] ?? m[2]) && !/unsub|desabon|désabon|facebook|twitter|instagram|play\.google|apple\.com/i.test(m[1] ?? m[2]));
    if (!s && !town) return;                            // un prix isolé n'est pas une annonce
    out.push({ rent: p.v, surface: s ? Math.round(+s[1].replace(',', '.')) : 0, rooms: r ? +(r[1] ?? r[2]) : 0, code: town?.code ?? '', url: safeUrl(u?.[1] ?? u?.[2] ?? '') });
  });
  return out.filter((x, i) => out.findIndex(y => y.rent === x.rent && y.surface === x.surface && y.code === x.code) === i);
}

// ---------- suivi dans le temps ----------
const DAY = 864e5, today = () => new Date().toISOString().slice(0, 10);
/** Enregistre un nouveau prix sans perdre l'ancien. */
export function reprice(ad, rent, date = today()) {
  if (ad.rent && rent !== ad.rent) ad.hist = [...(ad.hist ?? []), { d: date, from: ad.rent, to: rent }];
  ad.rent = rent; return ad;
}
/** Durée de suivi et variation de prix d'une annonce. */
export function life(ad, now = today()) {
  const first = ad.hist?.[0]?.from ?? ad.rent;
  return { days: ad.seen ? Math.max(0, Math.round((Date.parse(ad.gone || now) - Date.parse(ad.seen)) / DAY)) : null, drop: ad.rent - first, gone: !!ad.gone };
}
/** Ce que disent les annonces suivies dans une ville : nombre récent, sous le budget, durée, baisses. */
export function tracked(ads, code, type, budget, now = today()) {
  const l = ads.filter(a => a.code === code && a.rooms === type), recent = l.filter(a => a.seen && Date.parse(now) - Date.parse(a.seen) <= 30 * DAY);
  const gone = l.filter(a => a.gone && a.seen).map(a => life(a, now).days).sort((a, b) => a - b);
  return { all: l.length, recent: recent.length, under: recent.filter(a => a.rent <= budget).length, gone: gone.length, days: gone.length ? gone[gone.length >> 1] : null, drops: l.filter(a => life(a, now).drop < 0).length };
}

// ---------- partage et export ----------
const SHARED = ['works', 'modes', 'duo', 'period', 'am', 'pm', 'changes', 'type', 'surface', 'auto', 'budget', 'max', 'view', 'sort', 'crit', 'favs'];
/** Le lien ne contient ni les revenus ni les annonces suivies. */
export function encodeShare(st) {
  const bytes = new TextEncoder().encode(JSON.stringify(Object.fromEntries(SHARED.map(k => [k, st[k]]))));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeShare(s) {
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
    const place = w => w && num(w.lon, -5, 10) && num(w.lat, 41, 52) ? { lon: w.lon, lat: w.lat, label: String(w.label ?? '').slice(0, 200) } : null;
    const r = {};
    for (const k of SHARED) if (k in o) r[k] = o[k];
    r.works = [0, 1].map(i => place(o.works?.[i])); r.modes = [0, 1].map(i => ['transit', 'car', 'bike', 'bikerail'].includes(o.modes?.[i]) ? o.modes[i] : 'transit');
    r.favs = (Array.isArray(o.favs) ? o.favs : []).filter(c => /^\d{5}$/.test(c)).slice(0, 100);
    r.auto = o.auto === true; r.period = o.period === 'pm' ? 'pm' : 'am'; r.changes = [0, 1, 2].includes(o.changes) ? o.changes : null; r.type = [2, 3, 4].includes(o.type) ? o.type : 2;
    for (const [k, a, b] of [['am', 7, 10], ['pm', 16.5, 20], ['surface', 25, 120], ['budget', 500, NO_BUDGET], ['max', 10, NO_MAX]]) if (!num(r[k], a, b)) delete r[k];
    return r;
  } catch { return null; }
}
export function toCsv(rows) {
  const cell = v => { const s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v).replace(/^([=+\-@])/, "'$1"); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}
