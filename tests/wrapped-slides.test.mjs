// Run with: node --test tests/wrapped-slides.test.mjs   (needs python3, no browser)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../skills/ms-mvp-wrapped/scripts/build_carousel.py', import.meta.url))

function run(activities, extra = {}, ...more) {
  const dir = mkdtempSync(join(tmpdir(), 'mvp-wrapped-'))
  try {
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ activities }))
    writeFileSync(join(dir, 'x.json'), JSON.stringify(extra))
    const r = spawnSync('python3', [SCRIPT, join(dir, 'a.json'), '--from', '2026-01-01', '--to', '2026-12-31', '--today', '2027-01-05',
      '--name', 'Jane Doe', '--extra', join(dir, 'x.json'), '--html-only', '-o', join(dir, 'w.pdf'), ...more], { encoding: 'utf8' })
    if (r.status) return { status: r.status, error: r.stderr }
    const page = readFileSync(join(dir, 'w.html'), 'utf8')
    return { status: 0, css: page.match(/<style>[\s\S]*?<\/style>/)[0], html: page.replace(/<style>[\s\S]*?<\/style>/, '') }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
// The lines of the slide that contains `text`, as [left, right]; null when there is no such slide.
function lines(html, text) {
  const slide = html.split('<section').find((s) => s.includes(text))
  return slide ? [...slide.matchAll(/<div class="kv"><span>(.*?)<\/span><b>(.*?)<\/b><\/div>/g)].map((m) => [m[1], m[2]]) : null
}
const talk = (title, date) => ({ title, date, type: 'Speaker/Presenter at Third-party Event' })
const POST = [{ title: 'A post', date: '2026-03-10', type: 'Blog' }]

test('talk_months: each event with its month, in date order, once', () => {
  const acts = [talk('Late talk (Fabrikam Summit 2026)', '2026-05-05'), talk('Talk (Contoso Days 2026)', '2026-04-22'),
    talk('Panel (Contoso Days 2026)', '2026-04-23'), talk('No event in this title', '2026-06-01')]
  const { html } = run(acts, { talk_months: true })
  assert.match(html, /<div class="huge">4<\/div><div class="big">talks/)
  assert.deepEqual(lines(html, 'On stage at'), [['Contoso Days', 'April'], ['Fabrikam Summit', 'May']])
  assert.deepEqual(lines(run(acts, { talk_months: true }, '--lang', 'fr').html, 'Sur scène à'), [['Contoso Days', 'avril'], ['Fabrikam Summit', 'mai']])
  const plain = run(acts).html // not asked for: the names only, as before
  assert.deepEqual([...plain.matchAll(/class="chip">(.*?)</g)].map((m) => m[1]), ['Contoso Days', 'Fabrikam Summit'])
})

test('talk_months: more than six events show the names only', () => {
  const { html } = run(['01', '02', '03', '04', '05', '06', '07'].map((m) => talk(`Talk (Event ${m} 2026)`, `2026-${m}-10`)), { talk_months: true })
  assert.deepEqual(lines(html, 'On stage at'), [])
  assert.equal(html.match(/class="chip"/g).length, 7)
})

test('talks: the events the user gave win, with or without a month', () => {
  const acts = [talk('Talk (Contoso Days 2026)', '2026-04-22')]
  assert.deepEqual(lines(run(acts, { events: [{ name: 'Fabrikam & Co', month: 9 }] }).html, 'On stage at'), [['Fabrikam &amp; Co', 'September']])
  const { html } = run(acts, { events: ['Fabrikam', { name: 'Adatum', month: 2 }] })
  assert.deepEqual([...html.matchAll(/class="chip">(.*?)</g)].map((m) => m[1]), ['Fabrikam', 'Adatum'])
  assert.match(run(acts, { events: [{ name: 'Fabrikam', month: 13 }] }).error, /between 1 and 12/)
})

test('most read posts: sorted, five at most, total only when given', () => {
  const top = [10, 2100, 30, 40, 50, 60].map((views) => ({ title: `Post ${views}`, views }))
  const { html } = run(POST, { posts: { views: 5200, top } })
  assert.deepEqual(lines(html, 'Most read posts'), [['Post 2100', '2,100'], ['Post 60', '60'], ['Post 50', '50'], ['Post 40', '40'], ['Post 30', '30']])
  assert.match(html, /5,200<\/div><div class="sub">views on my posts/)
  assert.doesNotMatch(run(POST, { posts: { top } }).html, /views on my posts/)
  assert.match(run(POST, { posts: { top } }, '--lang', 'fr').html, /2\u202f100/)
})

test('pull requests: the total is the sum, small projects are grouped', () => {
  const pr = (counts) => ({ pull_requests: counts.map((merged, i) => ({ project: `Project ${i}`, merged })) })
  const six = run(POST, pr([1, 6, 5, 4, 3, 2])).html
  assert.match(six, /<div class="huge">21<\/div><div class="big">merged pull requests</)
  assert.equal(lines(six, 'merged pull requests').length, 6)
  const eight = run(POST, pr([1, 2, 3, 4, 5, 6, 7, 8])).html
  assert.match(eight, /<div class="huge">36<\/div>/)
  assert.deepEqual(lines(eight, 'merged pull requests').at(-1), ['Other projects', '6'])
  assert.match(run(POST, pr([1, 0])).html, /<div class="huge">1<\/div><div class="big">merged pull request</)
})

test('pull requests: the total of their own projects is a line of its own', () => {
  const extra = { pull_requests: [{ project: 'Project A', merged: 3 }], pull_requests_own: 1036 }
  const { html } = run(POST, extra)
  assert.match(html, /<div class="huge">3<\/div><div class="big">merged pull requests<\/div><div class="sub">And 1,036 in my own projects\.<\/div>/)
  assert.match(run(POST, extra, '--lang', 'fr').html, /Et 1\u202f036 dans mes propres projets\./)
  assert.doesNotMatch(run(POST, { ...extra, pull_requests_own: 0 }).html, /own projects/)
  assert.match(run(POST, { ...extra, pull_requests_own: '1036' }).error, /must be a whole number/)
  assert.match(run(POST, { pull_requests_own: 5 }).error, /list your own projects/)
})

test('open source: more than six projects, five are named and the others are counted', () => {
  const oss = (n) => Array.from({ length: n }, (_, i) => ({ title: `Tool${i}: something`, date: `2026-0${i + 1}-10`, type: 'Open Source/Project/Sample code/Tools' }))
  const rows = (html) => [...html.split('<section').find((s) => s.includes('open source projects</div>')).matchAll(/class="kv"><span>(.*?)</g)].map((m) => m[1])
  assert.equal(rows(run(oss(6)).html).length, 6)
  const seven = rows(run(oss(7)).html)
  assert.equal(seven.length, 6)
  assert.equal(seven[5], 'And 2 other projects')
  assert.match(run(oss(9), {}, '--lang', 'fr').html, /Et 4 autres projets/)
})

test('a big number with a comma keeps the text below away from it', () => {
  const prs = (merged) => ({ pull_requests: [{ project: 'Project', merged }] })
  const { html, css } = run(POST, prs(1036))
  assert.match(html, /<div class="huge comma">1,036<\/div>/)
  assert.match(css, /\.huge\.comma\+\.big\{margin-top:48px\}/)
  assert.match(run(POST, prs(999)).html, /<div class="huge">999</)
  assert.match(run(POST, prs(1036), '--lang', 'fr').html, /<div class="huge">1\u202f036</) // a space, nothing hangs
})

test('cover: with a logo, the line under the name stops before it', () => {
  const kit = mkdtempSync(join(tmpdir(), 'mvp-kit-'))
  try {
    const logos = join(kit, 'Logo', 'PNG')
    mkdirSync(logos, { recursive: true })
    writeFileSync(join(logos, 'x_logo_full_color_on_blue_13.png'), 'stand-in')
    const cover = (...more) => run(POST, {}, '--category', 'Power Apps & Customer Experience', ...more)
    assert.match(cover('--brand-kit', kit).html, /class="who withlogo"/)
    assert.match(cover('--brand-kit', kit).css, /\.who\.withlogo\.withphoto span\{max-width:360px\}/)
    assert.match(cover().html, /class="who"/)
  } finally {
    rmSync(kit, { recursive: true, force: true })
  }
})

test('the year at a glance keeps the order given, six lines at most', () => {
  const glance = [3, 1800, 5, 6, 7, 8, 9].map((value) => ({ label: `Kind ${value}`, value }))
  const { html } = run(POST, { glance })
  assert.match(html, /2026 at a glance/)
  assert.deepEqual(lines(html, 'What I did'), [['Kind 3', '3'], ['Kind 1800', '1,800'], ['Kind 5', '5'], ['Kind 6', '6'], ['Kind 7', '7'], ['Kind 8', '8']])
})

test('guest appearances: all are counted, four are shown', () => {
  const appearances = [1, 2, 3, 4, 5].map((n) => ({ title: `Episode ${n}`, detail: `Show <${n}>` }))
  const { html } = run(POST, { appearances })
  assert.match(html, />5<\/div><div class="big">guest appearances</)
  assert.equal(html.match(/class="card two"/g).length, 4)
  assert.ok(html.includes('<small>Show &lt;1&gt;</small>'))
  assert.match(run(POST, { appearances: [{ title: 'Episode' }] }).html, />1<\/div><div class="big">guest appearance<[\s\S]*<small><\/small>/)
})

test('a series: one slide each, with its topics when given', () => {
  const { html } = run(POST, { series: [{ label: 'webinars', value: 18, topics: ['Permissions', 'Search'] }, { label: 'newsletters', value: 4 }] })
  assert.match(html, /<div class="huge">18<\/div><div class="big two">webinars<\/div><div class="sub">On topics like/)
  assert.deepEqual([...html.matchAll(/class="chip small">(.*?)</g)].map((m) => m[1]), ['Permissions', 'Search'])
  assert.match(html, /<div class="huge">4<\/div><div class="big two">newsletters<\/div><\/div>/)
})

test('figures that are not whole numbers are refused', () => {
  for (const views of ['2,100', '2100', 12.5, -1, true, null]) {
    const r = run(POST, { posts: { top: [{ title: 'Post', views }] } })
    assert.notEqual(r.status, 0, String(views))
    assert.match(r.error, /must be a whole number/)
  }
  const top = [{ title: 'Post', views: 5 }]
  for (const views of ['', '5200', false, null]) assert.match(run(POST, { posts: { views, top } }).error, /total views must be a whole number/, String(views))
  assert.match(run(POST, { posts: { views: '2,100', top: [] } }).error, /total views must be a whole number/)
  assert.match(run(POST, { posts: { views: 0, top } }).html, />0<\/div><div class="sub">views on my posts/)
  assert.match(run(POST, { pull_requests: [{ project: 'Project', merged: '7' }] }).error, /must be a whole number/)
})

test('no optional slide unless its key is given', () => {
  const { html } = run(POST)
  assert.equal(lines(html, 'Most read posts'), null)
  assert.equal(lines(html, 'merged pull request'), null)
  for (const text of ['What I did', 'guest appearance', 'On topics like']) assert.ok(!html.includes(text), text)
  assert.equal(run(POST, { posts: { top: [] }, pull_requests: [], glance: [], appearances: [], series: [] }).html, html)
})

test('the bars of the busiest month are proportional to the counts', () => {
  const posts = [1, 2, 3, 4, 5].map((n) => ({ title: `Post ${n}`, date: `2026-06-1${n}`, type: 'Blog' }))
  const { html, css } = run([...posts, ...POST])
  const bars = [...html.matchAll(/<b>(\d*)<\/b><i style="--h:([\d.]+)">/g)].filter((m) => m[1]).map((m) => [m[1], Number(m[2])])
  assert.deepEqual(bars, [['1', 0.2], ['5', 1]])
  // The figure, the letter and the two gaps (12 px, or 8 px in the small chart) come out of the height first, and the bar never shrinks.
  const px = (rule, name) => Number(css.match(new RegExp(`(?:^|[\\n}])${rule.replaceAll('.', '\\.')}\\{[^}]*${name}:(\\d+)px`))[1])
  assert.match(css, /\n\.col i\{flex:none;/)
  for (const [chart, gap] of [['', 12], ['.mini ', 8]]) {
    const taken = px(`${chart}.col b`, 'line-height') + px(`${chart}.col span`, 'line-height') + 2 * gap
    assert.ok(css.includes(`${chart}.col i{`) && css.includes(`height:calc((100% - ${taken}px)*var(--h))`), `${chart}.col`)
  }
})
