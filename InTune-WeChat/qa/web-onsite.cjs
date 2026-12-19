const assert = require('node:assert/strict')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const tmpFile = path.join(os.tmpdir(), `intune-web-test-${process.pid}.json`)
process.env.INTUNE_DATA = tmpFile
process.env.INTUNE_STAFF_PIN = '8866'
const { server, store } = require('../web-onsite/server')

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (path, body, token = '') => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-intune-token': token }, body: JSON.stringify(body || {})
  }).then(r => r.json())

  try {
    // Static assets & demo seed
    const html = await fetch(base + '/').then(r => r.text())
    assert.match(html, /InTune 同频/)
    assert.equal((await fetch(base + '/assets/p4.png')).status, 200)
    assert.equal((await fetch(base + '/app.js')).status, 200)
    assert.ok(store.state().guests.length >= 16)

    // Login & check-in
    assert.equal((await post('/api/login', { name: '阿禾', phoneTail: '9999' })).error, 'NOT_FOUND')
    const me = await post('/api/login', { name: '阿禾', phoneTail: '1025' })
    assert.ok(me.ok && me.token)
    const arrived = await post('/api/checkin', {}, me.token)
    assert.equal(arrived.arrived, true)
    assert.match(arrived.me.code, /^\d{4}$/)

    // Roster privacy: codes of other guests are never exposed
    const board = await post('/api/board', {}, me.token)
    assert.equal(board.board.length, 9)
    assert.equal(board.candidates.length, 0)
    assert.ok(!JSON.stringify(board.candidates).includes('"code"'))

    // Check in a few peers and verify cell codes
    const peerTokens = []
    for (const [name, tail] of [['Leo', '1001'], ['晚晴', '1002'], ['见川', '1003']]) {
      const p = await post('/api/login', { name, phoneTail: tail })
      assert.ok(p.ok)
      await post('/api/checkin', {}, p.token)
      peerTokens.push(p)
    }
    const fresh = await post('/api/board', {}, me.token)
    assert.equal(fresh.candidates.length, 3)
    const schoolIdx = fresh.board.findIndex(c => c.id === 'school')
    const idx = schoolIdx >= 0 ? schoolIdx : 0
    assert.equal((await post('/api/verify', { cellIndex: idx, guestId: peerTokens[0].guest.id, code: '0000' }, me.token)).error, 'CODE')
    const ok = await post('/api/verify', { cellIndex: idx, guestId: peerTokens[0].guest.id, code: peerTokens[0].guest.code }, me.token)
    assert.ok(ok.ok && ok.fact)

    // Welcome gift redemption with staff PIN, replay blocked
    assert.equal((await post('/api/redeem', { kind: 'welcome', staffPin: '1111' }, me.token)).error, 'PIN')
    assert.equal((await post('/api/redeem', { kind: 'welcome', staffPin: '8866' }, me.token)).ok, true)
    assert.equal((await post('/api/redeem', { kind: 'welcome', staffPin: '8866' }, me.token)).error, 'USED')

    // Admin import + export
    assert.equal((await post('/api/import', { adminPin: 'wrong', guests: [] })).error, 'DENIED')
    const imp = await post('/api/import', { adminPin: '8866', guests: [{ name: '新朋友', phoneTail: '7788', industry: '设计', school: '央美', topics: ['看展'] }] })
    assert.equal(imp.ok, true)
    const exp = await post('/api/export', { adminPin: '8866' })
    assert.ok(exp.guests.some(g => g.name === '新朋友' && g.code))
    console.log('PASS web-onsite H5: static+assets, demo roster, login+checkin, roster privacy, code verify, PIN redeem+replay guard, import/export')
  } finally {
    server.close()
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile)
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
