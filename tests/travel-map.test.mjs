// Run with: node --test tests/travel-map.test.mjs   (needs python3, no browser)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../skills/ms-mvp-wrapped/scripts/build_carousel.py', import.meta.url))
const city = (name, country, more) => ({ city: name, country, ...more })
const PARIS = city('Paris', 'FR'), LONDON = city('London', 'GB')

function run(travel, lang = 'en') {
  const dir = mkdtempSync(join(tmpdir(), 'mvp-travel-'))
  try {
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ activities: [{ title: 'A post', date: '2026-03-10', type: 'Blog' }] }))
    writeFileSync(join(dir, 'x.json'), JSON.stringify({ travel }))
    const r = spawnSync('python3', [SCRIPT, join(dir, 'a.json'), '--from', '2026-01-01', '--to', '2026-12-31', '--today', '2027-01-05', '--lang', lang,
      '--name', 'Jane Doe', '--extra', join(dir, 'x.json'), '--html-only', '-o', join(dir, 'w.pdf')], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } })
    if (r.status) return { status: r.status, error: r.stderr }
    const html = readFileSync(join(dir, 'w.html'), 'utf8').replace(/<style>[\s\S]*?<\/style>/, '')
    return { status: 0, html, summary: JSON.parse(r.stdout), maps: html.match(/<svg class="deco"[^>]*role="img"[\s\S]*?<\/svg>/g) ?? [] }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const total = (r) => Number(r.html.match(/class="huge far(?: comma)?">(.*?)</)[1].replace(/[^\d]/g, ''))
const names = (map) => [...map.matchAll(/<text[^>]*font-weight="700" fill="#fff" stroke[^>]*>(.*?)</g)].map((m) => m[1])
const dots = (map) => [...map.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="(?:9|13)" fill/g)].map((m) => [Number(m[1]), Number(m[2])])
const near = (value, expected, margin) => assert.ok(Math.abs(value - expected) <= margin, `${value} is not ${expected} +/- ${margin}`)

test('the distance is there and back, and each trip counts', () => {
  near(total(run({ home: PARIS, trips: [LONDON] })), 2 * 344, 10) // Paris to London: 344 km
  near(total(run({ home: PARIS, trips: [LONDON, LONDON] })), 4 * 344, 50)
  near(total(run({ home: city('New York', 'US'), trips: [city('Los Angeles', 'US')] })), 2 * 3936, 60)
  near(total(run({ home: city('New York', 'US'), trips: [city('Los Angeles', 'US')], unit: 'mi' })), 2 * 2446, 60)
})

test('several stops in one journey: no way back home in between', () => {
  const oslo = city('Oslo', 'NO'), stockholm = city('Stockholm', 'SE')
  const one = run({ home: PARIS, trips: [{ stops: [oslo, stockholm] }] })
  near(total(one), 1343 + 417 + 1544, 60)
  assert.ok(total(one) < total(run({ home: PARIS, trips: [oslo, stockholm] })))
  assert.match(one.html, /1 trip · 2 cities · 2 countries/)
})

test('cities: other names, accents, UK, and your own position', () => {
  const { html, maps } = run({ home: PARIS, trips: [city('Copenhagen', 'dk'), city('Zurich', 'CH'), city('London', 'UK'), city('Contoso <Town>', 'SI', { lat: 45.51, lon: 13.59 })] })
  assert.deepEqual(names(maps[0]).sort(), ['Contoso &lt;Town&gt;', 'Copenhagen', 'London', 'Paris', 'Zurich'])
  assert.match(html, /4 trips · 4 cities · 4 countries/)
})

test('a city that is unknown or could be two places stops the script', () => {
  const error = (trip) => { const r = run({ home: PARIS, trips: [trip] }); assert.notEqual(r.status, 0); return r.error }
  assert.match(error(city('Nowhereville', 'FR')), /not in the city list/)
  assert.match(error(city('London', 'FR')), /not in the city list/)
  assert.match(error(city('Portland', 'US')), /several Portland in US.*Maine.*Oregon/)
  assert.match(error({ city: 'Lyon' }), /two-letter code/)
  assert.match(error('Lyon'), /two-letter code/)
  assert.match(error(city('Somewhere', 'FR', { lat: 45 })), /"lon" of Somewhere must be a number/)
  assert.match(error(city('Somewhere', 'FR', { lat: '45', lon: 4 })), /"lat" of Somewhere must be a number/)
  assert.match(error({ stops: [] }), /"stops" must list/)
  assert.match(error(PARIS), /no distance to show/)
  assert.match(run({ home: PARIS, trips: [LONDON], unit: 'miles' }).error, /"km" or "mi"/)
  const west = run({ home: PARIS, trips: [city('Portland', 'US', { region: 'Oregon' })] })
  assert.ok(total(west) > total(run({ home: PARIS, trips: [city('Portland', 'US', { region: 'Maine' })] })) + 3000)
})

test('the map: every city in view, distances from home to scale', () => {
  const trips = [city('Sydney', 'AU'), city('Seattle', 'US'), city('Tokyo', 'JP'), city('Cape Town', 'ZA'), city('Auckland', 'NZ')]
  const { maps, summary } = run({ home: city('Madrid', 'ES'), trips })
  assert.equal(maps.length, 1)
  assert.equal(names(maps[0]).length, 6)
  assert.equal(summary.map_cities_without_name, undefined)
  const spots = dots(maps[0])
  for (const [x, y] of spots) assert.ok(x >= 100 && x <= 980 && y >= 300 && y <= 1200, `${x},${y}`)
  const home = spots.pop() // drawn last, on top
  const far = spots.map(([x, y]) => Math.hypot(x - home[0], y - home[1])).sort((a, b) => b - a)
  near(far[0] / far.at(-1), 19600 / 8500, 0.06) // Auckland and Seattle or Cape Town, from Madrid
  assert.doesNotMatch(maps[0], /nan|inf/i)
})

test('many cities close to home and a far one: a second map zooms in, and no name is lost', () => {
  const close = [LONDON, PARIS, city('Amsterdam', 'NL'), city('Utrecht', 'NL'), city('Cologne', 'DE'), city('Berlin', 'DE'), city('Vienna', 'AT'), city('Prague', 'CZ')]
  const { maps, html } = run({ home: city('Brussels', 'BE'), trips: [...close, city('Orlando', 'US')] })
  assert.equal(maps.length, 2)
  assert.deepEqual(names(maps[0]).sort(), ['Brussels', 'Orlando'])
  assert.equal(dots(maps[0]).length, 10)
  assert.deepEqual(names(maps[1]).sort(), ['Brussels', ...close.map((c) => c.city)].sort())
  assert.match(html, /Closer to home/)
  assert.equal(run({ home: city('Brussels', 'BE'), trips: close }).maps.length, 1)
})

test('two cities next to each other stay two cities, one visited twice stays one', () => {
  const a = city('Fabrikam', 'FR', { lat: 45.76, lon: 4.84 }), b = city('Adatum', 'FR', { lat: 45.77, lon: 4.81 })
  const { html, maps } = run({ home: PARIS, trips: [a, b, a] })
  assert.match(html, /3 trips · 2 cities · 1 country/)
  assert.deepEqual(names(maps[0]).sort(), ['Adatum', 'Fabrikam', 'Paris'])
})

test('an event in the home city is not a trip', () => {
  assert.match(run({ home: PARIS, trips: [PARIS, LONDON] }).html, /1 trip · 1 city · 1 country/)
})

test('the exact other end of the Earth is far from home on the map', () => {
  const r = run({ home: city('Zero', 'GH', { lat: 0, lon: 0 }), trips: [city('Antipode', 'KI', { lat: 0, lon: 180 })] })
  near(total(r), 40030, 100)
  const [a, b] = dots(r.maps[0])
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 500)
})

test('the zoom is found even when the largest gap is another one', () => {
  const at = (km, i) => city(`City ${i}`, 'FR', { lat: km / 111.195, lon: 0 })
  const { maps } = run({ home: city('Zero', 'GH', { lat: 0, lon: 0 }), trips: [9000, 1000, 900, 800, 700, 600, 500, 400, 2].map(at) })
  assert.equal(maps.length, 2)
  assert.deepEqual(names(maps[0]).sort(), ['City 0', 'Zero'])
})

test('screen readers get the names of the cities', () => {
  const { maps } = run({ home: PARIS, trips: [LONDON, city('Tokyo', 'JP')] })
  assert.match(maps[0], /aria-label="From Paris\. 2 trips · 2 cities · 2 countries\. Tokyo, London"/)
})

test('French slides', () => {
  const { html } = run({ home: PARIS, trips: [LONDON, city('Lyon', 'FR'), city('Tokyo', 'JP')] }, 'fr')
  assert.match(html, /Depuis Paris/)
  assert.match(html, /3 déplacements · 3 villes · 3 pays/)
  assert.match(html, /\d\u202f\d{3}<\/div><div class="big">kilomètres/)
})

test('times around the Earth: only from one full turn on', () => {
  assert.doesNotMatch(run({ home: PARIS, trips: [LONDON] }).html, /around the Earth/)
  assert.match(run({ home: PARIS, trips: [city('Sydney', 'AU'), city('Tokyo', 'JP')] }).html, /1\.3 times around the Earth/)
})

test('no travel slide without trips', () => {
  const plain = run(undefined).html
  assert.ok(!plain.includes('role="img"'))
  assert.equal(run({}).html, plain)
  assert.equal(run({ home: PARIS, trips: [] }).html, plain)
})
