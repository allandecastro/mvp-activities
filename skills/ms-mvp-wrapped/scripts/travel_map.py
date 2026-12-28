"""The travel slides of the Wrapped: distances between cities, and a map centred on the home city.

The map is an azimuthal equidistant projection: distances and directions from home are true on it.
Map data and city list: Natural Earth (public domain), see build_map_data.py.
"""
import html, json, math, os, random, re, sys, unicodedata

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
EARTH = 6371.0088  # mean radius, km
UNITS = {'km': 1.0, 'mi': 1.609344}
WIDTH, HEIGHT = 1080, 1350
AREA = (140, 360, 920, 1140)  # where the cities must stay: left, top, right, bottom


def fold(s):
    s = unicodedata.normalize('NFKD', str(s)).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'\bst\b', 'saint', re.sub(r'[^a-z0-9]+', ' ', s)).strip()


def read(name):
    with open(os.path.join(DATA, name), encoding='utf-8') as f:
        return json.load(f)


def degrees(v, limit, where):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not -limit <= v <= limit:
        sys.exit('%s must be a number between -%d and %d (got %r).' % (where, limit, limit, v))
    return float(v)


def find_city(x, cities):
    """{'name', 'country', 'lat', 'lon'} for {"city", "country", "region"?} or {"city", "country", "lat", "lon"}.
    A city that is unknown or could be two places stops the script: a guess would give a wrong distance."""
    if not isinstance(x, dict) or not x.get('city') or not re.match(r'^[A-Za-z]{2}$', str(x.get('country') or '')):
        sys.exit('Each city needs "city" and "country", a two-letter code, for example {"city": "Lyon", "country": "FR"} (got %s).' % json.dumps(x, ensure_ascii=False))
    name, country = str(x['city']), x['country'].upper()
    country = 'GB' if country == 'UK' else country
    if 'lat' in x or 'lon' in x:
        lat, lon = degrees(x.get('lat'), 90, 'The "lat" of %s' % name), degrees(x.get('lon'), 180, 'The "lon" of %s' % name)
        return {'name': name, 'country': country, 'lat': lat, 'lon': lon}
    found = [c for c in cities.get(country, []) if fold(name) in map(fold, [c[0]] + c[4:])]
    if x.get('region'):
        found = [c for c in found if fold(c[1]) == fold(x['region'])]
    if not found:
        sys.exit('%s (%s) is not in the city list: check the spelling and the country, or add its "lat" and "lon".' % (name, country))
    if len(found) > 1:
        sys.exit('There are several %s in %s: add "region" (%s), or "lat" and "lon".' % (name, country, ', '.join(c[1] for c in found)))
    return {'name': name, 'country': country, 'lat': found[0][2], 'lon': found[0][3]}


def km(a, b):
    la, lb = math.radians(a['lat']), math.radians(b['lat'])
    h = math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin(math.radians(b['lon'] - a['lon']) / 2) ** 2
    return 2 * EARTH * math.asin(min(1, math.sqrt(h)))


def rounded(n):
    """City centres and straight lines do not give a distance to the kilometre: 100 from 1,000 on, else 10."""
    step = 100 if n >= 1000 else 10
    return int(n / step + .5) * step


def read_travel(t):
    """The "travel" key of extra.json: {"home": city, "trips": [city or {"stops": [city, ...]}], "unit": "km" or "mi"}."""
    if not t.get('trips'):
        return None
    unit = t.get('unit', 'km')
    if unit not in UNITS:
        sys.exit('The "unit" of "travel" must be "km" or "mi" (got %r).' % (unit,))
    cities = read('cities.json')
    home = find_city(t.get('home'), cities)
    trips = []
    for x in t['trips']:
        stops = x['stops'] if isinstance(x, dict) and 'stops' in x else [x]
        if not isinstance(stops, list) or not stops:
            sys.exit('"stops" must list the cities of the trip, in order.')
        trips.append([find_city(s, cities) for s in stops])
    seen, total = {}, 0
    for stops in trips:
        way = [home] + stops + [home]
        total += sum(km(a, b) for a, b in zip(way, way[1:]))
        for s in stops:
            s['far'] = km(home, s) / UNITS[unit]
            if s['far'] >= 1:  # an event in the home city is not a trip
                seen.setdefault((s['lat'], s['lon']), s)
    places = sorted(seen.values(), key=lambda s: -s['far'])
    if not places:
        sys.exit('Every city of "trips" is the home city: there is no distance to show.')
    legs = {}
    for stops in trips:
        way = [home] + stops + [home]
        for a, b in zip(way, way[1:]):
            ends = sorted(((a['lat'], a['lon']), (b['lat'], b['lon'])))
            if ends[0] != ends[1]:
                legs[tuple(ends)] = (a, b)
    return {'home': home, 'unit': unit, 'trips': sum(any(s['far'] >= 1 for s in stops) for stops in trips), 'places': places, 'legs': list(legs.values()),
            'total': total / UNITS[unit], 'earth': total / (2 * math.pi * EARTH),
            'countries': len({s['country'] for s in places})}


def projection(home):
    """(lon, lat) in degrees -> (x, y) in km from home, north up."""
    p0, l0 = math.radians(home['lat']), math.radians(home['lon'])
    s0, c0 = math.sin(p0), math.cos(p0)

    def project(lon, lat):
        p, l = math.radians(lat), math.radians(lon) - l0
        x = math.cos(p) * math.sin(l)
        y = c0 * math.sin(p) - s0 * math.cos(p) * math.cos(l)
        r = math.hypot(x, y)
        c = math.atan2(r, s0 * math.sin(p) + c0 * math.cos(p) * math.cos(l))
        if r < 1e-9:  # home, or the exact other end of the Earth: every direction leads there, so take the north
            return 0.0, -EARTH * c if c > 1 else 0.0
        return x * EARTH * c / r, -y * EARTH * c / r
    return project


def inside(x, y, ring):
    hit = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            hit = not hit
    return hit


def crosses(p, q, box):
    """Does the segment p-q go through the box? (sampled: good enough to place a name)"""
    return any(box[0] < p[0] + (q[0] - p[0]) * i / 24 < box[2] and box[1] < p[1] + (q[1] - p[1]) * i / 24 < box[3] for i in range(25))


def overlap(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def place_names(points, busy_lines, size):
    """For each (name, x, y), the box of the name, the end of the line to its dot and the gap between them; None
    when there is no room. Names go next to their dot, or a little further when the dots are close together."""
    options = []
    for i, (name, x, y) in enumerate(points):
        w, h = len(name) * size * .56 + 8, size * 1.2
        mine = []
        for gap in (18, 30, 50, 76, 112, 150, 190):
            for turn in range(24):
                a = turn * math.pi / 12
                cx, cy = x + math.cos(a) * (gap + w / 2), y + math.sin(a) * (gap + h / 2)
                box = (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)
                if box[0] < 40 or box[2] > WIDTH - 40 or box[1] < 285 or box[3] > 1215:
                    continue
                if any(overlap(box, (px - 11, py - 11, px + 11, py + 11)) for _, px, py in points):
                    continue
                end = (min(max(x, box[0]), box[2]), min(max(y, box[1]), box[3]))
                cost = gap + 30 * sum(crosses(p, q, box) for p, q in busy_lines) + (0 if turn % 12 == 0 else 8)
                near = [math.dist((px, py), (min(max(px, box[0]), box[2]), min(max(py, box[1]), box[3]))) for j, (_, px, py) in enumerate(points) if j != i]
                cost += 60 * sum(d < max(24, min(gap, 60)) for d in near)  # a name closer to another dot would be read as its name
                if gap > 30:  # with a line to the dot, which must keep away from the other dots
                    cost += 40 + 150 * sum(crosses((x, y), end, (px - 14, py - 14, px + 14, py + 14)) for j, (_, px, py) in enumerate(points) if j != i)
                mine.append((cost, box, end, gap))
        options.append(sorted(mine))
    order, best = sorted(range(len(points)), key=lambda i: len(options[i])), None
    dice = random.Random(1)  # the same map at each run
    for _ in range(60):  # the first names take the best places: try several orders, keep the best one
        placed, total = {}, 0
        for i in order:
            pick = None
            for cost, box, end, gap in options[i]:
                if pick and cost >= pick[0]:
                    break
                if any(overlap(box, b) for b, _, _ in placed.values()):
                    continue
                line = ((points[i][1], points[i][2]), end)
                cost += 200 * sum(gap > 30 and crosses(*line, b) or g > 30 and crosses(points[j][1:], q, box) for j, (b, q, g) in placed.items())
                if pick is None or cost < pick[0]:
                    pick = (cost, (box, end, gap))
            total += pick[0] if pick else 5000
            if pick:
                placed[i] = pick[1]
        if best is None or total < best[0]:
            best = (total, placed)
        dice.shuffle(order)
    return [best[1].get(i) for i in range(len(points))]


def close_up(t):
    """The cities near home on their own, for a second map, when far ones would squeeze them together. Else None."""
    far = [p['far'] for p in t['places']]
    cuts = [i for i in range(1, len(far) - 6) if far[i - 1] >= 2.5 * far[i]]  # seven close cities or more
    if not cuts:
        return None
    cut = max(cuts, key=lambda i: far[i - 1] / far[i])
    near = t['places'][cut:]
    spots = {(c['lat'], c['lon']) for c in near + [t['home']]}
    return dict(t, places=near, legs=[x for x in t['legs'] if all((c['lat'], c['lon']) in spots for c in x)])


def draw(t, colors, title, label, number, unnamed=()):
    """The map slide as one SVG of the size of the slide, and the names that did not fit.
    The cities of "unnamed" have a dot and no name."""
    home, project = t['home'], projection(t['home'])
    spots = [(home, 0.0, 0.0)] + [(s, *project(s['lon'], s['lat'])) for s in t['places']]
    xs, ys = [x for _, x, _ in spots], [y for _, _, y in spots]
    left, top, right, bottom = AREA
    scale = min((right - left) / max(max(xs) - min(xs), 500), (bottom - top) / max(max(ys) - min(ys), 500))
    ox = (left + right) / 2 - (min(xs) + max(xs)) / 2 * scale
    oy = (top + bottom) / 2 - (min(ys) + max(ys)) / 2 * scale

    def at(x, y):
        return ox + x * scale, oy + y * scale

    data = read('map.json')
    unit = 1.0 / data['scale']
    arcs = []
    for a in data['arcs']:
        lon, lat = a[0], a[1]
        pts = [(lon * unit, lat * unit)]
        for i in range(2, len(a), 2):
            lon, lat = lon + a[i], lat + a[i + 1]
            pts.append((lon * unit, lat * unit))
        arcs.append(pts)

    def curve(pts):
        """The projected line. Its sides are cut until they are short on the slide: at the other end of the
        Earth, two close points can be far apart on the map."""
        out = [at(*project(*pts[0]))]
        for a, b in zip(pts, pts[1:]):
            todo = [(a, b, 0)]
            while todo:
                a, b, depth = todo.pop()
                q = at(*project(*b))
                if depth < 9 and (max(abs(b[0] - a[0]), abs(b[1] - a[1])) > 2 or math.dist(at(*project(*a)), q) > 30):
                    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                    todo += [(mid, b, depth + 1), (a, mid, depth + 1)]
                else:
                    out.append(q)
        return out

    def path(pts, close):
        out, last = [], None
        for x, y in pts:
            q = (round(x, 1), round(y, 1))
            if q != last:
                out.append('%g %g' % q)
                last = q
        return 'M' + 'L'.join(out) + ('Z' if close else '') if len(out) > (2 if close else 1) else ''

    def in_view(pts):
        return (min(x for x, _ in pts) < WIDTH and max(x for x, _ in pts) > 0
                and min(y for _, y in pts) < HEIGHT and max(y for _, y in pts) > 0)

    visited = {s['country'] for s in t['places']} | {home['country']}
    opposite = (home['lon'] + (180 if home['lon'] <= 0 else -180), -home['lat'])
    edge = math.pi * EARTH * scale  # the whole Earth is a disc of this radius
    disc = 'M%g %ga%g %g 0 1 0 %g 0a%g %g 0 1 0 %g 0Z' % (ox - edge, oy, edge, edge, 2 * edge, edge, edge, -2 * edge)
    drawn, land, used = [curve(p) for p in arcs], {False: [], True: []}, {}
    for code, rings in data['countries']:
        d = []
        for ring in rings:
            pts, flat = [], []
            for r in ring:
                used[r if r >= 0 else ~r] = used.get(r if r >= 0 else ~r, 0) + 1
                pts += drawn[r] if r >= 0 else drawn[~r][::-1]
                flat += arcs[r] if r >= 0 else arcs[~r][::-1]
            around = inside(opposite[0], opposite[1], flat)  # land at the other end of the Earth: its outline turns inside out
            if around or in_view(pts):
                d.append(path(pts, True) + (disc if around else ''))
        land[code in visited].append(''.join(d))
    borders = ''.join(path(drawn[i], False) for i, n in used.items() if n > 1 and in_view(drawn[i]))

    s = ['<svg class="deco" viewBox="0 0 %d %d" width="%d" height="%d" role="img" aria-label="%s">' % (
        WIDTH, HEIGHT, WIDTH, HEIGHT, html.escape('%s. %s. %s' % (title, label, ', '.join(c['name'] for c in t['places']))))]
    s.append('<path d="%s" fill="%s" fill-rule="evenodd"/>' % (''.join(land[False]), colors['b13']))
    s.append('<path d="%s" fill="#2f5f93" fill-rule="evenodd"/>' % ''.join(land[True]))
    s.append('<path d="%s" fill="none" stroke="%s" stroke-width="1.6" stroke-linejoin="round"/>' % (borders, colors['bb']))

    # circles of equal distance around home
    far = t['places'][0]['far']
    step = next((n for n in (50, 100, 200, 250, 500, 1000, 2000, 2500) if far / n <= 4), 5000)
    rings = []
    for i in range(1, 9):
        r = i * step * UNITS[t['unit']] * scale
        if r > edge or r > math.hypot(WIDTH, HEIGHT):
            break
        s.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-opacity=".38" stroke-width="1.6" stroke-dasharray="3 9" stroke-linecap="round"/>' % (ox, oy, r, colors['lb']))
        rings.append((r, i * step))

    # the title and the footer stay readable over any land
    s.append('<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".62" stop-color="%s"/><stop offset="1" stop-color="%s" stop-opacity="0"/></linearGradient></defs>' % (colors['bb'], colors['bb']))
    s.append('<rect width="%d" height="330" fill="url(#fade)"/><rect width="%d" height="180" transform="translate(0 %d) scale(1 -1)" fill="url(#fade)"/>' % (WIDTH, WIDTH, HEIGHT))
    lines = []
    for a, b in t['legs']:
        (ax, ay), (bx, by) = at(*project(a['lon'], a['lat'])), at(*project(b['lon'], b['lat']))
        bend = -.12 if bx >= ax else .12  # always bent upwards
        cx, cy = (ax + bx) / 2 - (by - ay) * bend, (ay + by) / 2 + (bx - ax) * bend
        pts = [((1 - u) ** 2 * ax + 2 * u * (1 - u) * cx + u * u * bx, (1 - u) ** 2 * ay + 2 * u * (1 - u) * cy + u * u * by) for u in (i / 8 for i in range(9))]
        lines += list(zip(pts, pts[1:]))
        s.append('<path d="M%.1f %.1fQ%.1f %.1f %.1f %.1f" fill="none" stroke="%s" stroke-width="4" stroke-linecap="round"/>' % (ax, ay, cx, cy, bx, by, colors['o']))
    points = [(c['name'], *at(x, y)) for c, x, y in spots]
    size = 32 if len(points) <= 10 else 26
    skip = {(c['lat'], c['lon']) for c in unnamed}
    named = [i for i, (c, _, _) in enumerate(spots) if (c['lat'], c['lon']) not in skip]
    names = dict(zip(named, place_names([points[i] for i in named], lines, size)))
    halo = 'stroke="%s" stroke-width="7" stroke-linejoin="round" paint-order="stroke"' % colors['bb']
    for i, spot in names.items():  # the lines first, so that no name is crossed out
        if spot and spot[2] > 30:
            s.append('<path d="M%.1f %.1fL%.1f %.1f" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>' % (points[i][1], points[i][2], *spot[1]))
    for i, (_, x, y) in reversed(list(enumerate(points))):  # home last, on top
        s.append('<circle cx="%.1f" cy="%.1f" r="%d" fill="%s" stroke="%s" stroke-width="4"/>' % (
            x, y, 9 if i else 13, '#fff' if i else colors['o'], colors['bb'] if i else '#fff'))
    taken = [n[0] for n in names.values() if n]
    for r, n in rings:  # the distance is written once per circle, where there is room
        text = '%s %s' % (number(n), t['unit'])
        w = len(text) * 11
        for deg in (270, 250, 290, 230, 310, 90, 70, 110, 180, 0, 210, 330, 150, 30):
            x, y = ox + r * math.cos(math.radians(deg)), oy + r * math.sin(math.radians(deg))
            box = (x - w / 2 - 6, y - 14, x + w / 2 + 6, y + 14)
            if box[0] > 30 and box[2] < WIDTH - 30 and box[1] > 330 and box[3] < 1170 and not any(overlap(box, b) for b in taken) and not any(
                    crosses(p, q, box) for p, q in lines) and not any(box[0] - 9 < px < box[2] + 9 and box[1] - 9 < py < box[3] + 9 for _, px, py in points):
                taken.append(box)
                s.append('<text x="%.1f" y="%.1f" text-anchor="middle" font-size="21" fill="%s" %s>%s</text>' % (x, y + 7, colors['lb'], halo, text))
                break
    missing = []
    for i, spot in names.items():
        name = points[i][0]
        if not spot:
            missing.append(name)
            continue
        x0, y0, x1, y1 = spot[0]
        s.append('<text x="%.1f" y="%.1f" text-anchor="middle" font-size="%d" font-weight="700" fill="#fff" %s>%s</text>' % (
            (x0 + x1) / 2, (y0 + y1) / 2 + size * .35, size, halo, html.escape(name)))
    s.append('<text x="96" y="168" font-size="38" fill="%s">%s</text><text x="96" y="246" font-size="%d" font-weight="700" letter-spacing="-2" fill="#fff">%s</text></svg>' % (
        colors['lb'], html.escape(label), min(76, 1650 // len(title)), html.escape(title)))
    return ''.join(s), missing
