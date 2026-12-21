const crypto = require('node:crypto')

function sha256(text) { return crypto.createHash('sha256').update(text, 'utf8').digest('hex') }
function hmac(key, text) { return crypto.createHmac('sha256', key).update(text, 'utf8').digest('hex') }
function rsaSign(privateKey, message) {
  return crypto.sign('RSA-SHA256', Buffer.from(message, 'utf8'), privateKey).toString('base64')
}
function rsaVerify(publicKey, message, signature) {
  return crypto.verify('RSA-SHA256', Buffer.from(message, 'utf8'), publicKey, Buffer.from(signature, 'base64'))
}
function buildAuthorization({ mchid, serial, privateKey, method, urlPath, body }) {
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const nonce = crypto.randomBytes(16).toString('hex')
  const message = `${method}\n${urlPath}\n${timestamp}\n${nonce}\n${body}\n`
  const signature = rsaSign(privateKey, message)
  return `WECHATPAY2-SHA256-RSA2048 mchid="${mchid}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${serial}"`
}
function signJsapi({ appid, privateKey, prepayId, timestamp, nonce }) {
  const timeStamp = timestamp || Math.floor(Date.now() / 1000).toString()
  const nonceStr = nonce || crypto.randomBytes(16).toString('hex')
  const pkg = `prepay_id=${prepayId}`
  const paySign = rsaSign(privateKey, `${appid}\n${timeStamp}\n${nonceStr}\n${pkg}\n`)
  return { timeStamp, nonceStr, package: pkg, signType: 'RSA', paySign }
}
function decryptResource(apiV3Key, resource) {
  const { ciphertext, nonce, associated_data: ad } = resource
  const buf = Buffer.from(ciphertext, 'base64')
  const authTag = buf.subarray(buf.length - 16)
  const data = buf.subarray(0, buf.length - 16)
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(apiV3Key, 'utf8'), Buffer.from(nonce, 'utf8'))
  decipher.setAuthTag(authTag)
  if (ad) decipher.setAAD(Buffer.from(ad, 'utf8'))
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'))
}
function verifyCallback({ headers, rawBody, platformCert, maxAgeSec = 300, nowSec = Math.floor(Date.now() / 1000) }) {
  const get = k => headers[k] || headers[k.toLowerCase()] || ''
  const timestamp = get('Wechatpay-Timestamp'), nonce = get('Wechatpay-Nonce'), signature = get('Wechatpay-Signature')
  if (!timestamp || !nonce || !signature) return false
  if (Math.abs(nowSec - Number(timestamp)) > maxAgeSec) return false
  return rsaVerify(platformCert, `${timestamp}\n${nonce}\n${rawBody}\n`, signature)
}
module.exports = { sha256, hmac, rsaSign, rsaVerify, buildAuthorization, signJsapi, decryptResource, verifyCallback }
