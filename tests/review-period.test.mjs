// Run with: node --test tests/review-period.test.mjs   (needs Node 20+ and python3, no dependencies)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const SCRIPT = path('skills/ms-mvp-review-activities/scripts/review_period.py')

const run = (...args) => spawnSync('python3', [SCRIPT, ...args], { encoding: 'utf8' })
function range(...args) {
  const r = run(...args)
  assert.equal(r.status, 0, r.stderr)
  const { from, to } = JSON.parse(r.stdout)
  return [from, to]
}

test('named periods, current and historical', () => {
  assert.deepEqual(range('2026-2027'), ['2026-04-01', '2027-03-31'])
  assert.deepEqual(range('2026-27'), ['2026-04-01', '2027-03-31'])
  assert.deepEqual(range('2019-2020'), ['2019-04-01', '2020-03-31'])
})

test('current and previous switch on 1 April', () => {
  assert.deepEqual(range('current', '--today', '2027-03-31'), ['2026-04-01', '2027-03-31'])
  assert.deepEqual(range('current', '--today', '2027-04-01'), ['2027-04-01', '2028-03-31'])
  assert.deepEqual(range('previous', '--today', '2026-12-27'), ['2025-04-01', '2026-03-31'])
})

test('the resolved period is labelled for the report', () => {
  const r = JSON.parse(run('2026-2027').stdout)
  assert.equal(r.kind, 'mvp-period')
  assert.equal(r.label, 'MVP contribution period 2026-2027 (2026-04-01 to 2027-03-31)')
})

test('explicit ranges, with today as the default end', () => {
  assert.deepEqual(range('--from', '2026-04-01', '--to', '2026-09-30'), ['2026-04-01', '2026-09-30'])
  assert.deepEqual(range('--from', '2026-04-01', '--to', '2026-04-01'), ['2026-04-01', '2026-04-01'])
  assert.deepEqual(range('--from', '2026-04-01', '--today', '2026-12-27'), ['2026-04-01', '2026-12-27'])
})

test('no period keeps the rolling 12 months', () => {
  assert.deepEqual(range('--today', '2026-12-27'), ['2025-12-27', '2026-12-27'])
})

test('leap years', () => {
  assert.deepEqual(range('--from', '2028-02-29', '--to', '2028-02-29'), ['2028-02-29', '2028-02-29'])
  assert.deepEqual(range('current', '--today', '2028-02-29'), ['2027-04-01', '2028-03-31'])
  assert.deepEqual(range('--today', '2028-02-29'), ['2027-03-01', '2028-02-29'])
})

test('invalid input is rejected', () => {
  for (const args of [
    ['--from', '2026-09-30', '--to', '2026-04-01'],
    ['--from', '2027-02-29', '--to', '2027-03-31'],
    ['--from', '2026-4-1'],
    ['--from', ''],
    ['--to', '2026-09-30'],
    ['2026-2028'],
    ['2026'],
    ['current', '--from', '2026-04-01'],
  ]) {
    const r = run(...args)
    assert.equal(r.status, 2, args.join(' '))
    assert.equal(r.stdout, '')
  }
})

// Lists activities through the real MCP server, with a local stand-in for the portal.
async function listTitles(tz, args, activities) {
  const api = createServer((req, res) => {
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify(req.url.includes('/search')
      ? { communityLeaderActivities: activities, filteredCount: activities.length }
      : { userStatusModel: { id: 1, userProfileIdentifier: 'test' } }))
  })
  await new Promise((ok) => api.listen(0, '127.0.0.1', ok))
  const config = mkdtempSync(join(tmpdir(), 'mvp-test-'))
  const server = spawn(process.execPath, [path('servers/mvp-portal-server.mjs')], {
    stdio: ['pipe', 'pipe', 'inherit'],
    env: {
      ...process.env, TZ: tz, MVP_CONFIG_DIR: config, MVP_API_HOST: `127.0.0.1:${api.address().port}`,
      MVP_API_EMAIL: 'mvp@example.com', MVP_API_TOKEN: 'a.b.c',
    },
  })
  try {
    server.stdin.write(`${JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'mvp_list_activities', arguments: args },
    })}\n`)
    for await (const line of createInterface({ input: server.stdout })) {
      const { result } = JSON.parse(line)
      assert.ok(!result.isError, result.content[0].text)
      return JSON.parse(result.content[0].text).activities.map((a) => a.title).sort()
    }
    throw new Error('The server stopped without answering')
  } finally {
    server.kill()
    api.close()
    rmSync(config, { recursive: true, force: true })
  }
}

// The portal stores a day as local midnight in UTC (summer time applies on all four days here).
for (const [tz, day] of [
  ['Europe/Paris', (d) => new Date(Date.parse(`${d}T00:00:00Z`) - 2 * 3600e3)],
  ['America/New_York', (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 4 * 3600e3)],
]) {
  test(`the server keeps both ends of the period and nothing beyond (${tz})`, async () => {
    const activities = ['2026-03-31', '2026-04-01', '2027-03-31', '2027-04-01'].map((d, i) => ({
      id: i + 1, title: d, activityTypeName: 'Blog', date: day(d).toISOString(),
      createdOn: '2026-06-01T00:00:00Z', // submission date: must play no part
    }))
    const [from, to] = range('2026-2027')
    assert.deepEqual(await listTitles(tz, { from, to }, activities), ['2026-04-01', '2027-03-31'])
  })
}
