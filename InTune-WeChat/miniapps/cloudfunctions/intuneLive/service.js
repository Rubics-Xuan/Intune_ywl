const crypto = require('node:crypto')
const { events, lines, enums, winning, codeOf } = require('./config')
const pay = require('./pay')

const APPID = 'wxfdec2a64057c1ba7'
const fail = error => ({ ok: false, error })
const uidOf = (appid, openid) => crypto.createHash('sha256').update(JSON.stringify([appid, openid])).digest('hex').slice(0, 32)
const tidOf = (appid, openid, eventId) => crypto.createHash('sha256').update(JSON.stringify([appid, openid, eventId])).digest('hex').slice(0, 32)
const shortHash = seed => crypto.createHash('sha256').update(String(seed)).digest('hex').slice(0, 12)
const str = (v, max) => typeof v === 'string' && v.trim().length <= max && !/[\r\n]/.test(v) ? v.trim() : ''
const pick = (v, list) => list.includes(v) ? v : ''

function cleanProfile(p = {}) {
  const nick = str(p.nick, 16), bio = str(p.bio, 90), industry = str(p.industry, 18)
  if (!nick || !bio || !industry) return null
  const school = str(p.school, 12), home = str(p.home, 10)
  const topics = Array.isArray(p.topics) ? [...new Set(p.topics.filter(t => enums.topics.includes(t)))].slice(0, 8) : []
  const interests = Array.isArray(p.interests) ? [...new Set(p.interests.map(x => str(x, 16)).filter(Boolean))].slice(0, 4) : []
  const tags = Array.isArray(p.tags) ? [...new Set(p.tags.map(x => str(x, 12)).filter(Boolean))].slice(0, 8) : []
  const birthYear = Number.isSafeInteger(p.birthYear) && p.birthYear >= 1950 && p.birthYear <= 2008 ? p.birthYear : 0
  return {
    nick, bio, industry, school, home, topics, interests, tags, birthYear,
    intent: pick(p.intent, enums.intent), energy: pick(p.energy, enums.energy),
    pace: pick(p.pace, enums.pace), follow: pick(p.follow, enums.follow),
    gender: pick(p.gender, enums.gender), mbti: pick(p.mbti, enums.mbti),
    sign: pick(p.sign, enums.sign), want: pick(p.want, enums.want),
    photoOpen: p.photoOpen === true
  }
}

function giftsFor(ticket, event) {
  const marks = Object.keys(ticket.solved || {}).map(Number)
  const line = winning(marks), full = marks.length === 9
  return (event.perks || []).map((p, i) => {
    const locked = p.kind === 'bingo' ? line < 0 : p.kind === 'plus' ? !full : false
    const used = !!ticket.used?.[p.kind]
    const code = locked || used ? '' : (1 + i) + shortHash(`${ticket.pass}:${p.kind}`).slice(0, 5).toUpperCase()
    return { kind: p.kind, name: p.name, item: p.item, locked, used, code }
  })
}

function buildRules(me, guests) {
  if (!guests.length) return []
  const top = key => {
    const c = {}
    guests.forEach(g => { if (g.profile?.[key]) c[g.profile[key]] = (c[g.profile[key]] || 0) + 1 })
    return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || ''
  }
  const sch = me.school || top('school'), home = me.home || top('home'), field = me.industry || top('industry')
  const artMap = { 摄影: 'photo', 音乐: 'song', 创作: 'art', 科技: 'code', 旅行: 'trip', 阅读: 'book', 咖啡: 'cup', 散步: 'walk', 看展: 'art', 徒步: 'walk', 探店: 'cup', 换歌单: 'song', 聊AI: 'code', 约咖啡: 'cup' }
  const paceLabel = { direct: '直球选手', slow: '慢热观察', banter: '接梗搭子', action: '行动派', deep: '深度对话', flow: '感觉至上' }[me.pace] || '同频节奏'
  const energyLabel = { go: '说走就走', home: '规律早鸟', vibe: '看感觉续摊' }[me.energy] || '同频电量'
  const personal = [
    sch && { id: 'school', label: me.school ? '同校校友' : sch + '校友', desc: me.school ? '找到和你同校的校友' : `找到毕业于「${sch}」的朋友`, art: 'book', ok: g => g.profile.school === sch, fact: g => `TA 毕业于「${sch}」` },
    me.pace && { id: 'pace', label: paceLabel, desc: '找到和你相处节奏一致的人', art: 'trip', ok: g => g.profile.pace === me.pace, fact: () => '你们相处节奏一致' },
    home && { id: 'home', label: me.home ? '同乡老乡' : home + '老乡', desc: me.home ? '找到你的同乡' : `找到来自「${home}」的朋友`, art: 'trip', ok: g => g.profile.home === home, fact: g => `TA 来自「${home}」` },
    me.energy && { id: 'energy', label: energyLabel, desc: '找到和你社交电量相近的人', art: 'walk', ok: g => g.profile.energy === me.energy, fact: () => '你们的社交电量很合拍' },
    field && { id: 'field', label: '同行伙伴', desc: `找到「${field}」同行`, art: 'code', ok: g => g.profile.industry === field, fact: g => `TA 在「${field}」行业` },
    me.mbti && { id: 'mbti', label: '同为' + me.mbti, desc: `找到同为 ${me.mbti} 的人`, art: 'cup', ok: g => g.profile.mbti === me.mbti, fact: g => `TA 也是 ${me.mbti}` },
    me.sign && { id: 'sign', label: '同星座', desc: `找到同为「${me.sign}」的人`, art: 'photo', ok: g => g.profile.sign === me.sign, fact: g => `TA 是「${me.sign}」` }
  ].filter(Boolean)
  const hasTag = (g, tag) => (g.profile.tags || []).includes(tag)
  const myTags = new Set(me.tags || [])
  const sceneRules = [
    ['微醺即停', 'cup'], ['手冲咖啡', 'cup'], ['独立摇滚', 'song'], ['接梗搭子', 'art'], ['组局达人', 'photo'], ['双向直球', 'trip']
  ].map(([tag, art]) => ({
    id: 's_' + tag, label: tag, desc: `找到「${tag}」的朋友`, art, mine: myTags.has(tag) ? 1 : 0,
    ok: g => hasTag(g, tag), fact: () => `TA 也是「${tag}」`
  }))
  const wantLabels = { 看展: '想找人看展', 徒步: '想周末徒步', 探店: '想找饭搭子', 换歌单: '想换歌单', 聊AI: '想聊AI', 约咖啡: '想约咖啡' }
  const wantRules = Object.entries(wantLabels).map(([w, label]) => ({
    id: 'w_' + w, label, desc: `找到「${label}」的朋友`, art: artMap[w] || 'cup', mine: me.want === w ? 1 : 0,
    ok: g => g.profile.want === w, fact: () => `TA 今晚也想「${w}」`
  }))
  const tagRules = enums.topics.map(t => ({
    id: 't_' + t, label: '喜欢' + t, desc: `找到喜欢「${t}」的人`, art: artMap[t] || 'cup', mine: (me.topics || []).includes(t) ? 1 : 0,
    ok: g => (g.profile.topics || []).includes(t), fact: () => `TA 喜欢「${t}」`
  }))
  const interestRules = [...new Set(guests.flatMap(g => g.profile.interests || []))].slice(0, 4).map(w => ({
    id: 'i_' + shortHash(w).slice(0, 6), label: w.length <= 5 ? w : w.slice(0, 5), desc: `找到也喜欢「${w}」的人`, art: 'cup', mine: 0,
    ok: g => (g.profile.interests || []).includes(w), fact: () => `TA 也喜欢「${w}」`
  }))
  const all = [...personal, ...interestRules, ...tagRules, ...sceneRules, ...wantRules]
  const valid = all.filter(r => guests.some(g => r.ok(g)))
  valid.sort((a, b) => Number(b.id === 'school' || b.id === 'pace') - Number(a.id === 'school' || a.id === 'pace') || (b.mine || 0) - (a.mine || 0))
  return valid.slice(0, 9)
}

async function loadRoster(db, eventId, excludeUid, arrivedOnly = true) {
  const query = arrivedOnly ? { eventId, status: 'arrived' } : { eventId }
  const tickets = (await db.collection('intune_tickets').where(query).limit(100).get()).data
  const users = (await db.collection('intune_users').where({}).limit(200).get()).data
  const umap = new Map(users.map(u => [u._id, u]))
  return tickets.filter(t => t.uid !== excludeUid && umap.has(t.uid))
    .map(t => ({ uid: t.uid, ticket: t, profile: umap.get(t.uid) }))
}

async function boardView(db, event, ticket, me) {
  const guests = await loadRoster(db, event.id, ticket.uid, true)
  const rules = buildRules(me, await loadRoster(db, event.id, ticket.uid, false))
  const cells = (ticket.cells?.length === 9 ? ticket.cells : rules.map(r => r.id))
  const marks = Object.keys(ticket.solved || {}).map(Number)
  const line = winning(marks), full = marks.length === 9
  const board = cells.map((id, index) => {
    const r = rules.find(x => x.id === id) || { id, label: '自由认识', desc: '认识一位同场新朋友', art: 'cup', ok: () => true, fact: () => '' }
    const gid = ticket.solved?.[index]
    const pal = gid ? guests.find(g => g.uid === gid) : null
    return {
      index, id, label: r.label, desc: r.desc, art: r.art, marked: !!pal,
      pal: pal ? { uid: pal.uid, nick: pal.profile.nick } : null,
      unlock: pal ? { fact: r.fact(pal), bio: pal.profile.bio, tags: pal.profile.tags || pal.profile.topics || [] } : null,
      win: line >= 0 && lines[line].includes(index)
    }
  })
  return {
    me: { nick: me.nick, num: ticket.num, table: ticket.table, code: ticket.code, pass: ticket.pass },
    arrived: ticket.status === 'arrived', solvedCount: marks.length, line, full, board,
    gifts: giftsFor(ticket, event),
    candidates: guests.map(g => ({ uid: g.uid, nick: g.profile.nick, industry: g.profile.industry, tags: g.profile.tags || [] }))
  }
}

async function handle(input = {}, auth = {}, db, deps = {}, now = Date.now()) {
  const { action } = input
  if (action === 'payNotify') {
    let payload = null
    try { payload = await deps.verifyAndDecrypt(input) } catch { return fail('SIGN') }
    if (!payload || payload.trade_state !== 'SUCCESS' || payload.appid !== APPID) return fail('SIGN')
    const orders = db.collection('intune_orders')
    const id = str(payload.out_trade_no, 40)
    const read = await orders.where({ _id: id }).get()
    const order = read.data[0]
    if (!order || order.amountFen !== payload.amount?.total || (deps.mchid && payload.mchid !== deps.mchid)) return fail('ORDER')
    if (order.status === 'paid') return { ok: true, idempotent: true }
    const changed = await orders.where({ _id: id, status: 'pending' }).update({ data: { status: 'paid', transactionId: payload.transaction_id, paidAt: now } })
    if (changed.stats.updated !== 1) return { ok: true, idempotent: true }
    await issueTicket(db, order, now)
    return { ok: true, eventId: order.eventId }
  }

  if (action === 'refundNotify') {
    let payload = null
    try { payload = await deps.verifyAndDecrypt(input) } catch { return fail('SIGN') }
    if (!payload || (payload.appid && payload.appid !== APPID)) return fail('SIGN')
    const state = payload.refund_status || payload.trade_state || ''
    if (state !== 'SUCCESS') return { ok: true, ignored: true, status: state }
    const id = str(payload.out_trade_no, 40)
    const refundNo = str(payload.out_refund_no, 64)
    if (!id || !refundNo) return fail('REFUND')
    const orders = db.collection('intune_orders')
    const order = (await orders.where({ _id: id }).get()).data[0]
    const total = payload.amount?.total
    const refundFen = payload.amount?.refund ?? total
    if (!order || order.amountFen !== total || refundFen !== order.amountFen || (deps.mchid && payload.mchid !== deps.mchid)) return fail('ORDER')
    if (order.status === 'refunded') return { ok: true, idempotent: true, manualReview: !!order.manualReview }
    if (order.status !== 'paid') return fail('STATE')

    const tickets = db.collection('intune_tickets')
    const ticket = (await tickets.where({ uid: order.uid, eventId: order.eventId }).limit(1).get()).data[0]
    const refundMeta = { status: 'refunded', refundNo, refundId: str(payload.refund_id, 64), refundedAt: now }
    if (ticket?.status === 'arrived') {
      await orders.where({ _id: id, status: 'paid' }).update({ data: { ...refundMeta, manualReview: true } })
      return { ok: true, orderId: id, manualReview: true, reason: 'CHECKED_IN' }
    }
    const changed = await orders.where({ _id: id, status: 'paid' }).update({ data: refundMeta })
    if (changed.stats.updated !== 1) return { ok: true, idempotent: true }
    if (ticket) {
      await tickets.where({ _id: ticket._id, status: 'paid' }).update({ data: {
        status: 'refunded', code: '', cells: [], solved: {}, used: {}, refundedAt: now, refundNo
      } })
    }
    return { ok: true, orderId: id, ticketVoided: !!ticket, quotaReleased: true }
  }

  if (auth.APPID && auth.APPID !== APPID) return fail('AUTH')
  if (!auth.OPENID) return fail('AUTH')
  const uid = uidOf(APPID, auth.OPENID)

  if (action === 'saveProfile') {
    const profile = cleanProfile(input.profile)
    if (!profile) return fail('FORM')
    if (deps.checkText && !(await deps.checkText(`${profile.nick}\n${profile.bio}`, auth.OPENID))) return fail('SEC')
    await db.collection('intune_users').where({ _id: uid }).update({ data: { ...profile, updatedAt: now } }).then(async r => {
      if (!r.stats?.updated) await db.collection('intune_users').add({ data: { _id: uid, ...profile, createdAt: now, updatedAt: now } }).catch(() => {})
    })
    return { ok: true, profile }
  }

  const event = events[input.eventId]
  if (!event) return fail('EVENT')
  const tickets = db.collection('intune_tickets')
  const tid = tidOf(APPID, auth.OPENID, event.id)

  if (action === 'seedRoster') {
    const staff = (deps.staffOpenids || []).includes(auth.OPENID)
    if (!staff && input.staffPin !== deps.staffPin) return fail('DENIED')
    const list = Array.isArray(input.guests) ? input.guests.slice(0, event.capacity) : []
    let seeded = 0
    for (const g of list) {
      const token = str(g.token, 32)
      const p = cleanProfile(g.profile)
      if (!token || !p) continue
      const guid = 'seed_' + shortHash(event.id + ':' + token)
      const pass = 'IT-' + shortHash('pass:' + guid).slice(0, 7).toUpperCase()
      await db.collection('intune_users').where({ _id: guid }).update({ data: { ...p, updatedAt: now } }).then(async r => {
        if (!r.stats?.updated) await db.collection('intune_users').add({ data: { _id: guid, ...p, createdAt: now } }).catch(() => {})
      })
      const gtid = 'ticket_' + shortHash(event.id + ':' + token)
      const existing = (await tickets.where({ _id: gtid }).get()).data[0]
      if (!existing) {
        const count = (await tickets.where({ eventId: event.id }).get()).data.length
        await tickets.add({ data: {
          _id: gtid, uid: guid, eventId: event.id, pass, code: codeOf(pass), claimToken: token,
          num: String(count + 1).padStart(3, '0'), table: event.tables[count % event.tables.length],
          status: g.checkedIn ? 'arrived' : 'paid', solved: {}, used: {}, createdAt: now
        } })
      }
      seeded++
    }
    return { ok: true, seeded }
  }

  if (action === 'claimTicket') {
    const token = str(input.token, 32)
    const gtid = 'ticket_' + shortHash(event.id + ':' + token)
    const row = (await tickets.where({ _id: gtid }).get()).data[0]
    if (!row || row.claimToken !== token) return fail('TICKET')
    if (!row.claimedBy) await tickets.where({ _id: gtid }).update({ data: { claimedBy: uid } })
    return { ok: true, eventId: event.id, pass: row.pass, code: row.code, table: row.table, num: row.num, arrived: row.status === 'arrived' }
  }

  if (action === 'createOrder') {
    if (now >= event.end) return fail('CLOSED')
    const existingTicket = (await tickets.where({ _id: tid }).get()).data[0]
    if (existingTicket && existingTicket.status !== 'refunded') return { ok: true, alreadyPaid: true, pass: existingTicket.pass }
    if (!deps.allowDirect) {
      const app = (await db.collection('intune_applications').where({ _id: tid }).get()).data[0]
      if (!app || app.status !== 'approved') return fail('REVIEW')
    }
    const orders = db.collection('intune_orders')
    const prior = (await orders.where({ uid, eventId: event.id, status: 'pending' }).limit(1).get()).data[0]
    if (prior && now - prior.createdAt < 14 * 60000 && prior.prepayId && deps.gateway) {
      return { ok: true, orderId: prior._id, amountFen: prior.amountFen, payment: pay.signJsapi({ appid: APPID, privateKey: deps.privateKey, prepayId: prior.prepayId }) }
    }
    const activeCount = (await tickets.where({ eventId: event.id }).get()).data.filter(t => t.status !== 'refunded').length
    if (activeCount >= event.capacity) return fail('FULL')
    const outTradeNo = 'IT' + String(now).slice(-10) + crypto.randomBytes(4).toString('hex').toUpperCase()
    const prepay = await deps.gateway({ outTradeNo, event, openid: auth.OPENID })
    if (!prepay?.prepayId) return fail('PAY')
    await orders.add({ data: { _id: outTradeNo, uid, openid: auth.OPENID, eventId: event.id, amountFen: event.feeFen, status: 'pending', prepayId: prepay.prepayId, createdAt: now } })
    return { ok: true, orderId: outTradeNo, amountFen: event.feeFen, payment: prepay.payment }
  }

  if (action === 'syncTicket') {
    const row = (await tickets.where({ _id: tid }).get()).data[0] || (await tickets.where({ eventId: event.id, claimedBy: uid }).limit(1).get()).data[0]
    const refunded = row?.status === 'refunded'
    return { ok: true, paid: !!row && !refunded, refunded, pass: refunded ? '' : row?.pass || '', arrived: row?.status === 'arrived', code: refunded ? '' : row?.code || '', num: row?.num || '', table: row?.table || '' }
  }

  if (action === 'checkin') {
    const updated = await tickets.where({ _id: tid, status: 'paid' }).update({ data: { status: 'arrived', arrivedAt: now } })
    const row = (await tickets.where({ _id: tid }).get()).data[0]
    if (!row) return fail('UNPAID')
    return { ok: true, justArrived: updated.stats.updated === 1, pass: row.pass, code: row.code, table: row.table, num: row.num, gifts: giftsFor(row, event) }
  }

  if (action === 'board') {
    const row = (await tickets.where({ _id: tid }).get()).data[0]
    const me = (await db.collection('intune_users').where({ _id: uid }).get()).data[0]
    if (!row || row.status !== 'arrived' || !me) return fail('CHECKIN')
    if (row.cells?.length !== 9) {
      const pool = await loadRoster(db, event.id, uid, false)
      row.cells = buildRules(me, pool).map(r => r.id)
      await tickets.where({ _id: tid }).update({ data: { cells: row.cells } })
    }
    return { ok: true, ...(await boardView(db, event, row, me)) }
  }

  if (action === 'verifyCell') {
    const row = (await tickets.where({ _id: tid }).get()).data[0]
    const me = (await db.collection('intune_users').where({ _id: uid }).get()).data[0]
    if (!row || row.status !== 'arrived' || !me) return fail('CHECKIN')
    const idx = input.cellIndex
    if (!Number.isInteger(idx) || idx < 0 || idx > 8 || row.solved?.[idx]) return fail('CELL')
    const guests = await loadRoster(db, event.id, uid, true)
    const rules = buildRules(me, await loadRoster(db, event.id, uid, false))
    const cells = row.cells?.length === 9 ? row.cells : rules.map(r => r.id)
    const rule = rules.find(r => r.id === cells[idx])
    const target = guests.find(g => g.uid === str(input.guestUid, 40))
    if (!target) return fail('GUEST')
    if (String(input.code || '') !== target.ticket.code) return fail('CODE')
    if (!rule || !rule.ok(target)) return fail('MISMATCH')
    const solved = { ...(row.solved || {}), [idx]: target.uid }
    await tickets.where({ _id: tid }).update({ data: { cells, solved } })
    const marks = Object.keys(solved).map(Number)
    return {
      ok: true, fact: rule.fact(target), line: winning(marks), full: marks.length === 9,
      guest: { uid: target.uid, nick: target.profile.nick, bio: target.profile.bio, tags: target.profile.tags || [], industry: target.profile.industry },
      gifts: giftsFor({ ...row, solved }, event)
    }
  }

  if (action === 'redeemGift') {
    const staff = (deps.staffOpenids || []).includes(auth.OPENID) || (input.staffPin && input.staffPin === deps.staffPin)
    if (!staff) return fail('DENIED')
    const targetTid = input.targetPass ? (await tickets.where({ eventId: event.id, pass: str(input.targetPass, 12) }).get()).data[0]?._id : tid
    const row = (await tickets.where({ _id: targetTid || tid }).get()).data[0]
    if (!row || row.status !== 'arrived') return fail('CHECKIN')
    const kind = str(input.kind, 10)
    const gift = giftsFor(row, event).find(g => g.kind === kind)
    if (!gift || gift.locked) return fail('LOCKED')
    if (gift.code && input.code && input.code !== gift.code) return fail('CODE')
    if (gift.used) return fail('USED')
    const changed = await tickets.where({ _id: row._id }).update({ data: { [`used.${kind}`]: true } })
    if (changed.stats.updated !== 1) return fail('USED')
    return { ok: true, kind, redeemed: true }
  }

  return fail('ACTION')
}

async function issueTicket(db, order, now) {
  const event = events[order.eventId]
  const tickets = db.collection('intune_tickets')
  const tid = tidOf(APPID, order.openid || '', event.id)
  const existing = (await tickets.where({ uid: order.uid, eventId: event.id }).limit(1).get()).data[0]
  if (existing && existing.status !== 'refunded') return existing
  const count = (await tickets.where({ eventId: event.id }).get()).data.length
  const pass = 'IT-' + shortHash('pass:' + order._id).slice(0, 7).toUpperCase()
  const doc = {
    _id: existing?._id || tid || ('t_' + shortHash(order._id)), uid: order.uid, eventId: event.id, pass, code: codeOf(pass),
    num: String(count + 1).padStart(3, '0'), table: event.tables[count % event.tables.length],
    status: 'paid', solved: {}, cells: [], used: {}, createdAt: now
  }
  if (existing) {
    await tickets.where({ _id: existing._id }).update({ data: { ...doc, refundedAt: null, refundNo: '' } })
    return doc
  }
  await tickets.add({ data: doc }).catch(() => {})
  return doc
}

module.exports = { handle, cleanProfile, buildRules, giftsFor }
