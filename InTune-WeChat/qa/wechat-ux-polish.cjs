// Lightweight unit checks for Me profile completeness, Chats/Chat render data and UX copy.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../miniapps/wechat-native')
const values = new Map()
let clock = Date.parse('2026-12-25T22:00:00+08:00')
Date.now = () => clock
let lastRoute = ''
global.getCurrentPages = () => [{ route: 'pages/world/index' }, { route: 'pages/me/index' }]
global.wx = {
  getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }),
  getStorageSync: k => structuredClone(values.get(k)),
  setStorageSync: (k, v) => values.set(k, structuredClone(v)),
  showModal: o => o.success({ confirm: true }),
  showActionSheet: o => o.success({ tapIndex: 0 }),
  navigateTo: o => { lastRoute = o.url },
  redirectTo: o => { lastRoute = o.url },
  switchTab: o => { lastRoute = o.url },
  navigateBack: () => { lastRoute = 'back' },
  setNavigationBarTitle() {}
}
function load(folder, props = {}) {
  let def
  global.Page = global.Component = o => { def = o }
  const file = require.resolve(path.join(root, folder, 'index.js'))
  delete require.cache[file]
  require(file)
  const inst = {
    ...def, ...def.methods, data: { ...structuredClone(def.data || {}), ...props }, events: [],
    setData(patch, done) {
      for (const [key, value] of Object.entries(patch)) {
        const arr = /^(\w+)\[(\d+)\]$/.exec(key)
        if (arr) this.data[arr[1]][arr[2]] = value
        else this.data[key] = value
      }
      done?.()
    },
    triggerEvent(name, detail) { this.events.push([name, detail]) }
  }
  inst.onShow?.()
  inst.lifetimes?.attached?.call(inst)
  return inst
}
const tap = dataset => ({ currentTarget: { dataset }, detail: {} })
const store = require(path.join(root, 'data/store'))

// 1. Me profile completeness across onboarding stages
store.setMode('sample')
values.clear()
const guest = load('pages/me')
assert.deepEqual(guest.data.completeness, { percent: 0, hint: '建立名片，认识同频的人' })

const profile = store.snapshot()
Object.assign(profile, { registered: true, adult: true, name: '阿禾', bio: '周末喜欢逛旧书店。' })
store.save(profile)
assert.deepEqual(load('pages/me').data.completeness, { percent: 40, hint: '传张照片，名片更生动' })

profile.avatar = '/assets/7.jpg'
store.save(profile)
assert.deepEqual(load('pages/me').data.completeness, { percent: 60, hint: '补充兴趣，推荐更准' })

profile.yearProfile = { industry: '产品设计', topics: ['摄影', '散步'], reviewed: true }
store.save(profile)
assert.deepEqual(load('pages/me').data.completeness, { percent: 85, hint: '补全相处偏好，遇见同频' })

profile.quizProfile = { intent: 'serious', energy: 'go', pace: 'direct', tags: ['认真恋爱', '直球主动'], interests: ['小酌微醺'], done: true }
store.save(profile)
const fullMe = load('pages/me')
assert.deepEqual(fullMe.data.completeness, { percent: 100, hint: '资料已完善' })

// Bingo school + interest also contribute when yearProfile/quiz are absent
const bingoOnly = { ...store.snapshot(), yearProfile: undefined, quizProfile: undefined, interest: '摄影', bingoProfile: { school: '清华' } }
store.save(bingoOnly)
assert.deepEqual(load('pages/me').data.completeness, { percent: 85, hint: '补全相处偏好，遇见同频' })

// Existing Me handlers keep their contracts
store.save(profile)
fullMe.refresh({ type: 'update', detail: {} })
assert.equal(fullMe.data.completeness.percent, 100)
fullMe.pet(tap({ index: 3 }))
assert.equal(fullMe.data.petName, store.personas[3][0])
fullMe.appearance(tap({ value: '蓝晒' }))
assert.equal(fullMe.data.theme, 'theme2')
fullMe.open(tap({ sheet: 'settings' }))
assert.equal(fullMe.data.sheet, 'settings')
fullMe.close()
assert.equal(fullMe.data.sheet, '')
fullMe.previewRegistration()
assert.equal(lastRoute, '/pages/register/index?preview=1')

// 2. Chats empty states
values.clear()
const emptyList = load('pages/chats')
assert.equal(emptyList.data.tab, 'matches')
assert.equal(emptyList.data.matches.length, 0)
emptyList.tab(tap({ tab: 'inbox' }))
assert.equal(emptyList.data.rows.length, 0)
assert.equal(emptyList.data.nextMeet, null)

// 3. Chats + Chat key render data: active session, post-event recap and meetup confirmation
const s = store.snapshot()
Object.assign(s, {
  registered: true, adult: true, name: '阿禾', day: '2026-12-25',
  applications: { bar26: 'approved', off26: 'arrived' },
  orders: [{ eventId: 'bar26', kind: 'ticket', status: 'complete', total: 19.9, method: '微信支付', created: clock - 86400000 }],
  threads: {
    'bar26-5': { messages: [], eventId: 'bar26', opener: '你最想听哪首歌的现场版？', date: '', updated: clock - 120000 },
    'off26-9': { messages: [], eventId: 'off26', opener: '你有一张舍不得删的照片吗？', date: '', updated: clock - 60000 },
    '1': { messages: [{ id: 0, who: 'peer', text: '周日去什刹海拍照吗？' }], date: '', updated: clock }
  }
})
store.save(s)
const list = load('pages/chats')
assert.equal(list.data.tab, 'inbox')
assert.equal(list.data.threadCount, 3)
assert.equal(list.data.rows[0].id, '1')
assert.equal(list.data.rows.find(r => r.id === 'bar26-5').preview, '已互选，打个招呼吧')
assert.equal(list.data.rows.find(r => r.id === 'bar26-5').event, '酒吧')

list.tab(tap({ tab: 'matches' }))
assert.equal(list.data.matches.length, 2)
assert.equal(list.data.matches[0].id, 'off26-9')
assert.equal(list.data.matches[0].pass, '票根')
assert.equal(list.data.matches[0].cover, true)
assert.equal(list.data.matches[1].id, 'bar26-5')
assert.equal(list.data.matches[1].pass, '入场码')
assert.equal(list.data.matches[1].opener, '你最想听哪首歌的现场版？')

// Post-event private chat opener fills a private draft, then sends
list.match(tap({ id: 'off26-9' }))
assert.equal(list.data.threadId, 'off26-9')
assert.equal(store.draft('off26-9'), '你有一张舍不得删的照片吗？')
const recapChat = load('components/chat', { peerId: 'off26-9' })
assert.equal(recapChat.data.peer.name, '晚晴')
assert.equal(recapChat.data.openerText, '你有一张舍不得删的照片吗？')
assert.equal(recapChat.data.draft, '你有一张舍不得删的照片吗？')
recapChat.send()
assert.equal(store.snapshot().threads['off26-9'].messages[0].text, '你有一张舍不得删的照片吗？')

// Suggested opener button + meetup confirmation on the active session
const chat = load('components/chat', { peerId: 'bar26-5' })
assert.equal(chat.data.peer.name, 'Leo')
assert.equal(chat.data.eventTitle, '年末下班酒局')
assert.equal(chat.data.messages.length, 0)
chat.opener()
assert.equal(chat.data.draft, '你最想听哪首歌的现场版？')
chat.send()
assert.equal(chat.data.messages.length, 2)
chat.schedule()
assert.equal(chat.data.date, 'offered')
chat.confirm()
assert.equal(chat.data.date, 'mine')
chat.peerConfirm()
assert.equal(chat.data.date, 'confirmed')
assert.equal(chat.data.trips.length, 1)
assert.ok(chat.data.trips[0].when && chat.data.trips[0].where)

list.closeThread()
list.refresh()
assert.match(list.data.rows.find(r => r.id === 'bar26-5').preview, /^约好了 · /)
list.search({ detail: { value: 'Leo' } })
assert.equal(list.data.rows.length, 1)
assert.equal(list.data.rows[0].id, 'bar26-5')
list.search({ detail: { value: '不存在的人' } })
assert.equal(list.data.rows.length, 0)
assert.equal(list.data.nextMeet, null)

// 4. Guard polished copy and WXSS constraints in the owned surface
const banned = ['模拟审核通过', 'token', '双人权益', '双人同行权益', '内测体验', '从选场开始体验', '模拟对方确认', '模拟 TA 同意', '示例对话', '模拟门店核销']
for (const rel of ['pages/me/index.wxml', 'pages/chats/index.wxml', 'components/chat/index.wxml', 'components/chat/pass.wxml', 'components/checkout/index.wxml', 'components/incho/index.wxml']) {
  const visible = fs.readFileSync(path.join(root, rel), 'utf8').replace(/<[^>]+>/g, ' ')
  for (const word of banned) assert.ok(!visible.includes(word), rel + ' still contains banned copy: ' + word)
}
for (const dir of ['pages/me', 'pages/chats', 'components/chat', 'components/checkout', 'components/incho', 'components/sheet', 'components/qr']) {
  for (const file of fs.readdirSync(path.join(root, dir))) {
    if (!file.endsWith('.wxss')) continue
    const css = fs.readFileSync(path.join(root, dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    assert.ok(!/\*/.test(css), dir + '/' + file + ' must not use the * selector')
  }
}
// Every <template is="..."> must pass explicit data; without it the view layer
// receives an empty scope (e.g. 0NaN / empty quiz options on real devices).
const walkWxml = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(ent => {
  const rel = path.join(dir, ent.name)
  return ent.isDirectory() ? walkWxml(rel) : ent.name.endsWith('.wxml') ? [rel] : []
})
for (const rel of walkWxml('.')) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  for (const m of src.matchAll(/<template\s+is="[^"]+"[^>]*>/g)) {
    assert.ok(/\bdata="\{\{[^}]+\}\}"/.test(m[0]), rel + ' template missing explicit data scope: ' + m[0])
  }
}
const regWxml = fs.readFileSync(path.join(root, 'pages/register/index.wxml'), 'utf8')
assert.match(regWxml, /<template is="scenarioQuiz" data="\{\{[^}]*quizStep[^}]*quizQ[^}]*\}\}"\/>/)
console.log('PASS me profile completeness, chats/matches render data, post-event opener, meetup confirmation, copy, template scope and WXSS guards')
