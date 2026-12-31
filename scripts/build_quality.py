"""Qualité de vie, historique des loyers, encadrement, lignes -> public/data/{quality,rail}.json, lines.geojson"""
import csv, glob, gzip, json, math, re, subprocess, zipfile
from collections import defaultdict
import numpy as np
from geo import burn, mx, my
C, OUT = '.data-cache', 'public/data'
num = lambda v: None if v in ('', 'NA', None) else float(v.replace(',', '.'))
com = [f for f in json.load(open(f'{C}/raw.geojson'))['features']]
P = [f['properties'] for f in com]; idx = {p['code']: i for i, p in enumerate(P)}
Q = [dict() for _ in P]
rd = lambda n, d=';', e='utf-8-sig': csv.DictReader(open(f'{C}/{n}', encoding=e), delimiter=d)

# --- historique des loyers
for key, base in (('h12', 'r12'), ('h3', 'r3')):
    hist = defaultdict(dict)
    for y in (2022, 2023, 2024):
        for r in rd(f'{base}_{y}.csv', e='latin1'):
            # l'éditeur ne valide la comparaison que si l'indicateur est communal chaque année
            if r['INSEE_C'] in idx and r['TYPPRED'] == 'commune': hist[r['INSEE_C']][y] = round(num(r['loypredm2']), 2)
    for code, h in hist.items():
        if len(h) == 3 and P[idx[code]].get(base+'ok'): Q[idx[code]][key] = [h[2022], h[2023], h[2024], P[idx[code]][base]]

# --- commodités : à moins de 1,5 km de la mairie
CAT = dict(ecoles=('C107', 'C108', 'C109'), colleges=('C201', 'C301', 'C302'), courses=('B104', 'B105', 'B201'),
           boulangeries=('B207',), medecins=('D265',), pharmacies=('D307',))
TARGET = dict(ecoles=3, colleges=2, courses=3, boulangeries=4, medecins=6, pharmacies=2)
pts = defaultdict(list)
of = {t: k for k, v in CAT.items() for t in v}
for r in rd('bpe.csv'):
    if r['typequ'] in of and r['longitude']: pts[of[r['typequ']]].append((float(r['longitude']), float(r['latitude'])))
pts = {k: np.radians(np.array(v)) for k, v in pts.items()}
for p, q in zip(P, Q):
    lon, lat = np.radians(p['centre']); n = {}
    for k, a in pts.items():
        d = np.hypot((a[:, 0]-lon)*math.cos(lat), a[:, 1]-lat)*6371000
        n[k] = int((d < 1500).sum())
    q['eq'] = [n[k] for k in CAT]; q['com'] = round(100*sum(min(n[k]/TARGET[k], 1) for k in CAT)/len(CAT))

# --- cumul de nuisances (bruit, air, sols, eau) : part du territoire en classes 4 à 6 sur 6
for r in rd('expo.csv'):
    if r['insee'] in idx: Q[idx[r['insee']]]['expo'] = round(sum(num(r[f'cl{k}env_pc']) or 0 for k in (4, 5, 6)))

# --- délinquance enregistrée, dernière année
THEFT = {'Violences physiques hors cadre familial', 'Vols avec armes', 'Vols violents sans arme', 'Vols sans violence contre des personnes'}
acc, est, year = defaultdict(float), defaultdict(int), None
with gzip.open(f'{C}/crime.csv.gz', 'rt', encoding='utf-8-sig') as h:
    rows = [r for r in csv.DictReader(h, delimiter=';') if r['CODGEO_2026'] in idx]
year = max(r['annee'] for r in rows)
for r in rows:
    if r['annee'] != year: continue
    k = 'camb' if r['indicateur'] == 'Cambriolages de logement' else 'vols' if r['indicateur'] in THEFT else None
    if not k: continue
    v = num(r['taux_pour_mille'])
    if r['est_diffuse'] != 'diff': v = num(r['complement_info_taux']); est[r['CODGEO_2026'], k] += 1
    acc[r['CODGEO_2026'], k] += v or 0
for (code, k), v in acc.items():
    Q[idx[code]][k] = round(v, 1)
    if est[code, k]: Q[idx[code]][k+'E'] = 1

# --- fibre et DPE
for r in rd('arcep.csv'):
    if r['code_insee'] in idx and r['type'] == 'all': Q[idx[r['code_insee']]]['fibre'] = round(100*int(r['elig_ftth'])/max(1, int(r['nbr'])))
for f in glob.glob(f'{C}/dpe_*.json'):
    for a in json.load(open(f))['aggs']:
        if a['value'] in idx:
            n = {x['value']: x['total'] for x in a['aggs']}; t = sum(n.values())
            if t >= 20: Q[idx[a['value']]].update(dpe=[round(100*n.get(k, 0)/t) for k in 'ABCDEFG'], dpeN=t)

# --- zones inondables et plans d'exposition au bruit : parts de surface sur grille de 100 m
g = json.load(open(f'{OUT}/grid.json')); step = g['step']/4; shape = (g['H']*4, g['W']*4)
raster = lambda feats: [burn(r, g['x0'], g['y1'], step, f, v) for f, v in feats]
r = np.full(shape, 65535, np.uint16); raster((f['geometry'], i) for i, f in enumerate(com)); area = np.bincount(r[r != 65535], minlength=len(P))
communes = r
zipfile.ZipFile(f'{C}/inond.zip').extractall(f'{C}/inond')
shp = glob.glob(f'{C}/inond/*.shp')[0]
subprocess.run(['npx', 'mapshaper', shp, '-proj', 'wgs84', '-o', 'format=geojson', 'geojson-type=FeatureCollection', f'{C}/inond.geojson'], check=True, capture_output=True)
r = np.zeros(shape, np.uint8); raster((f['geometry'], 1) for f in json.load(open(f'{C}/inond.geojson'))['features'])
share = lambda m: np.bincount(communes[m & (communes != 65535)], minlength=len(P))/np.maximum(area, 1)*100
flood = share(r > 0)
r = np.zeros(shape, np.uint8)
for v, z in enumerate('dcba', 1):          # source en Lambert 93
    subprocess.run(['npx', 'mapshaper', f'{C}/peb_{z}.geojson', '-filter', '/^LFP/.test(CODE_OACI)', '-proj', 'from=EPSG:2154', 'wgs84', '-o', 'geojson-type=FeatureCollection', f'{C}/peb84_{z}.geojson'], check=True, capture_output=True)
    raster((f['geometry'], v) for f in json.load(open(f'{C}/peb84_{z}.geojson'))['features'])
air, airc = share(r > 0), share(r > 1)
for i, q in enumerate(Q): q.update(inond=round(flood[i]), avion=round(air[i]), avionC=round(airc[i]))

# --- espaces verts ouverts au public : surface réellement située dans la commune, sur grille de 50 m
# (la source attribue une forêt entière à une seule commune)
fine, big = step/2, (shape[0]*2, shape[1]*2)
own = np.full(big, 65535, np.uint16); green = np.zeros(big, np.uint8)
for i, f in enumerate(com): burn(own, g['x0'], g['y1'], fine, f['geometry'], i)
for f in json.load(open(f'{C}/vert.geojson'))['features']: burn(green, g['x0'], g['y1'], fine, f['geometry'], 1)
cell = [(fine*math.cos(math.radians(p['centre'][1])))**2/1e4 for p in P]
n = np.bincount(own[(green > 0) & (own != 65535)], minlength=len(P))
for i, q in enumerate(Q): q['vert'] = round(float(n[i]*cell[i]), 1)

# --- encadrement : loyers de référence majorés, vide, appartement, dernier arrêté
enc = defaultdict(lambda: dict(zones={}))
zones = [z for z in rd('enc_zones.csv', ',') if z['territoire'] in ('plaine-commune', 'est-ensemble')]
refs = [x for x in rd('enc_loyers-reference.csv', ',') if x['territoire'] in ('plaine-commune', 'est-ensemble') and x['meuble'] == 'false' and x['type_logement'] in ('appartement', 'tous')]
last = max(x['millesime'] for x in refs)
for z in zones:
    t = {}
    for x in refs:
        if x['millesime'] == last and x['territoire'] == z['territoire'] and x['zone'] == z['zone'] and x['nombre_pieces'] in '234':
            t.setdefault(x['nombre_pieces'], {})[x['epoque_construction']] = float(x['loyer_reference_majore'])
    for code in z['communes_insee'].split('|'):
        code = {'93059': '93066'}.get(code, code)    # Pierrefitte a fusionné avec Saint-Denis
        if t and code in idx: enc[code]['zones'][re.sub(r'^.*?\((.*)\)$', r'\1', z['zone_nom'])] = t
for code, e in enc.items(): Q[idx[code]]['enc'] = e['zones']

# --- lignes et gares
lines = json.load(open(f'{C}/lignes.geojson')); keep = []
TYPE = dict(Rail='Train', Tram='Tram', Subway='Métro', Funicular='Tram', CableWay='Câble')
for f in lines['features']:
    p = f['properties']; n = p['route_short_name']
    if n == 'TER': continue
    kind = 'RER' if n in 'ABCDE' and p['route_type'] == 'Rail' else TYPE[p['route_type']]
    keep.append(dict(type='Feature', properties=dict(l=f'{kind} {n[1:] if kind == "Tram" and n[0] == "T" else n}', t=kind, c='#'+(p['route_color'] or '666666')), geometry=f['geometry']))
json.dump(dict(type='FeatureCollection', features=keep), open(f'{C}/lines_raw.geojson', 'w'))
subprocess.run(['npx', 'mapshaper', f'{C}/lines_raw.geojson', '-simplify', '10%', '-o', 'precision=0.0001', f'{OUT}/lines.geojson'], check=True, capture_output=True)
K = {'TRAIN': 'Train', 'RER': 'RER', 'METRO': 'Métro', 'TRAM': 'Tram', 'TRAMWAY': 'Tram', 'CABLE': 'Câble'}
names = {f['properties']['l'] for f in keep}; st, miss = {}, defaultdict(int)
for x in json.load(open(f'{C}/gares.json')):
    o = x['geo_point_2d']
    for part in x['res_com'].split(' / '):
        k, _, n = part.strip().partition(' ')
        l = f"{K.get(k, k)} {re.sub('^T', '', n) if K.get(k) == 'Tram' else n}"
        l = {'Métro 3bis': 'Métro 3B', 'Métro 7bis': 'Métro 7B', 'Câble 1': 'Câble C1'}.get(l, l)
        if l not in names: miss[l] += 1; continue
        t = st.setdefault(x['nom_zdc'], dict(n=x['nom_zdc'], p=[round(o['lon'], 5), round(o['lat'], 5)], l=[]))
        if l not in t['l']: t['l'].append(l)
for s in st.values():
    i = int((mx(s['p'][0])-g['x0'])/step); j = int((g['y1']-my(s['p'][1]))/step)
    if 0 <= j < shape[0] and 0 <= i < shape[1] and communes[j, i] != 65535:
        q = Q[communes[j, i]]; q['lig'] = sorted(set(q.get('lig', [])) | set(s['l']))
json.dump(list(st.values()), open(f'{OUT}/stations.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(dict(crimeYear=year, encYear=last, equip=list(CAT), q={p['code']: q for p, q in zip(P, Q) if p['dep'] != '75'}),
          open(f'{OUT}/quality.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('gares', len(st), 'lignes', len(keep), 'gares ignorées', dict(miss), 'encadrées', len(enc), 'délinquance', year, 'réf.', last)
for k in ('h12', 'h3', 'com', 'vert', 'expo', 'camb', 'vols', 'fibre', 'dpe', 'inond', 'avion', 'lig'):
    print(k, sum(k in q for p, q in zip(P, Q) if p['dep'] != '75'), end=' ; ')
for n in ('Poissy', 'Villeneuve-Saint-Georges', 'Villeneuve-le-Roi', 'Provins'):
    print('\n', n, next(q for p, q in zip(P, Q) if p['nom'] == n))
