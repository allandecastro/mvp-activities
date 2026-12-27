// Run with: node --test tests/wrapped-period.test.mjs   (needs python3, no browser)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../skills/ms-mvp-wrapped/scripts/build_carousel.py', import.meta.url))

// One activity on the 10th and the 20th of each month given.
const twiceAMonth = (months) => months.flatMap((m) => ['10', '20'].map((d) => ({ title: `Post ${m}-${d}`, type: 'Blog', date: `${m}-${d}` })))
const APR_TO_DEC = ['04', '05', '06', '07', '08', '09', '10', '11', '12'].map((m) => `2026-${m}`)

function build(from, to, today, activities, ...more) {
  const dir = mkdtempSync(join(tmpdir(), 'mvp-wrapped-'))
  try {
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ activities }))
    const r = spawnSync('python3', [SCRIPT, join(dir, 'a.json'), '--from', from, '--to', to, '--today', today,
      '--name', 'Jane Doe', '--html-only', '-o', join(dir, 'w.pdf'), ...more], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return readFileSync(join(dir, 'w.html'), 'utf8').replace(/<style>[\s\S]*?<\/style>/, '')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('calendar year', () => {
  const html = build('2026-01-01', '2026-12-31', '2027-01-05', twiceAMonth(APR_TO_DEC))
  assert.match(html, /My year in the community/)
  assert.doesNotMatch(html, /My MVP year/)
  assert.match(html, /<div class="mega">2026<\/div>/)
  assert.match(html, /See you in 2027</)
})

test('MVP year, in English and in French', () => {
  const args = ['2026-04-01', '2027-03-31', '2027-04-05', twiceAMonth(APR_TO_DEC)]
  const en = build(...args)
  assert.match(en, /My MVP year/)
  assert.match(en, /<div class="mega range">2026-27<\/div>/)
  assert.match(en, /See you in 2027-28</)
  assert.match(en, /The year, week by week/)
  assert.match(build(...args, '--lang', 'fr'), /Mon année MVP/)
})

test('any other period is not called an MVP year', () => {
  for (const [from, to] of [['2026-03-31', '2027-03-31'], ['2025-12-27', '2026-12-27'], ['2025-04-01', '2027-03-31']]) {
    assert.doesNotMatch(build(from, to, '2027-04-05', twiceAMonth(APR_TO_DEC)), /My (MVP )?year/)
  }
})

test('a year in progress is averaged up to today', () => {
  const four = [...twiceAMonth(APR_TO_DEC), ...twiceAMonth(APR_TO_DEC)] // 36 in 9 months
  const now = build('2026-04-01', '2027-03-31', '2026-12-31', four)
  assert.match(now, /About 4 a month/)
  assert.match(now, /18 of 40 weeks/)
  const ended = build('2026-04-01', '2027-03-31', '2027-04-05', four)
  assert.match(ended, /About 3 a month/)
  assert.match(ended, /18 of 53 weeks/)
})

test('activity types are recognized whatever their capitals', () => {
  const types = ['Speaker/Presenter at Third-party event', 'Speaker/Presenter at Third-party Event', 'Speaker/Presenter at Microsoft Event',
    'Video', 'Webinar/Online Training/Video/Livestream', 'User Group Owner', 'Co-organizer for Event']
  const html = build('2026-01-01', '2026-12-31', '2027-01-05', types.map((type, i) => ({ title: `Entry ${i}`, type, date: `2026-05-1${i}` })))
  assert.match(html, /<div class="huge">3<\/div><div class="big">talks/)
  assert.match(html, /<div class="huge blue">2<\/div><div class="big">pieces of content/)
  assert.match(html, /<div class="huge">2<\/div><div class="big">community roles/)
})

test('June and July have different short names in French', () => {
  const html = build('2026-01-01', '2026-12-31', '2027-01-05', twiceAMonth(APR_TO_DEC), '--lang', 'fr')
  assert.match(html, />Juin</)
  assert.match(html, />Juil</)
})

test('open source projects are listed by name', () => {
  const titles = ['Vela: framework for plugins', 'GitHub Code Sample – Copilot In Sales Extension', 'vela-agentic: agents', 'GitHub Copilot quota tracker']
  const html = build('2026-01-01', '2026-12-31', '2027-01-05',
    titles.map((title, i) => ({ title, type: 'Open Source/Project/Sample code/Tools', date: `2026-05-1${i}` })))
  for (const name of ['Vela', 'Copilot In Sales Extension', 'vela-agentic', 'GitHub Copilot quota tracker']) assert.ok(html.includes(`<span>${name}</span>`), name)
})
