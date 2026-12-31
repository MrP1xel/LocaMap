"""GTFS IDFM -> public/data : network.json, network-{am,pm}.bin.gz (connexions matin et soir d'un mardi),
network-{nt,ns}.bin.gz (fin de soirée du mardi et du samedi) et freq.bin.gz (tous les passages, mardi, samedi, dimanche)."""
import csv, datetime as dt, gzip, io, json, sys, zipfile
from array import array
OUT = 'public/data'
z = zipfile.ZipFile('.data-cache/gtfs.zip')
rows = lambda n: csv.DictReader(io.TextIOWrapper(z.open(n), 'utf-8-sig'))

cal, exc = list(rows('calendar.txt')), {}
for r in rows('calendar_dates.txt'): exc.setdefault(r['date'], {})[r['service_id']] = r['exception_type']
def active(d):
    k, wd = d.strftime('%Y%m%d'), d.strftime('%A').lower()
    s = {r['service_id'] for r in cal if r[wd] == '1' and r['start_date'] <= k <= r['end_date']}
    for sid, t in exc.get(k, {}).items(): (s.add if t == '1' else s.discard)(sid)
    return s
if len(sys.argv) > 1 and sys.argv[1]:
    day = dt.date.fromisoformat(sys.argv[1]); services = active(day)
else:                                       # mardi le mieux desservi = hors vacances scolaires
    trips_per = {}
    for r in rows('trips.txt'): trips_per[r['service_id']] = trips_per.get(r['service_id'], 0) + 1
    a = min(r['start_date'] for r in cal)
    a = dt.datetime.strptime(a, '%Y%m%d').date()
    days = [a + dt.timedelta(i) for i in range(30) if (a + dt.timedelta(i)).weekday() == 1]
    day = max(days, key=lambda d: sum(trips_per.get(s, 0) for s in active(d))); services = active(day)
routes = {r['route_id']: r for r in rows('routes.txt')}
DAYS = [services, active(day + dt.timedelta(4)), active(day + dt.timedelta(5))]     # mardi, samedi, dimanche
trip_route, trip_days = {}, {}
for r in rows('trips.txt'):
    m = sum(1 << i for i, x in enumerate(DAYS) if r['service_id'] in x)
    if m: trip_route[r['trip_id']] = r['route_id']; trip_days[r['trip_id']] = m
print('jour', day, 'courses actives', len(trip_route), flush=True)

sec = lambda t: int(t[:2])*3600 + int(t[3:5])*60 + int(t[6:8])
# Matin : arrivées jusqu'à 10 h 30. Soir : départs dès 16 h, retours jusqu'à 23 h, stocké en temps
# inversé (t' = 23 h - t, sens retourné) : le même balayage sert alors aux deux trajets.
AM, PM = (5*3600, 10*3600 + 1800), (16*3600, 23*3600)
# Fin de soirée : départs après 20 h 30, arrivée avant 2 h 30, sans les Noctilien. Sert au dernier retour.
NIGHT = (20*3600 + 1800, 26*3600 + 1800)
WINDOWS = (('am', AM, 1), ('pm', PM, 1), ('nt', NIGHT, 1), ('ns', NIGHT, 2))
noct = {k for k, r in routes.items() if r['route_type'] == '3' and r['route_short_name'][:1] == 'N' and r['route_short_name'][1:].isdigit()}
patterns, line_stops = {}, []
def close():                                # une course terminée rejoint son parcours type
    if cur is None or len(line_stops) < 2: return
    t0 = line_stops[0][1]
    pat = patterns.setdefault((ridx.setdefault(cur, len(ridx)), tuple(x[0] for x in line_stops)), ([x[1] - t0 for x in line_stops], ([], [], [])))
    for i in range(3):
        if days >> i & 1: pat[1][i].append(t0 // 60)
sidx, ridx = {}, {}
net = {k: ([], []) for k, _, _ in WINDOWS}        # (route de chaque course, connexions)
prev = ptrip = cur = None; tids = {}
with z.open('stop_times.txt') as h:
    head = next(h).decode('utf-8-sig').strip().split(',')
    assert head[:9] == ['trip_id','arrival_time','departure_time','start_pickup_drop_off_window',
                        'end_pickup_drop_off_window','stop_id','stop_sequence','pickup_type','drop_off_type'], head
    for line in h:
        t = line[:line.index(b',')]
        if t != ptrip:
            close()
            ptrip, prev, cur = t, None, trip_route.get(t.decode()); tids = {}; line_stops = []; days = trip_days.get(t.decode(), 0)
        if cur is None: continue
        f = line.decode().split(',', 9)
        if not f[1] or not f[2]: continue
        arr, dep, seq = sec(f[1]), sec(f[2]), int(f[6])
        assert prev is None or seq > prev[2], 'stop_times non trié'
        if prev and prev[3] != '2' and f[8] != '2':
            for k, (a, b), bit in WINDOWS:
                if not days & bit or prev[0] < a or arr > b or (bit == 2 or k == 'nt') and cur in noct: continue
                tripr, conns = net[k]
                if k not in tids: tids[k] = len(tripr); tripr.append(ridx.setdefault(cur, len(ridx)))
                u, v = sidx.setdefault(prev[1], len(sidx)), sidx.setdefault(f[5], len(sidx))
                nopick, nodrop = prev[3] == '1', f[8] == '1'
                if k != 'pm': conns.append((prev[0]-a, arr-a, u, v, tids[k] | nopick << 31 | nodrop << 30))
                else: conns.append((b-arr, b-prev[0], v, u, tids[k] | nodrop << 31 | nopick << 30))
        line_stops.append((sidx.setdefault(f[5], len(sidx)), dep))
        prev = (dep, f[5], seq, f[7])
close()
net['pm'][1].reverse()                      # le tri stable garde ainsi l'ordre inversé dans chaque course
for _, c in net.values(): c.sort(key=lambda c: (c[0], c[1]))
assert len(sidx) < 65536
stops = [None]*len(sidx)
for r in rows('stops.txt'):
    if r['stop_id'] in sidx:
        stops[sidx[r['stop_id']]] = (round(float(r['stop_lon']), 5), round(float(r['stop_lat']), 5), r['stop_name'])
tr = [(sidx[r['from_stop_id']], sidx[r['to_stop_id']], int(r['min_transfer_time'] or 120)) for r in rows('transfers.txt')
      if r['from_stop_id'] in sidx and r['to_stop_id'] in sidx and r['from_stop_id'] != r['to_stop_id']]
per = {}
for k, (tripr, conns) in net.items():
    x = tr if k != 'pm' else [(b, a, w) for a, b, w in tr]
    buf = b''.join(y.tobytes() for y in (
        array('I', (c[4] for c in conns)), array('I', tripr),
        *(array('H', (c[i] for c in conns)) for i in range(4)),
        *(array('H', (t[i] for t in x)) for i in range(3))))
    with open(f'{OUT}/network-{k}.bin.gz', 'wb') as o: o.write(gzip.compress(buf, 6, mtime=0))
    per[k] = dict(nc=len(conns), nt=len(tripr), nx=len(x), t0={'am': AM[0], 'pm': PM[1]}.get(k, NIGHT[0]))
    print(k, per[k], len(buf))
# Passages : parcours types (ligne, arrêts, temps depuis le départ) et minutes de départ pour chaque jour.
P = sorted(patterns.items(), key=lambda x: x[0])
buf = b''.join(array('H', x).tobytes() for x in (
    (k[0] for k, _ in P), (len(k[1]) for k, _ in P), (len(v[1][i]) for _, v in P for i in range(3)),
    (s for k, _ in P for s in k[1]), (min(o, 65535) for _, v in P for o in v[0]), (m for _, v in P for i in range(3) for m in sorted(v[1][i]))))
with open(f'{OUT}/freq.bin.gz', 'wb') as o: o.write(gzip.compress(buf, 6, mtime=0))
freq = dict(np=len(P), ns=sum(len(k[1]) for k, _ in P))
print('passages', freq, len(buf))
rl = [None]*len(ridx)
for rid, i in ridx.items():
    r = routes[rid]; rl[i] = [r['route_short_name'] or r['route_long_name'], int(r['route_type']), r['route_color'], r['route_text_color']]
json.dump(dict(day=str(day), periods=per, freq=freq, stops=stops, routes=rl),
          open(f'{OUT}/network.json', 'w'), ensure_ascii=False, separators=(',', ':'))
