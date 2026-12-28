#!/usr/bin/env python3
"""Read what an MVP activity needs from GitHub links: a repository, a release, a pull request or an issue. Read only.

    python3 github_link.py URL [URL ...] [--user LOGIN]

Account: as in github_pull_requests.py (GITHUB_TOKEN or GH_TOKEN, the gh CLI, else the public API).
Public repositories only, even when the account can read private ones.

Prints JSON, one item per link: the type to suggest, the date of the contribution, the facts of GitHub,
the text to read (README, description of the release, pull request or issue), and "check": what to settle
with the user before a preview. --user is the GitHub name of the user, to tell their work from that of others.
"""
import argparse, base64, json, os, re, sys, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
for skill in ('ms-mvp-wrapped', 'ms-mvp-review-activities'):
    sys.path.insert(0, os.path.join(HERE, '..', '..', skill, 'scripts'))
from github_pull_requests import find_token, get, login  # noqa: E402
from github_contributions import MICROSOFT, OSS, issue_type, local_day, pull_type  # noqa: E402

LONG = 6000  # characters of text kept: enough to write a description of 1,000


def link(s):
    m = re.match(r'^(?:https?://)?(?:www\.)?github\.com/([A-Za-z0-9][\w-]*)/([\w.-]+?)(?:\.git)?(?:/([^?#]*))?(?:[?#].*)?$', s.strip(), re.I)
    if not m or not m[2].strip('.'):
        raise argparse.ArgumentTypeError('%r is not the link of a GitHub repository, release, pull request or issue' % s)
    repo, rest = '%s/%s' % (m[1], m[2]), (m[3] or '').strip('/')
    number = re.match(r'(?:pull|issues)/(\d+)(?:/|$)', rest)
    if number:
        return repo, 'number', number[1]
    tag = re.match(r'releases/(?:tag/(.+)|latest$)', rest)
    if tag:
        return repo, 'release', urllib.parse.unquote(tag[1]) if tag[1] else None
    if rest and rest.split('/')[0] not in ('tree', 'blob', 'releases'):
        raise argparse.ArgumentTypeError('%r: give the link of the repository, or of a release, a pull request or an issue' % s)
    return repo, 'repository', None


def cut(text):
    text = (text or '').strip()
    return text if len(text) <= LONG else text[:LONG] + ' [cut]'


def read(target, token, user):
    repo, kind, ref = target
    missing = 'GitHub shows nothing at github.com/%s%s: check the link. A private repository does not show either.'
    r = get('/repos/' + repo, token, missing % (repo, ''))
    if r.get('private'):
        sys.exit('%s is private: this script only reads public repositories.' % r['full_name'])
    repo, check = r['full_name'], []
    row = {'repository': repo, 'repository_description': r.get('description')}

    def by(name, what):
        row['author'] = name
        if not user:
            check.append('Is %s the GitHub name of the user?' % name)
        elif name.lower() != user.lower():
            check.append('%s by %s, not by %s: what was the part of the user?' % (what, name, user))

    if kind == 'number':
        x = get('/repos/%s/issues/%s' % (repo, ref), token, missing % (repo, '/issues/' + ref))
        by((x.get('user') or {}).get('login') or 'ghost', 'Opened')
        row.update(title=x['title'], url=x['html_url'], text=cut(x.get('body')))
        if x.get('pull_request') is not None:
            p = get('/repos/%s/pulls/%s' % (repo, ref), token)
            row.update(kind='pull request', type=pull_type(repo), date=local_day(p.get('merged_at')) or None,
                       facts={'opened': local_day(x['created_at']), 'merged': bool(p.get('merged_at')), 'files': p.get('changed_files'), 'commits': p.get('commits')})
            if not p.get('merged_at'):
                check.append('This pull request is not merged: it is not a contribution %s.' % ('yet' if x['state'] == 'open' else 'to log'))
            elif repo.split('/')[0].lower() == (user or '').lower():
                check.append('It is in a project of the user: log the project or its release, not each pull request.')
        else:
            row.update(kind='issue', type=issue_type(repo), date=local_day(x['created_at']),
                       facts={'state': x['state'], 'reason': x.get('state_reason'), 'comments': x.get('comments')})
            if repo.split('/')[0].lower() not in MICROSOFT:
                check.append('Not a repository of Microsoft: is it feedback for a product team?')
            if x.get('state_reason') in ('not_planned', 'duplicate'):
                check.append('Closed as %s.' % x['state_reason'].replace('_', ' '))
    elif kind == 'release':
        path = '/releases/tags/' + urllib.parse.quote(ref, safe='') if ref else '/releases/latest'
        x = get('/repos/%s%s' % (repo, path), token, missing % (repo, '/releases/' + ('tag/' + ref if ref else 'latest')))
        by(r['owner']['login'], 'Repository')
        row.update(kind='release', type=OSS, date=local_day(x.get('published_at')) or None, title=x.get('name') or x['tag_name'], url=x['html_url'], text=cut(x.get('body')),
                   facts={'tag': x['tag_name'], 'preview': bool(x.get('prerelease')), 'downloads': sum(a.get('download_count', 0) for a in x.get('assets', []))})
        check.append('Is the project already on the portal? A new version may be an update of that activity.')
    else:
        by(r['owner']['login'], 'Repository')
        readme = get('/repos/%s/readme' % repo, token, None)
        row.update(kind='repository', type=OSS, date=local_day(r['created_at']), title=r['name'], url=r['html_url'],
                   text=cut(base64.b64decode(readme.get('content') or '').decode('utf-8', 'replace')) if readme else '',
                   facts={'stars': r.get('stargazers_count'), 'language': r.get('language'), 'license': (r.get('license') or {}).get('spdx_id'),
                          'topics': r.get('topics') or [], 'homepage': r.get('homepage') or None, 'last_change': local_day(r.get('pushed_at'))})
        check.append('The date is the day the repository was created: did it become public later?')
        if r.get('fork'):
            check.append('It is a fork: log the pull requests to the original project instead.')
        if not row['text']:
            check.append('No README: ask the user what the project does.')
    row['check'] = check
    return row


def main():
    p = argparse.ArgumentParser()
    p.add_argument('links', nargs='+', type=link, metavar='URL')
    p.add_argument('--user', type=login, help='GitHub name of the user; default: the signed-in account')
    a = p.parse_args()
    token, source = find_token()
    user = a.user or (get('/user', token)['login'] if token else None)
    items = [read(x, token, user) for x in dict.fromkeys(a.links)]
    out = {'user': user, 'read_with': source, 'items': items}
    days = [x['date'] for x in items if x['date']]
    if len(items) > 1 and days:
        out['date_if_grouped'] = max(days)
    sys.stdout.reconfigure(encoding='utf-8')
    print(json.dumps(out, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
