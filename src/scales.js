// Rampes à luminosité monotone. En sombre, elles s'inversent : le plus remarquable reste le plus contrasté.
const R = (stops, light, dark = [...light].reverse()) => ({ stops, light, dark });
const blue = ['#e4eefb', '#b9d5f5', '#86b6ec', '#5292dd', '#2c6cbf', '#174a8f', '#0c2d5e'], blueDark = ['#1b2836', '#1f3f63', '#275c94', '#3c7fc6', '#6ba3e2', '#a3c8f1', '#dcebfb'];
export const RENT = R([9, 12, 15, 18, 21, 25, 30], ['#fdf0d5', '#fbd79f', '#f6b06c', '#eb8152', '#d14f42', '#a32a48', '#661640'], ['#33272a', '#5f3435', '#93443b', '#c95d45', '#ec8a5c', '#f8bc86', '#fdeccd']);
export const TIME = R([10, 25, 40, 55, 70, 90, 120], ['#0b3d4a', '#11626a', '#24897f', '#5aac93', '#9bcdaf', '#d3e6b8', '#f3eebc'], ['#e6f8d8', '#a9e2bf', '#68c3a9', '#379a8e', '#27706f', '#22504f', '#25383a']);
const q = (a, b) => R(Array.from({ length: 7 }, (_, i) => a + (b - a) * i / 6), blue, blueDark);
/** Cartes thématiques : valeur, unité, lecture. */
export const LAYERS = {
  sweet: { name: 'Meilleurs compromis', unit: 'score sur 100', scale: q(30, 75), get: c => c.sweet?.score ?? null, note: 'Loyer, trajet et surface réunis. Gris : hors de tes limites.' },
  // quatre niveaux, de « presque introuvable » à « beaucoup de choix » : une couleur franche par niveau
  find: { name: 'Rareté', unit: 'logements par mois', levels: true, scale: R([0, 1, 2, 3], ['#c4513b', '#f2b98f', '#93c4de', '#1f689f'], ['#e2694f', '#8a5240', '#3d6f8f', '#7cc4ee']), get: (c, k, x) => x.find(c)?.level ?? null, note: 'Estimation du recensement et des loyers, pas un relevé des annonces en ligne.' },
  freq: { name: 'Attente entre deux départs', unit: 'minutes, aux heures de pointe', scale: q(3, 45), get: c => c.every ?? null, note: 'Tronçon le moins fréquent de l’itinéraire. Gris : non desservi, à vélo ou en voiture.' },
  gap: { name: 'Avantage du F3', unit: '% de moins au m² que le F2', scale: q(5, 35), get: (c, k, x) => x.gap(c), note: 'Plus c’est foncé, plus le F3 est avantageux. Gris : trop peu d’annonces pour un écart fiable.' },
  evo: { name: 'Évolution des loyers', unit: '% entre 2022 et 2025', scale: q(-3, 27), get: (c, k, x) => x.evo(c), note: 'Gris : trop peu d’annonces pour comparer les années.', sign: true },
  com: { name: 'Commerces, écoles et santé', unit: 'score sur 100', scale: q(0, 100), get: (c, k) => c.q.com, note: 'À moins de 1,5 km de la mairie.' },
  vert: { name: 'Espaces verts ouverts', unit: 'm² par habitant', scale: q(0, 120), get: c => c.pop ? c.q.vert * 1e4 / c.pop : null, note: 'Parcs et forêts publics de la commune.' },
  expo: { name: 'Cumul de nuisances', unit: '% du territoire très exposé', scale: q(0, 100), get: c => c.q.expo, note: 'Bruit, air, sols et eau.' },
  avion: { name: 'Bruit des avions', unit: '% du territoire concerné', scale: q(0, 60), get: c => c.q.avion, note: 'Zones des plans d’exposition au bruit.' },
  inond: { name: 'Zones inondables', unit: '% du territoire', scale: q(0, 60), get: c => c.q.inond, note: 'Part de la commune qui peut être inondée.' },
  vols: { name: 'Vols et violences', unit: 'pour 1 000 habitants', scale: q(0, 36), get: c => c.q.vols, note: 'Faits enregistrés, hors violences familiales. Les communes très fréquentées paraissent plus touchées.' },
  camb: { name: 'Cambriolages', unit: 'pour 1 000 logements', scale: q(0, 12), get: c => c.q.camb, note: 'Faits enregistrés par la police et la gendarmerie.' },
  fibre: { name: 'Fibre', unit: '% des locaux raccordables', scale: q(40, 100), get: c => c.q.fibre, note: 'Situation au 30 septembre 2026.' },
  dpe: { name: 'Passoires thermiques', unit: '% d’appartements classés F ou G', scale: q(0, 30), get: c => c.q.dpe ? c.q.dpe[5] + c.q.dpe[6] : null, note: 'Gris : moins de 20 diagnostics.' },
};
export const theme = { dark: false };
export const colors = s => theme.dark ? s.dark : s.light;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function rgbAt(s, v) {
  const c = colors(s), { stops } = s;
  if (v <= stops[0]) return rgb(c[0]);
  for (let i = 1; i < stops.length; i++) if (v <= stops[i]) {
    const k = (v - stops[i - 1]) / (stops[i] - stops[i - 1]), a = rgb(c[i - 1]), b = rgb(c[i]);
    return b.map((x, j) => Math.round(a[j] + (x - a[j]) * k));
  }
  return rgb(c.at(-1));
}
export const css = (s, v) => `rgb(${rgbAt(s, v).join(' ')})`;
export const pct = (s, v) => (v - s.stops[0]) / (s.stops.at(-1) - s.stops[0]) * 100;
export const gradient = s => `linear-gradient(to right, ${colors(s).map((c, i) => `${c} ${pct(s, s.stops[i])}%`).join(',')})`;
