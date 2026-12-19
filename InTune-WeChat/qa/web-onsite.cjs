const assert = require('node:assert/strict')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const vm = require('node:vm')
const { buildMatrix, qrSvg } = require('../web-onsite/qr')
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

    // Admin import + export (include HTML metacharacters to verify /badges escaping)
    assert.equal((await post('/api/import', { adminPin: 'wrong', guests: [] })).error, 'DENIED')
    const imp = await post('/api/import', { adminPin: '8866', guests: [
      { name: '新朋友', phoneTail: '7788', industry: '设计', school: '央美', topics: ['看展'] },
      { name: '<b>小陆</b>', phoneTail: '7789', industry: '设计', school: '央美', topics: ['看展'] }
    ] })
    assert.equal(imp.ok, true)
    const exp = await post('/api/export', { adminPin: '8866' })
    assert.ok(exp.guests.some(g => g.name === '新朋友' && g.code))

    // Simplified login copy + manual guide markup (no 15s auto-carousel)
    const appJs = await fetch(base + '/app.js').then(r => r.text())
    const css = await fetch(base + '/style.css').then(r => r.text())
    const indexHtml = await fetch(base + '/').then(r => r.text())
    assert.match(indexHtml, /<header class="top"><span class="logo">InTune<em>同频<\/em><\/span>/)
    for (const stale of ['下班后的三小时', '15 秒看懂今晚怎么玩', '先领第 1 杯', '进入今晚现场', '>?</span>玩法', '歇会儿']) {
      assert.ok(!appJs.includes(stale), `stale copy should be removed: ${stale}`)
    }
    for (const copy of [
      '第一杯已含在套餐里', '出示到店礼即可领取',
      '换同频码，点亮九宫格', '找到符合题目的朋友，输入 TA 的 4 位同频码',
      '连线赢第二杯', '任意连成一线得', '九格全满得',
      '下一页', '去领第一杯', '到店茶点已备好', '连线赢随行茶包', '去领茶点', '<span class="guideQ">?</span>指南'
    ]) assert.ok(appJs.includes(copy), `missing copy: ${copy}`)
    for (const anim of ['gScenePlay', 'gDotPlay', 'gFill', '15s infinite', 'guideFill']) {
      assert.ok(!css.includes(anim), `auto-carousel CSS should be removed: ${anim}`)
    }

    // Drive the real frontend app.js in a minimal DOM sandbox
    const mountH5 = async (search = '') => {
      const els = {}
      const el = id => els[id] || (els[id] = { id, innerHTML: '', textContent: '', value: '', hidden: false, classList: { add() {}, remove() {} } })
      for (const id of ['screen', 'sheetRoot', 'toast', 'liveBadge', 'loginName', 'loginTail', 'staffPin']) el(id)
      const storage = new Map()
      const sandbox = {
        console, URLSearchParams, encodeURIComponent, JSON, Math, Number, String, Boolean, Object, Array, Promise, Error, RegExp,
        setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
        location: { search }, window: {},
        localStorage: {
          getItem: k => storage.get(k) ?? null,
          setItem: (k, v) => storage.set(k, String(v)),
          removeItem: k => storage.delete(k)
        },
        document: { getElementById: el },
        confirm: () => true,
        fetch: (p, opts) => fetch(base + p, opts)
      }
      vm.createContext(sandbox)
      vm.runInContext(appJs, sandbox)
      await new Promise(r => setTimeout(r, 25))
      return { sandbox, els, storage }
    }

    const loginPage = await mountH5()
    assert.match(loginPage.els.screen.innerHTML, /id="loginName"/)
    assert.match(loginPage.els.screen.innerHTML, /id="loginTail"/)
    assert.match(loginPage.els.screen.innerHTML, /onclick="doLogin\(\)">进入<\/button>/)
    assert.ok(!loginPage.els.screen.innerHTML.includes('第 1 杯已含'))
    assert.equal(loginPage.els.liveBadge.hidden, true)

    loginPage.els.loginName.value = '新朋友'
    loginPage.els.loginTail.value = '7788'
    await loginPage.sandbox.doLogin()
    assert.equal(loginPage.els.liveBadge.hidden, false)
    assert.match(loginPage.els.screen.innerHTML, /<span class="guideQ">\?<\/span>指南<\/button>/)
    assert.match(loginPage.els.sheetRoot.innerHTML, /第一杯已含在套餐里/)
    assert.match(loginPage.els.sheetRoot.innerHTML, />下一页<\/button>/)
    assert.ok(!loginPage.els.sheetRoot.innerHTML.includes('15 秒看懂'))

    loginPage.sandbox.nextGuide()
    assert.match(loginPage.els.sheetRoot.innerHTML, /换同频码，点亮九宫格/)
    assert.match(loginPage.els.sheetRoot.innerHTML, />下一页<\/button>/)

    loginPage.sandbox.nextGuide()
    assert.match(loginPage.els.sheetRoot.innerHTML, /连线赢第二杯/)
    assert.match(loginPage.els.sheetRoot.innerHTML, />去领第一杯<\/button>/)

    loginPage.sandbox.nextGuide()
    assert.ok(!loginPage.els.sheetRoot.innerHTML.includes('guideMask'))
    assert.match(loginPage.els.sheetRoot.innerHTML, /到店礼/)
    assert.match(loginPage.els.sheetRoot.innerHTML, /店员核销码/)

    loginPage.sandbox.sheet = ''
    loginPage.sandbox.openGuide()
    assert.match(loginPage.els.sheetRoot.innerHTML, /第一杯已含在套餐里/)
    loginPage.sandbox.setGuideStep(2)
    assert.match(loginPage.els.sheetRoot.innerHTML, /连线赢第二杯/)

    // Printable A4 badges endpoint: admin PIN guard, card fields, personal QR link, XSS escaping
    assert.equal((await fetch(base + '/badges')).status, 403)
    assert.equal((await fetch(base + '/badges?adminPin=wrong')).status, 403)
    process.env.INTUNE_PUBLIC_URL = 'https://onsite.intune.test'
    const badgesRes = await fetch(base + '/badges?adminPin=8866')
    delete process.env.INTUNE_PUBLIC_URL
    assert.equal(badgesRes.status, 200)
    assert.match(badgesRes.headers.get('content-type'), /text\/html/)
    const badgesHtml = await badgesRes.text()
    assert.match(badgesHtml, /@page\{size:A4 portrait/)
    assert.match(badgesHtml, /InTune <em>同频<\/em>/)
    assert.match(badgesHtml, /扫码直达九宫格/)
    assert.ok(badgesHtml.includes('&lt;b&gt;小陆&lt;/b&gt;') && !badgesHtml.includes('<b>小陆</b>'))
    const newcomer = store.state().guests.find(g => g.name === '新朋友')
    assert.ok(badgesHtml.includes(`/?t=${newcomer.token}`))
    assert.ok(badgesHtml.includes(`<span class="bCode">${newcomer.code}</span>`))
    assert.ok(badgesHtml.includes(newcomer.table))
    const qrCount = (badgesHtml.match(/<svg /g) || []).length
    assert.equal(qrCount, store.state().guests.length)

    const notArrived = store.state().guests.find(g => g.name === '<b>小陆</b>')
    const arrivedOnlyHtml = await fetch(base + '/badges?adminPin=8866&arrived=1').then(r => r.text())
    assert.ok(!arrivedOnlyHtml.includes(`/?t=${notArrived.token}`))
    assert.ok(arrivedOnlyHtml.includes(`/?t=${newcomer.token}`))
    assert.ok(arrivedOnlyHtml.includes(`/?t=${me.token}`))

    // QR generator produces valid matrix + SVG for personal direct URL
    const directUrl = `https://onsite.intune.test/?t=${newcomer.token}`
    const matrix = buildMatrix(directUrl)
    const n = matrix.length
    assert.ok(n >= 21 && (n - 17) % 4 === 0)
    for (let i = 0; i < 7; i++) {
      assert.equal(matrix[0][i], 1); assert.equal(matrix[6][i], 1)
      assert.equal(matrix[i][0], 1); assert.equal(matrix[i][6], 1)
      assert.equal(matrix[0][n - 1 - i], 1); assert.equal(matrix[n - 1 - i][0], 1)
    }
    assert.equal(matrix[n - 8][8], 1)
    assert.match(qrSvg(directUrl), /^<svg[^>]+><rect[^>]+\/><path[^>]+\/><\/svg>$/)

    // Scanning badge link /?t=<token> auto-checks-in and lands directly on own bingo board
    const directPage = await mountH5('?t=' + encodeURIComponent(newcomer.token))
    assert.equal(directPage.storage.get('intune_onsite_token'), newcomer.token)
    assert.match(directPage.els.screen.innerHTML, /真人九宫格/)
    assert.match(directPage.els.screen.innerHTML, /新朋友/)
    const directBoard = await post('/api/board', {}, newcomer.token)
    assert.equal(directBoard.arrived, true)
    assert.equal(directBoard.guideSeen, true)

    console.log('PASS web-onsite H5: static+assets, demo roster, login+checkin, roster privacy, code verify, PIN redeem+replay guard, import/export, concise login + 3-step manual guide, /badges A4 print + QR + XSS guard, /?t=<token> direct board')
  } finally {
    server.close()
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile)
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
