// Run with: node --test tests/github-contributions.test.mjs   (needs python3; a local stand-in for GitHub, no account)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../skills/ms-mvp-review-activities/scripts/github_contributions.py', import.meta.url))
const repo = (full_name, created, more = {}) => ({ full_name, name: full_name.split('/')[1], owner: { login: full_name.split('/')[0] }, html_url: `https://github.com/${full_name}`,
  created_at: `${created}T10:00:00Z`, pushed_at: '2026-11-01T10:00:00Z', stargazers_count: 2, description: null, ...more })
const entry = (name, number, title, day, more = {}) => ({ number, title, user: { login: 'jane' }, repository_url: `https://api.github.com/repos/${name}`, created_at: `${day}T10:00:00Z`, closed_at: `${day}T10:00:00Z`, ...more })
const pull = (name, number, title, day) => ({ ...entry(name, number, title, day), html_url: `https://github.com/${name}/pull/${number}`, pull_request: { merged_at: `${day}T10:00:00Z` } })
const issue = (name, number, title, day, more) => ({ ...entry(name, number, title, day, more), html_url: `https://github.com/${name}/issues/${number}` })

async function run({ repos = {}, releases = {}, pulls = [], issues = [], portal, args = ['--user', 'jane'], token, fail } = {}) {
  const calls = []
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x'), q = url.searchParams.get('q')
    calls.push({ path: url.pathname, q })
    const page = Number(url.searchParams.get('page')), part = (list) => list.slice((page - 1) * 100, page * 100)
    const send = (body) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
    if (fail?.[0] === url.pathname) { res.writeHead(fail[1]); return res.end('{}') }
    if (url.pathname === '/user') return send({ login: 'jane' })
    if (q) { const all = q.includes('is:pr') ? pulls : issues; return send({ total_count: all.length, incomplete_results: false, items: part(all) }) }
    const [, kind, a, b] = url.pathname.split('/')
    send(part((kind === 'users' ? repos[a] : releases[`${a}/${b}`]) ?? []))
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const dir = mkdtempSync(join(tmpdir(), 'mvp-'))
  const more = []
  if (portal !== undefined) { writeFileSync(join(dir, 'p.json'), typeof portal === 'string' ? portal : JSON.stringify(portal)); more.push('--portal', join(dir, 'p.json')) }
  const env = { ...process.env, TZ: 'Europe/Paris', PYTHONIOENCODING: 'ascii', GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, NO_PROXY: '127.0.0.1' }
  for (const k of ['GITHUB_TOKEN', 'GH_TOKEN']) delete env[k]
  if (token) env.GITHUB_TOKEN = token
  const child = spawn('python3', [SCRIPT, '--from', '2026-01-01', '--to', '2026-12-31', ...args, ...more], { env })
  let out = '', error = ''
  child.stdout.setEncoding('utf8').on('data', (d) => { out += d })
  child.stderr.on('data', (d) => { error += d })
  const status = await new Promise((ok) => child.on('close', ok))
  await new Promise((ok) => server.close(ok))
  rmSync(dir, { recursive: true, force: true })
  return { status, error, calls, data: status ? null : JSON.parse(out) }
}
const statuses = (data) => Object.fromEntries(data.items.map((x) => [x.topic, x.status]))

test('repositories: created in the period, without forks, private ones and the profile page', async () => {
  const { data, calls } = await run({ args: ['--user', 'jane', '--own', 'Adatum'], repos: {
    jane: [repo('jane/flow-linter', '2026-03-02', { description: 'Checks for flows' }), repo('jane/old', '2025-03-02'), repo('jane/copy', '2026-03-02', { fork: true }),
      repo('jane/secret', '2026-03-02', { private: true }), repo('jane/jane', '2026-03-02')],
    Adatum: [repo('Adatum/kit', '2026-04-02')] } })
  assert.deepEqual(data.items.map((x) => [x.topic, x.dateToLog, x.status]), [['kit', '2026-04-02', 'new'], ['flow-linter: Checks for flows', '2026-03-02', 'new']])
  assert.equal(data.compared_with_portal, false)
  const q = calls.filter((c) => c.q).map((c) => c.q)
  assert.equal(q.length, 2)
  for (const x of q) assert.match(x, /^author:jane is:public -user:jane -user:Adatum /)
})

test('a repository is logged with its link, to compare with its name, new otherwise', async () => {
  const names = ['flow-linter', 'flow', 'seed', 'color-checker', 'app']
  const { data } = await run({ repos: { jane: names.map((n) => repo(`jane/${n}`, '2026-03-02')) }, portal: [
    { title: 'A tool', date: '2026-03-02', url: 'https://github.com/Jane/Flow-Linter/' },
    { title: 'A talk', date: '2026-05-26T22:00:00Z', url: 'https://example.com', privateDescription: 'Demo: https://github.com/jane/seed.git.' },
    { title: 'Color Checker: contrast for an app', date: '2026-04-01', url: 'https://example.com' }] })
  assert.deepEqual(statuses(data), { 'flow-linter': 'logged', flow: 'new', seed: 'logged', 'color-checker': 'maybe', app: 'new' })
  // Python on Windows does not read TZ: the day is then the one of the computer
  assert.match(data.items.find((x) => x.topic === 'seed').existing, process.platform === 'win32' ? /^A talk \(2026-05-2[67]\)$/ : /^A talk \(2026-05-27\)$/)
  assert.deepEqual(data.counts, { new: 2, maybe: 1, logged: 2 })
})

test('releases of an older repository: compared with the activities of the period', async () => {
  const release = (tag_name, day, more) => ({ tag_name, published_at: `${day}T10:00:00Z`, html_url: `https://github.com/x/releases/${tag_name}`, ...more })
  const names = ['one', 'two', 'three']
  const { data } = await run({ repos: { jane: names.map((n) => repo(`jane/${n}`, '2025-03-02')) },
    releases: { 'jane/one': [release('v3', '2027-01-02'), release('v2', '2026-06-02'), release('v1', '2026-05-02'), release('v0', '2025-05-02'), release('v4', '2026-07-02', { draft: true })],
      'jane/two': [release('v1', '2026-05-03')], 'jane/three': [release('v1', '2026-05-04')] },
    portal: [{ title: 'x', date: '2025-03-02', url: 'https://github.com/jane/one' }, { title: 'y', date: '2026-05-03', url: 'https://github.com/jane/two' }] })
  assert.deepEqual(data.items.map((x) => [x.topic, x.dateToLog, x.status]), [['one: 2 releases in the period', '2026-06-02', 'maybe'],
    ['three: 1 release in the period', '2026-05-04', 'new'], ['two: 1 release in the period', '2026-05-03', 'logged']])
})

test('pull requests and issues: grouped per repository, those on the portal apart', async () => {
  const { data } = await run({
    pulls: [pull('contoso/tools', 1, 'Add a check', '2026-02-01'), pull('contoso/tools', 2, 'Fix a check', '2026-03-01'), pull('contoso/tools', 3, 'Faster', '2026-04-01'), pull('MicrosoftDocs/some-docs', 9, 'Fix a sample', '2026-05-01')],
    issues: [issue('microsoft/tool', 5, 'It stops', '2026-06-01'), issue('microsoft/tool', 6, 'Idea', '2026-06-02', { state_reason: 'not_planned' }), issue('fabrikam/app', 7, 'Thanks', '2026-06-03')],
    portal: [{ title: 'A check for the tools', date: '2026-02-01', url: 'https://github.com/contoso/tools/pull/1' }, { title: 'Bug', date: '2026-06-01', url: 'https://example.com', description: 'See microsoft/tool#5' }] })
  assert.deepEqual(data.items.map((x) => [x.topic, x.type.split('/')[0], x.dateToLog, x.status, x.links.length]), [
    ['Idea', 'Product Feedback', '2026-06-02', 'maybe', 1], ['It stops', 'Product Feedback', '2026-06-01', 'logged', 1],
    ['Fix a sample', 'Content Feedback and Editing', '2026-05-01', 'new', 1],
    ['2 merged pull requests in contoso/tools', 'Open Source', '2026-04-01', 'maybe', 2], ['Add a check', 'Open Source', '2026-02-01', 'logged', 1]])
  assert.match(data.items[0].evidence, /1 closed as not planned or duplicate/)
  assert.deepEqual(data.issues_on_other_projects.map((x) => x.title), ['Thanks'])
})

test('without an account, the releases of many repositories are not read, and it is said', async () => {
  const repos = { jane: Array.from({ length: 101 }, (_, i) => repo(`jane/r${i}`, '2026-03-02')) }
  const few = await run({ repos })
  assert.equal(few.data.releases_checked, false)
  assert.equal(few.data.items.length, 101)
  assert.ok(!few.calls.some((c) => c.path.endsWith('/releases')))
  const all = await run({ repos, args: [], token: 't' })
  assert.equal(all.data.releases_checked, true)
  assert.equal(all.calls.filter((c) => c.path.endsWith('/releases')).length, 101)
})

test('a file that is not a full export is refused', async () => {
  assert.match((await run({ portal: 'date;title' })).error, /could not be read/)
  assert.match((await run({ portal: { rows: [] } })).error, /not a portal export/)
  assert.match((await run({ portal: [{ title: 'x', date: '2026-01-01' }] })).error, /details=true/)
  assert.equal((await run({ portal: [] })).status, 0)
})

test('titles with any character, on a console that does not take them', async () => {
  const { data } = await run({ repos: { jane: [repo('jane/tool', '2026-03-02', { description: 'Café — 🚀' })] } })
  assert.equal(data.items[0].topic, 'tool: Café — 🚀')
})

test('an error on one repository or an unknown name stops the script', async () => {
  const repos = { jane: [repo('jane/one', '2026-03-02'), repo('jane/two', '2026-03-02')] }
  const broken = await run({ repos, fail: ['/repos/jane/two/releases', 500] })
  assert.notEqual(broken.status, 0)
  assert.match(broken.error, /HTTP 500/)
  assert.match((await run({ repos, fail: ['/users/jane/repos', 404] })).error, /does not know this name/)
})

// Python on Windows does not read TZ: it uses the time zone of the computer
test('days are those of the user, at both ends of the period too', { skip: process.platform === 'win32' }, async () => {
  const at = (n, time) => { const x = pull(`contoso/t${n}`, n, `P${n}`, '2026-01-01'); x.pull_request.merged_at = time; return x }
  const { data, calls } = await run({ pulls: [at(1, '2025-12-31T22:30:00Z'), at(2, '2025-12-31T23:30:00Z'), at(3, '2026-06-09T22:30:00Z'), at(4, '2026-12-31T22:30:00Z'), at(5, '2026-12-31T23:30:00Z')] })
  assert.deepEqual(data.items.map((x) => [x.topic, x.dateToLog]), [['P4', '2026-12-31'], ['P3', '2026-06-10'], ['P2', '2026-01-01']])
  assert.match(calls.find((c) => c.q?.includes('is:pr')).q, /merged:2025-12-31\.\.2027-01-01$/)
})
