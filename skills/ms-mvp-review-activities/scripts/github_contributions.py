#!/usr/bin/env python3
"""List the public GitHub contributions of a user in a period, and compare them with the portal. Read only.

    python3 github_contributions.py --from 2026-04-01 --to 2027-03-31 [--user LOGIN] [--own ORGANIZATION]
                                    [--portal export.json]

--portal is the file written by mvp_export_activities (format json, details true, all dates).
Account: as in github_pull_requests.py (GITHUB_TOKEN or GH_TOKEN, the gh CLI, else the public API with --user).

Prints JSON. "items" has the shape of the candidates widget, one item per repository and kind:
the repositories created, the releases of older ones, the merged pull requests to the projects of others,
and the issues opened on Microsoft repositories. "status" is:
  logged   an activity on the portal has the link of this repository, pull request or issue
  maybe    an activity has the link of the same repository, or its name in the title: compare them
  new      nothing found on the portal
Without --portal, every status is "new". Issues on other repositories are listed apart.
"""
import argparse, collections, concurrent.futures, datetime, json, os, re, sys, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'ms-mvp-wrapped', 'scripts'))
from github_pull_requests import PAGE, day, find_token, get, login, repository_of, search  # noqa: E402

OSS, DOCS, FEEDBACK = 'Open Source/Project/Sample code/Tools', 'Content Feedback and Editing', 'Product Feedback'
MICROSOFT = set('microsoft microsoftdocs microsoftlearning microsoftgraph azure azure-samples azuread dotnet powershell officedev'.split())
FEW = 30  # repositories whose releases are read without an account (GitHub allows 60 calls an hour)


def pull_type(repo):
    docs = repo.lower().startswith('microsoftdocs/') or re.search(r'(^|-)docs(-pr)?$', repo.split('/')[1].lower())
    return DOCS if docs else OSS


def issue_type(repo):
    return DOCS if repo.lower().startswith('microsoftdocs/') else FEEDBACK


def pages(path, token):
    n, rows = 1, []
    while True:
        got = get('%s%sper_page=%d&page=%d' % (path, '&' if '?' in path else '?', PAGE, n), token)
        rows += got
        if len(got) < PAGE:
            return rows
        n += 1


def texts(v):
    if isinstance(v, dict):
        v = list(v.values())
    if isinstance(v, list):
        return ' '.join(texts(x) for x in v)
    return v if isinstance(v, str) else ''


def local_day(v):
    """The day on this computer. GitHub gives times in UTC, and the portal stores a day as local midnight in UTC:
    27 May in Paris is 2026-05-26T22:00:00Z."""
    s = str(v or '')
    try:
        return datetime.datetime.fromisoformat(re.sub(r'(\.\d+)?Z$', '+00:00', s)).astimezone().date().isoformat() if s.endswith('Z') else s[:10]
    except (ValueError, OverflowError, OSError):
        return s[:10]


def read_portal(path):
    try:
        with open(path, encoding='utf-8-sig') as f:
            data = json.load(f)
    except (OSError, ValueError) as err:
        sys.exit('The portal export could not be read (%s).' % err)
    acts = data.get('activities') if isinstance(data, dict) else data
    if not isinstance(acts, list) or not all(isinstance(x, dict) for x in acts):
        sys.exit('This is not a portal export: use mvp_export_activities with the json format.')
    if acts and not any(x.get('url') for x in acts):
        sys.exit('The export has no links: export again with details=true.')
    out = []
    for x in acts:
        text = texts(x)
        repos, numbers = set(), set()
        for owner, name, n in re.findall(r'github\.com/([\w-]+)/([\w.-]+)(?:/(?:pull|issues)/(\d+))?', text, re.I):
            repo = '%s/%s' % (owner, re.sub(r'(\.git)?\.*$', '', name))
            repos.add(repo.lower())
            if n:
                numbers.add((repo.lower(), int(n)))
        for owner, name, n in re.findall(r'(?<![\w/.-])([\w-]+)/([\w.-]+)#(\d+)', text):
            repos.add(('%s/%s' % (owner, name)).lower())
            numbers.add((('%s/%s' % (owner, name)).lower(), int(n)))
        out.append({'title': str(x.get('title') or ''), 'date': local_day(x.get('date')), 'repos': repos, 'numbers': numbers})
    return out


def named(repo, title):
    """The name of the repository is in the title: "flow-linter" and "Flow Linter: checks for flows"."""
    words = [w for w in re.split(r'[^a-z0-9]+', repo.split('/')[1].lower()) if w]
    if len(''.join(words)) < 4:
        return False
    return re.search(r'(?<![a-z0-9])%s(?![a-z0-9])' % r'[^a-z0-9]*'.join(map(re.escape, words)), title.lower()) is not None


def on_portal(portal, repo):
    """(activities with the link of the repository, activities with its name in the title only)"""
    linked = [x for x in portal if repo.lower() in x['repos']]
    return linked, [x for x in portal if x not in linked and named(repo, x['title'])]


def shown(acts):
    return '; '.join('%s (%s)' % (x['title'].strip(), x['date']) for x in acts[:3])


def item(topic, kind, date, evidence, url, status, acts=(), links=None):
    row = {'topic': topic, 'type': kind, 'dateToLog': date, 'evidence': evidence, 'url': url, 'status': status}
    if acts:
        row['existing'] = shown(acts)
    if links:
        row['links'] = links
    return row


def plural(n, one):
    return '%d %s%s' % (n, one, '' if n == 1 else 's')


def own_projects(owners, frm, to, portal, token):
    repos = [r for o in owners for r in pages('/users/%s/repos?type=owner' % o, token)
             if not r.get('fork') and not r.get('private') and r['name'].lower() != r['owner']['login'].lower()]
    created = [r for r in repos if frm <= local_day(r['created_at']) <= to]
    active = [r for r in repos if local_day(r.get('pushed_at')) >= frm and local_day(r['created_at']) <= to]
    checked = bool(token) or len(active) <= FEW
    releases = {}
    if checked:
        with concurrent.futures.ThreadPoolExecutor(6) as pool:
            for r, got in zip(active, pool.map(lambda r: pages('/repos/%s/releases' % r['full_name'], token), active)):
                out = [x for x in got if not x.get('draft') and frm <= local_day(x.get('published_at')) <= to]
                if out:
                    releases[r['full_name']] = sorted(out, key=lambda x: x['published_at'])
    rows = []
    for r in created:
        linked, close = on_portal(portal, r['full_name'])
        rel = releases.get(r['full_name'])
        facts = ['repository created on %s' % local_day(r['created_at']), plural(r.get('stargazers_count', 0), 'star')]
        if rel:
            facts.append('%s, the last one on %s' % (plural(len(rel), 'release'), local_day(rel[-1]['published_at'])))
        topic = '%s: %s' % (r['name'], r['description']) if r.get('description') else r['name']
        rows.append(item(topic, OSS, local_day(r['created_at']), ', '.join(facts), r['html_url'],
                         'logged' if linked else 'maybe' if close else 'new', linked or close))
    new = {r['full_name'] for r in created}
    for repo, rel in releases.items():
        if repo in new:
            continue
        linked, close = on_portal(portal, repo)
        now = [x for x in linked if frm <= x['date'] <= to]
        last = rel[-1]
        rows.append(item('%s: %s' % (repo.split('/')[1], plural(len(rel), 'release') + ' in the period'), OSS, local_day(last['published_at']),
                         'an older repository, last version %s' % last['tag_name'], last['html_url'],
                         'logged' if now else 'maybe' if linked or close else 'new', now or linked or close))
    return rows, checked


def grouped(found, what, portal, date_of, kind_of):
    """One item per repository; what is already on the portal, by its number, is an item of its own."""
    by = collections.defaultdict(list)
    for x in found:
        by[repository_of(x)].append(x)
    rows = []
    for repo, xs in by.items():
        linked, close = on_portal(portal, repo)
        exact = {x['number']: [p for p in portal if (repo.lower(), x['number']) in p['numbers']] for x in xs}
        for done in (True, False):
            some = sorted((x for x in xs if bool(exact[x['number']]) == done), key=date_of)
            if not some:
                continue
            acts = [p for p in portal if any(p in exact[x['number']] for x in some)] if done else linked or close
            one = len(some) == 1
            path = 'pulls' if what == 'merged pull request' else 'issues'
            numbers = {x['number'] for x in some}
            facts = [repo if one else '%s to %s' % (date_of(some[0]), date_of(some[-1]))]
            refused = sum(x.get('state_reason') in ('not_planned', 'duplicate') for x in some)
            if refused:
                facts.append('%d closed as not planned or duplicate' % refused)
            rows.append(item(some[0]['title'] if one else '%s in %s' % (plural(len(numbers), what), repo), kind_of(repo), date_of(some[-1]),
                             '%s, %s' % (what if one else 'grouped, dated on the last one', ', '.join(facts)),
                             some[0]['html_url'] if one else 'https://github.com/%s/%s?%s' % (repo, path, urllib.parse.urlencode({'q': 'author:%s' % some[0]['user']['login']})),
                             'logged' if done else 'maybe' if acts else 'new', acts,
                             [{'date': date_of(x), 'title': x['title'], 'url': x['html_url']} for x in some]))
    return rows


def merge_day(x):
    return local_day((x.get('pull_request') or {}).get('merged_at') or x['closed_at'])


def in_period(query, field, day_of, a, token):
    """GitHub searches by day in UTC: ask for one more day on each side, then keep the days of this computer."""
    one = datetime.timedelta(days=1)
    return [x for x in search(query, field, a.frm - one, a.to + one, token) if str(a.frm) <= day_of(x) <= str(a.to)]


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--from', dest='frm', required=True, type=day)
    p.add_argument('--to', required=True, type=day)
    p.add_argument('--user', type=login, help='GitHub name; default: the signed-in account')
    p.add_argument('--own', action='append', default=[], type=login, help='An organization of the user (can be repeated)')
    p.add_argument('--portal', help='The json export of the portal, with details')
    a = p.parse_args()
    if a.to < a.frm:
        sys.exit('--to is before --from.')
    portal = read_portal(a.portal) if a.portal else []
    token, source = find_token()
    if not a.user and not token:
        sys.exit('No GitHub account found: give --user, or sign in with "gh auth login".')
    user = a.user or get('/user', token)['login']
    owners = list({n.lower(): n for n in [user] + a.own}.values())
    others = 'author:%s is:public %s' % (user, ' '.join('-user:' + o for o in owners))

    items, checked = own_projects(owners, str(a.frm), str(a.to), portal, token)
    pulls = in_period(others + ' is:pr is:merged', 'merged', merge_day, a, token)
    items += grouped(pulls, 'merged pull request', portal,
                     merge_day,
                     pull_type)
    issues = in_period(others + ' is:issue', 'created', lambda x: local_day(x['created_at']), a, token)
    ours = [x for x in issues if repository_of(x).split('/')[0].lower() in MICROSOFT]
    items += grouped(ours, 'issue', portal, lambda x: local_day(x['created_at']), issue_type)
    items.sort(key=lambda x: x['dateToLog'], reverse=True)
    counts = collections.Counter(x['status'] for x in items)
    sys.stdout.reconfigure(encoding='utf-8')  # titles hold any character, and the console of Windows does not take them all
    print(json.dumps({'user': user, 'from': str(a.frm), 'to': str(a.to), 'read_with': source, 'compared_with_portal': bool(a.portal),
                      'releases_checked': checked, 'counts': {k: counts[k] for k in ('new', 'maybe', 'logged')}, 'items': items,
                      'issues_on_other_projects': [{'date': local_day(x['created_at']), 'title': x['title'], 'url': x['html_url']} for x in issues if x not in ours]},
                     indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
