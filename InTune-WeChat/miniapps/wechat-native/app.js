const store = require('./data/store')
const entry = require('./data/entry')

App({
  onLaunch({path, query = {}} = {}) {
    // Only a plain simulator cold start rehearses the first visit. A page
    // returning to the foreground (e.g. after choosing an avatar) must not reset it.
    const platform = wx.getDeviceInfo?.().platform || wx.getSystemInfoSync?.().platform
    const home = !path || path === entry.home
    const ordinary = !query.event && !query.invite && !query.preview && !query.edit && !query.resume
    store.setRehearsal(platform === 'devtools' && home && ordinary)
    entry.launched(path)
    this.backgrounded = false
  },
  onHide() { this.backgrounded = true },
  onShow({scene, path, query = {}} = {}) {
    if (!this.backgrounded) return
    this.backgrounded = false
    if (!entry.welcomeFirst() || store.inRehearsal()) return
    // Reopening from Recents or the trial entrance may reuse the existing page.
    // Leave explicit share routes and returns from native pickers alone.
    if (![1001, 1089, 1017].includes(Number(scene)) || query.invite || query.event) return
    const stack = getCurrentPages(), current = stack[stack.length-1]
    if (!current || (current.route === entry.home && current.data.step < 4)) return
    if (path && path !== entry.home && path !== current.route) return
    wx.reLaunch({url:'/'+entry.home})
  }
})
