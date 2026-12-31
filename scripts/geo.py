"""Rastérisation pair-impair en Web Mercator, partagée par les scripts."""
import math
import numpy as np
R = 6378137
mx = lambda lon: np.radians(lon) * R
my = lambda lat: np.log(np.tan(np.pi/4 + np.radians(lat)/2)) * R

def polygons(geom):
    if not geom: return []
    if geom['type'] == 'GeometryCollection': return [p for g in geom['geometries'] for p in polygons(g)]
    if geom['type'] == 'Polygon': return [geom['coordinates']]
    return geom['coordinates'] if geom['type'] == 'MultiPolygon' else []

def burn(grid, x0, y1, step, geom, value):
    H, W = grid.shape
    for poly in polygons(geom):
        rings = [np.column_stack((mx(a[:, 0]), my(a[:, 1]))) for a in (np.asarray([p[:2] for p in r], float) for r in poly)]
        o = rings[0]
        if o[:, 0].max() < x0 or o[:, 1].min() > y1 or o[:, 0].min() > x0+W*step or o[:, 1].max() < y1-H*step: continue
        lo, hi = max(0, int((y1-o[:, 1].max())/step)-1), min(H, int((y1-o[:, 1].min())/step)+2)
        a, b = np.concatenate([r[:-1] for r in rings]), np.concatenate([r[1:] for r in rings])
        for row in range(lo, hi):
            y = y1 - (row+.5)*step
            k = (a[:, 1] > y) != (b[:, 1] > y)
            if not k.any(): continue
            p, q = a[k], b[k]
            xs = np.sort(p[:, 0] + (y-p[:, 1])*(q[:, 0]-p[:, 0])/(q[:, 1]-p[:, 1]))
            for s, e in zip(xs[::2], xs[1::2]):
                i, j = max(0, math.ceil((s-x0)/step-.5)), math.floor((e-x0)/step-.5)
                if j >= i: grid[row, i:j+1] = value
