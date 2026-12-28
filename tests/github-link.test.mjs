// Run with: node --test tests/github-link.test.mjs   (needs python3; a local stand-in for GitHub, no account)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../skills/ms-mvp-log-activity/scripts/github_link.py', import.meta.url))
const repo = (full_name, more = {}) => ({ full_name, name: full_name.split('/')[1], owner: { login: full_name.split('/')[0] }, html_url: `https://github.com/${full_name}`,
  description: 'A tool', created_at: '2026-03-02T10:00:00Z', pushed_at: '2026-04-02T10:00:00Z', stargazers_count: 7, language: 'Python', license: { spdx_id: 'MIT' }, topics: ['a'], ...more })
const item = (name, kind, number, more = {}) => ({ number, title: `Number ${number}`, user: { login: 'jane' }, html_url: `https://github.com/${name}/${kind}/${number}`, state: 'closed',
  created_at: '2026-05-01T10:00:00Z', body: 'Why', comments: 2, ...(kind === 'pull' && { pull_request: {} }), ...more })

// answers: { path: body }. A path that is not there is a 404, as on GitHub.
async function run(answers, args, token) {
  const calls = []
  const server = createServer((req, res) => {
    calls.push(req.url)
    const body = req.url === '/user' ? { login: 'jane' } : answers[req.url]
    res.writeHead(body ? 200 : 404, { 'content-type': 'application/json' })
    res.end(JSON.stringify(body ?? {}))
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const env = { ...process.env, TZ: 'Europe/Paris', PYTHONIOENCODING: 'ascii', GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, NO_PROXY: '127.0.0.1' }
  for (const k of ['GITHUB_TOKEN', 'GH_TOKEN']) delete env[k]
  if (token) env.GITHUB_TOKEN = token
  const child = spawn('python3', [SCRIPT, ...args], { env })
  let out = '', error = ''
  child.stdout.setEncoding('utf8').on('data', (d) => { out += d })
  child.stderr.on('data', (d) => { error += d })
  const status = await new Promise((ok) => child.on('close', ok))
  await new Promise((ok) => server.close(ok))
  return { status, error, out, calls, data: out ? JSON.parse(out) : null }
}
const JANE = ['--user', 'jane']

test('a repository: every form of its link, its facts and its README', async () => {
  const readme = '# Tool — 🚀\n' + 'x'.repeat(7000)
  const answers = { '/repos/jane/my.tool': repo('jane/my.tool'), '/repos/jane/my.tool/readme': { content: Buffer.from(readme).toString('base64') } }
  for (const url of ['https://github.com/jane/my.tool', 'github.com/jane/my.tool/', 'https://www.github.com/jane/my.tool.git', 'https://github.com/jane/my.tool/tree/main/src?tab=readme#top']) {
    const { data, error } = await run(answers, [url, ...JANE])
    assert.ok(data, `${url} ${error}`)
    const [x] = data.items
    assert.deepEqual([x.kind, x.type, x.date, x.author], ['repository', 'Open Source/Project/Sample code/Tools', '2026-03-02', 'jane'])
    assert.equal(x.facts.stars, 7)
    assert.match(x.text, /^# Tool — 🚀\nx+ \[cut\]$/)
    assert.equal(x.check.length, 1)
  }
})

test('a repository without README, a fork, or of someone else: said, not hidden', async () => {
  const { data } = await run({ '/repos/contoso/tool': repo('contoso/tool', { fork: true, description: null }) }, ['https://github.com/contoso/tool', ...JANE])
  assert.match(data.items[0].check.join('\n'), /by contoso, not by jane[^]*is a fork[^]*No README/)
  const unknown = await run({ '/repos/jane/tool': repo('jane/tool') }, ['https://github.com/jane/tool'])
  assert.equal(unknown.data.user, null)
  assert.match(unknown.data.items[0].check[0], /Is jane the GitHub name of the user/)
  assert.equal((await run({ '/repos/jane/tool': repo('jane/tool') }, ['https://github.com/jane/tool'], 't')).data.user, 'jane')
})

test('pull requests: the day of the merge, and a warning when there is none', async () => {
  const answers = { '/repos/contoso/tools': repo('contoso/tools'), '/repos/MicrosoftDocs/some-docs': repo('MicrosoftDocs/some-docs'), '/repos/jane/app': repo('jane/app'),
    '/repos/contoso/tools/issues/1': item('contoso/tools', 'pull', 1), '/repos/contoso/tools/pulls/1': { merged_at: '2026-05-09T10:00:00Z', changed_files: 3, commits: 2 },
    '/repos/contoso/tools/issues/2': item('contoso/tools', 'pull', 2), '/repos/contoso/tools/pulls/2': { merged_at: null },
    '/repos/MicrosoftDocs/some-docs/issues/3': item('MicrosoftDocs/some-docs', 'pull', 3, { user: { login: 'sam' } }), '/repos/MicrosoftDocs/some-docs/pulls/3': { merged_at: '2026-05-07T10:00:00Z' },
    '/repos/jane/app/issues/4': item('jane/app', 'pull', 4), '/repos/jane/app/pulls/4': { merged_at: '2026-05-08T10:00:00Z' } }
  const { data } = await run(answers, ['https://github.com/contoso/tools/pull/1/files', 'https://github.com/contoso/tools/pull/2', 'https://github.com/MicrosoftDocs/some-docs/pull/3',
    'https://github.com/jane/app/pull/4', 'https://github.com/contoso/tools/pull/1', ...JANE])
  assert.deepEqual(data.items.map((x) => [x.date, x.type.split('/')[0], x.check.length]), [['2026-05-09', 'Open Source', 0], [null, 'Open Source', 1], ['2026-05-07', 'Content Feedback and Editing', 1], ['2026-05-08', 'Open Source', 1]])
  assert.match(data.items[1].check[0], /not merged/)
  assert.match(data.items[2].check[0], /by sam, not by jane/)
  assert.match(data.items[3].check[0], /project of the user/)
  assert.equal(data.date_if_grouped, '2026-05-09')
})

test('issues and releases', async () => {
  const release = (tag_name) => ({ tag_name, name: null, published_at: '2026-06-01T10:00:00Z', html_url: 'https://github.com/x', body: null, assets: [{ download_count: 4 }, { download_count: 5 }] })
  const answers = { '/repos/microsoft/tool': repo('microsoft/tool'), '/repos/microsoft/tool/issues/5': item('microsoft/tool', 'issues', 5, { state_reason: 'not_planned' }), '/repos/fabrikam/app': repo('fabrikam/app'),
    '/repos/fabrikam/app/issues/6': item('fabrikam/app', 'issues', 6), '/repos/jane/tool': repo('jane/tool'), '/repos/jane/tool/releases/tags/cli%2Fv1': release('cli/v1'), '/repos/jane/tool/releases/latest': release('v2') }
  const { data } = await run(answers, ['https://github.com/microsoft/tool/issues/5#issuecomment-1', 'https://github.com/fabrikam/app/issues/6', 'https://github.com/jane/tool/releases/tag/cli%2Fv1', 'https://github.com/jane/tool/releases/latest', ...JANE])
  assert.deepEqual(data.items.map((x) => [x.kind, x.type.split('/')[0], x.title]), [['issue', 'Product Feedback', 'Number 5'], ['issue', 'Product Feedback', 'Number 6'], ['release', 'Open Source', 'cli/v1'], ['release', 'Open Source', 'v2']])
  assert.match(data.items[0].check[0], /not planned/)
  assert.match(data.items[1].check[0], /Not a repository of Microsoft/)
  assert.equal(data.items[2].facts.downloads, 9)
})

test('private, missing or other links stop the script, without anything on the output', async () => {
  const secret = await run({ '/repos/jane/secret': repo('jane/secret', { private: true, description: 'hidden words' }) }, ['https://github.com/jane/secret'], 't')
  assert.match(secret.error, /is private/)
  assert.ok(!(secret.out + secret.error).includes('hidden words'))
  assert.equal(secret.calls.length, 2)
  assert.match((await run({}, ['https://github.com/jane/none', ...JANE])).error, /shows nothing at github.com\/jane\/none/)
  assert.match((await run({ '/repos/jane/tool': repo('jane/tool') }, ['https://github.com/jane/tool/issues/9', ...JANE])).error, /shows nothing at github.com\/jane\/tool\/issues\/9/)
  for (const url of ['https://example.com/github.com/a/b', 'https://github.com/jane', 'https://github.com/jane/..', 'https://github.com/jane/tool/wiki', 'https://github.com.example.com/a/b']) {
    const r = await run({}, [url])
    assert.notEqual(r.status, 0, url)
    assert.equal(r.calls.length, 0, url)
    assert.equal(r.out, '')
  }
})

// Python on Windows does not read TZ: it uses the time zone of the computer
test('a merge late in the evening is dated on the day of the user, and a deleted account is said', { skip: process.platform === 'win32' }, async () => {
  const answers = { '/repos/contoso/tools': repo('contoso/tools'), '/repos/contoso/tools/issues/1': item('contoso/tools', 'pull', 1, { user: null }), '/repos/contoso/tools/pulls/1': { merged_at: '2026-06-09T22:30:00Z' } }
  const { data, error } = await run(answers, ['https://github.com/contoso/tools/pull/1', ...JANE])
  assert.equal(data?.items[0].date, '2026-06-10', error)
  assert.match(data.items[0].check[0], /by ghost, not by jane/)
})
