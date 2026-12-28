// Run with: node --test tests/dashboard-period.test.mjs   (no browser: the widget runs on a minimal stand-in for the page)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const HTML = readFileSync(new URL('../widgets/dashboard.html', import.meta.url), 'utf8')
const CODE = HTML.match(/<script>\r?\n([\s\S]*?)<\/script>/)[1]

function element() {
  let html = ''
  return {
    style: {}, dataset: {}, parentElement: { style: {} }, children: [], setAttribute() {}, appendChild(c) { this.children.push(c) },
    get innerHTML() { return html }, set innerHTML(v) { html = v },
    get textContent() { return html }, set textContent(v) { html = String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;') },
  }
}

// Text of each part of the dashboard, without the tags.
function dashboard(data) {
  const parts = { 'mvp-data': { textContent: JSON.stringify(data) } }
  const document = {
    documentElement: { dataset: { mode: 'light' } },
    createElement: element,
    getElementById: (id) => (parts[id] ??= element()),
  }
  const asked = []
  vm.runInNewContext(CODE, { document, sendPrompt: (t) => asked.push(t) })
  for (const b of parts.actions.children) b.onclick()
  const text = (id) => (parts[id]?.innerHTML ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return { period: text('period'), kpis: text('kpis'), months: text('months').split(/ (?=[A-Z])/), watch: text('watch'), asked }
}

const activities = ['2026-03-31', '2026-04-01', '2026-12-20', '2027-03-31', '2027-04-01']
  .map((date) => ({ date, type: 'Blog', title: `Post ${date}` }))
const PERIOD = { windowStart: '2026-04-01', windowEnd: '2027-03-31', activities }

test('a finished period keeps both ends and nothing beyond', () => {
  const d = dashboard({ ...PERIOD, today: '2027-06-01' })
  assert.equal(d.period, 'Period: 2026-04-01 to 2027-03-31')
  assert.match(d.kpis, /Activities in period 3 /)
  assert.equal(d.months.length, 12)
  assert.equal(d.months[0], 'Apr 26')
  assert.equal(d.months.at(-1), 'Mar')
})

test('a period in progress is counted up to today', () => {
  const d = dashboard({ ...PERIOD, today: '2026-12-27' })
  assert.equal(d.period, 'Period: 2026-04-01 to 2027-03-31 (counted up to today)')
  assert.match(d.kpis, /Activities in period 2 /)
  assert.equal(d.months.length, 9)
  assert.doesNotMatch(d.watch, /Jan|Feb|Mar/)
})

test('nothing leaves a fixed period', () => {
  const d = dashboard({ ...PERIOD, today: '2026-12-27' })
  assert.doesNotMatch(d.kpis, /Leaving/)
  assert.doesNotMatch(d.watch, /Leaves the window/)
})

test('a finished period gives the date of its last activity, not how long ago it was', () => {
  assert.match(dashboard({ ...PERIOD, today: '2027-06-01' }).kpis, /Last activity Mar 31$/)
})

test('a range of a few months', () => {
  const d = dashboard({ activities, windowStart: '2026-04-01', windowEnd: '2026-09-30', today: '2026-12-27' })
  assert.match(d.kpis, /Activities in period 1 /)
  assert.equal(d.months.length, 6)
})

test('a period that has not started shows no empty month', () => {
  // Starts later this month: December must not be reported as empty.
  const d = dashboard({ activities, windowStart: '2026-12-30', windowEnd: '2027-01-31', today: '2026-12-28' })
  assert.equal(d.period, 'Period: 2026-12-30 to 2027-01-31 (not started yet)')
  assert.match(d.kpis, /Activities in period 0 Months without activity 0 /)
  assert.deepEqual(d.months, [''])
  assert.doesNotMatch(d.watch, /No activity in/)
})

test('the buttons keep the fixed period', () => {
  for (const t of dashboard({ ...PERIOD, today: '2026-12-27' }).asked) assert.match(t, /, for the period 2026-04-01 to 2027-03-31$/)
  assert.deepEqual(dashboard({ activities, today: '2026-12-27' }).asked,
    ['Review my MVP activities and find what is missing', 'Scan my mailbox for MVP contributions I did not log'])
})

test('without an end date, the window still runs to today', () => {
  const rolling = dashboard({ activities, today: '2026-12-27' })
  assert.equal(rolling.period, '')
  assert.match(rolling.kpis, /Activities in window 3 .*Leaving within 30 days 0 .*Last activity 7 days ago/)
  assert.equal(rolling.months.length, 13)
  const since = dashboard({ activities, windowStart: '2026-04-01', today: '2026-12-27' })
  assert.match(since.kpis, /Activities in window 2 .*Leaving within 30 days 1 /)
  assert.match(since.watch, /Leaves the window soon: Post 2026-04-01/)
})
