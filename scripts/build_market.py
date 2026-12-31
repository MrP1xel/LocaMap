"""Recensement (fichier détail des logements) -> public/data/market.json : ce qui se loue vraiment, par commune.
Par type (F2, F3, F4) : appartements loués vides hors HLM, et emménagements d'une année pleine par tranche de surface."""
import io, json, zipfile
codes = [f['properties']['code'] for f in json.load(open('public/data/communes.geojson'))['features'] if f['properties']['dep'] != '75']
z = zipfile.ZipFile('.data-cache/logements.zip')
name = next(n for n in z.namelist() if n.startswith('FD_LOGEMT'))
year = name[-8:-4]
stock, flow = {}, {}
with z.open(name) as h:
    head = next(h).decode().strip().split(';'); i = {k: head.index(k) for k in ('COMMUNE', 'ANEM', 'IPONDL', 'NBPI', 'STOCD', 'SURF', 'TYPL')}
    com, anem, w, nb, st, su, ty = (i[k] for k in ('COMMUNE', 'ANEM', 'IPONDL', 'NBPI', 'STOCD', 'SURF', 'TYPL'))
    for line in h:
        f = line.split(b';')
        if f[st] != b'21' or f[ty] != b'2' or f[nb] not in (b'02', b'03', b'04') or f[com][:2] == b'75': continue
        k = (f[com].decode(), int(f[nb])); p = float(f[w])
        stock[k] = stock.get(k, 0) + p
        if f[anem] == b'001':                # emménagés pendant la dernière année civile complète
            flow.setdefault(k, [0]*7)[int(f[su]) - 1] += p
out = {c: [[round(stock.get((c, t), 0)), [round(x, 1) for x in flow.get((c, t), [0]*7)]] for t in (2, 3, 4)] for c in codes}
json.dump(dict(year=year, towns=out), open('public/data/market.json', 'w'), separators=(',', ':'))
tot = [sum(sum(out[c][t][1]) for c in codes) for t in range(3)]
print('marché', year, 'emménagements par an', [round(x) for x in tot], 'communes sans F2 loué', sum(out[c][0][0] == 0 for c in codes))
assert all(x > 5000 for x in tot)
