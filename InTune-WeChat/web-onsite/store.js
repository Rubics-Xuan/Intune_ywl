const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { events, lines, winning, codeOf } = require('../miniapps/cloudfunctions/intuneLive/config')
const { cleanProfile, buildRules, giftsFor } = require('../miniapps/cloudfunctions/intuneLive/service')

const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16)

function createStore({ file = '', eventId = 'off26', staffPin = '8866', persist = true } = {}) {
  const event = events[eventId]
  if (!event) throw new Error('Unknown event ' + eventId)
  let state = { eventId, guests: [] }
  if (persist && file && fs.existsSync(file)) {
    try { state = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
  }
  function save() {
    if (!persist || !file) return
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const tmp = file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2))
    fs.renameSync(tmp, file)
  }
  function uniqueCode(seed) {
    let base = Number(codeOf(seed)), code = String(base), n = 0
    while (state.guests.some(g => g.code === code)) { n++; code = String(1000 + ((base - 1000 + n * 37) % 9000)) }
    return code
  }
  function importGuests(list = [], { replace = false } = {}) {
    if (!Array.isArray(list)) return { ok: false, error: 'FORM' }
    if (replace) state.guests = []
    let added = 0
    for (const row of list.slice(0, event.capacity)) {
      const name = String(row.name || row.nick || '').trim().slice(0, 16)
      const phoneTail = String(row.phoneTail || '').replace(/\D/g, '').slice(-4)
      if (!name || phoneTail.length !== 4) continue
      if (state.guests.some(g => g.name === name && g.phoneTail === phoneTail)) continue
      const id = 'g_' + hash(eventId + ':' + name + ':' + phoneTail)
      const profile = cleanProfile({
        nick: name, bio: row.bio || `${name}的下班同频名片`, industry: row.industry || '互联网',
        school: row.school || '', home: row.home || '', mbti: row.mbti || '', sign: row.sign || '',
        pace: row.pace || '', energy: row.energy || '', want: row.want || '',
        topics: Array.isArray(row.topics) ? row.topics : [],
        interests: Array.isArray(row.interests) ? row.interests : [],
        tags: Array.isArray(row.tags) ? row.tags : []
      })
      if (!profile) continue
      const idx = state.guests.length
      state.guests.push({
        id, name, phoneTail, profile, incho: idx % 16,
        num: String(idx + 1).padStart(3, '0'), table: event.tables[idx % event.tables.length],
        code: uniqueCode(id), token: hash('token:' + id), arrived: false,
        solved: {}, cells: null, used: {}, guideSeen: false
      })
      added++
    }
    save()
    return { ok: true, added, total: state.guests.length }
  }
  function byToken(token) {
    return state.guests.find(g => g.token === token || (g.id === token && g.arrived))
  }
  function login({ name = '', phoneTail = '' }) {
    const n = String(name).trim(), p = String(phoneTail).replace(/\D/g, '').slice(-4)
    const g = state.guests.find(x => x.name.toLowerCase() === n.toLowerCase() && x.phoneTail === p)
    if (!g) return { ok: false, error: 'NOT_FOUND' }
    return { ok: true, token: g.token, guest: publicMe(g) }
  }
  function publicMe(g) {
    return { id: g.id, name: g.name, num: g.num, table: g.table, code: g.code, arrived: g.arrived, incho: g.incho }
  }
  function checkin(token) {
    const g = byToken(token)
    if (!g) return { ok: false, error: 'AUTH' }
    g.arrived = true
    save()
    return { ok: true, ...(board(token)) }
  }
  function others(me, arrivedOnly = true) {
    return state.guests.filter(g => g.id !== me.id && (!arrivedOnly || g.arrived))
      .map(g => ({ uid: g.id, ticket: g, profile: g.profile, incho: g.incho }))
  }
  function board(token) {
    const me = byToken(token)
    if (!me) return { ok: false, error: 'AUTH' }
    if (!me.arrived) return { ok: true, me: publicMe(me), arrived: false, guideSeen: me.guideSeen }
    const guests = others(me, true)
    const rules = buildRules(me.profile, others(me, false))
    if (!me.cells || me.cells.length !== 9) { me.cells = rules.map(r => r.id); save() }
    const marks = Object.keys(me.solved || {}).map(Number)
    const line = winning(marks), full = marks.length === 9
    const cells = me.cells.map((id, index) => {
      const r = rules.find(x => x.id === id) || { id, label: '自由认识', desc: '认识一位同场新朋友', art: 'cup', ok: () => true, fact: () => '' }
      const gid = me.solved?.[index]
      const pal = gid ? guests.find(g => g.uid === gid) : null
      return {
        index, id, label: r.label, desc: r.desc, art: r.art, marked: !!pal,
        pal: pal ? { id: pal.uid, name: pal.profile.nick, incho: pal.incho } : null,
        unlock: pal ? { fact: r.fact(pal), bio: pal.profile.bio, tags: pal.profile.tags || pal.profile.topics } : null,
        win: line >= 0 && lines[line].includes(index)
      }
    })
    const rec = guests.find(g => !(me.solved || {})[g.uid] && g.profile.pace && g.profile.pace === me.profile.pace) || guests[0] || null
    return {
      ok: true, arrived: true, guideSeen: me.guideSeen, event: { id: event.id, title: event.title },
      me: publicMe(me), solvedCount: marks.length, line, full, board: cells,
      gifts: giftsFor({ pass: me.id, solved: me.solved, used: me.used }, event),
      candidates: guests.map(g => ({ id: g.uid, name: g.profile.nick, industry: g.profile.industry, incho: g.incho })),
      rec: rec ? { id: rec.uid, name: rec.profile.nick, industry: rec.profile.industry, incho: rec.incho, why: rec.profile.pace && rec.profile.pace === me.profile.pace ? '相处节奏同频' : (rec.profile.topics?.[0] ? 'TA 喜欢 ' + rec.profile.topics[0] : '同场新朋友') } : null
    }
  }
  function verify(token, { cellIndex, guestId, code }) {
    const me = byToken(token)
    if (!me || !me.arrived) return { ok: false, error: 'CHECKIN' }
    if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex > 8 || me.solved?.[cellIndex]) return { ok: false, error: 'CELL' }
    const guests = others(me, true)
    const rules = buildRules(me.profile, others(me, false))
    const cells = me.cells?.length === 9 ? me.cells : rules.map(r => r.id)
    const rule = rules.find(r => r.id === cells[cellIndex])
    const target = guests.find(g => g.uid === guestId)
    if (!target) return { ok: false, error: 'GUEST' }
    if (String(code || '') !== target.ticket.code) return { ok: false, error: 'CODE' }
    if (!rule || !rule.ok(target)) return { ok: false, error: 'MISMATCH' }
    me.cells = cells
    me.solved = { ...(me.solved || {}), [cellIndex]: target.uid }
    save()
    const marks = Object.keys(me.solved).map(Number)
    return {
      ok: true, fact: rule.fact(target), line: winning(marks), full: marks.length === 9,
      guest: { id: target.uid, name: target.profile.nick, bio: target.profile.bio, incho: target.incho },
      gifts: giftsFor({ pass: me.id, solved: me.solved, used: me.used }, event)
    }
  }
  function redeem(token, { kind, staffPin: pin }) {
    const me = byToken(token)
    if (!me || !me.arrived) return { ok: false, error: 'CHECKIN' }
    if (String(pin || '') !== String(staffPin)) return { ok: false, error: 'PIN' }
    const g = giftsFor({ pass: me.id, solved: me.solved, used: me.used }, event).find(x => x.kind === kind)
    if (!g || g.locked) return { ok: false, error: 'LOCKED' }
    if (g.used) return { ok: false, error: 'USED' }
    me.used = { ...me.used, [kind]: true }
    save()
    return { ok: true, kind, item: g.item }
  }
  function markGuideSeen(token) {
    const me = byToken(token)
    if (me) { me.guideSeen = true; save() }
    return { ok: true }
  }
  function seedDemo() {
    if (state.guests.length) return { ok: true, total: state.guests.length }
    const { roster } = require('../miniapps/wechat-native/data/circle')
    const tagOf = q => [
      { tipsy: '微醺即停', indie: '独立摇滚', banter: '接梗搭子', host: '组局达人' }[q?.drink],
      { indie: '独立摇滚' }[q?.music],
      { banter: '接梗搭子', host: '组局达人' }[q?.vibe]
    ].filter(Boolean)
    const rows = roster(event).filter(p => p.here).map((p, i) => ({
      name: p.name, phoneTail: String(1001 + i), bio: p.story, industry: p.field || p.job,
      school: p.school, home: p.home, mbti: p.mbti, sign: p.sign, topics: p.tags,
      pace: p.quiz?.pace, energy: p.quiz?.energy, want: p.want, tags: [...new Set(tagOf(p.quiz))]
    }))
    rows.push({ name: '阿禾', phoneTail: '1025', bio: '周五能说走就走的直球选手，喜欢小酌微醺即停', industry: '科技', school: '清华', home: '四川', mbti: 'INFP', sign: '射手', pace: 'direct', energy: 'go', want: '看展', topics: ['摄影'], tags: ['直球主动', '微醺即停'] })
    return importGuests(rows)
  }
  return { importGuests, login, checkin, board, verify, redeem, markGuideSeen, seedDemo, byToken, state: () => state }
}
module.exports = { createStore }
