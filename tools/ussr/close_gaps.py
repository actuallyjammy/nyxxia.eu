"""Post-process public/ussr/map.json: fill the slivers between neighbouring republic shapes by
giving each sliver to its nearest shape, so no fat underlay stroke is needed in the page.
Run once after ussr_map.py. Idempotent enough (a second run finds nothing left to fill)."""
import json, re, sys
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union
from shapely.strtree import STRtree
P = 'public/ussr/map.json'; R = 11
m = json.load(open(P))
def parse(d):
    out = []
    for sp in re.findall(r'M[^M]*', d):
        pts = [tuple(map(float, p.split(','))) for p in re.findall(r'-?[\d.]+,-?[\d.]+', sp)]
        if len(pts) > 2: out.append(Polygon(pts).buffer(0))
    return unary_union(out)
def dump(g):
    polys = list(g.geoms) if hasattr(g, 'geoms') else [g]
    s = ''
    for p in polys:
        if p.is_empty or p.geom_type != 'Polygon': continue
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.coords)[:-1]
            s += 'M' + 'L'.join(f'{x:.0f},{y:.0f}' for x, y in c) + 'Z'
    return s
es = m['entries']; geo = [parse(e['d']) for e in es]
allu = unary_union(geo); closed = allu.buffer(R).buffer(-R)
gap = closed.difference(allu)
pieces = [g for g in (gap.geoms if hasattr(gap, 'geoms') else [gap]) if g.area > 1]
tree = STRtree(geo); add = {}; n = 0
for g in pieces:
    near = [i for i in tree.query(g.buffer(1.5)) if geo[i].distance(g) < 1.5]
    if len({es[i]['rep'] for i in near}) < 2: continue          # coastal fill: leave it
    i = min(near, key=lambda i: geo[i].distance(g.centroid)); add.setdefault(i, []).append(g); n += 1
for i, gs in add.items():
    es[i]['d'] = dump(unary_union([geo[i], *gs]).buffer(0.5).buffer(-0.5))
json.dump(m, open(P, 'w'), separators=(',', ':')); print('filled', n, 'slivers into', len(add), 'shapes')
