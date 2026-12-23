// Opens a dedicated browser profile on the MVP portal and captures the bearer token that the
// portal's own web app sends to its API. The user signs in themselves in the browser window;
// this code never sees a password. The captured token is returned to the caller (the MCP server),
// which writes it to the local token file and never returns it in a tool result.

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readlinkSync, rmSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { randomBytes } from 'node:crypto'
import { join, delimiter } from 'node:path'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- browser discovery ----------

export function findBrowser() {
  const override = process.env.MVP_BROWSER_PATH
  if (override && !override.startsWith('${') && existsSync(override)) return override
  const candidates = []
  if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    )
  } else if (process.platform === 'win32') {
    const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
    for (const r of roots) {
      candidates.push(
        join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        join(r, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        join(r, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      )
    }
  } else {
    const names = ['microsoft-edge', 'microsoft-edge-stable', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'brave-browser']
    for (const dir of (process.env.PATH || '').split(delimiter)) {
      for (const n of names) candidates.push(join(dir, n))
    }
  }
  return candidates.find((p) => existsSync(p)) || null
}

// ---------- minimal WebSocket client (used when the runtime has no global WebSocket) ----------

function miniWebSocket(url, opts = {}) {
  const u = new URL(url)
  const hostHeader = opts.hostHeader
  const listeners = { message: [], close: [] }
  let socket
  const ready = new Promise((resolve, reject) => {
    const req = (u.protocol === 'wss:' ? https : http).request({
      host: opts.rawHost || u.hostname.replace(/^\[|\]$/g, ''),
      servername: opts.servername,
      port: u.port,
      path: u.pathname + u.search,
      headers: {
        ...(hostHeader ? { Host: hostHeader } : {}),
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
      },
    })
    req.on('upgrade', (_res, s, head) => {
      socket = s
      let buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0)
      let fragments = []
      s.on('data', (chunk) => {
        buf = Buffer.concat([buf, chunk])
        for (;;) {
          if (buf.length < 2) return
          const fin = (buf[0] & 0x80) !== 0
          const opcode = buf[0] & 0x0f
          let len = buf[1] & 0x7f
          let off = 2
          if (len === 126) {
            if (buf.length < 4) return
            len = buf.readUInt16BE(2)
            off = 4
          } else if (len === 127) {
            if (buf.length < 10) return
            len = Number(buf.readBigUInt64BE(2))
            off = 10
          }
          if (buf.length < off + len) return
          const payload = buf.subarray(off, off + len)
          buf = buf.subarray(off + len)
          if (opcode === 0x8) {
            s.end()
            return
          }
          if (opcode === 0x9) {
            sendFrame(0xa, payload)
            continue
          }
          if (opcode === 0x1 || opcode === 0x0) {
            fragments.push(payload)
            if (fin) {
              const text = Buffer.concat(fragments).toString('utf8')
              fragments = []
              for (const l of listeners.message) l(text)
            }
          }
        }
      })
      s.on('close', () => listeners.close.forEach((l) => l()))
      resolve()
    })
    req.on('error', reject)
    req.end()
  })
  function sendFrame(opcode, payload) {
    const mask = randomBytes(4)
    const len = payload.length
    let header
    if (len < 126) header = Buffer.from([0x80 | opcode, 0x80 | len])
    else if (len < 65536) {
      header = Buffer.alloc(4)
      header[0] = 0x80 | opcode
      header[1] = 0x80 | 126
      header.writeUInt16BE(len, 2)
    } else {
      header = Buffer.alloc(10)
      header[0] = 0x80 | opcode
      header[1] = 0x80 | 127
      header.writeBigUInt64BE(BigInt(len), 2)
    }
    const masked = Buffer.alloc(len)
    for (let i = 0; i < len; i++) masked[i] = payload[i] ^ mask[i % 4]
    socket.write(Buffer.concat([header, mask, masked]))
  }
  return {
    ready,
    send: (text) => sendFrame(0x1, Buffer.from(text, 'utf8')),
    onMessage: (fn) => listeners.message.push(fn),
    onClose: (fn) => listeners.close.push(fn),
    close: () => socket && socket.end(),
  }
}

function openWebSocket(url, opts = {}) {
  // The built-in WebSocket cannot set the Host header, which a browser in another container needs:
  // a browser reached through MVP_BROWSER_CDP_URL always uses the small client below.
  if (!opts.remote && !opts.hostHeader && !opts.tls && typeof globalThis.WebSocket === 'function' && !process.env.MVP_FORCE_MINI_WS) {
    const ws = new globalThis.WebSocket(url)
    const ready = new Promise((resolve, reject) => {
      ws.addEventListener('open', () => resolve())
      ws.addEventListener('error', (e) => reject(new Error(e.message || 'WebSocket error')))
    })
    return {
      ready,
      send: (t) => ws.send(t),
      onMessage: (fn) => ws.addEventListener('message', (e) => fn(typeof e.data === 'string' ? e.data : String(e.data))),
      onClose: (fn) => ws.addEventListener('close', fn),
      close: () => ws.close(),
    }
  }
  return miniWebSocket(url, opts)
}

// ---------- CDP session ----------

function cdp(ws) {
  let nextId = 1
  const pending = new Map()
  const handlers = []
  ws.onMessage((text) => {
    let msg
    try {
      msg = JSON.parse(text)
    } catch {
      return
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
    } else if (msg.method) {
      for (const h of handlers) h(msg)
    }
  })
  return {
    send(method, params = {}, sessionId) {
      const id = nextId++
      const msg = { id, method, params }
      if (sessionId) msg.sessionId = sessionId
      ws.send(JSON.stringify(msg))
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
    },
    on(fn) {
      handlers.push(fn)
    },
  }
}

// ---------- remote browser (sidecar) ----------

/**
 * MVP_BROWSER_CDP_URL points to a Chromium that already runs elsewhere, for example a sidecar
 * container. The sign-in and the silent refresh then happen in a tab of that browser instead of
 * a browser launched here. Accepted forms:
 *   http://chromium:9222                       Chromium's own DevTools port (or a plain relay)
 *   http://browserless:3000/?token=...          a browser service: path and query are kept
 *   ws://chromium:9222/devtools/browser/<id>    the browser's WebSocket address, used as is
 *   https://... or wss://...                    the same behind TLS
 * Returns the configured value, or null when not set.
 */
export function remoteBrowserUrl() {
  const v = process.env.MVP_BROWSER_CDP_URL
  if (!v || v.startsWith('${')) return null
  parseRemote(v)
  return v
}

// The URL as shown in messages: a token in the query string is never echoed back.
export function describeRemote(raw) {
  try {
    const u = new URL(raw)
    return `${u.protocol}//${u.host}${u.pathname === '/' ? '' : u.pathname}${u.search ? '?…' : ''}`
  } catch {
    return 'MVP_BROWSER_CDP_URL'
  }
}

function parseRemote(raw) {
  let u
  try {
    u = new URL(raw)
  } catch {
    throw new Error('MVP_BROWSER_CDP_URL is not a valid URL (for example http://chromium:9222).')
  }
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol)) {
    throw new Error('MVP_BROWSER_CDP_URL must start with http://, https://, ws:// or wss:// (for example http://chromium:9222).')
  }
  const tls = u.protocol === 'https:' || u.protocol === 'wss:'
  return {
    tls,
    hostname: u.hostname.replace(/^\[|\]$/g, ''),
    port: u.port || (tls ? '443' : '80'),
    path: u.pathname,
    search: u.search,
    direct: u.protocol.startsWith('ws') && u.pathname.includes('/devtools/'),
  }
}

// Plain DevTools ports (Chromium itself, or a relay in front of it) answer only when the Host
// header is an IP address or localhost: the name is resolved here and requests carry
// "Host: localhost". Behind TLS there is a real web server, which gets its own name instead.
async function connectionFor(cfg) {
  if (cfg.tls) return { host: cfg.hostname, port: cfg.port, tls: true, servername: cfg.hostname, hostHeader: null }
  let ip = cfg.hostname
  if (!isIP(ip)) {
    try {
      ip = (await lookup(ip, { family: 4 })).address
    } catch {
      ip = (await lookup(ip)).address
    }
  }
  return { host: isIP(ip) === 6 ? `[${ip}]` : ip, rawHost: ip, port: cfg.port, tls: false, hostHeader: 'localhost' }
}

function getJson(conn, path) {
  const mod = conn.tls ? https : http
  return new Promise((resolve, reject) => {
    const headers = conn.hostHeader ? { Host: conn.hostHeader } : {}
    const req = mod.get({ host: conn.rawHost || conn.host, port: conn.port, path, headers, servername: conn.servername, timeout: 4000 }, (res) => {
      let body = ''
      res.on('data', (d) => (body += d))
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}: ${body.slice(0, 120)}`))
        try {
          resolve(JSON.parse(body))
        } catch {
          reject(new Error('the answer is not DevTools JSON'))
        }
      })
    })
    req.on('timeout', () => req.destroy(new Error('no answer within 4 s')))
    req.on('error', reject)
  })
}

async function resolveRemote(raw, waitMs = 0) {
  const cfg = parseRemote(raw)
  const conn = await connectionFor(cfg)
  const attempt = async () => {
    if (cfg.direct) {
      // A WebSocket address is used as given; ask the browser its version to check it answers.
      const wsPath = cfg.path + cfg.search
      const ws = openWebSocket(`${conn.tls ? 'wss' : 'ws'}://${conn.host}:${conn.port}${wsPath}`, conn)
      try {
        await Promise.race([ws.ready, sleep(4000).then(() => { throw new Error('no answer within 4 s') })])
        const v = await Promise.race([cdp(ws).send('Browser.getVersion'), sleep(4000).then(() => { throw new Error('no answer within 4 s') })])
        return { wsPath, browser: v.product }
      } finally {
        try { ws.close() } catch {}
      }
    }
    const prefix = cfg.path.replace(/\/+$/, '')
    const version = await getJson(conn, `${prefix}/json/version${cfg.search}`)
    const wsUrl = new URL(version.webSocketDebuggerUrl)
    // Browser services put their token in the query: keep it when the answer leaves it out.
    return { wsPath: wsUrl.pathname + (wsUrl.search || cfg.search), browser: version.Browser }
  }
  // A browser container that has just (re)started accepts connections before Chromium is up:
  // retry for a while before giving up.
  const until = Date.now() + waitMs
  for (;;) {
    try {
      const { wsPath, browser } = await attempt()
      return { ...conn, wsPath, remote: true, browser }
    } catch (e) {
      if (Date.now() >= until) {
        throw new Error(`The remote browser at ${describeRemote(raw)} (MVP_BROWSER_CDP_URL) did not answer: ${e.message}. Check that the browser container is running and reachable.`)
      }
      await sleep(1000)
    }
  }
}

export async function checkRemoteBrowser() {
  const raw = remoteBrowserUrl()
  if (!raw) return null
  const url = describeRemote(raw)
  try {
    const r = await resolveRemote(raw)
    return { url, reachable: true, browser: r.browser }
  } catch (e) {
    return { url, reachable: false, error: e.message }
  }
}

// ---------- capture ----------

/**
 * Launch the browser on the portal and wait for the portal's API call carrying a bearer token.
 * Resolves { token, email, profileDir } or rejects on timeout. The browser (or, when an open one
 * was reused, the tab) is closed at the end. profileDir differs from the one given when the
 * profile was locked and a fresh one had to be used.
 */
const KNOWN_API_HOSTS = ['mavenapi-prod.microsoft.com', 'mavenapi-prod.azurewebsites.net']

export async function captureToken({ profileDir, startUrl, apiHost, headless, timeoutMs }) {
  const remote = remoteBrowserUrl()
  if (remote) {
    const reuse = await resolveRemote(remote, 30000)
    return runCapture({ profileDir, startUrl, apiHost, headless, timeoutMs, reuse })
  }
  const browser = findBrowser()
  if (!browser) {
    throw new Error(
      'No Chromium-based browser found (Edge, Chrome, Chromium or Brave). Install one or set MVP_BROWSER_PATH to its executable.',
    )
  }
  mkdirSync(profileDir, { recursive: true })

  // A browser left open on this profile (a closed window on macOS keeps the app running) locks it.
  // Reuse it when it still exposes DevTools; otherwise clean a stale lock; as a last resort, sign in
  // with a fresh profile next to it. The caller is told which profile was used.
  const reuse = await reachableDevTools(profileDir)
  if (reuse) return runCapture({ profileDir, startUrl, apiHost, headless, timeoutMs, reuse })
  clearStaleLock(profileDir)
  try {
    return await runCapture({ profileDir, startUrl, apiHost, headless, timeoutMs })
  } catch (e) {
    if (!(e && e.code === 'PROFILE_LOCKED')) throw e
    const fresh = `${profileDir}-${Date.now().toString(36)}`
    mkdirSync(fresh, { recursive: true })
    return runCapture({ profileDir: fresh, startUrl, apiHost, headless, timeoutMs })
  }
}

async function reachableDevTools(profileDir) {
  const portFile = join(profileDir, 'DevToolsActivePort')
  if (!existsSync(portFile)) return null
  const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split('\n').map((x) => x && x.trim())
  if (!port || !wsPath) return null
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 1500)
    const r = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: ctrl.signal })
    clearTimeout(t)
    return r.ok ? { port, wsPath } : null
  } catch {
    return null
  }
}

function clearStaleLock(profileDir) {
  const lock = join(profileDir, 'SingletonLock')
  let target = null
  try {
    target = readlinkSync(lock)
  } catch {
    return
  }
  const pid = Number(String(target).split('-').pop())
  let alive = false
  if (pid) {
    try {
      process.kill(pid, 0)
      alive = true
    } catch {}
  }
  if (!alive) for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) rmSync(join(profileDir, f), { force: true })
}

async function runCapture({ profileDir, startUrl, apiHost, headless, timeoutMs, reuse }) {
  const browser = reuse && reuse.remote ? null : findBrowser()
  const portFile = join(profileDir, 'DevToolsActivePort')
  if (!reuse) rmSync(portFile, { force: true })

  const args = [
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=Translate',
  ]
  if (headless) args.push('--headless=new', '--disable-gpu')
  if (process.platform === 'linux' && process.getuid && process.getuid() === 0) args.push('--no-sandbox')
  // Start on a blank page: the portal is opened only once network capture is on, so its first
  // API calls (made right away when the session is still valid) are not missed.
  args.push('about:blank')

  let exited = false
  const startedAt = Date.now()
  const child = reuse ? null : spawn(browser, args, { stdio: 'ignore', detached: false })
  if (child) child.on('exit', () => { exited = true })

  const deadline = Date.now() + timeoutMs
  let ws
  let c = null
  let ownTab = null
  // Pages that were open before this sign-in: in a shared browser they belong to someone else,
  // so they are never watched, adopted or closed here.
  let preexisting = new Set()
  let swapPending = null
  const replacementOf = async (goneId) => {
    const { targetInfos } = await c.send('Target.getTargets').catch(() => ({ targetInfos: [] }))
    return targetInfos.find((t) => t.type === 'page' && /^https?:/.test(t.url) && t.targetId !== goneId && !preexisting.has(t.targetId))
  }
  try {
    // Wait for the DevTools endpoint.
    let port = reuse && reuse.port
    let path = reuse && reuse.wsPath
    while (!port && Date.now() < deadline) {
      if (existsSync(portFile)) {
        const [p, wsPath] = readFileSync(portFile, 'utf8').trim().split('\n')
        if (p && wsPath) {
          port = p.trim()
          path = wsPath.trim()
          break
        }
      }
      if (exited) {
        const err = new Error('The browser closed right away: another browser process holds the plugin profile.')
        if (Date.now() - startedAt < 15000) err.code = 'PROFILE_LOCKED'
        throw err
      }
      await sleep(200)
    }
    if (!port) throw new Error('The browser did not start its DevTools endpoint in time.')

    ws = reuse && reuse.remote
      ? openWebSocket(`${reuse.tls ? 'wss' : 'ws'}://${reuse.host}:${reuse.port}${reuse.wsPath}`, { ...reuse, remote: true })
      : openWebSocket(`ws://127.0.0.1:${port}${path}`)
    let wsClosed = false
    ws.onClose(() => { wsClosed = true })
    await ws.ready
    c = cdp(ws)

    let token = null
    let email = null
    const urls = new Map()
    const attached = new Set()
    let firstPage = null
    let pageClosed = false
    // Diagnostic log on stderr. URLs are cut to origin and path: sign-in redirects carry codes
    // and tokens in their query and fragment, which must never reach a log.
    const debug = process.env.MVP_DEBUG_CDP
      ? (m) => process.stderr.write(`[cdp] ${String(m).replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1')}\n`)
      : null

    const inspect = (url, headers) => {
      if (!url || !headers) return
      let host
      try {
        host = new URL(url).host
      } catch {
        return
      }
      if (host !== apiHost && !KNOWN_API_HOSTS.includes(host)) return
      const m = url.match(/\/api\/UserStatus\/([^/?#]+)/i)
      if (m && !email) email = decodeURIComponent(m[1])
      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() === 'authorization' && /^Bearer\s+\S+/i.test(String(v))) {
          token = String(v).replace(/^Bearer\s+/i, '').trim()
        }
      }
    }

    c.on(async (msg) => {
      const p = msg.params || {}
      if (debug) debug(`${msg.method} ${p.targetId || p.targetInfo?.targetId || ''} ${p.targetInfo?.type || ''} ${p.targetInfo?.url || ''}`)
      if (msg.method === 'Target.targetDestroyed' && firstPage && p.targetId === firstPage.targetId) {
        // Sign-in pages can swap the tab for a new one (cross-origin isolation). Only a window the
        // user really closed leaves no web page behind: look again before calling it closed.
        swapPending = p.targetId
        await sleep(3000)
        if (swapPending !== p.targetId) return // the sign-in finished meanwhile: handled at the end
        swapPending = null
        const next = await replacementOf(p.targetId)
        if (next) {
          if (debug) debug(`page replaced: following ${next.targetId} ${next.url}`)
          firstPage = next
          if (ownTab) ownTab = next.targetId
          // Already back on the portal: reload it once so its API call is seen with capture on.
          if (new URL(next.url).host === new URL(startUrl).host) {
            const { sessionId: sid } = await c.send('Target.attachToTarget', { targetId: next.targetId, flatten: true }).catch(() => ({}))
            if (sid) {
              await c.send('Network.enable', {}, sid).catch(() => {})
              await c.send('Page.reload', {}, sid).catch(() => {})
            }
          }
        } else {
          pageClosed = true
        }
      } else if (msg.method === 'Target.targetCreated' || msg.method === 'Target.targetInfoChanged') {
        const t = p.targetInfo
        if (t && ['page', 'iframe', 'service_worker', 'worker'].includes(t.type) && !attached.has(t.targetId) && !preexisting.has(t.targetId)) {
          attached.add(t.targetId)
          c.send('Target.attachToTarget', { targetId: t.targetId, flatten: true }).catch(() => {})
        }
      } else if (msg.method === 'Target.attachedToTarget') {
        c.send('Network.enable', {}, p.sessionId).catch(() => {})
        c.send('Runtime.runIfWaitingForDebugger', {}, p.sessionId).catch(() => {})
      } else if (msg.method === 'Network.requestWillBeSent') {
        urls.set(p.requestId, p.request.url)
        inspect(p.request.url, p.request.headers)
      } else if (msg.method === 'Network.requestWillBeSentExtraInfo') {
        inspect(urls.get(p.requestId), p.headers)
      }
    })

    // Find the initial blank page, turn capture on there, then open the portal in it.
    if (reuse) {
      // A browser that runs elsewhere stays open: the silent refresh uses a background tab there.
      const { targetId } = await c.send('Target.createTarget', { url: 'about:blank', newWindow: !headless, background: !!headless })
      firstPage = { targetId }
      ownTab = targetId
    }
    while (!firstPage && Date.now() < deadline) {
      const { targetInfos } = await c.send('Target.getTargets')
      firstPage = targetInfos.find((t) => t.type === 'page')
      if (!firstPage) await sleep(200)
    }
    if (!firstPage) throw new Error('The browser opened no page.')
    attached.add(firstPage.targetId)
    const { sessionId } = await c.send('Target.attachToTarget', { targetId: firstPage.targetId, flatten: true })
    await c.send('Network.enable', {}, sessionId)
    preexisting = new Set((await c.send('Target.getTargets')).targetInfos.map((t) => t.targetId).filter((id) => id !== firstPage.targetId))
    await c.send('Target.setDiscoverTargets', { discover: true })
    await c.send('Page.navigate', { url: startUrl }, sessionId)

    while (Date.now() < deadline && !token) {
      if (exited || wsClosed || pageClosed) throw new Error('The browser window was closed before the sign-in finished.')
      await sleep(250)
    }
    if (!token) throw new Error('Timed out waiting for the MVP portal to load after sign-in.')
    // Give the portal a moment to call UserStatus so the email can be read too.
    const emailDeadline = Date.now() + 5000
    while (!email && Date.now() < emailDeadline) await sleep(200)

    if (!reuse) await c.send('Browser.close').catch(() => {})
    return { token, email, profileDir }
  } finally {
    // Close the tab this sign-in opened, whatever happened, so none is left in a shared browser.
    // If the tab was being swapped when the sign-in ended, close its replacement instead.
    if (c && ownTab && swapPending) {
      const gone = swapPending
      swapPending = null
      const next = await replacementOf(gone)
      if (next) ownTab = next.targetId
    }
    if (c && ownTab) await c.send('Target.closeTarget', { targetId: ownTab }).catch(() => {})
    try {
      ws && ws.close()
    } catch {}
    if (child) setTimeout(() => {
      if (!exited) child.kill()
    }, 3000).unref()
  }
}
