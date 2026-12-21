const https = require('node:https')
const cloud = require('wx-server-sdk')
const pay = require('./pay')
const { handle } = require('./service')

const env = process.env.TCB_ENV || process.env.SCF_NAMESPACE
if (!env) throw new Error('Cloud environment missing')
cloud.init({ env })

function requestWeChatPay(path, body, authHeader) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.mch.weixin.qq.com', path, method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: authHeader }
    }, res => {
      let raw = ''
      res.on('data', c => { raw += c })
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(JSON.parse(raw)) } catch (e) { reject(e) }
        } else reject(new Error(`WXPAY_${res.statusCode}:${raw.slice(0, 200)}`))
      })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

function loadPrivateKey() {
  return (process.env.WXPAY_PRIVATE_KEY || '').replace(/\\n/g, '\n')
}

async function gateway({ outTradeNo, event, openid }) {
  const mchid = process.env.WXPAY_MCHID, serial = process.env.WXPAY_SERIAL, privateKey = loadPrivateKey()
  const appid = process.env.WXPAY_APPID || 'wxfdec2a64057c1ba7'
  const notifyUrl = process.env.WXPAY_NOTIFY_URL
  if (!mchid || !serial || !privateKey || !notifyUrl) throw new Error('PAY_CONFIG')
  const path = '/v3/pay/transactions/jsapi'
  const body = JSON.stringify({
    appid, mchid, description: `InTune-${event.title}`, out_trade_no: outTradeNo,
    notify_url: notifyUrl, amount: { total: event.feeFen, currency: 'CNY' }, payer: { openid }
  })
  const res = await requestWeChatPay(path, body, pay.buildAuthorization({ mchid, serial, privateKey, method: 'POST', urlPath: path, body }))
  return { prepayId: res.prepay_id, payment: pay.signJsapi({ appid, privateKey, prepayId: res.prepay_id }) }
}

function buildDeps(auth) {
  const staffOpenids = (process.env.INTUNE_STAFF || '').split(',').map(s => s.trim()).filter(Boolean)
  return {
    mchid: process.env.WXPAY_MCHID,
    privateKey: loadPrivateKey(),
    staffOpenids,
    staffPin: process.env.INTUNE_STAFF_PIN || '',
    allowDirect: process.env.INTUNE_ALLOW_DIRECT === '1',
    gateway,
    async verifyAndDecrypt(input) {
      const platformCert = (process.env.WXPAY_PLATFORM_CERT || '').replace(/\\n/g, '\n')
      const apiV3Key = process.env.WXPAY_APIV3_KEY || ''
      if (!platformCert || apiV3Key.length !== 32) return null
      if (!pay.verifyCallback({ headers: input.headers || {}, rawBody: input.rawBody, platformCert })) return null
      const envelope = JSON.parse(input.rawBody)
      return pay.decryptResource(apiV3Key, envelope.resource)
    },
    async checkText(content, openid) {
      try {
        await cloud.openapi.security.msgSecCheck({ content, version: 2, scene: 2, openid })
        return true
      } catch { return false }
    }
  }
}

exports.main = async (event, context) => {
  const auth = cloud.getWXContext()
  if (event.httpMethod === 'POST' && event.headers && event.body) {
    try {
      let eventType = ''
      try { eventType = JSON.parse(event.body).event_type || '' } catch {}
      const isRefund = event.action === 'refundNotify' || eventType.startsWith('REFUND.') || /refund/i.test(String(event.path || ''))
      const action = isRefund ? 'refundNotify' : 'payNotify'
      const res = await handle({ action, headers: event.headers, rawBody: event.body }, auth, cloud.database(), buildDeps(auth))
      return { statusCode: res.ok ? 200 : 400, body: JSON.stringify(res.ok ? { code: 'SUCCESS' } : { code: 'FAIL', message: res.error }) }
    } catch {
      return { statusCode: 400, body: JSON.stringify({ code: 'FAIL', message: 'SERVER' }) }
    }
  }
  try {
    return await handle(event, auth, cloud.database(), buildDeps(auth))
  } catch (err) {
    return { ok: false, error: err.message?.startsWith('PAY_CONFIG') ? 'PAY_CONFIG' : 'SERVER' }
  }
}
