"""Loyers + contours -> public/data/communes.geojson et grid.bin (cellule -> commune)."""
import csv, json, math, subprocess
import numpy as np
C, OUT = '.data-cache', 'public/data'
CELL = 400  # mètres au sol, environ

def rents(name):
    f = lambda v: round(float(v.replace(',', '.')), 2)
    with open(f'{C}/{name}.csv', encoding='latin1') as h:
        return {r['INSEE_C']: (f(r['loypredm2']), f(r['lwr.IPm2']), f(r['upr.IPm2']),
                               r['TYPPRED'] == 'commune', int(r['nbobs_com']))
                for r in csv.DictReader(h, delimiter=';') if r['REG'] == '11'}

r12, r3 = rents('app12'), rents('app3')
info = {c['code']: c for c in json.load(open(f'{C}/communes.json'))}
feats = []
for d in (75, 77, 78, 91, 92, 93, 94, 95):
    for f in json.load(open(f'{C}/c{d}.json'))['features']:
        code = f['properties']['code']; c = info[code]
        p = dict(code=code, nom=c['nom'], dep=str(d), pop=c.get('population') or 0,
                 cp=c['codesPostaux'][0], centre=(c.get('mairie') or c['centre'])['coordinates'])
        if d != 75:
            for key, src in (('r12', r12), ('r3', r3)):
                if code in src:
                    v = src[code]
                    p.update({key: v[0], key+'lo': v[1], key+'hi': v[2], key+'ok': v[3], key+'n': v[4]})
        feats.append(dict(type='Feature', properties=p, geometry=f['geometry']))
raw = f'{C}/raw.geojson'
json.dump(dict(type='FeatureCollection', features=feats), open(raw, 'w'))

# Grille régulière en Web Mercator, pour coller exactement à la carte.
R = 6378137
mx = lambda lon: math.radians(lon) * R
my = lambda lat: math.log(math.tan(math.pi/4 + math.radians(lat)/2)) * R
polys = []
for i, f in enumerate(feats):
    g = f['geometry']
    for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
        polys.append((i, [np.array([(mx(x), my(y)) for x, y in ring]) for ring in poly]))
allp = np.concatenate([r for _, rs in polys for r in rs])
x0, y0 = allp.min(0); x1, y1 = allp.max(0)
step = CELL / math.cos(math.radians(48.7))
W, H = math.ceil((x1-x0)/step), math.ceil((y1-y0)/step)
grid = np.full((H, W), 65535, np.uint16)
for i, rings in polys:                      # remplissage pair-impair ligne à ligne
    lo = max(0, int((y1 - max(r[:, 1].max() for r in rings))/step) - 1)
    hi = min(H, int((y1 - min(r[:, 1].min() for r in rings))/step) + 2)
    for row in range(lo, hi):
        y = y1 - (row + .5)*step; xs = []
        for r in rings:
            a, b = r[:-1], r[1:]
            k = (a[:, 1] > y) != (b[:, 1] > y)
            a, b = a[k], b[k]
            xs += list(a[:, 0] + (y-a[:, 1])*(b[:, 0]-a[:, 0])/(b[:, 1]-a[:, 1]))
        xs.sort()
        for s, e in zip(xs[::2], xs[1::2]):
            p, q = math.ceil((s-x0)/step - .5), math.floor((e-x0)/step - .5)
            if q >= p: grid[row, p:q+1] = i
grid.tofile(f'{OUT}/grid.bin')
json.dump(dict(W=W, H=H, x0=x0, y1=y1, step=step), open(f'{OUT}/grid.json', 'w'))
subprocess.run(['npx', 'mapshaper', raw, '-simplify', '18%', 'keep-shapes', '-o',
                'precision=0.0001', f'{OUT}/communes.geojson'], check=True)
print('communes', len(feats), 'grille', W, H, 'cellules', int((grid != 65535).sum()),
      'sans loyer', [f['properties']['nom'] for f in feats if f['properties']['dep'] != '75' and 'r3' not in f['properties']])
