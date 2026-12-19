// Adaptive scenario quiz: intent split -> energy -> pace -> follow-up -> interests + inline follow-ups.
const interests = [
  { v: 'wine', t: '咖啡 / 小酌', topic: '咖啡', want: '探店', sub: { title: '平时更常喝什么？', opts: [{ v: 'tipsy', t: '微醺即停', tag: '微醺即停' }, { v: 'whisky', t: '精酿 / 威士忌', tag: '品鉴派' }, { v: 'brew', t: '手冲咖啡', tag: '手冲咖啡' }, { v: 'na', t: '无酒精饮品', tag: '无酒精友好' }] } },
  { v: 'live', t: 'Livehouse 现场', topic: '音乐', want: '换歌单', sub: { title: '喜欢的音乐类型', opts: [{ v: 'indie', t: '独立 / 摇滚', tag: '独立摇滚' }, { v: 'rnb', t: 'R&B / 爵士', tag: 'R&B爵士' }, { v: 'pop', t: '华语流行', tag: '华语流行' }] } },
  { v: 'art', t: '看展 / 逛书店', topic: '阅读', want: '看展', tag: '看展书店' },
  { v: 'walk', t: '散步 / Citywalk', topic: '散步', want: '徒步', tag: 'Citywalk' },
  { v: 'sport', t: '运动 / 户外', topic: '旅行', want: '徒步', tag: '运动户外' },
  { v: 'ai', t: '科技 / 创作', topic: '科技', want: '聊AI', tag: '科技创作' }
]
function flow(a = {}) {
  return [
    { id: 'intent', title: '这段时间，你更期待遇到什么？', options: [
      { v: 'serious', t: '认真谈恋爱', d: '想遇到一个能稳定走下去的人', tag: '认真恋爱' },
      { v: 'spark', t: '约会看感觉', d: '不预设结果，认识聊得来的人', tag: '看火花' },
      { v: 'friend', t: '先交朋友', d: '找有共同话题的朋友或搭子', tag: '同频朋友' }
    ] },
    { id: 'energy', title: '周五晚上 10 点，聊得来的朋友喊你续摊，你会？', options: [
      { v: 'go', t: '去，玩得尽兴再回家', tag: '说走就走' },
      { v: 'vibe', t: '看状态，聊得来就去', tag: '看感觉续摊' },
      { v: 'home', t: '回家休息，作息比较规律', tag: '规律早鸟' }
    ] },
    a.intent === 'friend'
      ? { id: 'pace', title: '什么样的聊天让你觉得舒服？', options: [
          { v: 'banter', t: '轻松吐槽，能接住彼此的梗', tag: '接梗搭子' },
          { v: 'deep', t: '聊行业、创作或深度话题', tag: '观点碰撞' },
          { v: 'action', t: '少网聊，直接约出来见面', tag: '行动派' }
        ] }
      : { id: 'pace', title: '遇到有好感的人，你通常会？', options: [
          { v: 'direct', t: '主动一点', d: '喜欢就约见，不想互相猜', tag: '直球主动' },
          { v: 'slow', t: '慢慢来', d: '多聊几次、见过面再确定', tag: '慢热观察' },
          { v: 'flow', t: '看感觉', d: '相处舒服，自然靠近', tag: '感觉至上' }
        ] },
    a.pace === 'direct'
      ? { id: 'follow', follow: true, title: '你更喜欢对方怎么回应？', options: [
          { v: 'direct2', t: '同样直接，爽快约下次见面', tag: '双向直球' },
          { v: 'warm', t: '表达好感，节奏慢一点也可以', tag: '需要确定感' }
        ] }
      : a.pace === 'slow'
      ? { id: 'follow', follow: true, title: '平时线上聊天，你更习惯？', options: [
          { v: 'offline', t: '有事说事，更重视线下见面', tag: '重线下见面' },
          { v: 'daily', t: '分享日常，保持联系', tag: '日常分享欲' }
        ] }
      : a.intent === 'friend'
      ? { id: 'follow', title: '周末聚会，你通常是？', options: [
          { v: 'host', t: '组织的人，找店订位', tag: '组局达人' },
          { v: 'hype', t: '参与的人，叫我就去', tag: '捧场王' }
        ] }
      : { id: 'follow', title: '第一次见面，哪个细节最加分？', options: [
          { v: 'humor', t: '聊得开心，笑点一致', tag: '吃幽默感' },
          { v: 'listen', t: '认真倾听，记得小细节', tag: '吃倾听用心' },
          { v: 'plan', t: '有主见，提前安排好行程', tag: '吃靠谱主见' }
        ] },
    { id: 'interests', title: '最近最想找人一起做什么？', hint: '最多选 2 项', multi: true }
  ]
}
function answer(ans, qid, val) {
  const next = { ...ans, [qid]: val }
  if (qid === 'intent') { delete next.pace; delete next.follow }
  if (qid === 'pace') delete next.follow
  return next
}
function toggleInterest(ans, v) {
  const list = ans.interests || []
  const next = { ...ans }
  if (list.includes(v)) { next.interests = list.filter(x => x !== v); delete next['sub_' + v] }
  else next.interests = list.length >= 2 ? [list[1], v] : [...list, v]
  return next
}
function interestsReady(ans) {
  const list = ans.interests || []
  return list.length > 0 && list.every(v => { const it = interests.find(x => x.v === v); return !it.sub || ans['sub_' + v] })
}
function complete(ans) {
  const qs = flow(ans)
  return qs.slice(0, 4).every(q => !!ans[q.id]) && interestsReady(ans)
}
function tags(ans) {
  const out = []
  for (const q of flow(ans).slice(0, 4)) {
    const o = q.options.find(x => x.v === ans[q.id])
    if (o?.tag) out.push(o.tag)
  }
  for (const v of (ans.interests || [])) {
    const it = interests.find(x => x.v === v)
    const sub = it?.sub?.opts.find(x => x.v === ans['sub_' + v])
    out.push(sub ? sub.tag : it.tag)
  }
  return out.filter(Boolean)
}
function buildBio(ans) {
  const e = { go: '周五能说走就走', vibe: '看感觉续摊', home: '作息规律的早鸟' }[ans.energy] || '松弛随缘'
  const p = ans.intent === 'friend'
    ? ({ banter: '爱抛梗接梗', deep: '喜欢有信息量的深聊', action: '说约就约的行动派' }[ans.pace] || '同频搭子')
    : ({ direct: '直球选手', slow: '慢热但真诚', flow: '跟着感觉走' }[ans.pace] || '松弛选手')
  const f = { direct2: '最吃双向直球的回应', warm: '喜欢有确定感的靠近', offline: '比起网聊更爱线下见真章', daily: '喜欢日常碎碎念的分享', humor: '最吃能接住烂梗的幽默', listen: '会被记住细节的用心戳中', plan: '欣赏有主见的安排', host: '周末爱当组局的人', hype: '喊我就到的捧场王' }[ans.follow] || ''
  const ints = (ans.interests || []).map(v => {
    const it = interests.find(x => x.v === v)
    const sub = it?.sub?.opts.find(x => x.v === ans['sub_' + v])
    return sub ? (v === 'live' ? sub.t + '现场' : sub.t) : it.t
  }).join('和')
  return (e + '的' + p + (ints ? '，喜欢' + ints : '') + (f ? '，' + f + '。' : '。')).slice(0, 70)
}
function derived(ans) {
  const its = (ans.interests || []).map(v => interests.find(x => x.v === v)).filter(Boolean)
  return {
    bio: buildBio(ans),
    topics: [...new Set(its.map(x => x.topic))],
    want: its[0]?.want || '',
    tags: tags(ans),
    intent: ans.intent || '', energy: ans.energy || '', pace: ans.pace || '', follow: ans.follow || '',
    interests: its.map(x => x.t)
  }
}
module.exports = { interests, flow, answer, toggleInterest, interestsReady, complete, tags, buildBio, derived }
