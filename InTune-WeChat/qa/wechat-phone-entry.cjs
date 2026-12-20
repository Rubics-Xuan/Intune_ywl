// Real phone QR-code entry rehearsal: iOS + preview build + empty device storage.
const assert = require('node:assert/strict')
const path = require('node:path')
const root = path.resolve(__dirname, '../miniapps/wechat-native')
Date.now = () => Date.parse('2026-12-20T18:00:00+08:00')
const storage = new Map()
let route = '', pages = [], definition, app
global.wx = {
  getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }),
  getDeviceInfo: () => ({ platform: 'ios' }),
  getStorageSync: k => structuredClone(storage.get(k)), setStorageSync: (k, v) => storage.set(k, structuredClone(v)),
  showToast() {}, showModal: o => o.success({ confirm: true }),
  navigateTo: o => { route = o.url }, redirectTo: o => { route = o.url },
  reLaunch: o => { route = o.url }, switchTab: o => { route = o.url }, navigateBack: () => { route = 'back' },
  vibrateShort() {}, nextTick: f => f()
}
global.App = o => { app = o }
global.Page = global.Component = o => { definition = o }
global.getCurrentPages = () => pages
const load = rel => require(path.join(root, rel))
function mount(name, params = {}) {
  const file = path.join(root, name, 'index.js')
  delete require.cache[file]; require(file)
  const obj = { ...definition, ...definition.methods, route: name + '/index', data: structuredClone(definition.data),
    setData(p, fn) { Object.assign(this.data, p); fn?.() }, triggerEvent() {} }
  if (name.startsWith('pages/')) { pages.push(obj); obj.onLoad?.(params); obj.onShow?.() }
  else { Object.assign(obj.data, params); obj.lifetimes?.attached?.call(obj) }
  return obj
}
const tap = dataset => ({ currentTarget: { dataset } })
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function run() {
  load('app')
  // Path A: colleague scans QR -> clean InTune landing -> quiz FIRST -> one-click ticket -> Bingo + guide
  app.onLaunch({ path: 'pages/register/index', query: {} })
  const reg = mount('pages/register')
  assert.equal(reg.data.routing, undefined, 'must not redirect away from QR landing')
  assert.equal(reg.data.first.id, 'off26', 'landing must feature 12.25 bistro, not old catalog')
  assert.equal(reg.data.step, -1)

  reg.firstAction()
  assert.equal(reg.data.loginOpen, true)
  reg.confirmLogin()
  assert.equal(reg.data.step, 1)
  assert.equal(reg.data.paper, true)
  assert.equal(reg.data.quizDone, false)
  assert.equal(reg.data.quizQ.id, 'intent', 'Step 1 must show scenario quiz first, not a wall of inputs')

  reg.pickQuiz(tap({ qid: 'intent', val: 'serious' })); await sleep(240)
  assert.equal(reg.data.quizQ.id, 'energy')
  reg.pickQuiz(tap({ qid: 'energy', val: 'go' })); await sleep(240)
  reg.pickQuiz(tap({ qid: 'pace', val: 'direct' })); await sleep(240)
  assert.equal(reg.data.quizQ.follow, true)
  reg.pickQuiz(tap({ qid: 'follow', val: 'direct2' })); await sleep(240)
  reg.toggleQuizInterest(tap({ v: 'wine' }))
  reg.pickQuizSub(tap({ parent: 'wine', v: 'tipsy' }))
  reg.finishQuiz()
  assert.equal(reg.data.quizDone, true)
  assert.match(reg.data.bio, /直球选手/)
  assert.ok(reg.data.topics.length >= 1, 'quiz auto-fills interests')

  reg.field({ ...tap({ key: 'nick' }), detail: { value: 'Jojo' } })
  reg.next()
  assert.equal(reg.data.step, 2)
  reg.pickDating(tap({ k: 'genderIdx', v: '0' }))
  reg.pickDating(tap({ k: 'seeksIdx', v: '1' }))
  reg.pickBirth({ detail: { value: '1995-05-20' } })
  reg.field({ ...tap({ key: 'bpSchool' }), detail: { value: '清华大学' } })
  reg.field({ ...tap({ key: 'customWant' }), detail: { value: '夜跑' } })
  reg.field({ ...tap({ key: 'industry' }), detail: { value: '产品经理' } })
  reg.next()
  assert.equal(reg.data.step, 3, 'local trial must not force a social profile URL')
  reg.testPhoto(tap({ photo: 7 }))
  reg.consent({ detail: { value: ['adult', 'ok'] } })
  reg.next()
  assert.equal(route, '/pages/event/index?id=off26')

  const ev = mount('pages/event', { id: 'off26' })
  assert.equal(ev.data.status, 'pending')
  ev.simulate(tap({ to: 'approved', pay: true }))
  assert.equal(ev.data.sheet, 'checkout')
  const pay = mount('components/checkout', { eventId: 'off26', kind: 'ticket' })
  pay.confirm(); ev.paid()
  assert.equal(ev.data.sheet, 'review', 'payment must immediately reveal ticket + enter-onsite CTA')
  assert.ok(ev.data.admissionPayload)
  ev.simulate(tap({ to: 'arrived' }))
  assert.equal(route, '/pages/world/index')

  const w = mount('pages/world')
  assert.ok(w.data.visit, 'Bingo board must be visible right after check-in')
  assert.equal(w.data.guideOpen, true, '15s host-less guide must auto-open on first arrival')
  assert.equal(w.data.visit.board.length, 9)
  assert.match(w.data.visit.code, /^\d{4}$/)

  // Path B: colleague taps "直接体验现场九宫格" from a fresh install -> 1 tap to Bingo
  storage.clear(); pages = []; route = ''
  app.onLaunch({ path: 'pages/register/index', query: {} })
  const quick = mount('pages/register')
  quick.quickFloor()
  assert.equal(route, '/pages/world/index')
  const qw = mount('pages/world')
  assert.ok(qw.data.visit && qw.data.visit.board.length === 9)
  assert.equal(qw.data.guideOpen, true)
  console.log('PASS real-phone QR entry: clean landing -> quiz-first -> auto card -> no-URL step 2 -> pay auto-ticket -> Bingo + 15s guide; 1-tap quickFloor')
}
run().catch(e => { console.error(e); process.exitCode = 1 })
