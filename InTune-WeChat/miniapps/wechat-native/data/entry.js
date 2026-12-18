const launch = require('./launch')
const home = 'pages/register/index'

// WeChat's trial/develop build is separate from the app's local invitation trial.
function welcomeFirst() {
  return wx.getAccountInfoSync?.()?.miniProgram?.envVersion !== 'release'
}

function invitePath(id, code) {
  const target = welcomeFirst() ? '/'+home+'?event=' : '/pages/event/index?id='
  return target+encodeURIComponent(id)+(code?'&invite='+encodeURIComponent(code):'')
}

// Old QR codes may point straight to World or an activity. Consume that launch
// exactly once so returning from the completed card never sends us back again.
let externalPath = ''
function launched(path) {
  externalPath = welcomeFirst() ? path : ''
}
function redirectOldEntry(path, options = {}) {
  if (path !== externalPath) return false
  externalPath = ''
  if (path === 'pages/event/index' && (!options.id || launch.isLaunch(options))) return false
  const url = path === 'pages/event/index' ? invitePath(options.id, options.invite) : '/'+home
  wx.reLaunch({url})
  return true
}

module.exports = {home, welcomeFirst, invitePath, launched, redirectOldEntry}
