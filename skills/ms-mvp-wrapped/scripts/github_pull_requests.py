#!/usr/bin/env python3
"""Count the public pull requests of a GitHub user merged in a period, per repository. Read only.

    python3 github_pull_requests.py --from 2026-01-01 --to 2026-12-31 [--user LOGIN] [--own ORGANIZATION]

Account: GITHUB_TOKEN or GH_TOKEN, else the gh CLI when it is signed in, else the public API without an
account (--user is then required, and GitHub allows fewer calls). The token is never printed.

Prints JSON: the pull requests to the repositories of others, and apart those to the user's own ones
(their account, and each --own organization). "project" and "merged" can go as they are in the
"pull_requests" list of extra.json.
"""
import argparse, collections, datetime, gzip, json, os, re, shutil, subprocess, sys, time
import http.client, zlib, urllib.error, urllib.parse, urllib.request

GITHUB = 'https://api.github.com'
API = (os.environ.get('GITHUB_API_URL') or GITHUB).rstrip('/')
PAGE, MOST = 100, 1000  # GitHub gives the first 1,000 results of a search, never more


def find_token():
    token = os.environ.get('GITHUB_TOKEN') or os.environ.get('GH_TOKEN')
    if token:
        return token, 'token'
    if API == GITHUB and shutil.which('gh'):  # the token of gh is for github.com only
        try:
            r = subprocess.run(['gh', 'auth', 'token', '--hostname', 'github.com'], capture_output=True, text=True, timeout=10)
            if r.returncode == 0 and r.stdout.strip():
                return r.stdout.strip(), 'gh'
        except (OSError, subprocess.SubprocessError):
            pass
    return None, 'public'


UNKNOWN = 'GitHub does not know this name, or does not show it in its search: check --user and --own.'


def get(path, token, unknown=UNKNOWN):
    headers = {'User-Agent': 'mvp-activities', 'Accept': 'application/vnd.github+json', 'Accept-Encoding': 'gzip'}  # ten times less to download
    if token:
        headers['Authorization'] = 'Bearer ' + token
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(API + path, headers=headers), timeout=30) as r:
                body = r.read()
                return json.loads((gzip.decompress(body) if r.headers.get('Content-Encoding') == 'gzip' else body).decode('utf-8'))
        except urllib.error.HTTPError as err:
            wait = err.headers.get('Retry-After')
            if not wait and err.headers.get('X-RateLimit-Remaining') == '0':
                wait = int(err.headers.get('X-RateLimit-Reset') or 0) - time.time() + 1
            if err.code in (403, 429) and wait is not None and float(wait) <= 90 and attempt < 3:
                wait = max(1, float(wait))
                print('GitHub asks to wait %d seconds...' % wait, file=sys.stderr)
                time.sleep(wait)
                continue
            if err.code in (502, 503, 504) and attempt < 2:
                time.sleep(1 + attempt)
                continue
            if err.code == 401:
                sys.exit('GitHub refused the token: sign in again with "gh auth login", or check GITHUB_TOKEN.')
            if err.code in (404, 422):
                if unknown is None:  # the caller can do without it
                    return None
                sys.exit(unknown)
            if err.code in (403, 429):
                sys.exit('GitHub refuses more calls for now: try again later, or sign in with "gh auth login" for a higher limit.')
            sys.exit('GitHub answered with an error (HTTP %d).' % err.code)
        except (urllib.error.URLError, OSError, http.client.HTTPException, EOFError, zlib.error, ValueError) as err:  # no answer, or cut on the way
            if attempt < 2:
                time.sleep(1 + attempt)
                continue
            sys.exit('GitHub could not be reached (%s).' % getattr(err, 'reason', err))


def search(query, field, frm, to, token):
    """Every result of a search between two days, as GitHub gives them. A long list is cut in two periods."""
    def page(n):
        q = '%s %s:%s..%s' % (query, field, frm, to)
        r = get('/search/issues?' + urllib.parse.urlencode({'q': q, 'per_page': PAGE, 'page': n, 'sort': 'created', 'order': 'asc'}), token)
        if r.get('incomplete_results'):
            sys.exit('GitHub gave an incomplete list. Try again in a moment.')
        return r

    first = page(1)
    total = first['total_count']
    if total > MOST:
        if frm == to:
            sys.exit('More than %d results %s on %s: GitHub does not give them all.' % (MOST, field, frm))
        half = frm + (to - frm) // 2
        return search(query, field, frm, half, token) + search(query, field, half + datetime.timedelta(days=1), to, token)
    items = first['items']
    for n in range(2, (total + PAGE - 1) // PAGE + 1):
        items += page(n)['items']
    if len({x['html_url'] for x in items}) != total:
        sys.exit('GitHub announced %d results and gave %d. Try again in a moment.' % (total, len(items)))
    return items


def repository_of(item):
    return '/'.join(item['repository_url'].split('/')[-2:])


def day(s):
    try:
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', s):
            raise ValueError
        return datetime.date(*map(int, s.split('-')))
    except ValueError:
        raise argparse.ArgumentTypeError('%r is not a date (YYYY-MM-DD)' % s)


def login(s):
    if not re.match(r'^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,99})$', s):  # nothing that could change the search
        raise argparse.ArgumentTypeError('%r is not a GitHub name' % s)
    return s


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--from', dest='frm', required=True, type=day)
    p.add_argument('--to', required=True, type=day)
    p.add_argument('--user', type=login, help='GitHub name; default: the signed-in account')
    p.add_argument('--own', action='append', default=[], type=login, help='An organization to count with their own repositories (can be repeated)')
    a = p.parse_args()
    if a.to < a.frm:
        sys.exit('--to is before --from.')
    token, source = find_token()
    if not a.user and not token:
        sys.exit('No GitHub account found: give --user, or sign in with "gh auth login".')
    user = a.user or get('/user', token)['login']
    counts = collections.Counter(repository_of(x) for x in search('author:%s is:pr is:public is:merged' % user, 'merged', a.frm, a.to, token))
    mine = {n.lower() for n in [user] + a.own}
    names = collections.Counter(r.split('/')[1].lower() for r in counts)

    def rows(own):
        return [{'project': r.split('/')[1] if names[r.split('/')[1].lower()] == 1 else r, 'repository': r, 'merged': n}
                for r, n in sorted(counts.items(), key=lambda x: (-x[1], x[0].lower())) if (r.split('/')[0].lower() in mine) == own]
    others, own = rows(False), rows(True)
    print(json.dumps({'user': user, 'from': str(a.frm), 'to': str(a.to), 'read_with': source,
                      'others': {'merged': sum(x['merged'] for x in others), 'projects': others},
                      'own': {'merged': sum(x['merged'] for x in own), 'projects': own}}, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
