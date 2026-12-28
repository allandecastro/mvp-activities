// Run with: node --test tests/github-pull-requests.test.mjs   (needs python3; a local stand-in for GitHub, no account)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../skills/ms-mvp-wrapped/scripts/github_pull_requests.py', import.meta.url))

// pulls: [repository, day]. The stand-in searches like GitHub: 100 per page, never more than 1,000 results.
async function run(pulls, args = [], { token, answer, period = ['2026-01-01', '2026-12-31'] } = {}) {
  const calls = []
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    calls.push({ path: url.pathname, q: url.searchParams.get('q'), auth: req.headers.authorization })
    const send = (status, body, headers = {}) => { const zip = /gzip/.test(req.headers['accept-encoding']); res.writeHead(status, { 'content-type': 'application/json', ...(zip && { 'content-encoding': 'gzip' }), ...headers }); res.end(zip ? gzipSync(JSON.stringify(body)) : JSON.stringify(body)) }
    const special = answer?.(calls.length, url)
    if (special === 'cut') { res.writeHead(200, { 'content-length': 5000 }); res.write('{"total_count": 1'); return setTimeout(() => res.destroy(), 20) }
    if (special) return send(...special)
    if (url.pathname === '/user') return send(200, { login: 'jane' })
    const [, from, to] = url.searchParams.get('q').match(/merged:(\S+)\.\.(\S+)/)
    const found = pulls.map(([repo, day], i) => ({ repo, day, i })).filter((p) => p.day >= from && p.day <= to)
    const page = Number(url.searchParams.get('page'))
    if (page > 10) return send(422, {})
    send(200, { total_count: found.length, incomplete_results: false, items: found.slice((page - 1) * 100, page * 100)
      .map((p) => ({ html_url: `https://github.com/${p.repo}/pull/${p.i}`, repository_url: `https://api.github.com/repos/${p.repo}` })) })
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const env = { ...process.env, GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, NO_PROXY: '127.0.0.1' }
  for (const k of ['GITHUB_TOKEN', 'GH_TOKEN']) delete env[k]
  if (token) env.GITHUB_TOKEN = token
  const child = spawn('python3', [SCRIPT, '--from', period[0], '--to', period[1], ...args], { env })
  let out = '', error = ''
  child.stdout.on('data', (d) => { out += d })
  child.stderr.on('data', (d) => { error += d })
  const status = await new Promise((ok) => child.on('close', ok))
  await new Promise((ok) => server.close(ok))
  return { status, error, out, calls, data: status ? null : JSON.parse(out) }
}
const many = (n, repo, day) => Array.from({ length: n }, () => [repo, day])

test('own projects and those of others are counted apart, largest first', async () => {
  const { data, calls } = await run([...many(2, 'contoso/tools', '2026-03-01'), ...many(3, 'fabrikam/docs', '2026-04-01'), ...many(4, 'Jane/app', '2026-05-01'), ['adatum/kit', '2026-06-01'], ['contoso/tools', '2025-12-31']],
    ['--user', 'jane', '--own', 'Adatum'])
  assert.deepEqual(data.others, { merged: 5, projects: [{ project: 'docs', repository: 'fabrikam/docs', merged: 3 }, { project: 'tools', repository: 'contoso/tools', merged: 2 }] })
  assert.deepEqual(data.own, { merged: 5, projects: [{ project: 'app', repository: 'Jane/app', merged: 4 }, { project: 'kit', repository: 'adatum/kit', merged: 1 }] })
  assert.equal(data.read_with, 'public')
  assert.equal(calls[0].auth, undefined)
  assert.match(calls[0].q, /^author:jane is:pr is:public is:merged merged:2026-01-01\.\.2026-12-31$/)
})

test('two repositories with the same name keep their owner', async () => {
  const { data } = await run([['contoso/docs', '2026-03-01'], ['fabrikam/docs', '2026-03-01']], ['--user', 'jane'])
  assert.deepEqual(data.others.projects.map((x) => x.project), ['contoso/docs', 'fabrikam/docs'])
})

test('more than 1,000 pull requests are all counted, once', async () => {
  const pulls = [...many(700, 'contoso/tools', '2026-02-10'), ...many(1, 'contoso/tools', '2026-07-02'), ...many(1, 'contoso/tools', '2026-07-03'), ...many(650, 'fabrikam/docs', '2026-11-20')]
  const { data } = await run(pulls, ['--user', 'jane'])
  assert.deepEqual(data.others.projects.map((x) => x.merged), [702, 650])
  assert.match((await run(many(1001, 'contoso/tools', '2026-02-10'), ['--user', 'jane'])).error, /merged on 2026-02-10/)
})

test('the token is used, never printed, and gives the account', async () => {
  const r = await run([['contoso/tools', '2026-03-01']], [], { token: `t-${'x'.repeat(12)}` })
  assert.equal(r.data.user, 'jane')
  assert.equal(r.data.read_with, 'token')
  assert.ok(r.calls.every((c) => c.auth === `Bearer t-${'x'.repeat(12)}`))
  assert.ok(!(r.out + r.error).includes('xxxxxxxxxxxx'))
})

test('an incomplete list or an error stops the script: no number rather than a wrong one', async () => {
  const pulls = [['contoso/tools', '2026-03-01']], user = ['--user', 'jane']
  const stop = async (answer, args = user) => { const r = await run(pulls, args, { answer }); assert.notEqual(r.status, 0); assert.equal(r.out, ''); return r.error }
  assert.match(await stop(() => [200, { total_count: 1, incomplete_results: true, items: [] }]), /incomplete list/)
  assert.match(await stop(() => [200, { total_count: 5, incomplete_results: false, items: [] }]), /announced 5 results and gave 0/)
  assert.match(await stop(() => [401, {}]), /refused the token/)
  assert.match(await stop(() => [422, {}]), /does not know this name/)
  assert.match(await stop(() => [403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3000) }]), /refuses more calls/)
  assert.match(await stop(() => [500, {}]), /HTTP 500/)
  assert.match(await stop(null, []), /No GitHub account found/)
  assert.match(await stop(null, ['--user', 'jane is:open']), /is not a GitHub name/)
  assert.match((await run(pulls, user, { period: ['2026-12-31', '2026-01-01'] })).error, /before --from/)
  assert.match((await run(pulls, user, { period: ['2026-02-30', '2026-12-31'] })).error, /is not a date/)
})

test('when GitHub asks to wait a little, the script waits and goes on', async () => {
  const r = await run([['contoso/tools', '2026-03-01']], ['--user', 'jane'], { answer: (n) => n === 1 && [429, {}, { 'retry-after': '1' }] })
  assert.equal(r.data.others.merged, 1)
  assert.equal(r.calls.length, 2)
})

test('an answer cut on the way or a busy GitHub: asked again, then a clear message', async () => {
  const pulls = [['contoso/tools', '2026-03-01']], user = ['--user', 'jane']
  for (const problem of ['cut', [503, {}]]) {
    const once = await run(pulls, user, { answer: (n) => n === 1 && problem })
    assert.equal(once.data?.others.merged, 1, once.error)
    const always = await run(pulls, user, { answer: () => problem })
    assert.equal(always.calls.length, 3)
    assert.match(always.error, /^GitHub (could not be reached|answered with an error)/)
    assert.equal(always.out, '')
  }
})
