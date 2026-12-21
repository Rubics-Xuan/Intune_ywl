const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { createStore } = require('./store')
const { renderBadges } = require('./badges')

const PORT = Number(process.env.PORT || 8080)
const HOST = process.env.HOST || '127.0.0.1'
const EVENT_ID = process.env.INTUNE_EVENT || 'off26'
const STAFF_PIN = process.env.INTUNE_STAFF_PIN || '8866'
const ADMIN_PIN = process.env.INTUNE_ADMIN_PIN || STAFF_PIN
const DATA_FILE = process.env.INTUNE_DATA || path.join(__dirname, 'data', `${EVENT_ID}.json`)
const PUBLIC_DIR = path.join(__dirname, 'public')
const ASSETS_DIR = path.join(__dirname, '..', 'miniapps', 'wechat-native', 'assets')

const store = createStore({ file: DATA_FILE, eventId: EVENT_ID, staffPin: STAFF_PIN })
if (!store.state().guests.length && process.env.INTUNE_SEED_DEMO !== '0') store.seedDemo()

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(obj))
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', c => { raw += c; if (raw.length > 200000) req.destroy() })
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}) } catch (e) { reject(e) } })
    req.on('error', reject)
  })
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' }
function serveFile(res, base, rel) {
  const file = path.resolve(base, '.' + rel)
  if (!file.startsWith(path.resolve(base) + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end('Not found'); return
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=3600' })
  fs.createReadStream(file).pipe(res)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  try {
    if (url.pathname.startsWith('/api/')) {
      const body = req.method === 'POST' ? await readBody(req) : Object.fromEntries(url.searchParams)
      const token = body.token || req.headers['x-intune-token'] || ''
      let out
      switch (url.pathname) {
        case '/api/login': out = store.login(body); break
        case '/api/checkin': out = store.checkin(token); break
        case '/api/board':
          if (url.searchParams.get('t')) {
            const g = store.byToken(url.searchParams.get('t'))
            out = g ? store.checkin(g.token) : { ok: false, error: 'TICKET' }
          } else out = store.board(token)
          break
        case '/api/guide-seen': out = store.markGuideSeen(token); break
        case '/api/verify': out = store.verify(token, body); break
        case '/api/redeem': out = store.redeem(token, body); break
        case '/api/import':
          out = String(body.adminPin || '') !== String(ADMIN_PIN) ? { ok: false, error: 'DENIED' } : store.importGuests(body.guests, { replace: body.replace === true })
          break
        case '/api/export':
          if (String(body.adminPin || '') !== String(ADMIN_PIN)) out = { ok: false, error: 'DENIED' }
          else out = { ok: true, guests: store.state().guests.map(g => ({ name: g.name, num: g.num, table: g.table, code: g.code, arrived: g.arrived, solved: Object.keys(g.solved || {}).length, used: g.used })) }
          break
        default: out = { ok: false, error: 'NOT_FOUND' }
      }
      json(res, out.ok ? 200 : 400, out)
      return
    }
    if (url.pathname === '/badges') {
      const pin = url.searchParams.get('adminPin') || req.headers['x-intune-admin-pin'] || ''
      if (String(pin) !== String(ADMIN_PIN)) {
        res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end('<!doctype html><meta charset="utf-8"><title>InTune 同频 · 名牌打印</title><p style="font:15px sans-serif;padding:40px">无权访问：请携带正确的 adminPin。</p>')
        return
      }
      const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim()
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || `${HOST}:${PORT}`).split(',')[0].trim()
      const baseUrl = (process.env.INTUNE_PUBLIC_URL || `${proto}://${host}`).replace(/\/+$/, '')
      const arrivedOnly = url.searchParams.get('arrived') === '1'
      const guests = store.state().guests.filter(g => !arrivedOnly || g.arrived)
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(renderBadges({ guests, eventId: EVENT_ID, baseUrl }))
      return
    }
    if (url.pathname.startsWith('/assets/')) return serveFile(res, ASSETS_DIR, url.pathname.slice('/assets'.length))
    return serveFile(res, PUBLIC_DIR, url.pathname === '/' ? '/index.html' : url.pathname)
  } catch {
    json(res, 500, { ok: false, error: 'SERVER' })
  }
})

if (require.main === module) {
  server.listen(PORT, HOST, () => console.log(`InTune Onsite H5 [${EVENT_ID}] → http://${HOST}:${PORT} (staff PIN configured: ${STAFF_PIN !== '8866' ? 'yes' : 'default 8866'})`))
}
module.exports = { server, store }
