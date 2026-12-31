"""Adresse par adresse : services à pied, parkings vélos, air et bruit (25 m), ponctualité des lignes."""
import csv, gzip, json, struct, zipfile
import numpy as np
C, OUT = '.data-cache', 'public/data'
def load(p):
    b = open(f'{C}/{p}', 'rb').read()
    return json.loads(gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b)
pt = lambda lon, lat: [round(float(lon), 5), round(float(lat), 5)]
near = lambda p: 1.4 < p[0] < 3.6 and 48.1 < p[1] < 49.3
kinds = dict(B207='bou', B104='sup', B105='sup', B201='sup', D265='med', D307='pha')
P = dict(bou=[], sup=[], med=[], pha=[], gym=[], pis=[])
for r in csv.DictReader(open(f'{C}/bpe.csv', encoding='utf-8-sig'), delimiter=';'):
    k = kinds.get(r['typequ'])
    if k and r['longitude']: P[k].append(pt(r['longitude'], r['latitude']))
for r in load('sport.json'):
    g = r['equip_coordonnees']
    if g and r['equip_ouv_public_bool'] == 'true' and 'enseignement' not in (r['equip_gest_type'] or ''): P['pis' if 'Bassin' in r['equip_type_name'] else 'gym'].append(pt(g['lon'], g['lat']))
P = {k: sorted({tuple(p) for p in v if near(p)}) for k, v in P.items()}
P['velo'] = [[*pt(r['x_long'], r['y_lat']), r['num_docks_available'] or 0, int(r['type'] == 'Consigne'), r['zdcname'] or r['name_station'] or '']
             for r in load('velos.json') if r['x_long'] and str(r['is_installed']).startswith('true')]
print({k: len(v) for k, v in P.items()})
assert all(len(v) > 200 for v in P.values())
# ponctualité : moyenne des douze derniers mois publiés
line = {}
for r in load('ponct.json'):
    if r['taux_de_ponctualite'] is not None: line.setdefault(r['ligne'], []).append((r['date'], r['taux_de_ponctualite']))
last = max(d for v in line.values() for d, _ in v)
punct = {}
for k, v in line.items():
    v = sorted(v)[-12:]
    if v[-1][0] >= last[:4]: punct[k] = [round(sum(x for _, x in v)/len(v), 1), round(min(x for _, x in v), 1)]
print('ponctualité', last, punct)
json.dump(dict(places=P, punct=punct, punctTo=last), open(f'{OUT}/places.json', 'w'), ensure_ascii=False, separators=(',', ':'))
# air et bruit : carrés de 25 m en Lambert 93, code « bruit puis air », de 1 (recommandation OMS respectée) à 3 (limite dépassée)
z = zipfile.ZipFile(f'{C}/airbruit.zip'); names = z.namelist()
dbf = z.read(next(n for n in names if n.endswith('.dbf')))
n, h, rl = struct.unpack('<IHH', dbf[4:12])
code = np.frombuffer(dbf, 'u1', n*rl, h).reshape(n, rl)[:, 1:]
code = np.array([int(bytes(r).strip() or 0) for r in code])
shp = z.read(next(n for n in names if n.endswith('.shp'))); shx = np.frombuffer(z.read(next(n for n in names if n.endswith('.shx'))), '>i4', offset=100).reshape(-1, 2)
assert len(shx) == n
STEP = 25                                                              # la source est au pas de 5 m : on lit le centre de chaque carré de 25 m
word = np.frombuffer(shp, '<i4', len(shp)//4); o4 = shx[:, 0].astype(np.int64)//2 + 3      # après l'en-tête et le type de forme
x0, y0, x1, y1 = np.frombuffer(shp, '<f8', 4, 36)
W, H = round((x1 - x0)/STEP), round((y1 - y0)/STEP)
nparts, npts = word[o4 + 8].astype(np.int64), word[o4 + 9].astype(np.int64)
spread = lambda start, count: np.repeat(start - np.r_[0, np.cumsum(count)[:-1]], count) + np.arange(count.sum())
g = np.zeros((H, W), 'u1')
for c in np.unique(code):
    flips = np.zeros(H*(W + 1), 'i4')
    sel = np.flatnonzero(code == c)
    for part in np.array_split(sel, max(1, npts[sel].sum()//4_000_000)):
        cnt = npts[part]; first = np.r_[0, np.cumsum(cnt)[:-1]]
        base = np.repeat(o4[part] + 10 + nparts[part], cnt) + 4*(np.arange(cnt.sum()) - np.repeat(first, cnt))
        xy = word[base[:, None] + np.arange(4)].copy().view('<f8')
        starts = word[spread(o4[part] + 10, nparts[part])] + np.repeat(first, nparts[part])
        same = np.ones(len(xy), bool); same[starts] = False            # pas de segment entre deux anneaux
        k = np.flatnonzero(same[1:] & (np.abs(xy[1:, 1] - xy[:-1, 1]) > 1e-6))
        ya, yb = (y1 - xy[k, 1])/STEP - .5, (y1 - xy[k + 1, 1])/STEP - .5
        lo, hi = np.ceil(np.minimum(ya, yb)).astype(np.int64), np.ceil(np.maximum(ya, yb)).astype(np.int64)
        lo, hi = np.clip(lo, 0, H), np.clip(hi, 0, H)
        col = np.clip(np.ceil((xy[k, 0] - x0)/STEP - .5), 0, W).astype(np.int64)
        m = hi - lo
        flips += np.bincount(spread(lo, m)*(W + 1) + np.repeat(col, m), minlength=len(flips)).astype('i4')
    inside = np.cumsum(flips.reshape(H, W + 1)[:, :W], axis=1) & 1
    g[inside == 1] = c
assert .8 < np.count_nonzero(g)*STEP**2/12.01e9 < 1.2, 'surface couverte inattendue'
open(f'{OUT}/airnoise.bin.gz', 'wb').write(gzip.compress(struct.pack('<HHff', W, H, x0, y1) + g.tobytes(), 9, mtime=0))
print('air et bruit', W, H, {int(k): round(float((g == k).mean()), 3) for k in np.unique(g)})
