const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const pay = require('../miniapps/cloudfunctions/intuneLive/pay')
const { handle } = require('../miniapps/cloudfunctions/intuneLive/service')

const APPID = 'wxfdec2a64057c1ba7'
const auth = OPENID => ({ APPID, OPENID })
const now = Date.parse('2026-12-20T12:00:00+08:00')

function memoryDb() {
  const tables = new Map()
  return {
    collection(name) {
      if (!tables.has(name)) tables.set(name, new Map())
      const rows = tables.get(name)
      const match = q => [...rows.values()].filter(r => Object.entries(q || {}).every(([k, v]) => r[k] === v))
      return {
        async add({ data }) {
          if (rows.has(data._id)) throw Error('duplicate')
          rows.set(data._id, structuredClone(data))
        },
        where(q) {
          return {
            limit(n) { this.n = n; return this },
            async get() { return { data: match(q).slice(0, this.n || 1000).map(x => structuredClone(x)) } },
            async update({ data }) {
              const list = match(q)
              for (const item of list) {
                const real = rows.get(item._id)
                for (const [k, v] of Object.entries(data)) {
                  if (k.startsWith('used.')) { real.used = { ...real.used, [k.slice(5)]: v } }
                  else real[k] = structuredClone(v)
                }
              }
              return { stats: { updated: list.length } }
            }
          }
        }
      }
    }
  }
}

// Generate a real RSA keypair and APIv3 key to verify production crypto paths.
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
})
const apiV3Key = '0123456789abcdef0123456789abcdef'
function encryptCallback(obj, ad = 'transaction', eventType = 'TRANSACTION.SUCCESS') {
  const nonce = crypto.randomBytes(12).toString('hex')
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(apiV3Key), Buffer.from(nonce))
  cipher.setAAD(Buffer.from(ad))
  const enc = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final(), cipher.getAuthTag()])
  const rawBody = JSON.stringify({ id: 'evt_' + nonce, event_type: eventType, resource: { ciphertext: enc.toString('base64'), nonce, associated_data: ad } })
  const timestamp = String(Math.floor(now / 1000)), wxNonce = 'test-nonce'
  const signature = pay.rsaSign(privateKey, `${timestamp}\n${wxNonce}\n${rawBody}\n`)
  return { headers: { 'Wechatpay-Timestamp': timestamp, 'Wechatpay-Nonce': wxNonce, 'Wechatpay-Signature': signature }, rawBody }
}
const refundCb = (outTradeNo, extra = {}, ad = 'refund') => encryptCallback({
  mchid: '1900000109', out_trade_no: outTradeNo, transaction_id: 'tx_' + outTradeNo,
  out_refund_no: 'RF_' + outTradeNo, refund_id: 'wx_refund_' + outTradeNo, refund_status: 'SUCCESS',
  amount: { total: 14900, refund: 14900, payer_total: 14900, payer_refund: 14900 }, ...extra
}, ad, 'REFUND.SUCCESS')

async function run() {
  const db = memoryDb()
  const deps = {
    mchid: '1900000109', privateKey, staffPin: '8866', staffOpenids: ['host1'],
    async gateway({ outTradeNo }) {
      const prepayId = 'prepay_' + outTradeNo
      return { prepayId, payment: pay.signJsapi({ appid: APPID, privateKey, prepayId, timestamp: '1787239200', nonce: 'n1' }) }
    },
    async verifyAndDecrypt({ headers, rawBody }) {
      if (!pay.verifyCallback({ headers, rawBody, platformCert: publicKey, nowSec: Math.floor(now / 1000) })) return null
      return pay.decryptResource(apiV3Key, JSON.parse(rawBody).resource)
    },
    async checkText(text) { return !text.includes('违规词') }
  }
  const call = (data, who = 'u1') => handle(data, auth(who), db, deps, now)
  const uidOf = openid => crypto.createHash('sha256').update(JSON.stringify([APPID, openid])).digest('hex').slice(0, 32)
  const tidOf = (openid, eventId) => crypto.createHash('sha256').update(JSON.stringify([APPID, openid, eventId])).digest('hex').slice(0, 32)

  // 1. Profile validation + content security
  assert.equal((await call({ action: 'saveProfile', profile: { nick: '', bio: 'x', industry: 'y' } })).error, 'FORM')
  assert.equal((await call({ action: 'saveProfile', profile: { nick: '违规词', bio: 'hi', industry: '科技' } })).error, 'SEC')
  await call({ action: 'saveProfile', profile: { nick: '阿禾', bio: '周五能说走就走的直球选手', industry: '科技', school: '清华', home: '四川', mbti: 'INFP', sign: '射手', pace: 'direct', energy: 'go', topics: ['摄影'], tags: ['直球主动'] } })

  // 2. Order blocked before review approval
  assert.equal((await call({ action: 'createOrder', eventId: 'off26' })).error, 'REVIEW')
  await db.collection('intune_applications').add({ data: { _id: tidOf('u1', 'off26'), status: 'approved' } })
  const order = await call({ action: 'createOrder', eventId: 'off26' })
  assert.ok(order.ok && order.payment.package.startsWith('prepay_id=prepay_IT'))
  assert.ok(pay.rsaVerify(publicKey, `${APPID}\n${order.payment.timeStamp}\n${order.payment.nonceStr}\n${order.payment.package}\n`, order.payment.paySign))

  // 3. Callback signature rejection, wrong amount rejection, valid idempotent callback
  const badCb = encryptCallback({ appid: APPID, mchid: deps.mchid, out_trade_no: order.orderId, transaction_id: 'tx1', trade_state: 'SUCCESS', amount: { total: 1 } })
  assert.equal((await call({ action: 'payNotify', ...badCb })).error, 'ORDER')
  const goodCb = encryptCallback({ appid: APPID, mchid: deps.mchid, out_trade_no: order.orderId, transaction_id: 'tx1', trade_state: 'SUCCESS', amount: { total: 14900 } })
  const tampered = { ...goodCb, headers: { ...goodCb.headers, 'Wechatpay-Signature': 'AAAA' } }
  assert.equal((await call({ action: 'payNotify', ...tampered })).error, 'SIGN')
  assert.equal((await call({ action: 'payNotify', ...goodCb })).ok, true)
  assert.equal((await call({ action: 'payNotify', ...goodCb })).idempotent, true)

  // 4. Sync ticket & check-in
  const sync = await call({ action: 'syncTicket', eventId: 'off26' })
  assert.ok(sync.paid && /^IT-[0-9A-Z]{7}$/.test(sync.pass) && /^\d{4}$/.test(sync.code))
  const arrival = await call({ action: 'checkin', eventId: 'off26' })
  assert.equal(arrival.justArrived, true)
  assert.equal((await call({ action: 'checkin', eventId: 'off26' })).justArrived, false)

  // 5. Seed 5 real guests from external signup tool, check them in via host, claim token
  const guests = [
    { token: 'G1', profile: { nick: 'Leo', bio: '白天写代码晚上打鼓', industry: '科技', school: '清华', home: '北京', mbti: 'ENTP', pace: 'direct', topics: ['音乐', '科技'] } },
    { token: 'G2', profile: { nick: '见川', bio: '喜欢绕远路找小店', industry: '建筑', school: '央美', home: '四川', mbti: 'INTJ', pace: 'slow', topics: ['散步', '摄影'] } },
    { token: 'G3', profile: { nick: '晚晴', bio: '拍完一卷胶片再回家', industry: '媒体', school: '复旦', home: '上海', mbti: 'INFP', pace: 'direct', topics: ['摄影', '旅行'] } }
  ]
  assert.equal((await call({ action: 'seedRoster', eventId: 'off26', guests, staffPin: '0000' })).error, 'DENIED')
  assert.equal((await call({ action: 'seedRoster', eventId: 'off26', guests, staffPin: '8866' }, 'u1')).seeded, 3)
  for (const g of guests) {
    const claimed = await call({ action: 'claimTicket', eventId: 'off26', token: g.token }, 'claimer_' + g.token)
    assert.ok(claimed.ok && /^\d{4}$/.test(claimed.code))
  }
  // Host checks in seeded tickets directly in DB to simulate door scan
  const trows = db.collection('intune_tickets')
  const allTickets = (await trows.where({ eventId: 'off26' }).get()).data
  for (const t of allTickets) await trows.where({ _id: t._id }).update({ data: { status: 'arrived' } })

  // 6. Dynamic board & code verification
  const board = await call({ action: 'board', eventId: 'off26' })
  assert.equal(board.board.length, 9)
  assert.equal(board.candidates.length, 3)
  assert.ok(!board.candidates.some(c => c.code))
  const guestList = allTickets.filter(t => t.uid !== uidOf('u1'))
  const schoolIdx = board.board.find(c => c.id === 'school')?.index ?? 0
  assert.equal((await call({ action: 'verifyCell', eventId: 'off26', cellIndex: schoolIdx, guestUid: guestList[0].uid, code: '0000' })).error, 'CODE')

  // Solve first 3 cells with matching guests
  let solvedCount = 0
  for (let i = 0; i < 9; i++) {
    const b = await call({ action: 'board', eventId: 'off26' })
    const cell = b.board[i]
    if (cell.marked) continue
    let matched = null
    for (const [idx, token] of ['G1', 'G2', 'G3'].entries()) {
      const t = guestList[idx]
      const res = await call({ action: 'verifyCell', eventId: 'off26', cellIndex: i, guestUid: t.uid, code: t.code })
      if (res.ok) { matched = res; solvedCount++; break }
    }
    if (solvedCount >= 3) break
  }
  const after3 = await call({ action: 'board', eventId: 'off26' })
  assert.ok(after3.solvedCount >= 3)
  if (after3.line >= 0) {
    const bingoGift = after3.gifts.find(g => g.kind === 'bingo')
    assert.equal(bingoGift.locked, false)
    assert.equal((await call({ action: 'redeemGift', eventId: 'off26', kind: 'bingo', staffPin: '9999' })).error, 'DENIED')
    assert.equal((await call({ action: 'redeemGift', eventId: 'off26', kind: 'bingo', staffPin: '8866' })).redeemed, true)
    assert.equal((await call({ action: 'redeemGift', eventId: 'off26', kind: 'bingo', staffPin: '8866' })).error, 'USED')
  }
  assert.equal((await call({ action: 'redeemGift', eventId: 'off26', kind: 'plus', staffPin: '8866' })).error, 'LOCKED')

  // 7. Refund on checked-in order: signature guard + manual review protection + idempotency
  const u1Refund = refundCb(order.orderId)
  const badSigRefund = { ...u1Refund, headers: { ...u1Refund.headers, 'Wechatpay-Signature': 'AAAA' } }
  assert.equal((await call({ action: 'refundNotify', ...badSigRefund })).error, 'SIGN')
  const checkedInRes = await call({ action: 'refundNotify', ...u1Refund })
  assert.deepEqual(checkedInRes, { ok: true, orderId: order.orderId, manualReview: true, reason: 'CHECKED_IN' })
  const u1OrderRow = (await db.collection('intune_orders').where({ _id: order.orderId }).get()).data[0]
  assert.equal(u1OrderRow.status, 'refunded')
  assert.equal(u1OrderRow.manualReview, true)
  assert.equal(u1OrderRow.refundNo, 'RF_' + order.orderId)
  const u1TicketRow = (await trows.where({ _id: tidOf('u1', 'off26') }).get()).data[0]
  assert.equal(u1TicketRow.status, 'arrived')
  assert.match(u1TicketRow.code, /^\d{4}$/)
  assert.equal((await call({ action: 'refundNotify', ...u1Refund })).idempotent, true)
  assert.equal((await call({ action: 'refundNotify', ...u1Refund })).manualReview, true)
  assert.equal((await call({ action: 'board', eventId: 'off26' })).ok, true)

  // 8. Refund on paid (not checked-in) order: field/amount/status guards, ticket void, syncTicket, replay
  await call({ action: 'saveProfile', profile: { nick: '小舟', bio: '喜欢散步和咖啡', industry: '设计' } }, 'u2')
  await db.collection('intune_applications').add({ data: { _id: tidOf('u2', 'off26'), status: 'approved' } })
  const order2 = await call({ action: 'createOrder', eventId: 'off26' }, 'u2')
  assert.ok(order2.ok)
  assert.equal((await call({ action: 'refundNotify', ...refundCb(order2.orderId) }, 'u2')).error, 'STATE')
  const pay2 = encryptCallback({ appid: APPID, mchid: deps.mchid, out_trade_no: order2.orderId, transaction_id: 'tx2', trade_state: 'SUCCESS', amount: { total: 14900 } })
  assert.equal((await call({ action: 'payNotify', ...pay2 }, 'u2')).ok, true)

  assert.equal((await call({ action: 'refundNotify', ...refundCb(order2.orderId, { out_refund_no: '' }) }, 'u2')).error, 'REFUND')
  assert.equal((await call({ action: 'refundNotify', ...refundCb(order2.orderId, { amount: { total: 14900, refund: 100 } }) }, 'u2')).error, 'ORDER')
  assert.equal((await call({ action: 'refundNotify', ...refundCb(order2.orderId, { amount: { total: 1, refund: 1 } }) }, 'u2')).error, 'ORDER')
  assert.equal((await call({ action: 'refundNotify', ...refundCb(order2.orderId, { mchid: 'wrong' }) }, 'u2')).error, 'ORDER')
  assert.equal((await call({ action: 'refundNotify', ...refundCb('IT_NOT_EXIST') }, 'u2')).error, 'ORDER')
  const abnormal = await call({ action: 'refundNotify', ...refundCb(order2.orderId, { refund_status: 'ABNORMAL' }) }, 'u2')
  assert.deepEqual(abnormal, { ok: true, ignored: true, status: 'ABNORMAL' })
  assert.equal((await call({ action: 'syncTicket', eventId: 'off26' }, 'u2')).paid, true)

  const refund2 = refundCb(order2.orderId)
  const voided = await call({ action: 'refundNotify', ...refund2 }, 'u2')
  assert.deepEqual(voided, { ok: true, orderId: order2.orderId, ticketVoided: true, quotaReleased: true })
  const order2Row = (await db.collection('intune_orders').where({ _id: order2.orderId }).get()).data[0]
  assert.equal(order2Row.status, 'refunded')
  assert.equal(order2Row.manualReview, undefined)
  const ticket2Row = (await trows.where({ _id: tidOf('u2', 'off26') }).get()).data[0]
  assert.equal(ticket2Row.status, 'refunded')
  assert.equal(ticket2Row.code, '')
  assert.deepEqual(ticket2Row.solved, {})
  assert.deepEqual(ticket2Row.used, {})
  const sync2 = await call({ action: 'syncTicket', eventId: 'off26' }, 'u2')
  assert.equal(sync2.paid, false)
  assert.equal(sync2.refunded, true)
  assert.equal(sync2.pass, '')
  assert.equal((await call({ action: 'checkin', eventId: 'off26' }, 'u2')).justArrived, false)
  assert.equal((await call({ action: 'board', eventId: 'off26' }, 'u2')).error, 'CHECKIN')
  const replay2 = await call({ action: 'refundNotify', ...refund2 }, 'u2')
  assert.deepEqual(replay2, { ok: true, idempotent: true, manualReview: false })

  // 9. Quota release after refund: full event blocks new orders, refund frees a seat, re-payment reactivates ticket
  const capDb = memoryDb()
  const capCall = (data, who = 'buyer1') => handle(data, auth(who), capDb, deps, now)
  const capacity = require('../miniapps/cloudfunctions/intuneLive/config').events.off26.capacity
  const fillerGuests = Array.from({ length: capacity - 1 }, (_, i) => ({
    token: 'F' + i, profile: { nick: '嘉宾' + i, bio: '下班来坐坐', industry: '科技' }
  }))
  assert.equal((await capCall({ action: 'seedRoster', eventId: 'off26', guests: fillerGuests, staffPin: '8866' }, 'host1')).seeded, capacity - 1)
  for (const who of ['buyer1', 'buyer2']) {
    await capCall({ action: 'saveProfile', profile: { nick: who, bio: '下班来坐坐', industry: '科技' } }, who)
    await capDb.collection('intune_applications').add({ data: { _id: tidOf(who, 'off26'), status: 'approved' } })
  }
  const capOrder1 = await capCall({ action: 'createOrder', eventId: 'off26' }, 'buyer1')
  await capCall({ action: 'payNotify', ...encryptCallback({ appid: APPID, mchid: deps.mchid, out_trade_no: capOrder1.orderId, transaction_id: 'tx_b1', trade_state: 'SUCCESS', amount: { total: 14900 } }) }, 'buyer1')
  assert.equal((await capCall({ action: 'createOrder', eventId: 'off26' }, 'buyer2')).error, 'FULL')
  const capRefund = await capCall({ action: 'refundNotify', ...refundCb(capOrder1.orderId) }, 'buyer1')
  assert.equal(capRefund.quotaReleased, true)
  const capOrder2 = await capCall({ action: 'createOrder', eventId: 'off26' }, 'buyer2')
  assert.ok(capOrder2.ok && capOrder2.orderId)
  const rebook = await capCall({ action: 'createOrder', eventId: 'off26' }, 'buyer1')
  assert.ok(rebook.ok && !rebook.alreadyPaid)
  await capCall({ action: 'payNotify', ...encryptCallback({ appid: APPID, mchid: deps.mchid, out_trade_no: rebook.orderId, transaction_id: 'tx_b1_new', trade_state: 'SUCCESS', amount: { total: 14900 } }) }, 'buyer1')
  const rebookSync = await capCall({ action: 'syncTicket', eventId: 'off26' }, 'buyer1')
  assert.ok(rebookSync.paid && !rebookSync.refunded && /^IT-[0-9A-Z]{7}$/.test(rebookSync.pass))

  // 10. Real index.js HTTP trigger entrypoint: dispatch TRANSACTION.SUCCESS vs REFUND.SUCCESS / /refund path, 400 on failure
  const Module = require('node:module')
  const httpDb = memoryDb()
  const origLoad = Module._load
  Module._load = function (request, ...rest) {
    if (request === 'wx-server-sdk') return {
      init() {}, database: () => httpDb, getWXContext: () => ({}),
      openapi: { security: { async msgSecCheck() { return {} } } }
    }
    return origLoad.call(this, request, ...rest)
  }
  const savedEnv = { ...process.env }
  const realDateNow = Date.now
  try {
    Date.now = () => now
    Object.assign(process.env, {
      TCB_ENV: 'test-env', WXPAY_MCHID: deps.mchid, WXPAY_SERIAL: 'serial1',
      WXPAY_PRIVATE_KEY: privateKey, WXPAY_PLATFORM_CERT: publicKey, WXPAY_APIV3_KEY: apiV3Key
    })
    delete require.cache[require.resolve('../miniapps/cloudfunctions/intuneLive/index')]
    const cloudEntry = require('../miniapps/cloudfunctions/intuneLive/index').main
    const httpOrder = { _id: 'IT_HTTP_001', uid: 'http_uid', openid: 'http_openid', eventId: 'off26', amountFen: 14900, status: 'pending', createdAt: now }
    await httpDb.collection('intune_orders').add({ data: httpOrder })
    const asHttp = ({ headers, rawBody }) => ({ httpMethod: 'POST', headers, body: rawBody })
    const payHttp = await cloudEntry({
      path: '/wxpay/notify',
      ...asHttp(encryptCallback({ appid: APPID, mchid: deps.mchid, out_trade_no: httpOrder._id, transaction_id: 'tx_http', trade_state: 'SUCCESS', amount: { total: 14900 } }))
    })
    assert.equal(payHttp.statusCode, 200)
    assert.equal((await httpDb.collection('intune_tickets').where({ uid: 'http_uid' }).get()).data.length, 1)

    const rfHttp = refundCb(httpOrder._id)
    const refundHttp = await cloudEntry({ path: '/wxpay/notify', ...asHttp(rfHttp) })
    assert.equal(refundHttp.statusCode, 200)
    assert.equal(JSON.parse(refundHttp.body).code, 'SUCCESS')
    assert.equal((await httpDb.collection('intune_tickets').where({ uid: 'http_uid' }).get()).data[0].status, 'refunded')

    const noEventType = JSON.parse(rfHttp.rawBody)
    delete noEventType.event_type
    const ts = String(Math.floor(now / 1000)), rawNoType = JSON.stringify(noEventType)
    const pathRefund = await cloudEntry({
      path: '/wxpay/refund',
      ...asHttp({
        headers: { 'Wechatpay-Timestamp': ts, 'Wechatpay-Nonce': 'n2', 'Wechatpay-Signature': pay.rsaSign(privateKey, `${ts}\nn2\n${rawNoType}\n`) },
        rawBody: rawNoType
      })
    })
    assert.equal(pathRefund.statusCode, 200)

    const badHttp = await cloudEntry({ path: '/wxpay/refund', ...asHttp({ headers: {}, rawBody: '{bad json' }) })
    assert.equal(badHttp.statusCode, 400)
    assert.equal(JSON.parse(badHttp.body).code, 'FAIL')
    const wrongAmountHttp = await cloudEntry({ path: '/wxpay/refund', ...asHttp(refundCb(httpOrder._id, { amount: { total: 1, refund: 1 } })) })
    assert.equal(wrongAmountHttp.statusCode, 400)
  } finally {
    Date.now = realDateNow
    Module._load = origLoad
    process.env = savedEnv
  }

  console.log('PASS intuneLive: profile+sec, V3 JSAPI sign, review gate, AES-GCM callback verify+idempotency, ticket issue, check-in, external roster seed+claim, dynamic bingo, code guard, PIN redeem, refundNotify (checked-in manual guard, ticket void, idempotency, quota release, rebook), HTTP trigger dispatch')
}
run().catch(e => { console.error(e); process.exitCode = 1 })
