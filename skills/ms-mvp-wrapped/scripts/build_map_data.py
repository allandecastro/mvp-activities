#!/usr/bin/env python3
"""Maintainers only: rebuild ../map.json and ../cities.json from Natural Earth (public domain).

    python3 build_map_data.py FOLDER

FOLDER holds ne_50m_admin_0_countries.geojson and ne_10m_populated_places_simple.geojson, from
https://github.com/nvkelso/natural-earth-vector/tree/master/geojson

map.json: borders cut into arcs, so that two countries share the same line:
  {"scale": 100, "arcs": [[lon, lat, dlon, dlat, ...]], "countries": [["FR", [[ring], [ring]]], ...]}
  A ring is a list of arc numbers; ~n means arc n read backwards. Degrees are multiplied by "scale".
cities.json: {"FR": [["Paris", "region", lat, lon, "other name", ...], ...]}
"""
import json, os, sys

SCALE = 100
TOLERANCE = 2  # in 1/SCALE of a degree: about 2 km


def simplify(pts):
    """Douglas-Peucker; the two ends never move."""
    keep = {0, len(pts) - 1}
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (ax, ay), (bx, by) = pts[i], pts[j]
        dx, dy = bx - ax, by - ay
        d2 = dx * dx + dy * dy
        best, at = TOLERANCE, None
        for k in range(i + 1, j):
            px, py = pts[k][0] - ax, pts[k][1] - ay
            t = max(0, min(1, (px * dx + py * dy) / d2)) if d2 else 0
            d = ((px - t * dx) ** 2 + (py - t * dy) ** 2) ** .5
            if d > best:
                best, at = d, k
        if at:
            keep.add(at)
            stack += [(i, at), (at, j)]
    return [pts[k] for k in sorted(keep)]


def topology(features):
    rings = []  # (country, points without the repeated last one)
    for f in features:
        p, g = f['properties'], f['geometry']
        code = p['ISO_A2_EH'] if len(p['ISO_A2_EH']) == 2 else ''
        for poly in g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]:
            for ring in poly:
                pts = []
                for x, y in ring:
                    q = (round(x * SCALE), round(y * SCALE))
                    if not pts or pts[-1] != q:
                        pts.append(q)
                if pts[0] == pts[-1]:
                    pts.pop()
                if len(pts) >= 3:
                    rings.append((code, pts))
    near = {}
    for _, pts in rings:
        for i, q in enumerate(pts):
            near.setdefault(q, set()).update((pts[i - 1], pts[(i + 1) % len(pts)]))
    arcs, index, countries = [], {}, {}
    for code, pts in rings:
        cuts = [i for i, q in enumerate(pts) if len(near[q]) != 2]
        if not cuts:  # an island, or an enclave: start at the same point for both sides
            cuts = [pts.index(min(pts))]
        refs = []
        for a, b in zip(cuts, cuts[1:] + [cuts[0] + len(pts)]):
            line = tuple(pts[i % len(pts)] for i in range(a, b + 1))
            if line in index:
                refs.append(index[line])
            elif line[::-1] in index:
                refs.append(~index[line[::-1]])
            else:
                index[line] = len(arcs)
                refs.append(len(arcs))
                arcs.append(simplify(line))
        countries.setdefault(code, []).append(refs)
    flat = []
    for line in arcs:
        out = list(line[0])
        for p, q in zip(line, line[1:]):
            out += [q[0] - p[0], q[1] - p[1]]
        flat.append(out)
    return {'scale': SCALE, 'arcs': flat, 'countries': sorted(countries.items())}


def main():
    src, dst = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

    def features(name):
        with open(os.path.join(src, name), encoding='utf-8') as f:
            return json.load(f)['features']

    def write(name, data):
        with open(os.path.join(dst, name), 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
    write('map.json', topology(features('ne_50m_admin_0_countries.geojson')))
    cities = {}
    for f in features('ne_10m_populated_places_simple.geojson'):
        p = f['properties']
        names = list(dict.fromkeys(n.strip() for v in (p['name'], p['nameascii'], p['namepar'], p['namealt'], p['ls_name'])
                                   for n in (v or '').split('|') if n.strip()))
        code = p['iso_a2']
        if not (len(code) == 2 and code.isalpha()):  # places without a code of their own: the ISO 3166 one
            code = {'KOS': 'XK', 'SOL': 'SO', 'CYN': 'CY'}[p['adm0_a3']]
        # the point of the geometry: the latitude and longitude columns are older for a few cities
        lon, lat = f['geometry']['coordinates']
        cities.setdefault(code, []).append([names[0], p['adm1name'] or '', round(lat, 2), round(lon, 2)] + names[1:])
    write('cities.json', {k: sorted(v) for k, v in sorted(cities.items())})


if __name__ == '__main__':
    main()
