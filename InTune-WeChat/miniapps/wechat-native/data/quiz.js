// Adaptive scenario quiz: intent split -> energy -> pace -> follow-up -> interests + inline follow-ups.
const interests = [
  { v: 'wine', t: '小酌微醺', topic: '咖啡', want: '探店', sub: { title: '↳ 你的酒桌画风？', opts: [{ v: 'tipsy', t: '微醺即停', tag: '微醺即停' }, { v: 'whisky', t: '精酿/威士忌品鉴', tag: '品鉴派' }, { v: 'na', t: '无酒精特调', tag: '无酒精友好' }] } },
  { v: 'live', t: 'Livehouse 现场', topic: '音乐', want: '换歌单', sub: { title: '↳ 最近循环最多的曲风？', opts: [{ v: 'indie', t: '独立/摇滚', tag: '独立摇滚' }, { v: 'rnb', t: 'R&B / 爵士', tag: 'R&B爵士' }, { v: 'pop', t: '华语流行', tag: '华语流行' }] } },
  { v: 'art', t: '看展 / 逛书店', topic: '阅读', want: '看展', tag: '看展书店' },
  { v: 'walk', t: '公园散步 Citywalk', topic: '散步', want: '徒步', tag: 'Citywalk' },
  { v: 'sport', t: '运动户外 / 夜骑', topic: '旅行', want: '徒步', tag: '运动户外' },
  { v: 'ai', t: '聊科技 / 搞创作', topic: '科技', want: '聊AI', tag: '科技创作' }
]
function flow(a = {}) {
  return [
    { id: 'intent', kicker: '先来聊聊你', title: '这段时间，你更期待遇到什么？', hint: '没有标准答案，我们按你的想法来推荐', options: [
      { v: 'serious', t: '认真谈恋爱', d: '想遇到一个能稳定走下去的人', tag: '认真恋爱' },
      { v: 'spark', t: '约会看火花', d: '不预设结果，想认识让我心动的人', tag: '看火花' },
      { v: 'friend', t: '先交同频朋友', d: '找聊得来、玩得来的朋友或搭子', tag: '同频朋友' }
    ] },
    { id: 'energy', kicker: '你的社交电量', title: '周五晚上 10 点，刚聊嗨的朋友喊你转场…', options: [
      { v: 'go', t: '走！尽兴才回家', tag: '说走就走' },
      { v: 'vibe', t: '看人，聊得来就续摊', tag: '看感觉续摊' },
      { v: 'home', t: '不了，12 点前必须进被窝', tag: '规律早鸟' }
    ] },
    a.intent === 'friend'
      ? { id: 'pace', kicker: '聊天爽点', title: '哪种聊天会让你觉得“这人能处”？', options: [
          { v: 'banter', t: '一起吐槽生活，抛梗接梗不落地', tag: '接梗搭子' },
          { v: 'deep', t: '聊行业、创作或观点，有信息增量', tag: '观点碰撞' },
          { v: 'action', t: '不聊虚的，直接约饭看展运动', tag: '行动派' }
        ] }
      : { id: 'pace', kicker: '心动节奏', title: '遇到有好感的人，你的推进节奏是？', options: [
          { v: 'direct', t: '直球选手', d: '喜欢就主动约，不想互相猜', tag: '直球主动' },
          { v: 'slow', t: '慢炖型', d: '多聊一阵、见两三次再确定', tag: '慢热观察' },
          { v: 'flow', t: '跟着感觉走', d: '气氛到了，自然靠近', tag: '感觉至上' }
        ] },
    a.pace === 'direct'
      ? { id: 'follow', follow: true, title: '你最吃对方哪种回应？', hint: '帮你避开“一个追、一个逃”', options: [
          { v: 'direct2', t: '同样直球，马上敲定下次见面', tag: '双向直球' },
          { v: 'warm', t: '给我确定感，节奏慢点也行', tag: '需要确定感' }
        ] }
      : a.pace === 'slow'
      ? { id: 'follow', follow: true, title: '慢热期的你，线上更习惯怎么聊？', hint: '帮你找到同频的沟通节奏', options: [
          { v: 'offline', t: '有事说事，重点在线下见面', tag: '重线下见面' },
          { v: 'daily', t: '日常碎碎念分享，保持温度', tag: '日常分享欲' }
        ] }
      : a.intent === 'friend'
      ? { id: 'follow', kicker: '组局角色', title: '周末组局，你更想当哪种角色？', options: [
          { v: 'host', t: '组局的人：找店订位喊人一条龙', tag: '组局达人' },
          { v: 'hype', t: '捧场的人：喊我就到，负责带气氛', tag: '捧场王' }
        ] }
      : { id: 'follow', kicker: '心动细节', title: '第一次单独见面，哪个细节最戳你？', options: [
          { v: 'humor', t: '能接住我的烂梗，一起笑出声', tag: '吃幽默感' },
          { v: 'listen', t: '认真听我说话，记得小细节', tag: '吃倾听用心' },
          { v: 'plan', t: '有主见，提前订好位规划路线', tag: '吃靠谱主见' }
        ] },
    { id: 'interests', kicker: '下班后的你', title: '最近最想找人一起做什么？', hint: '选 1–2 项，选完会多问一句具体的', multi: true }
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
    return sub ? (v === 'wine' ? '小酌' + sub.t : v === 'live' ? sub.t + '现场' : sub.t) : it.t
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
