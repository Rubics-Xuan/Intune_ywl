// Full closed-loop regression: mini-program suites + cloud live/pay + onsite H5.
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const base = path.resolve(__dirname, '..')
for (const suite of ['wechat-check.cjs', 'wechat-quiz.cjs', 'wechat-phone-entry.cjs', 'wechat-ux-polish.cjs', 'wechat-live.cjs', 'wechat-cloud-floor.cjs', 'web-onsite.cjs']) {
  execFileSync(process.execPath, [path.join(__dirname, suite)], { stdio: 'inherit', cwd: base, env: { ...process.env, TZ: 'Asia/Shanghai' } })
}
console.log('InTune full-loop checks passed (mini-program + cloud pay/live + onsite H5)')
