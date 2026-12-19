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
  if (res.me?.pass) {
    s.passes = { ...s.passes, [eventId]: res.me.pass }
    s.applications[eventId] = 'arrived'
    if (res.me.nick) s.name = res.me.nick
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
