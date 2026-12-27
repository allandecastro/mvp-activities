// Run with: node --test tests/versions.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const version = JSON.parse(read('plugin.json')).version
const skills = readdirSync(new URL('../skills/', import.meta.url), { withFileTypes: true })
  .filter((d) => d.isDirectory()).map((d) => d.name)

test('the version is the same everywhere', () => {
  const found = {
    '.claude-plugin/plugin.json': JSON.parse(read('.claude-plugin/plugin.json')).version,
    '.claude-plugin/marketplace.json': JSON.parse(read('.claude-plugin/marketplace.json')).plugins[0].version,
    'servers/mvp-portal-server.mjs': read('servers/mvp-portal-server.mjs').match(/SERVER_INFO = .*version: '([^']+)'/)?.[1],
    'README.md': read('README.md').match(/badge\/version-([\d.]+)-/)?.[1],
  }
  for (const s of skills) found[`skills/${s}/SKILL.md`] = read(`skills/${s}/SKILL.md`).match(/^\s+version: "([^"]+)"/m)?.[1]
  for (const [file, v] of Object.entries(found)) assert.equal(v, version, file)
})

test('the changelog has a section for the version', () => {
  assert.ok(read('CHANGELOG.md').includes(`\n## ${version} - `))
})

test('the README shows the right number of skills', () => {
  assert.equal(Number(read('README.md').match(/Agent%20Skills-(\d+)-/)?.[1]), skills.length)
})
