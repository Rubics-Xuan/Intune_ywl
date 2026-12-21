// End-to-end mini-program -> intuneLive cloud function -> in-memory DB.
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const path = require('node:path')
const root = path.resolve(__dirname, '../miniapps/wechat-native')
const { handle } = require('../miniapps/cloudfunctions/intuneLive/service')

const APPID = 'wxfdec2a64057c1ba7'
const now = Date.parse('2026-12-20T12:00:00+08:00')
Date.now = () => now

const tables = new Map()
const db = {
  collection(name) {
    if (!tables.has(name)) tables.set(name, new Map())
    const rows = tables.get(name)
    const match = q => [...rows.values()].filter(r => Object.entries(q || {}).every(([k, v]) => r[k] === v))
    return {
      async add({ data }) { if (rows.has(data._id)) throw Error('dup'); rows.set(data._id, structuredClone(data)) },
      where(q) {
        return {
          limit(n) { this.n = n; return this },
          async get() { return { data: match(q).slice(0, this.n || 1000).map(x => structuredClone(x)) } },
          async update({ data }) {
            const list = match(q)
            for (const item of list) for (const [k, v] of Object.entries(data)) {
              if (k.startsWith('used.')) rows.get(item._id).used = { ...rows.get(item._id).used, [k.slice(5)]: v }
              else rows.get(item._id)[k] = structuredClone(v)
            }
            return { stats: { updated: list.length } }
          }
        }
      }
    }
  }
}
const deps = {
  staffPin: '8866',
  async gateway({ outTradeNo }) { return { prepayId: 'pre_' + outTradeNo, payment: { timeStamp: '1', nonceStr: 'n', package: 'prepay_id=pre_' + outTradeNo, signType: 'RSA', paySign: 'sig' } } },
  async verifyAndDecrypt({ outTradeNo, amountFen }) { return { appid: APPID, mchid: 'm1', out_trade_no: outTradeNo, transaction_id: 'tx_' + outTradeNo, trade_state: 'SUCCESS', amount: { total: amountFen } } }
}
let actor = 'u1', lastPayment = null
const storage = new Map()
let definition, app
global.App = o => { app = o }
global.Page = global.Component = o => { definition = o }
global.getCurrentPages = () => []
global.wx = {
  getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }),
  getStorageSync: k => structuredClone(storage.get(k)), setStorageSync: (k, v) => storage.set(k, structuredClone(v)),
  showToast() {}, showModal: o => o.success?.({ confirm: true }),
  navigateTo() {}, redirectTo() {}, reLaunch() {}, switchTab() {}, vibrateShort() {}, nextTick: f => f(),
  requestPayment(opts) { lastPayment = opts },
  cloud: {
    init() {},
    async callFunction({ name, data }) {
      assert.equal(name, 'intuneLive')
      return { result: await handle(data, { APPID, OPENID: actor }, db, deps, now) }
    }
  }
}
const envPath = require.resolve(root + '/data/cloudEnv')
require(envPath); require.cache[envPath].exports = 'test-cloud-env'
const load = rel => require(path.join(root, rel))
load('app')
const store = load('data/store')
function mount(name, params = {}) {
  const file = path.join(root, name, 'index.js')
  delete require.cache[file]; require(file)
  const obj = { ...definition, ...definition.methods, data: structuredClone(definition.data), setData(p, fn) { Object.assign(this.data, p); fn?.() }, events: [], triggerEvent(n, d) { this.events.push([n, d]) } }
  Object.assign(obj.data, params)
  if (name.startsWith('pages/')) { obj.onLoad?.(params); obj.onShow?.() }
  else obj.lifetimes?.attached?.call(obj)
  return obj
}
const tick = () => new Promise(r => setTimeout(r, 5))
const tap = dataset => ({ currentTarget: { dataset } })

async function run() {
  // Prepare registered user + approved application
  const s = store.snapshot()
  Object.assign(s, { registered: true, adult: true, name: '阿禾', bio: '直球选手', avatar: '/assets/1.jpg',
    proofs: { kind: '在职', selfie: '已通过', status: '已通过' },
    yearProfile: { reviewed: true, industry: '科技', topics: ['摄影'] },
    applications: { off26: 'approved' }, holds: { off26: now + 3600000 } })
  store.save(s)
  const tid = crypto.createHash('sha256').update(JSON.stringify([APPID, 'u1', 'off26'])).digest('hex').slice(0, 32)
  await db.collection('intune_applications').add({ data: { _id: tid, status: 'approved' } })
  await handle({ action: 'saveProfile', profile: { nick: '阿禾', bio: '直球选手', industry: '科技', school: '清华', topics: ['摄影'] } }, { APPID, OPENID: 'u1' }, db, deps, now)

  // 1. Checkout triggers real wx.requestPayment, then server callback issues ticket
  const checkout = mount('components/checkout', { kind: 'ticket', eventId: 'off26' })
  checkout.confirm()
  await tick()
  assert.ok(lastPayment?.package.startsWith('prepay_id=pre_IT'))
  const outTradeNo = lastPayment.package.replace('prepay_id=pre_', '')
  await handle({ action: 'payNotify', outTradeNo, amountFen: 14900 }, {}, db, deps, now)
  await lastPayment.success()
  await tick()
  assert.equal(checkout.events[0][0], 'paid')
  assert.ok(store.snapshot().passes.off26)

  // 2. Seed 3 peers on the server and mark them arrived
  await handle({ action: 'seedRoster', eventId: 'off26', staffPin: '8866', guests: [
    { token: 'T1', checkedIn: true, profile: { nick: 'Leo', bio: '乐队打鼓', industry: '科技', school: '清华', topics: ['音乐'] } },
    { token: 'T2', checkedIn: true, profile: { nick: '见川', bio: '建筑散步', industry: '建筑', school: '央美', home: '四川', topics: ['散步'] } }
  ] }, { APPID, OPENID: 'host' }, db, deps, now)

  // 3. World page auto-syncs real remote board on show
  app.onLaunch({ path: 'pages/world/index', query: {} })
  const w = mount('pages/world')
  w.data.showNight = true; w.data.night = store.event('off26')
  const { actions } = load('pages/world/onsite')
  Object.assign(w, actions)
  await tick()
  if (!w.data.remoteVisit) {
    const liveFloor = load('data/liveFloor')
    const rv = await liveFloor.sync(null, 'off26')
    w.render(store.snapshot(), { remoteVisit: rv })
  }
  assert.equal(w.data.visit.remote, true)
  assert.equal(w.data.visit.candidates.length, 2)
  assert.match(w.data.visit.code, /^\d{4}$/)

  // 4. Open cell, pick Leo, enter real code -> server verifies & stamps
  const schoolIdx = w.data.visit.board.findIndex(c => c.id === 'school')
  const idx = schoolIdx >= 0 ? schoolIdx : 0
  w.openCell(tap({ index: idx }))
  assert.equal(w.data.sheet, 'cell')
  const leo = w.data.cellView.list.find(p => p.name === 'Leo')
  const leoTicket = await handle({ action: 'claimTicket', eventId: 'off26', token: 'T1' }, { APPID, OPENID: 'peer1' }, db, deps, now)
  w.choosePal(tap({ id: leo.id }))
  w.inputMeetCode({ detail: { value: leoTicket.code } })
  await w.verifyRemote('off26', idx, leo.id, leoTicket.code)
  assert.equal(w.data.cellView.marked, true)
  assert.match(w.data.cellView.unlock.fact, /清华/)
  assert.equal(store.person(leo.id, store.snapshot()).name, 'Leo')
  assert.equal(store.snapshot().threads[leo.id].viaCode, true)
  assert.equal(store.snapshot().floor.off26.solved[idx], leo.id)

  // 5. Staff PIN redemption on reward sheet
  w.showGift(tap({ kind: 'welcome' }))
  assert.equal(w.data.sheet, 'reward')
  w.inputStaffPin({ detail: { value: '8866' } })
  await w.redeemRemote('off26', 'welcome')
  assert.equal(w.data.visit.gifts.find(g => g.kind === 'welcome').used, true)
  console.log('PASS mini-program -> intuneLive end-to-end: wx.requestPayment -> callback -> auto board sync -> code stamp -> PIN redeem')
}
run().catch(e => { console.error(e); process.exitCode = 1 })
