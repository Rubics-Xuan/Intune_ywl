// Maps the intuneLive cloud board into the onsite view model. Used only when cloudEnv is configured.
const cloudLive = require('./cloudLive')
const store = require('./store')

function inchoOf(uid = '') {
  let h = 0
  for (const c of String(uid)) h = (h * 31 + c.charCodeAt(0)) % 16
  return h
}
function toVisit(res, state, eventId) {
  const me = res.me || {}
  return {
    remote: true, num: me.num || '', code: me.code || '', name: me.nick || state.name || '',
    title: state.badgeTitles?.[eventId] || '', table: me.table || '', step: 1,
    full: !!res.full, line: res.line ?? -1, solvedCount: res.solvedCount || 0,
    selected: -1, label: '', desc: '', task: '',
    board: (res.board || []).map(c => ({
      ...c, near: false, selected: false,
      pal: c.pal ? { id: c.pal.uid, name: c.pal.nick, incho: inchoOf(c.pal.uid) } : null,
      unlock: c.unlock ? { fact: c.unlock.fact, story: c.unlock.bio, opener: (c.unlock.tags || []).join(' · '), photo: '' } : null
    })),
    candidates: (res.candidates || []).map(p => ({ id: p.uid, name: p.nick, job: p.industry || '', incho: inchoOf(p.uid) })),
    gifts: (res.gifts || []).map(g => ({ ...g, terms: '店员输入核销码兑换' })),
    people: [], count: (res.candidates || []).length + 1
  }
}
async function sync(page, eventId) {
  if (!cloudLive.enabled()) return null
  let res
  try { res = await cloudLive.request({ action: 'board', eventId }) }
  catch (err) {
    if (err.message !== 'CHECKIN') throw err
    await cloudLive.request({ action: 'checkin', eventId })
    res = await cloudLive.request({ action: 'board', eventId })
  }
  const s = store.snapshot()
  const contacts = { ...(s.liveContacts?.[eventId] || {}) }
  for (const p of res.candidates || []) {
    const prev = contacts[p.uid] || {}
    contacts[p.uid] = { ...prev, id: p.uid, eventId, name: p.nick, job: p.industry || '', tags: p.tags || prev.tags || [], incho: inchoOf(p.uid), face: '', photos: [], here: true }
  }
  const solved = {}, toasts = {}
  for (const c of res.board || []) {
    if (!c.pal?.uid) continue
    solved[c.index] = c.pal.uid
    toasts[c.index] = { id: c.pal.uid, label: c.label }
    const prev = contacts[c.pal.uid] || { id: c.pal.uid, eventId, name: c.pal.nick, job: '', tags: [], incho: inchoOf(c.pal.uid), face: '', photos: [], here: true }
    contacts[c.pal.uid] = { ...prev, name: c.pal.nick || prev.name, story: c.unlock?.bio || prev.story || '', tags: c.unlock?.tags?.length ? c.unlock.tags : prev.tags }
    if (!s.threads[c.pal.uid]) s.threads[c.pal.uid] = { updated: Date.now(), messages: [], date: '', opener: '今天聊得很开心，改天再约？', eventId, viaCode: true }
  }
  s.liveContacts = { ...s.liveContacts, [eventId]: contacts }
  if (res.me?.pass) {
    const prevFloor = s.floor?.[eventId] || {}
    s.passes = { ...s.passes, [eventId]: res.me.pass }
    s.applications[eventId] = 'arrived'
    if (res.me.nick) s.name = res.me.nick
    s.floor = { ...s.floor, [eventId]: {
      ...prevFloor, pass: res.me.pass, num: res.me.num || prevFloor.num || '', table: res.me.table || prevFloor.table || '',
      name: res.me.nick || prevFloor.name || s.name, title: s.badgeTitles?.[eventId] || prevFloor.title || '',
      step: res.full || res.line >= 0 ? 3 : res.solvedCount ? 2 : 1, guideSeen: true, solved, toasts,
      used: Object.fromEntries((res.gifts || []).filter(g => g.used).map(g => [g.kind, true]))
    } }
    store.save(s)
  }
  const visit = toVisit(res, s, eventId)
  if (page && !page.disposed) {
    page.remoteVisit = visit
    page.render(store.snapshot(), { remoteVisit: visit })
  }
  return visit
}
module.exports = { inchoOf, toVisit, sync }
