// Production live backend client. Stays dormant until cloudEnv is configured.
const env = require('./cloudEnv')
let ready = false
function enabled() { return !!(env && typeof wx !== 'undefined' && wx.cloud) }
async function request(data) {
  if (!enabled()) throw new Error('ENV')
  if (!ready) { wx.cloud.init({ env, traceUser: false }); ready = true }
  const { result } = await wx.cloud.callFunction({ name: 'intuneLive', data, config: { env } })
  if (!result?.ok) throw new Error(result?.error || 'SERVER')
  return result
}
function saveProfileQuietly(s) {
  if (!enabled() || !s?.registered) return Promise.resolve(false)
  const bp = s.bingoProfile || {}, yp = s.yearProfile || {}, qp = s.quizProfile || {}
  return request({ action: 'saveProfile', profile: {
    nick: s.name, bio: s.bio, industry: yp.industry || s.roles?.[0] || '',
    topics: yp.topics || [], school: bp.school || '', home: bp.home || '',
    mbti: bp.mbti || '', sign: bp.sign || '', want: bp.want || '',
    intent: qp.intent || '', energy: qp.energy || '', pace: qp.pace || '', follow: qp.follow || '',
    gender: s.dateCard?.gender || '', birthYear: Number(s.dateCard?.birthYear) || 0,
    tags: qp.tags || [], interests: [...(qp.interests || []), bp.customWant || ''].filter(Boolean).slice(0, 4)
  } }).then(() => true).catch(() => false)
}
module.exports = { enabled, request, saveProfileQuietly }
