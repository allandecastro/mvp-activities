#!/usr/bin/env python3
"""Build a "Wrapped" style LinkedIn carousel (PDF, 1080x1350 slides) from MVP portal activities.

Usage:
  build_carousel.py ACTIVITIES.json --from 2026-01-01 --to 2026-12-31 --name "Jane Doe" \
      [--category "Business Applications"] [--handle "/in/janedoe"] [--extra EXTRA.json] \
      [--brand-kit "/path/MVP Program Brand Kit"] [--lang en|fr] -o OUT.pdf [--png DIR] [--html-only]

Period: 1 January to 31 December (calendar year) or 1 April to 31 March (MVP year). The cover says
"My MVP year" only for the second one.

ACTIVITIES.json is the output of mvp_list_activities (an object with "activities", or a bare list).
EXTRA.json holds only figures and words the user gave (never estimates):
  {"stats": [{"value": "120", "label": "attendees at my user group"}], "highlights": ["Title"],
   "stat_slides": [{"label": "Community Summit", "hero": {"value": "80", "label": "speakers"},
                    "stats": [{"value": "73", "label": "sessions"}], "bars": {"caption": "...", "values": [3, 8]}}],
   "posts": {"views": 5200, "top": [{"title": "My post", "views": 2100}]},
   "pull_requests": [{"project": "Some project", "merged": 12}], "talk_months": true,
   "glance": [{"label": "Webinars", "value": 18}],
   "series": [{"label": "episodes of my webinar", "value": 18, "topics": ["Permissions"]}],
   "appearances": [{"title": "Podcast episode", "detail": "Show name, May"}],
   "events": ["PPCC", {"name": "EPPC", "month": 6}], "thanks": "...", "next": "...", "archetype": false}
--brand-kit points to the user's own copy of the MVP Program Brand Kit (from the MVP program).
The logo PNGs are used exactly as provided, on a background of the same color, on the first and
last slides only. Without a brand kit, the slides carry no logo.
Exit codes: 0 ok, 2 bad input, 3 no browser found (the HTML is written next to OUT).
"""
import argparse, base64, collections, datetime, glob, html, json, os, re, shutil, subprocess, sys, tempfile

import travel_map

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, '..', 'fonts')

# MVP brand palette (MVP logo guide, technical reference)
C = dict(bb='#091f2c', b13='#1e3355', db='#2a446f', b='#0078d4', b7='#2c8bd9', b5='#69b4e3',
         lb='#8dc8e8', b1='#e2f1f9', ow='#f4f3f5', ww='#fff8f3', lg='#e8e6df', dg='#454142',
         o='#ff5c39', lo='#ffa38b', w='#ffffff')

L = {
    'en': dict(cover1='My MVP year', cover1_cal='My year in the community', cover1_any='In the community', cover2='Wrapped', total='contributions to the community',
               active='About {n} a month', heat='The year, week by week',
               heat_sub='{w} of {t} weeks with at least one contribution', legend=('1 a week', '2', '3 or more', 'busiest month'), unit=('contribution', 'contributions'), talks='talks', talk='talk', talks_sub='On stage at',
               content='pieces of content', oss='open source projects', feedback='product feedback sessions and threads',
               feedback_sub='The details stay under NDA.', community='community roles', tech='Top technology',
               tech_sub='of my contributions', busiest='Busiest month', months='J F M A M J J A S O N D',
               glance='What I did', glance_sub='{y} at a glance', series_sub='On topics like', guest=('guest appearance', 'guest appearances'),
               posts='Most read posts', views='views on my posts', prs=('merged pull request', 'merged pull requests'), others='Other projects', prs_own='And {n} in my own projects.', oss_more='And {n} other projects',
               travel='On the road', travel_unit=dict(km='kilometers to meet the community', mi='miles to meet the community'), travel_line='As the crow flies, there and back.',
               trips=('trip', 'trips'), cities=('city', 'cities'), countries=('country', 'countries'), earth='That is {x} times around the Earth.', travel_map='From {home}', travel_near='Closer to home',
               highlights='Highlights', numbers='In numbers', archetype='This year, I was', thanks='Thank you',
               thanks_sub='To everyone who came, read, tried and pushed back.', next='See you in {y}',
               arch=dict(talks=('The Speaker', '{n} of my {t} contributions were talks.'),
                         content=('The Writer', '{n} of my {t} contributions were content.'),
                         oss=('The Builder', '{n} of my {t} contributions were open source.'),
                         feedback=('The Product Shaper', '{n} of my {t} contributions were product feedback.'),
                         community=('The Connector', '{n} of my {t} contributions were community roles.')),
               tm='Microsoft is a registered trademark of Microsoft Corporation in the United States and/or other countries.', credit='Get yours at',
               **{'and': '&'}, arch_second='And {n} {what}.',
               arch_what=dict(talks='talks', content='pieces of content', oss='open source projects',
                              feedback='product feedback contributions', community='community roles')),
    'fr': dict(cover1='Mon année MVP', cover1_cal='Mon année dans la communauté', cover1_any='Dans la communauté', cover2='Wrapped', total='contributions à la communauté',
               active='Environ {n} par mois', heat='L’année, semaine par semaine',
               heat_sub='{w} semaines sur {t} avec au moins une contribution', legend=('1 dans la semaine', '2', '3 ou plus', 'mois le plus chargé'), unit=('contribution', 'contributions'), talks='talks', talk='talk', talks_sub='Sur scène à',
               content='contenus publiés', oss='projets open source', feedback='sessions et échanges de feedback produit',
               feedback_sub='Les détails restent sous NDA.', community='rôles dans la communauté', tech='Techno n°1',
               tech_sub='de mes contributions', busiest='Le mois le plus chargé', months='J F M A M J J A S O N D',
               glance='Ce que j’ai fait', glance_sub='{y} en un coup d’œil', series_sub='Au programme, entre autres', guest=('participation en tant qu’invité', 'participations en tant qu’invité'),
               posts='Mes articles les plus lus', views='vues sur mes articles', prs=('pull request fusionnée', 'pull requests fusionnées'), others='Autres projets', prs_own='Et {n} dans mes propres projets.', oss_more='Et {n} autres projets',
               travel='Sur la route', travel_unit=dict(km='kilomètres pour rencontrer la communauté', mi='miles pour rencontrer la communauté'), travel_line='À vol d’oiseau, aller-retour.',
               trips=('déplacement', 'déplacements'), cities=('ville', 'villes'), countries=('pays', 'pays'), earth='Soit {x} fois le tour de la Terre.', travel_map='Depuis {home}', travel_near='Plus près de chez moi',
               highlights='Les temps forts', numbers='En chiffres', archetype='Cette année, j’étais', thanks='Merci',
               thanks_sub='À toutes celles et ceux qui sont venus, ont lu, testé et challengé.', next='Rendez-vous en {y}',
               arch=dict(talks=('Le Speaker', '{n} de mes {t} contributions étaient des talks.'),
                         content=('L’Auteur', '{n} de mes {t} contributions étaient des contenus.'),
                         oss=('Le Bâtisseur', '{n} de mes {t} contributions étaient de l’open source.'),
                         feedback=('L’Influenceur produit', '{n} de mes {t} contributions étaient du feedback produit.'),
                         community=('Le Connecteur', '{n} de mes {t} contributions étaient des rôles communautaires.')),
               tm='Microsoft is a registered trademark of Microsoft Corporation in the United States and/or other countries.', credit='Le vôtre sur',
               **{'and': '&'}, arch_second='Et {n} {what}.',
               arch_what=dict(talks='talks', content='contenus', oss='projets open source',
                              feedback='contributions de feedback produit', community='rôles communautaires')),
}
MONTHS = {'en': 'January February March April May June July August September October November December',
          'fr': 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'}
GROUPS = {
    'talks': ['Speaker/Presenter at Third-party Event', 'Speaker/Presenter at Microsoft Event', 'Speaker/Presenter for Event'],
    'content': ['Blog', 'Article', 'Book/E-book', 'Podcast', 'Webinar/Online Training/Video/Livestream', 'Video'],
    'oss': ['Open Source/Project/Sample code/Tools'],
    'feedback': ['Product Feedback', 'Content Feedback and Editing'],
    'community': ['User Group Owner', 'Mentorship/Coaching', 'Online Support', 'Co-organizer for Event', 'Planning committee for Event'],
}
# the portal does not always use the same capitals ("Third-party event"): match the types in any case
CANONICAL = {t.lower(): t for types in GROUPS.values() for t in types}
SHORT = {'en': {'Webinar/Online Training/Video/Livestream': 'Video', 'Book/E-book': 'Book', 'User Group Owner': 'User group',
                'Mentorship/Coaching': 'Mentoring', 'Online Support': 'Online support',
                'Co-organizer for Event': 'Event co-organizer', 'Planning committee for Event': 'Event planning'},
         'fr': {'Webinar/Online Training/Video/Livestream': 'Vidéo', 'Book/E-book': 'Livre', 'User Group Owner': 'User group',
                'Mentorship/Coaching': 'Mentorat', 'Online Support': 'Support en ligne', 'Article': 'Article', 'Blog': 'Blog',
                'Podcast': 'Podcast', 'Video': 'Vidéo', 'Co-organizer for Event': 'Co-organisation d’événement',
                'Planning committee for Event': 'Organisation d’événement'}}


def e(s):
    return html.escape(str(s if s is not None else ''))


def tech_name(v):
    if isinstance(v, list):
        v = v[0] if v else None
    if isinstance(v, dict):
        v = v.get('name') or v.get('displayName') or v.get('technologyFocusArea')
    return v or None


def event_of(title):
    m = re.search(r'\(([^()]*\b(?:19|20)\d{2}\b[^()]*)\)\s*$', title or '')
    if not m:
        return None
    return re.sub(r'\s*\b(?:19|20)\d{2}\b\s*', ' ', m.group(1)).strip() or None


def count_of(v, where):
    """A figure the user gave, as a whole number: anything else is refused, not guessed."""
    if isinstance(v, bool) or not isinstance(v, int) or v < 0:
        sys.exit('%s must be a whole number, without separators (got %r).' % (where, v))
    return v


def number(n, lang):
    return format(n, ',').replace(',', '\u202f' if lang == 'fr' else ',')


def huge(n, lang, more=''):
    """The big number of a slide; its comma hangs low, so the text below keeps away from it."""
    text = number(n, lang)
    return '<div class="huge%s%s">%s</div>' % (more, ' comma' if ',' in text else '', text)


def talk_events(talks, given):
    """[(event, month or None)] in date order, once per event and month. The events the user gave win."""
    if given:
        rows = [(g.get('name'), g.get('month')) if isinstance(g, dict) else (g, None) for g in given]
        for name, m in rows:
            if m is not None and not (count_of(m, 'The month of %s' % name) and m <= 12):
                sys.exit('The month of %s must be between 1 and 12.' % name)
    else:
        rows = [(event_of(x['title']), int(x['date'][5:7])) for x in sorted(talks, key=lambda x: x['date'])]
    return list(dict.fromkeys(r for r in rows if r[0]))


def local_day(v, tz):
    """The portal stores a day as local midnight in UTC (27 May in Paris is 2026-05-26T22:00:00Z)."""
    s = str(v or '')
    if 'T' not in s:
        return s[:10]
    try:
        d = datetime.datetime.fromisoformat(s.replace('Z', '+00:00'))
    except ValueError:
        return s[:10]
    if d.tzinfo is None:
        return s[:10]
    if tz:
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
        try:
            return d.astimezone(ZoneInfo(tz)).date().isoformat()
        except ZoneInfoNotFoundError:  # Python on Windows has no time zone list: use this machine's zone
            pass
    return d.astimezone().date().isoformat()


def load(path, frm, to, tz=None, today=None):
    data = json.load(open(path, encoding='utf-8'))
    acts = data.get('activities', data) if isinstance(data, dict) else data
    if today:  # before the duplicates are dropped: a later entry must not hide one that counts
        acts = [a for a in acts if local_day(a.get('date'), tz) <= today]
    out = []
    for a in acts:
        if a.get('editable') is False and extra_skip(a, acts):
            continue
        d = local_day(a.get('date'), tz)
        if len(d) == 10 and frm <= d <= to:
            kind = a.get('type') or a.get('activityTypeName') or ''
            out.append({'date': d, 'type': CANONICAL.get(kind.lower(), kind),
                        'title': a.get('title') or '', 'tech': tech_name(a.get('primaryTechnology') or a.get('technologyFocusArea')),
                        'high': bool(a.get('highImpact') or a.get('isHighImpact'))})
    return out


def extra_skip(a, acts):
    """An entry the MVP program created (not editable by the user) that duplicates one of the user's
    own entries of the same type within two weeks is counted once."""
    try:
        d0 = datetime.date.fromisoformat(str(a.get('date'))[:10])
    except ValueError:
        return False
    for b in acts:
        if b is a or b.get('editable') is False or (b.get('type') or '').lower() != (a.get('type') or '').lower():
            continue
        try:
            close = abs((datetime.date.fromisoformat(str(b.get('date'))[:10]) - d0).days) <= 21
        except ValueError:
            close = False
        if close and title_words(a.get('title')) & title_words(b.get('title')):
            return True
    return False


COMMON = set('microsoft mvp contribution contributions event session sessions with from and the for fy25 fy26 fy27 2024 2025 2026 2027'.split())


def title_words(t):
    return {w for w in re.findall(r'[a-z0-9]+', (t or '').lower()) if len(w) > 2 and w not in COMMON}


def months_between(frm, to):
    y, m = int(frm[:4]), int(frm[5:7])
    res = []
    while (y, m) <= (int(to[:4]), int(to[5:7])):
        res.append('%04d-%02d' % (y, m))
        m += 1
        if m == 13:
            y, m = y + 1, 1
    return res


def period_kind(frm, to):
    """'calendar' (1 January to 31 December), 'mvp' (1 April to 31 March) or 'other'."""
    years = int(to[:4]) - int(frm[:4])
    if (frm[5:], to[5:], years) == ('01-01', '12-31', 0):
        return 'calendar'
    if (frm[5:], to[5:], years) == ('04-01', '03-31', 1):
        return 'mvp'
    return 'other'


def year_label(frm, to):
    return to[:4] if frm[:4] == to[:4] else '%s-%s' % (frm[:4], to[2:4])


def find_logo(kit, variant):
    if not kit:
        return None
    hits = glob.glob(os.path.join(kit, '**', 'Logo', 'PNG*', '*_logo_full_color_on_%s.png' % variant), recursive=True)
    return hits[0] if hits else None


def data_uri(path, mime=None):
    mime = mime or ('font/ttf' if path.endswith('.ttf') else 'image/png')
    return 'data:%s;base64,%s' % (mime, base64.b64encode(open(path, 'rb').read()).decode())


# ---------- decoration (original line art in the spirit of the MVP social templates) ----------

def sparkle(x, y, r, color, sw=2.2):
    k = r * 0.18
    d = 'M%.1f %.1f Q%.1f %.1f %.1f %.1f Q%.1f %.1f %.1f %.1f Q%.1f %.1f %.1f %.1f Q%.1f %.1f %.1f %.1f Z' % (
        x, y - r, x + k, y - k, x + r, y, x + k, y + k, x, y + r, x - k, y + k, x - r, y, x - k, y - k, x, y - r)
    return '<path d="%s" fill="none" stroke="%s" stroke-width="%s"/>' % (d, color, sw)


def deco(kind, color):
    s = []
    if kind in ('stars', 'both'):
        for x, y, r in ((850, 150, 34), (930, 260, 40), (1010, 120, 30)):
            s.append('<line x1="%d" y1="0" x2="%d" y2="%d" stroke="%s" stroke-width="2"/>' % (x, x, y - r, color))
            s.append(sparkle(x, y, r, color))
    if kind in ('circuit', 'both'):
        s.append('<g fill="none" stroke="%s" stroke-width="2.2" stroke-linecap="round">' % color)
        s.append('<path d="M0 1240 H70 Q100 1240 100 1210 V1100"/><circle cx="100" cy="1086" r="14"/>')
        s.append('<path d="M40 1350 V1160 Q40 1130 70 1130 H190 Q220 1130 220 1160 V1350"/>')
        s.append('<path d="M150 1350 V1200 Q150 1180 170 1180 H300 Q330 1180 330 1150 V1060"/><circle cx="330" cy="1046" r="14"/>')
        s.append('<path d="M270 1350 V1280 Q270 1260 290 1260 H420 Q440 1260 440 1240 V1180"/><circle cx="440" cy="1166" r="14"/>')
        s.append('<path d="M100 1100 Q100 1060 140 1050" /><path d="M100 1140 Q60 1130 56 1090"/></g>')
    return '<svg class="deco" viewBox="0 0 1080 1350" width="1080" height="1350" aria-hidden="true">%s</svg>' % ''.join(s)


FLAG_FILE = None


def flag_svg(code):
    """Flag next to the name: a file the user gave, or the ISO 3166 code from the bundled set."""
    src = FLAG_FILE
    if not src and code:
        try:
            svg = json.load(open(os.path.join(HERE, '..', 'flags.json'), encoding='utf-8'))[code.lower()]
        except (KeyError, FileNotFoundError):
            return ''
        src = 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode('utf-8')).decode()
    return '<img class="flag" src="%s" alt="">' % src if src else ''


ARROW = '<svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true"><path d="M2 10 H30 M22 2 L31 10 L22 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'


# ---------- slides ----------

def slides_for(acts, a, extra, logos):
    lang = L[a.lang]
    short = SHORT[a.lang]
    y_label = year_label(a.frm, a.to)
    S = []  # (bg, decoration, body)
    kind = period_kind(a.frm, a.to)
    # a period still in progress is averaged over the days gone by, not over the months to come
    end = min(a.to, a.today) if a.today >= a.frm else a.to
    d0, d1 = datetime.date.fromisoformat(a.frm), datetime.date.fromisoformat(end)

    logo = '<img class="logo" src="%s" alt="Microsoft MVP">' % logos['b13'] if logos.get('b13') else ''
    photo = '<img class="photo" src="%s" alt="">' % a.photo_uri if a.photo_uri else ''
    flag = flag_svg(a.country) if a.country else ''
    S.append(('b13', 'both', '<div class="label lb">%s</div><div class="mega%s">%s</div><div class="title lb">%s</div>'
              '<div class="who%s">%s<div><b>%s%s</b><span>%s</span></div></div>%s' % (
                  e(lang[{'calendar': 'cover1_cal', 'mvp': 'cover1'}.get(kind, 'cover1_any')]), '' if len(y_label) == 4 else ' range', e(y_label), e(lang['cover2']), (' withphoto' if photo else '') + (' withlogo' if logo else ''), photo, e(a.name),
                  flag, e(a.category or ''), logo)))

    ms = months_between(a.frm, a.to)
    per = collections.Counter(x['date'][:7] for x in acts)
    # a monthly average sets off the total; "12 of 12 months" read as a comparison that shrank it
    avg = round(sum(1 for x in acts if x['date'] <= end) / (((d1 - d0).days + 1) / 30.4375))
    sub = '<div class="sub">%s</div>' % e(lang['active'].format(n=avg)) if len(months_between(a.frm, end)) >= 3 and avg >= 2 else ''
    S.append(('b', 'stars', '<div class="huge">%d</div><div class="big">%s</div>%s' % (
        len(acts), e(lang['total']), sub)))

    # Optional slides: each one appears only when its key is in extra.json
    glance = [(x['label'], count_of(x['value'], 'The value of "%s"' % x['label'])) for x in extra.get('glance', [])][:6]
    if glance:
        rows = ''.join('<div class="kv"><span>%s</span><b>%s</b></div>' % (e(k), number(n, a.lang)) for k, n in glance)
        S.append(('db', 'stars', '<div class="label lb">%s</div><div class="title">%s</div><div class="list tight">%s</div>' % (
            e(lang['glance_sub'].format(y=y_label)), e(lang['glance']), rows)))

    if len(ms) == 12:
        names = MONTHS[a.lang].split()
        starts = collections.Counter(n[:3] for n in names)  # "juin" and "juillet" need a fourth letter
        abbr = [n[:3 if starts[n[:3]] == 1 else 4].capitalize() for n in names]
        per_week = collections.Counter()
        for x in acts:
            per_week[(x['date'][:7], min((int(x['date'][8:]) - 1) // 7, 4))] += 1
        top_m = max(per.values())
        tiles, weeks_total, weeks_on = [], 0, 0
        for m in ms:
            y, mo = int(m[:4]), int(m[5:])
            last_day = (datetime.date(y + (mo == 12), mo % 12 + 1, 1) - datetime.timedelta(days=1)).day
            nweeks = 5 if last_day > 28 else 4
            cells = []
            for wk in range(nweeks):
                n = per_week.get((m, wk), 0)
                weeks_total += 1
                weeks_on += 1 if n else 0
                cells.append('<i class="w%d"></i>' % min(n, 3))
            n = per.get(m, 0)
            cls = 'tile' + (' on' if n else '') + (' peak' if n and n == top_m else '')
            tiles.append('<div class="%s"><span class="mn">%s</span><b>%s</b><div class="wk">%s</div></div>' % (
                cls, e(abbr[mo - 1]), n or '', ''.join(cells)))
        iso = {datetime.date.fromisoformat(x['date']).isocalendar()[:2] for x in acts if x['date'] <= end}
        all_weeks = {(d0 + datetime.timedelta(days=i)).isocalendar()[:2] for i in range((d1 - d0).days + 1)}
        lg = lang['legend']
        legend = '<div class="legend"><span><i class="w1"></i>%s</span><span><i class="w2"></i>%s</span><span><i class="w3"></i>%s</span><span><i class="pk"></i>%s</span></div>' % tuple(map(e, lg))
        S.append(('bb', 'none', '<div class="label lb">%s</div><div class="tiles">%s</div>%s<div class="sub">%s</div>' % (
            e(lang['heat']), ''.join(tiles), legend, e(lang['heat_sub'].format(w=len(iso), t=len(all_weeks))))))

    g = {k: [x for x in acts if x['type'] in v] for k, v in GROUPS.items()}
    if g['talks']:
        events = talk_events(g['talks'], extra.get('events'))
        if events and len(events) <= 6 and all(m for _, m in events) and (extra.get('talk_months') or extra.get('events')):  # room for one line each, with its month
            names = MONTHS[a.lang].split()
            where = '<div class="list tight%s">%s</div>' % (' one' if len(events) > 4 else '', ''.join('<div class="kv"><span>%s</span><b>%s</b></div>' % (e(ev), e(names[m - 1])) for ev, m in events))
        else:
            names = [ev for ev, _ in events]
            names = list(dict.fromkeys(names if extra.get('events') else sorted(names)))
            where = '<div class="chips">%s</div>' % ''.join('<span class="chip">%s</span>' % e(ev) for ev in names[:12])
        S.append(('b13', 'stars', '<div class="huge">%d</div><div class="big">%s</div>%s' % (
            len(g['talks']), e(lang['talk'] if len(g['talks']) == 1 else lang['talks']),
            '<div class="sub">%s</div>%s' % (e(lang['talks_sub']), where) if events else '')))
    travel = travel_map.read_travel(extra['travel']) if extra.get('travel') else None
    if travel:
        counts = ' · '.join('%d %s' % (n, lang[k][n > 1]) for n, k in (
            (travel['trips'], 'trips'), (len(travel['places']), 'cities'), (travel['countries'], 'countries')))
        line = lang['travel_line']
        if travel['earth'] >= 1.1:
            x = '%.1f' % travel['earth']
            line += ' ' + lang['earth'].format(x=x.replace('.', ',') if a.lang == 'fr' else x)
        rows = ''.join('<div class="kv"><span>%s</span><b>%s %s</b></div>' % (
            e(p['name']), number(travel_map.rounded(p['far']), a.lang), travel['unit']) for p in travel['places'][:4])
        S.append(('b', 'none', '<div class="label lb2">%s</div>%s<div class="big">%s</div><div class="sub w">%s</div><div class="list tight one">%s</div>' % (
            e(lang['travel']), huge(travel_map.rounded(travel['total']), a.lang, ' far'), e(lang['travel_unit'][travel['unit']]), e(line), rows)))
        start = lang['travel_map'].format(home=travel['home']['name'])
        near = travel_map.close_up(travel)
        picture, a.unnamed = travel_map.draw(travel, C, start, counts, lambda n: number(n, a.lang), near['places'] if near else ())
        S.append(('bb', picture, ''))
        if near:
            picture, more = travel_map.draw(near, C, lang['travel_near'], start, lambda n: number(n, a.lang))
            a.unnamed += more
            S.append(('bb', picture, ''))
    guest = extra.get('appearances', [])
    if guest:
        rows = ''.join('<div class="card two"><span>%s</span><small>%s</small></div>' % (e(x['title']), e(x.get('detail'))) for x in guest[:4])
        S.append(('ww', 'stars', '<div class="huge mid blue">%d</div><div class="big">%s</div><div class="cards tight">%s</div>' % (
            len(guest), e(lang['guest'][len(guest) > 1]), rows)))
    if len(g['content']) >= 2:
        c = collections.Counter(short.get(x['type'], x['type']) for x in g['content'])
        rows = ''.join('<div class="kv"><span>%s</span><b>%d</b></div>' % (e(k), v) for k, v in c.most_common())
        S.append(('ow', 'circuit', '<div class="huge blue">%d</div><div class="big">%s</div><div class="list">%s</div>' % (
            len(g['content']), e(lang['content']), rows)))
    for x in extra.get('series', []):
        chips = ''.join('<span class="chip small">%s</span>' % e(t) for t in x.get('topics', [])[:12])
        S.append(('bb', 'stars', '%s<div class="big two">%s</div>%s' % (
            huge(count_of(x['value'], 'The value of "%s"' % x['label']), a.lang), e(x['label']),
            '<div class="sub">%s</div><div class="chips topics">%s</div>' % (e(lang['series_sub']), chips) if chips else '')))
    posts = extra.get('posts') or {}
    views = count_of(posts['views'], 'The total views') if 'views' in posts else None
    top_posts = sorted(((count_of(x['views'], 'The views of "%s"' % x['title']), x['title']) for x in posts.get('top', [])), key=lambda x: -x[0])[:5]
    if top_posts:
        rows = ''.join('<div class="kv"><span>%s</span><b>%s</b></div>' % (e(t), number(n, a.lang)) for n, t in top_posts)
        total = '<div class="title blue">%s</div><div class="sub">%s</div>' % (number(views, a.lang), e(lang['views'])) if views is not None else ''
        S.append(('ow', 'none', '<div class="label">%s</div>%s<div class="list tight">%s</div>' % (e(lang['posts']), total, rows)))
    if g['oss']:
        def short_name(t):  # the project name before its tagline: "Vela: framework..." -> "Vela"
            t = re.sub(r'^github\s+(?:code sample|sample code|sample|repository|repo|project)\s*[:–—-]\s*', '', t.strip(), flags=re.I)
            n = re.split(r'\s*(?::|\s[-–—]\s)\s*', t, maxsplit=1)[0].strip()
            return n if len(n) <= 48 else n[:46].rsplit(' ', 1)[0] + '…'
        shown = [short_name(x['title']) for x in g['oss']]
        if len(shown) > 6:  # say that the list goes on: the number above counts them all
            shown = shown[:5] + [lang['oss_more'].format(n=len(shown) - 5)]
        rows = ''.join('<div class="kv"><span>%s</span></div>' % e(t) for t in shown)
        S.append(('db', 'stars', '<div class="huge">%d</div><div class="big">%s</div><div class="list">%s</div>' % (
            len(g['oss']), e(lang['oss']), rows)))
    prs = sorted(((count_of(x['merged'], 'The pull requests of %s' % x['project']), x['project']) for x in extra.get('pull_requests', [])), key=lambda x: -x[0])
    prs = [x for x in prs if x[0]]
    prs_own = count_of(extra['pull_requests_own'], '"pull_requests_own"') if 'pull_requests_own' in extra else 0
    if prs_own and not prs:
        sys.exit('"pull_requests_own" goes with the pull requests to other projects. Without any, list your own projects in "pull_requests".')
    if prs:
        total = sum(n for n, _ in prs)
        shown = prs if len(prs) <= 6 else prs[:5] + [(sum(n for n, _ in prs[5:]), lang['others'])]
        rows = ''.join('<div class="kv"><span>%s</span><b>%s</b></div>' % (e(p), number(n, a.lang)) for n, p in shown)
        S.append(('db', 'stars', '%s<div class="big">%s</div>%s<div class="list tight%s">%s</div>' % (
            huge(total, a.lang), e(lang['prs'][total > 1]),
            '<div class="sub">%s</div>' % e(lang['prs_own'].format(n=number(prs_own, a.lang))) if prs_own else '', ' one' if len(shown) > 4 else '', rows)))
    if g['feedback']:
        S.append(('b13', 'stars', '<div class="huge">%d</div><div class="big">%s</div><div class="sub">%s</div>' % (
            len(g['feedback']), e(lang['feedback']), e(lang['feedback_sub']))))
    if len(g['community']) >= 2:
        c = collections.Counter(short.get(x['type'], x['type']) for x in g['community'])
        rows = ''.join('<div class="kv"><span>%s</span><b>%d</b></div>' % (e(k), v) for k, v in c.most_common())
        S.append(('b', 'stars', '<div class="huge">%d</div><div class="big">%s</div><div class="list">%s</div>' % (
            len(g['community']), e(lang['community']), rows)))

    techs = collections.Counter(x['tech'] for x in acts if x['tech'])
    if techs:
        top, n = techs.most_common(1)[0]
        total = sum(techs.values())
        bars = ''.join('<div class="hbar"><span>%s</span><i><em style="width:%.1f%%"></em></i><b>%d%%</b></div>' % (
            e(k), v / total * 100, round(v / total * 100)) for k, v in techs.most_common(4))
        S.append(('ww', 'stars', '<div class="label">%s</div><div class="title blue">%s</div><div class="sub">%d%% %s</div><div class="bars">%s</div>' % (
            e(lang['tech']), e(top), round(n / total * 100), e(lang['tech_sub']), bars)))

    if len(ms) <= 13:
        best = max(ms, key=lambda m: (per.get(m, 0), m))
        top = max(per.values())
        names = MONTHS[a.lang].split()
        letters = lang['months'].split()
        cols = ''.join('<div class="col%s"><b>%s</b><i style="--h:%.3f"></i><span>%s</span></div>' % (
            ' on' if m == best else '', per.get(m, '') or '', per.get(m, 0) / top, letters[int(m[5:]) - 1]) for m in ms)
        S.append(('b13', 'none', '<div class="label lb">%s</div><div class="title">%s</div><div class="sub">%d %s</div><div class="chart">%s</div>' % (
            e(lang['busiest']), e(names[int(best[5:]) - 1].capitalize()), per[best], e(lang['total']), cols)))

    if extra.get('archetype', True):
        sizes = sorted(((len(v), k) for k, v in g.items() if v), reverse=True)
        if sizes and sizes[0][0] >= 2:
            (n1, k1) = sizes[0]
            name, line = lang['arch'][k1]
            title = extra.get('archetype_title') or name
            if not extra.get('archetype_title') and len(sizes) > 1 and sizes[1][0] >= max(2, 0.25 * len(acts)):
                title = '%s %s %s' % (name, lang['and'], re.sub(r'^(The |Le |La |L’)', '', lang['arch'][sizes[1][1]][0]))
            lines = line.format(n=n1, t=len(acts))
            if len(sizes) > 1 and sizes[1][0] >= 2:
                lines += ' ' + lang['arch_second'].format(n=sizes[1][0], what=lang['arch_what'][sizes[1][1]])
            S.append(('b', 'both', '<div class="label lb2">%s</div><div class="title arch">%s</div><div class="sub w">%s</div>' % (
                e(lang['archetype']), e(title), e(lines))))

    hl = extra.get('highlights') or [x['title'] for x in acts if x['high']][:3]
    if hl:
        rows = ''.join('<div class="card"><span class="n">%d</span><span>%s</span></div>' % (i + 1, e(h)) for i, h in enumerate(hl[:3]))
        S.append(('ow', 'stars', '<div class="label">%s</div><div class="cards">%s</div>' % (e(lang['highlights']), rows)))
    # "stats" gives one "In numbers" slide; "stat_slides" gives one slide per group, each with its own label
    groups = [{'label': lang['numbers'], 'stats': extra['stats']}] if extra.get('stats') else []
    groups += [g for g in extra.get('stat_slides', []) if g.get('stats') or g.get('hero')]
    for g in groups:
        cells = ''.join('<div class="cell"><b>%s</b><span>%s</span></div>' % (e(s['value']), e(s['label'])) for s in g.get('stats', [])[:6])
        if g.get('hero') or g.get('bars'):
            # one big figure, up to three smaller ones, and an optional small bar chart (12 values at most)
            html = '<div class="label lb">%s</div>' % e(g.get('label') or lang['numbers'])
            heroes = (g['hero'] if isinstance(g.get('hero'), list) else [g['hero']] if g.get('hero') else [])[:2]
            html += '<div class="heroes">%s</div>' % ''.join('<div class="hero"><b>%s</b><span>%s</span></div>' % (e(h['value']), e(h['label'])) for h in heroes)
            if g.get('note'):
                html += '<div class="sub w">%s</div>' % e(g['note'])
            if g.get('stats'):
                html += '<div class="grid row3">%s</div>' % ''.join('<div class="cell"><b>%s</b><span>%s</span></div>' % (e(s['value']), e(s['label'])) for s in g['stats'][:3])
            b = g.get('bars')
            if b and b.get('values'):
                vals = b['values'][:12]; top = max(vals) or 1
                labs = b.get('labels') or lang['months'].split()
                cols = ''.join('<div class="col%s"><b>%s</b><i style="--h:%.3f"></i><span>%s</span></div>' % (
                    ' on' if v == top else '', v or '', v / top, e(labs[i] if i < len(labs) else '')) for i, v in enumerate(vals))
                html += '<div class="mini"><div class="cap">%s</div><div class="chart">%s</div></div>' % (e(b.get('caption', '')), cols)
            hb = g.get('hbars')
            if hb and hb.get('items'):
                items = hb['items'][:5]; top = max(float(x['value']) for x in items) or 1
                rows = ''.join('<div class="hbar"><span>%s</span><i><em style="width:%.1f%%"></em></i><b>%s</b></div>' % (
                    e(x['label']), float(x['value']) / top * 100, e(str(x['value']))) for x in items)
                html += '<div class="mini"><div class="cap">%s</div><div class="bars">%s</div></div>' % (e(hb.get('caption', '')), rows)
            S.append((g.get('bg') if g.get('bg') in ('bb', 'b13', 'db') else 'bb', 'circuit' if not (g.get('stats') or g.get('bars') or g.get('hbars')) else 'none', html))
            continue
        S.append(('db', 'circuit' if len(g['stats']) <= 4 else 'none', '<div class="label lb">%s</div><div class="grid">%s</div>' % (e(g.get('label') or lang['numbers']), cells)))  # six cards leave no room for the line art

    nxt = extra.get('next') or lang['next'].format(
        y='%d-%02d' % (int(a.to[:4]), (int(a.to[:4]) + 1) % 100) if kind == 'mvp' else int(a.to[:4]) + 1)
    # small line pointing to the project that made the carousel; "credit": false in extra.json removes it
    credit = ''  # the credit sits in the footer of every slide (see render)
    logo = '<img class="logo" src="%s" alt="Microsoft MVP">' % logos['bb'] if logos.get('bb') else ''
    S.append(('bb', 'stars', '<div class="title">%s</div><div class="sub w">%s</div><div class="big lb">%s</div>'
              '<div class="who"><div><b>%s</b><span>%s</span></div></div>%s%s' % (
                  e(lang['thanks']), e(extra.get('thanks') or lang['thanks_sub']), e(nxt), e(a.name), e(a.handle or ''),
                  logo, ('<div class="tm">%s</div>' % e(lang['tm']) if logo else '') + credit)))
    return S


DARK = {'bb', 'b13', 'db', 'b'}
REPO = 'github.com/allandecastro/mvp-activities'
LANG_CREDIT = {'en': 'Get yours at', 'fr': 'Le vôtre sur'}

CSS = """
@font-face{font-family:Selawik;font-weight:300;src:url(%(light)s)}
@font-face{font-family:Selawik;font-weight:400;src:url(%(regular)s)}
@font-face{font-family:Selawik;font-weight:700;src:url(%(bold)s)}
@page{size:1080px 1350px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Selawik,"Segoe UI",sans-serif;color:#fff}
.slide{position:relative;width:1080px;height:1350px;overflow:hidden;page-break-after:always;break-after:page;padding:150px 96px 150px;display:flex;flex-direction:column;justify-content:center}
.slide:last-child{page-break-after:auto;break-after:auto}
.bg-bb{background:%(bb)s}.bg-b13{background:%(b13)s}.bg-db{background:%(db)s}.bg-b{background:%(b)s}
.bg-ow{background:linear-gradient(160deg,%(ow)s 0%%,#f7eff0 55%%,%(b1)s 100%%);color:%(bb)s}
.bg-ww{background:linear-gradient(200deg,%(ww)s 0%%,#fdeee8 60%%,%(ow)s 100%%);color:%(bb)s}
.deco{position:absolute;inset:0;z-index:1}
.top,.bottom{position:absolute;left:96px;right:96px;display:flex;justify-content:space-between;align-items:center;font-size:24px;z-index:2;opacity:.8}
.top{top:64px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;font-size:20px;right:300px}
.bottom{bottom:60px;justify-content:flex-end}
.bottom.split{justify-content:flex-end;gap:44px;opacity:1}.bottom.split .pg{opacity:.8}.repo{font-size:18px;letter-spacing:.01em}.repo b{font-weight:600}
.pg{display:inline-flex;align-items:center;gap:16px;font-size:22px}
.body{position:relative;z-index:2}
.label{font-size:38px;font-weight:400;margin-bottom:16px;opacity:.85}
.lb{color:%(lb)s;opacity:1}.lb2{color:%(b1)s;opacity:1}.blue{color:%(b)s}.w{color:#fff}
.mega{font-size:330px;font-weight:700;letter-spacing:-.045em;line-height:.86}
.mega.range{font-size:250px;line-height:1;white-space:nowrap}
.huge{font-size:310px;font-weight:700;letter-spacing:-.045em;line-height:.88}
.title{font-size:120px;font-weight:700;letter-spacing:-.03em;line-height:1.02}
.big{font-size:62px;font-weight:700;letter-spacing:-.015em;line-height:1.1;margin-top:20px;max-width:880px}
.sub{font-size:36px;font-weight:300;margin-top:28px;line-height:1.35;max-width:860px;opacity:.9}
.bg-ow .sub,.bg-ww .sub{color:%(dg)s;opacity:1}
.who{margin-top:80px;display:flex;align-items:center;gap:32px}.who>div{display:flex;flex-direction:column;gap:10px}.who b{font-size:56px;font-weight:700;letter-spacing:-.01em;display:inline-flex;align-items:center;gap:20px}.who span{font-size:34px;font-weight:300;color:%(lb)s}.photo{width:168px;height:168px;border-radius:50%%;object-fit:cover;border:5px solid %(b7)s;flex:none}.flag{width:48px;height:32px;border-radius:4px;box-shadow:0 0 0 1.5px rgba(255,255,255,.35);object-fit:cover}
.cover-credit{display:inline-block;position:relative;z-index:3;margin:40px 0 0 -14px;padding:6px 14px;border-radius:8px;background:%(b13)s;font-size:19px;color:#fff}.cover-credit b{font-weight:600}
.logo{position:absolute;right:0;bottom:150px;width:420px;height:auto;z-index:2}
.slide.cover .body,.slide.outro .body{position:static}
.credit{position:absolute;left:96px;right:96px;bottom:62px;font-size:19px;z-index:3}.credit b{font-weight:600}.credit.up{bottom:150px;right:360px}.credit{white-space:nowrap}
.tm{position:absolute;left:96px;right:520px;bottom:118px;font-size:15px;line-height:1.4;opacity:.55;z-index:3}
.chips{display:flex;flex-wrap:wrap;gap:16px;margin-top:22px}
.chip{font-size:36px;font-weight:700;padding:14px 30px;border-radius:999px;border:2.5px solid %(b7)s;background:rgba(44,139,217,.14)}
.list{margin-top:52px;max-width:888px;border-top:2px solid rgba(255,255,255,.22)}
.kv{display:flex;justify-content:space-between;gap:24px;font-size:40px;padding:22px 0;border-bottom:2px solid rgba(255,255,255,.22)}.kv b{font-weight:700}
.who.withlogo span{max-width:560px;line-height:1.25}.who.withlogo.withphoto span{max-width:360px}.huge.comma+.big{margin-top:48px}.huge.mid{font-size:200px}.huge.far{font-size:230px}.cards.tight{gap:18px;margin-top:28px}.card.two{grid-template-columns:1fr;padding:22px 36px;font-size:38px}.card.two span,.card.two small,.chip.small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.card.two small{font-size:28px;font-weight:300;letter-spacing:0;color:%(dg)s}.chips.topics{max-height:424px;overflow:hidden}.big.two{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.chip.small{height:72px;line-height:43px;font-size:32px;padding:12px 26px;max-width:100%%}
.list.tight{margin-top:36px}.tight .kv{align-items:center;line-height:1.2;padding:18px 0}.tight .kv b{white-space:nowrap}.tight .kv span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.tight.one .kv span{-webkit-line-clamp:1}
.bg-ow .list,.bg-ow .kv,.bg-ww .list,.bg-ww .kv{border-color:rgba(9,31,44,.14)}
.bars{margin-top:64px;display:flex;flex-direction:column;gap:30px;max-width:888px}
.hbar{display:grid;grid-template-columns:330px 1fr 110px;align-items:center;gap:24px;font-size:34px}
.hbar i{height:24px;border-radius:12px;background:rgba(9,31,44,.08);overflow:hidden}.hbar em{display:block;height:100%%;border-radius:12px;background:%(b)s}
.hbar b{text-align:right;font-weight:700}
.chart{margin-top:80px;height:440px;display:flex;align-items:flex-end;gap:14px}
.col{flex:1;height:100%%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:12px}
.col i{flex:none;height:calc((100%% - 94px)*var(--h));width:100%%;border-radius:14px 14px 6px 6px;background:%(db)s;min-height:8px}
.col.on i{background:%(o)s}
.col b{line-height:36px;font-size:30px;font-weight:700}.col span{line-height:34px;font-size:28px;color:%(lb)s}
.title.arch{font-size:104px}
.legend{display:flex;flex-wrap:wrap;gap:28px;margin-top:26px;font-size:24px;color:%(lb)s}.legend span{display:inline-flex;align-items:center;gap:10px}.legend i{width:34px;height:12px;border-radius:6px;display:inline-block}.legend .w1{background:%(b7)s}.legend .w2{background:%(lb)s}.legend .w3{background:#fff}.legend .pk{background:%(o)s}
.tiles{margin-top:32px;display:grid;grid-template-columns:repeat(3,1fr);gap:20px}.tile{position:relative;height:200px;border-radius:24px;padding:24px 26px;background:#0f2a3a;border:2px solid #17384c;display:flex;flex-direction:column}.tile .mn{font-size:28px;color:%(lb)s}.tile b{font-size:72px;font-weight:700;line-height:1;margin-top:6px;letter-spacing:-.03em}.tile .wk{margin-top:auto;display:flex;gap:8px}.tile .wk i{flex:1;height:14px;border-radius:7px;background:#1a3c50}.tile .wk i.w1{background:%(b7)s}.tile .wk i.w2{background:%(lb)s}.tile .wk i.w3{background:#fff}.tile.on{background:%(db)s;border-color:%(b7)s}.tile.peak{background:%(b)s;border-color:%(lb)s}.tile.peak .mn{color:#fff}.tile.peak .wk i.w1,.tile.peak .wk i.w2,.tile.peak .wk i.w3{background:%(o)s}.tile.peak .wk i{background:rgba(255,255,255,.2)}.heat{margin-top:40px;display:flex;flex-direction:column;gap:6px}
.hrow{display:grid;grid-template-columns:40px repeat(31,1fr);gap:6px;align-items:center}
.hrow span{font-size:24px;color:%(lb)s}
.hrow i{display:block;aspect-ratio:1;border-radius:6px;background:#12303f}
.hrow i.na{background:transparent}.hrow i.l1{background:%(b7)s}.hrow i.l2{background:%(lb)s}.hrow i.l3{background:%(o)s}
.cards{display:flex;flex-direction:column;gap:28px;margin-top:36px}
.card{display:grid;grid-template-columns:96px 1fr;align-items:center;gap:8px;background:#fff;border-radius:28px;padding:34px 40px;font-size:44px;font-weight:700;line-height:1.18;letter-spacing:-.01em;box-shadow:0 2px 0 rgba(9,31,44,.04)}
.card .n{font-size:80px;color:%(b)s;line-height:1}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:40px}
.cell{background:rgba(255,255,255,.07);border:2px solid rgba(141,200,232,.35);border-radius:28px;padding:40px}
.heroes{display:flex;gap:72px}.heroes .hero+.hero{border-left:3px solid rgba(141,200,232,.45);padding-left:72px}.hero b{display:block;font-size:240px;font-weight:700;letter-spacing:-.05em;line-height:.95;margin-top:16px}.hero span{display:block;font-size:40px;font-weight:300;margin-top:12px;color:%(b1)s}
.row3{grid-template-columns:repeat(3,1fr);gap:24px;margin-top:56px}.row3 .cell{padding:30px 28px}.row3 .cell b{font-size:78px}.row3 .cell span{font-size:28px}
.mini .bars{margin-top:22px;gap:20px;max-width:none}.mini .hbar{grid-template-columns:400px 1fr 80px;font-size:30px;color:#fff}.mini .hbar i{background:rgba(255,255,255,.12)}.mini .hbar em{background:%(lb)s}.mini .hbar:first-child em{background:%(o)s}
.mini{margin-top:60px}.mini .cap{font-size:30px;color:%(lb)s}.mini .chart{margin-top:18px;height:250px;gap:10px}.mini .col{gap:8px}.mini .col b{font-size:24px;line-height:29px}.mini .col span{font-size:24px;line-height:29px}.mini .col i{height:calc((100%% - 74px)*var(--h))}.bg-bb .mini .col i{background:#2f6fa3}.bg-bb .mini .col.on i{background:%(o)s}
.cell b{display:block;font-size:120px;font-weight:700;letter-spacing:-.04em;line-height:1}.cell span{display:block;font-size:32px;font-weight:300;margin-top:14px;line-height:1.3;color:%(b1)s}
"""


def render(S, a, fonts, credit=True):
    pages = []
    for i, (bg, dk, body) in enumerate(S):
        last = i == len(S) - 1
        kind = 'cover' if i == 0 else ('outro' if last else '')
        dark = bg in DARK
        line = C['b7'] if dark and bg != 'b' else (C['lb'] if bg == 'b' else C['b5'])
        right = '' if last else ARROW
        top = 'MVP · Wrapped' if i == 0 or last else '%s · MVP Wrapped' % a.name
        # small project link at the bottom of the inner slides (the cover keeps the logo alone, the
        # last slide has its own "Get yours at" line)
        foot = '<span class="repo">%s <b>%s</b></span>' % (e(LANG_CREDIT[a.lang]), e(REPO)) if credit else ''
        pages.append('<section class="slide bg-%s %s">%s<div class="top"><span>%s</span></div>'
                     '<div class="body">%s</div><div class="bottom%s">%s<span class="pg">%d / %d %s</span></div></section>' % (
                         bg, kind, '' if dk == 'none' else dk if dk.startswith('<svg') else deco(dk, line), e(top), body, ' split' if foot else '', foot,
                         i + 1, len(S), right))
    css = CSS % dict(C, **fonts)
    return '<!doctype html><html lang="%s"><head><meta charset="utf-8"><title>MVP Wrapped</title><style>%s</style></head><body>%s</body></html>' % (
        a.lang, css, ''.join(pages))


def find_browser():
    env = os.environ.get('MVP_BROWSER_PATH')
    cands = [env] if env else []
    cands += [shutil.which(n) for n in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'msedge', 'brave-browser')]
    cands += ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
              '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
              '/Applications/Chromium.app/Contents/MacOS/Chromium',
              r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
              r'C:\Program Files\Microsoft\Edge\Application\msedge.exe']
    for c in cands:
        if c and os.path.exists(c):
            return c
    return None


def to_pdf(browser, html_path, pdf_path):
    with tempfile.TemporaryDirectory() as prof:
        cmd = [browser, '--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof,
               '--no-pdf-header-footer', '--print-to-pdf-no-header', '--print-to-pdf=' + os.path.abspath(pdf_path),
               '--virtual-time-budget=4000', 'file://' + os.path.abspath(html_path)]
        if hasattr(os, 'geteuid') and os.geteuid() == 0:
            cmd.insert(1, '--no-sandbox')
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    return os.path.exists(pdf_path) and os.path.getsize(pdf_path) > 0


def set_pdf_info(path, info):
    """Set the PDF properties without pypdf: blank the browser's Info dictionary in place, then
    append an incremental update that redefines it. Works on the classic xref table that Chrome and
    Edge write; returns False on anything else and leaves the file as it was."""
    import re
    try:
        data = open(path, 'rb').read()
        sx = int(re.findall(rb'startxref\s+(\d+)', data)[-1])
        if not data[sx:sx + 4] == b'xref':
            return False
        trailer = data[data.rindex(b'trailer'):]
        size = int(re.search(rb'/Size\s+(\d+)', trailer).group(1))
        root = re.search(rb'/Root\s+(\d+\s+\d+\s+R)', trailer).group(1)
        m = re.search(rb'/Info\s+(\d+)\s+0\s+R', trailer)
        num = int(m.group(1)) if m else size
        buf = bytearray(data)
        if m:  # blank the old dictionary so the browser signature is gone from the file
            sub = re.match(rb'xref\s+(\d+)\s+(\d+)\s+', data[sx:])
            first = int(sub.group(1))
            entry = sx + sub.end() + (num - first) * 20
            off = int(data[entry:entry + 10])
            start = data.index(b'<<', off)
            end = data.index(b'endobj', off)
            close = data.rindex(b'>>', start, end)
            buf[start + 2:close] = b' ' * (close - start - 2)
        hexs = lambda v: b'<FEFF' + v.encode('utf-16-be').hex().upper().encode() + b'>'
        body = b''.join(b'/' + k.encode() + b' ' + hexs(v) + b' ' for k, v in info.items())
        if not buf.endswith(b'\n'):
            buf += b'\n'
        obj_off = len(buf)
        buf += b'%d 0 obj\n<< ' % num + body + b'>>\nendobj\n'
        xref_off = len(buf)
        buf += b'xref\n%d 1\n%010d 00000 n \n' % (num, obj_off)
        buf += b'trailer\n<< /Size %d /Root %s /Info %d 0 R /Prev %d >>\nstartxref\n%d\n%%%%EOF\n' % (
            max(size, num + 1), root, num, sx, xref_off)
        open(path, 'wb').write(bytes(buf))
        return True
    except Exception:
        return False

def main():
    p = argparse.ArgumentParser()
    p.add_argument('activities')
    p.add_argument('--from', dest='frm', required=True)
    p.add_argument('--to', required=True)
    p.add_argument('--name', required=True)
    p.add_argument('--category', default='')
    p.add_argument('--handle', default='')
    p.add_argument('--extra')
    p.add_argument('--brand-kit', help="Folder of the user's MVP Program Brand Kit")
    p.add_argument('--photo', help='Profile photo (jpg/png) shown on the cover')
    p.add_argument('--country', help='Two-letter country code for the flag next to the name (FR, DE, IT...)')
    p.add_argument('--flag', help='Flag image file, for a country without a built-in flag')
    p.add_argument('--lang', default='en', choices=sorted(L))
    p.add_argument('--tz', help='Time zone of the user (e.g. Europe/Paris) to read portal dates as local days; default: this machine')
    p.add_argument('--today', help="Replace today's date (YYYY-MM-DD)")
    p.add_argument('-o', '--out', required=True)
    p.add_argument('--png', help='Also write one PNG per slide into this folder (needs pdftoppm)')
    p.add_argument('--html-only', action='store_true')
    a = p.parse_args()
    if a.today is None:
        a.today = local_day(datetime.datetime.now(datetime.timezone.utc).isoformat(), a.tz)
    for d in (a.frm, a.to, a.today):
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', d):
            sys.exit('Dates must be YYYY-MM-DD.')
    acts = load(a.activities, a.frm, a.to, a.tz, a.today)
    planned = [{'date': x['date'], 'title': x['title']} for x in load(a.activities, a.frm, a.to, a.tz) if x['date'] > a.today]
    if not acts:
        if planned:
            print(json.dumps({'activities': 0, 'after_today': planned}, indent=2))
        print('No activity between %s and %s, up to today (%s).' % (a.frm, a.to, a.today), file=sys.stderr)
        sys.exit(2)
    extra = json.load(open(a.extra, encoding='utf-8')) if a.extra else {}
    logos = {}
    for key, variant in (('b13', 'blue_13'), ('bb', 'blue_black')):
        f = find_logo(a.brand_kit, variant)
        if f:
            logos[key] = data_uri(f)
    global FLAG_FILE
    a.photo_uri = data_uri(a.photo, 'image/jpeg' if a.photo.lower().endswith(('.jpg', '.jpeg')) else 'image/png') if a.photo else None
    if a.flag:
        FLAG_FILE = data_uri(a.flag, 'image/svg+xml' if a.flag.endswith('.svg') else 'image/png')
        a.country = a.country or 'XX'
    fonts = {w: data_uri(os.path.join(FONTS, 'Selawik-%s.ttf' % w.capitalize())) for w in ('light', 'regular', 'bold')}
    S = slides_for(acts, a, extra, logos)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    html_path = os.path.splitext(a.out)[0] + '.html'
    open(html_path, 'w', encoding='utf-8').write(render(S, a, fonts, credit=extra.get('credit') is not False))
    summary = {'activities': len(acts), 'slides': len(S), 'logo': bool(logos), 'html': html_path}
    if planned:
        summary['after_today'] = planned
    if getattr(a, 'unnamed', None):
        summary['map_cities_without_name'] = a.unnamed
    if a.brand_kit and not logos:
        summary['warning'] = 'No logo PNG found in the brand kit (expected Digital/Logo/PNG */*_logo_full_color_on_blue_13.png).'
    if a.html_only:
        print(json.dumps(summary, indent=2))
        return
    browser = find_browser()
    if not browser:
        summary['error'] = 'No Chrome, Edge or Chromium found. Open the HTML in one of them and print it to PDF.'
        print(json.dumps(summary, indent=2))
        sys.exit(3)
    if not to_pdf(browser, html_path, a.out):
        sys.exit('The browser did not produce a PDF.')
    summary['pdf'] = a.out
    try:  # put the author's name in the PDF properties instead of the browser's signature
        from pypdf import PdfReader, PdfWriter
        w = PdfWriter(clone_from=PdfReader(a.out))
        w.metadata = None
        w.add_metadata({'/Title': 'MVP Wrapped %s' % year_label(a.frm, a.to), '/Author': a.name, '/Creator': a.name, '/Producer': a.name})
        with open(a.out, 'wb') as f:
            w.write(f)
    except Exception:
        if not set_pdf_info(a.out, {'Title': 'MVP Wrapped %s' % year_label(a.frm, a.to), 'Author': a.name, 'Creator': a.name, 'Producer': a.name}):
            summary['metadata'] = 'Could not set the PDF author; the file still shows the browser as creator.'
    if a.png:
        os.makedirs(a.png, exist_ok=True)
        if shutil.which('pdftoppm'):
            subprocess.run(['pdftoppm', '-scale-to-x', '1080', '-scale-to-y', '1350', '-png', a.out, os.path.join(a.png, 'slide')], check=True)
            summary['png'] = sorted(os.path.join(a.png, f) for f in os.listdir(a.png) if f.endswith('.png'))
        else:
            summary['png_error'] = 'pdftoppm not found'
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
