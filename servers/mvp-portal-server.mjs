#!/usr/bin/env node
// MCP server (stdio, no dependencies) for the Microsoft MVP portal activities.
// It calls the portal's internal, undocumented API (the one the mvp.microsoft.com site uses).
// The bearer token is read from a local file on every call, so it can be refreshed
// without restarting the server. The token is never returned in any tool result.

import { readFileSync, existsSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { captureToken, checkRemoteBrowser, findBrowser, remoteBrowserUrl } from './browser-login.mjs'

const API_HOST = (process.env.MVP_API_HOST && !process.env.MVP_API_HOST.startsWith('${'))
  ? process.env.MVP_API_HOST
  : 'mavenapi-prod.microsoft.com'
const API = `${API_HOST.startsWith('127.0.0.1') || API_HOST.startsWith('localhost') ? 'http' : 'https'}://${API_HOST}/api`
const LOGIN_URL = (process.env.MVP_LOGIN_URL && !process.env.MVP_LOGIN_URL.startsWith('${'))
  ? process.env.MVP_LOGIN_URL
  : 'https://mvp.microsoft.com/en-US/account/'
const SERVER_INFO = { name: 'mvp-portal', version: '0.12.0' }
const CONFIG_DIR = (process.env.MVP_CONFIG_DIR && !process.env.MVP_CONFIG_DIR.startsWith('${'))
  ? process.env.MVP_CONFIG_DIR
  : join(homedir(), '.mvp-activities')
const DEFAULT_PROFILE_DIR = join(CONFIG_DIR, 'browser-profile')
function profileDir() {
  const p = readConfigFile().profileDir
  return p && existsSync(p) ? p : DEFAULT_PROFILE_DIR
}

// ---------- configuration ----------

function envValue(name) {
  const v = process.env[name]
  if (!v || v.startsWith('${')) return undefined // unexpanded placeholder from .mcp.json
  return v.trim()
}

function readConfigFile() {
  const p = join(CONFIG_DIR, 'config.json')
  if (!existsSync(p)) return {}
  try {
    return JSON.parse(readFileSync(p, 'utf8'))
  } catch {
    throw new UserError(`The file ${p} is not valid JSON.`)
  }
}

function writeConfig(patch) {
  mkdirSync(CONFIG_DIR, { recursive: true })
  const next = { ...readConfigFile(), ...patch }
  writeFileSync(join(CONFIG_DIR, 'config.json'), JSON.stringify(next, null, 2))
}

function getEmail() {
  const email = envValue('MVP_API_EMAIL') || readConfigFile().email
  if (!email) {
    throw new UserError(
      'No MVP email configured yet. Run mvp_login (the email is read from the portal after sign-in), or call mvp_configure with the email of the MVP profile.',
    )
  }
  return email
}

function tokenFilePath() {
  return envValue('MVP_API_TOKEN_FILE') || readConfigFile().tokenFile || join(CONFIG_DIR, 'token')
}

function getToken() {
  const fromEnv = envValue('MVP_API_TOKEN')
  let raw = fromEnv
  if (!raw) {
    const p = tokenFilePath()
    if (!existsSync(p)) {
      throw new UserError(
        'Not signed in to the MVP portal yet. Call mvp_login: it opens a browser window where the user signs in. Do not ask for the token in the chat.',
      )
    }
    raw = readFileSync(p, 'utf8')
  }
  const token = raw.trim().replace(/^Bearer\s+/i, '')
  if (!token) throw new UserError('The token file is empty.')
  return token
}

// Decodes the expiry of a JWT without verifying it, only to report it. Never returns the token.
function tokenExpiry(token) {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return payload.exp ? new Date(payload.exp * 1000).toISOString() : null
  } catch {
    return null
  }
}

function saveToken(token) {
  const p = tokenFilePath()
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, token, { mode: 0o600 })
  try {
    chmodSync(p, 0o600)
  } catch {}
}

// ---------- browser sign-in ----------

const login = { state: 'idle', startedAt: null, finishedAt: null, error: null, email: null }

// Page where the user sees the remote browser (for example http://localhost:6080), for the messages.
function viewUrl() {
  const v = process.env.MVP_BROWSER_VIEW_URL
  return v && !v.startsWith('${') ? v : null
}

function startVisibleLogin() {
  if (login.state === 'waiting') return
  Object.assign(login, { state: 'waiting', startedAt: new Date().toISOString(), finishedAt: null, error: null })
  captureToken({ profileDir: profileDir(), startUrl: LOGIN_URL, apiHost: API_HOST, headless: false, timeoutMs: 10 * 60 * 1000 })
    .then(({ token, email, profileDir: used }) => {
      saveToken(token)
      if (!remoteBrowserUrl() && used && used !== profileDir()) writeConfig({ profileDir: used })
      if (email && !envValue('MVP_API_EMAIL')) writeConfig({ email })
      profileCache = null
      Object.assign(login, { state: 'signed_in', finishedAt: new Date().toISOString(), email: email || null })
    })
    .catch((e) => Object.assign(login, { state: 'failed', finishedAt: new Date().toISOString(), error: e.message }))
}

let silentRefreshRunning = null
async function silentRefresh() {
  if (login.state === 'waiting') return false
  if (!remoteBrowserUrl() && !existsSync(profileDir())) return false
  if (!silentRefreshRunning) {
    silentRefreshRunning = captureToken({
      profileDir: profileDir(),
      startUrl: LOGIN_URL,
      apiHost: API_HOST,
      headless: true,
      timeoutMs: 45 * 1000,
    })
      .then(({ token, email }) => {
        saveToken(token)
        if (email && !envValue('MVP_API_EMAIL') && !readConfigFile().email) writeConfig({ email })
        profileCache = null
        return true
      })
      .catch(() => false)
      .finally(() => {
        silentRefreshRunning = null
      })
  }
  return silentRefreshRunning
}

// ---------- HTTP ----------

class UserError extends Error {}

async function call(path, options = {}, retried = false) {
  const { method = 'GET', body } = options
  let token
  try {
    token = getToken()
  } catch (e) {
    if (!retried && (await silentRefresh())) return call(path, options, true)
    throw e
  }
  const exp = tokenExpiry(token)
  if (!retried && exp && new Date(exp) < new Date() && (await silentRefresh())) return call(path, options, true)
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      accept: 'application/json, */*',
      'content-type': 'application/json',
      'request-id': `|${randomUUID()}`,
      Referer: 'https://mvp.microsoft.com/',
      Origin: 'https://mvp.microsoft.com',
      authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (res.status === 401 || res.status === 403) {
    if (!retried && (await silentRefresh())) return call(path, options, true)
    throw new UserError(
      `The MVP portal refused the session (HTTP ${res.status}) and a silent refresh did not work. Call mvp_login so the user can sign in again in the browser window. Do not ask for the token in the chat.`,
    )
  }
  if (res.status >= 400) {
    throw new UserError(`MVP portal API error HTTP ${res.status}: ${text.slice(0, 1500)}`)
  }
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

let profileCache = null
async function getProfile() {
  let email
  try {
    email = getEmail()
  } catch (e) {
    if (!(await silentRefresh())) throw e
    email = getEmail()
  }
  if (profileCache && profileCache.email === email) return profileCache.data
  const data = await call(`/UserStatus/${encodeURIComponent(email)}`)
  profileCache = { email, data }
  return data
}

function profileIds(profile) {
  const m = profile?.userStatusModel || profile || {}
  return { id: m.id, identifier: m.userProfileIdentifier }
}

async function fetchAllActivities() {
  const profile = await getProfile()
  const { identifier } = profileIds(profile)
  const all = []
  const pageSize = 50
  let page = 1
  let pages = 1
  while (page <= pages && page <= 40) {
    const data = await call('/Contributions/CommunityLeaderActivities/search', {
      method: 'POST',
      body: {
        pageIndex: page,
        pageSize,
        tenant: 'MVP',
        userProfileIdentifier: identifier,
        contributionTargetAudience: [],
        technologyFocusArea: [],
        type: [],
      },
    })
    const items = data?.communityLeaderActivities || []
    all.push(...items)
    pages = Math.ceil((data?.filteredCount || items.length) / pageSize) || 1
    page++
  }
  return all
}

// ---------- helpers ----------

function pick(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k]
  }
  return undefined
}

// The portal stores a day as midnight in the user's time zone, expressed in UTC: an activity of
// 27 May in Paris comes back as 2026-05-26T22:00:00Z. Read it back as a local calendar day.
function localDay(v) {
  const s = String(v || '')
  if (!/T\d{2}:\d{2}/.test(s)) return s.slice(0, 10)
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return s.slice(0, 10)
  const z = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

function sameTypeName(a, b) {
  return String(a || '').toLowerCase() === String(b || '').toLowerCase()
}

function compact(a) {
  return {
    id: pick(a, ['id', 'activityId', 'contributionId', 'Id']),
    title: pick(a, ['title', 'Title']),
    type: pick(a, ['activityTypeName', 'typeName', 'type', 'Type']),
    date: localDay(pick(a, ['date', 'startDate', 'activityDate', 'Date'])),
    editable: pick(a, ['editable']),
    url: pick(a, ['url', 'activityUrl', 'Url']),
    primaryTechnology: pick(a, ['technologyFocusArea', 'primaryTechnologyArea']),
    highImpact: pick(a, ['isHighImpact', 'highImpact']),
  }
}

// The list endpoint returns summaries without technology areas or URL. On request, read each
// activity in full (four at a time) and merge, so the dashboard and exports have those fields.
async function addDetails(rows) {
  let next = 0
  const worker = async () => {
    while (next < rows.length) {
      const k = next++
      const id = rows[k].c.id
      if (id == null) continue
      try {
        const full = await call(`/Activities/${encodeURIComponent(id)}`)
        if (full && typeof full === 'object') {
          rows[k].a = { ...rows[k].a, ...full }
          rows[k].c = compact(rows[k].a)
        }
      } catch {
        // keep the summary for this one
      }
    }
  }
  await Promise.all([1, 2, 3, 4].map(worker))
  return rows
}

function normalizeDate(d) {
  if (typeof d !== 'string') throw new UserError('date must be a string (YYYY-MM-DD).')
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return `${d}T12:00:00.000Z` // noon UTC: same calendar day in every time zone
  const parsed = new Date(d)
  if (Number.isNaN(parsed.getTime())) throw new UserError(`Invalid date: ${d}`)
  return parsed.toISOString()
}

function validate(activity, { requireId }) {
  const problems = []
  if (!activity || typeof activity !== 'object') throw new UserError('activity must be an object.')
  if (requireId && !activity.id) problems.push('id is required to update an activity.')
  if (!activity.activityTypeName) problems.push('activityTypeName is required.')
  if (!activity.title) problems.push('title is required.')
  else if (activity.title.length > 100) problems.push(`title is ${activity.title.length} characters (max 100).`)
  if (!activity.description) problems.push('description is required.')
  else if (activity.description.length > 1000)
    problems.push(`description is ${activity.description.length} characters (max 1000).`)
  if (activity.privateDescription && activity.privateDescription.length > 1000)
    problems.push(`privateDescription is ${activity.privateDescription.length} characters (max 1000).`)
  if (!activity.url) problems.push('url is required.')
  else {
    try {
      const u = new URL(activity.url)
      if (u.protocol !== 'https:' && u.protocol !== 'http:') problems.push('url must be http(s).')
    } catch {
      problems.push(`url is not a valid URL: ${activity.url}`)
    }
  }
  if (!activity.date) problems.push('date is required.')
  // A placeholder left in a draft must never reach the public profile (it happened: "moderated [X] sessions").
  const PLACEHOLDER = /\[(?:x+|to fill|tbd|todo|number|\?+|\.\.\.)\]|\bTBD\b|\bXXX\b|lorem ipsum/i
  for (const f of ['title', 'description', 'privateDescription']) {
    const m = String(activity[f] || '').match(PLACEHOLDER)
    if (m) problems.push(`${f} still holds the placeholder "${m[0]}": replace it with the real value or remove it.`)
  }
  if (problems.length) throw new UserError(`Activity not sent:\n- ${problems.join('\n- ')}`)
}

// Terms the user marked as confidential (feature names, codenames, people, figures under NDA) must
// stay in privateDescription: the title, description and URL can show on the public profile.
function confidentialLeaks(activity, terms) {
  if (!Array.isArray(terms) || !terms.length) return []
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const fields = { title: activity.title, description: activity.description, url: activity.url }
  const leaks = []
  for (const term of terms) {
    const t = norm(term).trim()
    if (t.length < 2) continue
    for (const [field, value] of Object.entries(fields)) if (norm(value).includes(t)) leaks.push({ term, field })
  }
  return leaks
}

function guardConfidential(activity, terms) {
  const leaks = confidentialLeaks(activity, terms)
  if (leaks.length)
    throw new UserError(
      `Not sent: confidential terms appear in public fields. Move them to privateDescription and rewrite the public text in general terms.\n${leaks.map((l) => `- "${l.term}" in ${l.field}`).join('\n')}`,
    )
}

function prepare(activity, profile, { isNew }) {
  const { id } = profileIds(profile)
  const out = { ...activity }
  out.date = normalizeDate(activity.date)
  if (!out.typeName) out.typeName = out.activityTypeName
  if (!out.tenant) out.tenant = 'MVP'
  if (out.isPrivate === undefined) out.isPrivate = false
  if (isNew) out.id = 0
  if (id !== undefined) out.userProfileId = id
  return out
}

// ---------- duplicate detection ----------

function normText(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\((?:[^)]*\d{4}[^)]*)\)/g, ' ') // drop event suffixes such as "(PPCC 2026)"
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function normUrl(u) {
  try {
    const x = new URL(u)
    return (x.host.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase()
  } catch {
    return String(u || '').toLowerCase()
  }
}

const STOP = new Set('and the for with from into your you our are how what why when using use about this that des les une pour avec dans sur par aux est'.split(' '))
function words(t) {
  return new Set(normText(t).split(' ').filter((w) => w.length > 2 && !STOP.has(w)))
}

function titleSimilarity(a, b) {
  const A = words(a)
  const B = words(b)
  if (!A.size || !B.size) return 0
  let inter = 0
  for (const w of A) if (B.has(w)) inter++
  return inter / Math.min(A.size, B.size)
}

// Returns existing activities that could be the same contribution as `activity`.
async function findDuplicates(activity, excludeId) {
  const all = await fetchAllActivities()
  const date = new Date(normalizeDate(activity.date))
  const out = []
  for (const a of all) {
    const c = compact(a)
    if (excludeId !== undefined && String(c.id) === String(excludeId)) continue
    const days = c.date ? Math.abs(new Date(c.date) - date) / 86400000 : Infinity
    const sim = titleSimilarity(c.title, activity.title)
    const sameType = sameTypeName(c.type, activity.activityTypeName)
    const sameUrl = c.url && activity.url && normUrl(c.url) === normUrl(activity.url)
    const reasons = []
    if (sim >= 0.8 && days <= 45) reasons.push(`similar title (${Math.round(sim * 100)}%) ${Math.round(days)} days apart`)
    if (sameUrl && sameType && days <= 45) reasons.push('same URL and type')
    if (sameType && days <= 1 && sim >= 0.5) reasons.push('same type, same day, close title')
    if (reasons.length) out.push({ ...c, reasons })
  }
  return out
}

function requireConfirmed(args) {
  if (args.confirmed !== true) {
    throw new UserError(
      'Not sent: confirmed must be true. Show the user the exact fields first and send only after they approve.',
    )
  }
}

// ---------- tools ----------

const TOOLS = [
  {
    name: 'mvp_status',
    description:
      'Check the MVP portal connection: configured email, whether a token is present and when it expires, and the MVP profile returned by the portal. Call this first; it never returns the token.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const out = {
        signIn: { ...login },
        browser: remoteBrowserUrl()
          ? await checkRemoteBrowser()
          : findBrowser() ? 'found' : 'not found (set MVP_BROWSER_PATH)',
        configDir: CONFIG_DIR,
      }
      if (login.state === 'waiting') {
        out.next = remoteBrowserUrl()
          ? `The sign-in page is open in the remote browser${viewUrl() ? ` (${viewUrl()})` : ''}: the user must finish signing in there, then call mvp_status again.`
          : 'The browser window is open: the user must finish signing in to the MVP portal, then call mvp_status again.'
        return out
      }
      let hasToken = true
      try { getToken() } catch { hasToken = false }
      if (!hasToken) {
        out.next = login.state === 'failed'
          ? 'The last sign-in failed (see signIn.error). Fix what it says, then call mvp_login again.'
          : 'Not signed in. Call mvp_login.'
        return out
      }
      const profile = await getProfile()
      const token = getToken()
      const expires = tokenExpiry(token)
      out.email = getEmail()
      out.token = { present: true, expiresAt: expires }
      out.profile = profile
      return out
    },
  },
  {
    name: 'mvp_login',
    description:
      'Open a browser window (dedicated profile on this computer) on the MVP portal so the user can sign in themselves. Returns immediately; the token and the profile email are captured from the portal once the user is signed in and saved locally. Then call mvp_status to confirm. Later expirations are refreshed silently with the same profile when possible. Never ask the user for a password or token in the chat.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      if (remoteBrowserUrl()) {
        const check = await checkRemoteBrowser()
        if (!check.reachable) throw new UserError(check.error)
        startVisibleLogin()
        return {
          started: true,
          remoteBrowser: check.url,
          next: `The MVP portal opened in the remote browser. Ask the user to open ${viewUrl() || 'the page that shows that browser'}, sign in there with their MVP account (and accept "Stay signed in" so later refreshes are silent), wait until their activities page loads, then call mvp_status.`,
        }
      }
      if (!findBrowser()) {
        throw new UserError('No Edge, Chrome, Chromium or Brave browser found on this computer. Install one or set MVP_BROWSER_PATH.')
      }
      startVisibleLogin()
      return {
        started: true,
        next: 'A browser window opened on mvp.microsoft.com. Ask the user to sign in with their MVP account (and accept "Stay signed in" so later refreshes are silent), wait until their activities page loads, then call mvp_status.',
      }
    },
  },
  {
    name: 'mvp_configure',
    description: 'Save the email of the MVP profile (only needed if mvp_login could not read it).',
    inputSchema: {
      type: 'object',
      properties: { email: { type: 'string' } },
      required: ['email'],
    },
    run: async (args) => {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(args.email || '')) throw new UserError('Invalid email.')
      writeConfig({ email: args.email })
      profileCache = null
      return { saved: true, email: args.email }
    },
  },
  {
    name: 'mvp_export_activities',
    description:
      'Export all activities of the profile to a file on this computer (csv, json or markdown). Default path: ~/.mvp-activities/exports/mvp-activities-<date>.<ext>. Returns the path and the number of activities.',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['csv', 'json', 'markdown'] },
        path: { type: 'string', description: 'Optional absolute output path' },
        from: { type: 'string', description: 'Optional start date YYYY-MM-DD' },
        to: { type: 'string', description: 'Optional end date YYYY-MM-DD' },
        details: { type: 'boolean', description: 'Read each activity in full so the export has technology areas and URLs (one extra call per activity, slower)' },
      },
    },
    run: async (args) => {
      const format = args.format || 'csv'
      const all = await fetchAllActivities()
      let rows = all.map((a) => ({ c: compact(a), a }))
      if (args.from) rows = rows.filter((x) => x.c.date >= args.from)
      if (args.to) rows = rows.filter((x) => x.c.date <= args.to)
      rows.sort((x, y) => (x.c.date < y.c.date ? 1 : -1))
      if (args.details) rows = await addDetails(rows)
      const ext = format === 'markdown' ? 'md' : format
      const today = new Date().toISOString().slice(0, 10)
      const out = args.path || join(CONFIG_DIR, 'exports', `mvp-activities-${today}.${ext}`)
      mkdirSync(dirname(out), { recursive: true })
      let content
      if (format === 'json') content = JSON.stringify(rows.map((x) => x.a), null, 2)
      else {
        const cols = ['date', 'type', 'title', 'primaryTechnology', 'url', 'highImpact', 'id']
        if (format === 'csv') {
          const esc = (v) => {
            const s = v === undefined || v === null ? '' : String(v)
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
          }
          content = '\ufeff' + [cols.join(','), ...rows.map((x) => cols.map((k) => esc(x.c[k])).join(','))].join('\n')
        } else {
          const cell = (v) => String(v ?? '').replace(/\|/g, '\\|')
          content = [
            `| ${cols.join(' | ')} |`,
            `|${cols.map(() => '---').join('|')}|`,
            ...rows.map((x) => `| ${cols.map((k) => cell(x.c[k])).join(' | ')} |`),
          ].join('\n')
        }
      }
      writeFileSync(out, content)
      return { path: out, count: rows.length, format }
    },
  },
  {
    name: 'mvp_list_activities',
    description:
      'List the activities logged on the MVP portal for the configured profile. Optional filters: from/to dates (YYYY-MM-DD, in the user time zone), type (activity type name, any case), title_contains. Each item has editable=false when the MVP program created it (the user cannot edit it; never count it twice with the user own entry for the same contribution). Set raw=true to get the full objects exactly as the portal returns them (use this to copy the field names of an existing activity of the same type before creating a new one).',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start date, YYYY-MM-DD (inclusive)' },
        to: { type: 'string', description: 'End date, YYYY-MM-DD (inclusive)' },
        type: { type: 'string', description: 'Exact activity type name to keep' },
        title_contains: { type: 'string', description: 'Case-insensitive text to find in titles' },
        raw: { type: 'boolean', description: 'Return full portal objects instead of a compact list' },
        limit: { type: 'number', description: 'Maximum number of items to return (default 500)' },
        details: { type: 'boolean', description: 'Read each returned activity in full to add its technology areas and URL (one extra call per activity, slower). Use it for a technology breakdown.' },
      },
    },
    run: async (args) => {
      const all = await fetchAllActivities()
      let list = all.map((a) => ({ c: compact(a), a }))
      if (args.from) list = list.filter((x) => x.c.date >= args.from)
      if (args.to) list = list.filter((x) => x.c.date <= args.to)
      if (args.type) list = list.filter((x) => sameTypeName(x.c.type, args.type))
      if (args.title_contains) {
        const t = args.title_contains.toLowerCase()
        list = list.filter((x) => String(x.c.title || '').toLowerCase().includes(t))
      }
      list.sort((x, y) => (x.c.date < y.c.date ? 1 : -1))
      const limit = args.limit || 500
      let page = list.slice(0, limit)
      if (args.details) page = await addDetails(page)
      return {
        total: all.length,
        returned: Math.min(list.length, limit),
        activities: page.map((x) => (args.raw ? x.a : x.c)),
      }
    },
  },
  {
    name: 'mvp_get_profile',
    description:
      'Return the MVP profile record the portal gives for the signed-in user (the same call the portal makes at sign-in). Use it to read the current profile before proposing changes. It may hold private details such as a postal address: never repeat those unless the user asks. There is no verified endpoint to update the profile: changes go through the Edit Profile page.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      profileCache = null
      return getProfile()
    },
  },
  {
    name: 'mvp_get_activity',
    description:
      'Fetch one activity by id with all its fields. The endpoint is undocumented: if it fails, use mvp_list_activities with raw=true instead.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: ['number', 'string'] } },
      required: ['id'],
    },
    run: async (args) => call(`/Activities/${encodeURIComponent(args.id)}`),
  },
  {
    name: 'mvp_create_activity',
    description:
      'Create an activity on the MVP portal. For anything under NDA, pass confidential_terms: the server then refuses to send if one of them is in a public field. Pass the activity fields using the field names the portal uses (copy them from an existing activity of the same type). Dates as YYYY-MM-DD. Title max 100 characters, description and privateDescription max 1000. Always call with dry_run=true first: it returns the payload and existing activities that may be the same contribution. Sending requires confirmed=true, set only after the user approved this exact activity in the chat; the server refuses to create an activity that looks like an existing one unless allow_duplicate=true, which needs the user\'s explicit confirmation that it is a different contribution.',
    inputSchema: {
      type: 'object',
      properties: {
        activity: { type: 'object', description: 'Activity fields (activityTypeName, title, description, date, url, ...)' },
        dry_run: { type: 'boolean', description: 'Return the payload and possible duplicates without sending' },
        confirmed: { type: 'boolean', description: 'true only after the user approved this exact activity' },
        allow_duplicate: { type: 'boolean', description: 'true only after the user confirmed the possible duplicates are different contributions' },
        confidential_terms: {
          type: 'array',
          items: { type: 'string' },
          description: 'Names, codenames, people or figures that are under NDA for this activity. The server refuses to send if any appears in the title, description or URL (they belong in privateDescription). Pass it whenever the source is an NDA list, a PGI, a private preview or any non-public exchange.',
        },
      },
      required: ['activity'],
    },
    run: async (args) => {
      validate(args.activity, { requireId: false })
      if (args.dry_run) {
        const profile = await getProfile().catch(() => null)
        const possibleDuplicates = profile ? await findDuplicates(args.activity).catch(() => null) : null
        const confidentialInPublicFields = confidentialLeaks(args.activity, args.confidential_terms)
        return { dryRun: true, possibleDuplicates, confidentialInPublicFields, payload: { activity: prepare(args.activity, profile, { isNew: true }) } }
      }
      guardConfidential(args.activity, args.confidential_terms)
      requireConfirmed(args)
      const profile = await getProfile()
      const dups = await findDuplicates(args.activity)
      if (dups.length && args.allow_duplicate !== true) {
        throw new UserError(
          `Not sent: ${dups.length} existing activit${dups.length > 1 ? 'ies look' : 'y looks'} like the same contribution. Show them to the user; update the existing one with mvp_update_activity, or resend with allow_duplicate=true only if the user confirms it is a different contribution.\n${JSON.stringify(dups, null, 2)}`,
        )
      }
      const payload = { activity: prepare(args.activity, profile, { isNew: true }) }
      const result = await call('/Activities/', { method: 'POST', body: payload })
      return { sent: true, result }
    },
  },
  {
    name: 'mvp_update_activity',
    description:
      'Update an existing activity. Pass the complete activity (fetched with mvp_get_activity or mvp_list_activities raw=true) with your changes applied, including its id. Use dry_run=true first. Sending requires confirmed=true after the user approved the change.',
    inputSchema: {
      type: 'object',
      properties: {
        activity: { type: 'object' },
        dry_run: { type: 'boolean' },
        confirmed: { type: 'boolean' },
        confidential_terms: {
          type: 'array',
          items: { type: 'string' },
          description: 'Names, codenames, people or figures that are under NDA for this activity. The server refuses to send if any appears in the title, description or URL (they belong in privateDescription). Pass it whenever the source is an NDA list, a PGI, a private preview or any non-public exchange.',
        },
      },
      required: ['activity'],
    },
    run: async (args) => {
      validate(args.activity, { requireId: true })
      if (args.dry_run) {
        const profile = await getProfile().catch(() => null)
        const confidentialInPublicFields = confidentialLeaks(args.activity, args.confidential_terms)
        return { dryRun: true, confidentialInPublicFields, payload: { activity: prepare(args.activity, profile, { isNew: false }) } }
      }
      guardConfidential(args.activity, args.confidential_terms)
      const profile = await getProfile()
      const payload = { activity: prepare(args.activity, profile, { isNew: false }) }
      requireConfirmed(args)
      const result = await call('/Activities/', { method: 'PUT', body: payload })
      return { sent: true, result }
    },
  },
  {
    name: 'mvp_mark_high_impact',
    description: 'Flag an existing activity as High Impact. Requires confirmed=true after the user approved it.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: ['number', 'string'] }, confirmed: { type: 'boolean' } },
      required: ['id'],
    },
    run: async (args) => {
      requireConfirmed(args)
      const id = Number(args.id)
      const result = await call(`/Contributions/HighImpact/${id}`, {
        method: 'PUT',
        body: { contribution: { Id: id, IsHighImpact: true } },
      })
      return { sent: true, result }
    },
  },
]

// ---------- JSON-RPC over stdio ----------

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`)
}

async function handle(msg) {
  const { id, method, params } = msg
  const isRequest = id !== undefined && id !== null
  try {
    if (method === 'initialize') {
      return send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      })
    }
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} })
    if (method === 'tools/list') {
      return send({
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) },
      })
    }
    if (method === 'tools/call') {
      const tool = TOOLS.find((t) => t.name === params?.name)
      if (!tool) {
        return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } })
      }
      try {
        const out = await tool.run(params.arguments || {})
        return send({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        })
      } catch (e) {
        const text = e instanceof UserError ? e.message : `Unexpected error: ${e.message}`
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: true } })
      }
    }
    if (isRequest) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } })
  } catch (e) {
    if (isRequest) send({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } })
  }
}

let buffer = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  buffer += chunk
  let nl
  while ((nl = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, nl).trim()
    buffer = buffer.slice(nl + 1)
    if (!line) continue
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
      continue
    }
    handle(msg)
  }
})
