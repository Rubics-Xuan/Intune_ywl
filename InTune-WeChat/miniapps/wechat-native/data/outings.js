// The caller supplies city-scoped sample activities and only the preferences the user confirmed.
const terms = [
  ['摄影', /摄影|胶片|拍照|街拍|相机/], ['阅读', /书店|阅读|读书|书签|旧书/],
  ['音乐', /听歌|音乐|听音|唱片|歌单/], ['咖啡', /咖啡|手冲/],
  ['散步', /走走|散步|徒步/], ['科技', /科技|开发|编程|AI/i],
  ['创作', /创作|插画|手作|艺术/]
]
function topicIn(text) {
  return terms.find(([, pattern]) => pattern.test(text || ''))?.[0] || ''
}
function atTime(e,intent){
  const t=e.time.split(' ').pop()
  if(intent.hour)return t===intent.hour
  if(/早上|上午/.test(intent.period))return t<'12:00'
  if(intent.period==='下午')return t>='13:00'&&t<'17:00'
  if(intent.period==='晚上')return t>='18:00'
  if(intent.period==='中午')return t>='12:00'&&t<'13:00'
  if(intent.period==='傍晚')return t>='17:00'&&t<'19:00'
  return true
}
function recommend(events, state, intent = {}) {
  const local = events.filter(e => e.city === (intent.city || state.city))
  const profile = topicIn(state.interest)
  const enjoyed = events.filter(e => state.outingFeedback?.[e.id] && state.applications?.[e.id]==='arrived')
  return local.filter(e => atTime(e,intent) &&
    (!intent.day || (e.day||e.time).startsWith(intent.day)) &&
    (!intent.topic || e.tags.includes(intent.topic))
  ).map(e => {
    const fromMemory = state.photoPreference && e.tags.includes('摄影')
    const fromCard = profile && e.tags.includes(profile)
    const earlier = enjoyed.find(past => past.id!==e.id && past.tags.includes(e.tags[0]))
    let reason = '这周在' + e.area + '碰面。'
    if (intent.day || intent.topic) {
      reason = '这次按「' + [intent.day, intent.topic].filter(Boolean).join(' · ') + '」选。'
    } else if (earlier) {
      reason = '你想再去「' + earlier.title + '」这样的活动。'
    } else if (fromMemory) {
      reason = '你说想多看街拍，这场可以带相机去。'
    } else if (fromCard) {
      reason = '你的名片提到了' + profile + '。'
    }
    const score = (earlier ? 7 : 0) + (fromMemory ? 4 : 0) + (fromCard ? 2 : 0)
    return {event:e, reason, score:score - (state.applications?.[e.id] ? 20 : 0)}
  }).sort((a,b) => b.score - a.score)
}
function publicGuests(event, people, state) {
  if (!event) return []
  return (event.publicGuestIds || []).map(id => people.find(p=>p.id===id)).filter(Boolean)
    .map(p => {
      const shared = p.tags.find(tag=>tag===topicIn(state.interest))
      const common = shared ? '你们的名片都提到'+shared+'。' :
        state.photoPreference && p.tags.includes('摄影') ? '你想多看看街拍，摄影也是 TA 的公开兴趣。' : ''
      return {id:p.id,name:p.name,incho:p.incho,topic:p.tags[1]||p.tags[0],quote:p.quote,common}
    })
}
module.exports = {atTime,topicIn,recommend,publicGuests}
