const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i++) {
  GF_EXP[i] = x
  GF_LOG[x] = i
  x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)
}
for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]

const gfMul = (a, b) => (a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0)

function rsDivisor(degree) {
  const poly = new Uint8Array(degree)
  poly[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      poly[j] = gfMul(poly[j], root)
      if (j + 1 < degree) poly[j] ^= poly[j + 1]
    }
    root = gfMul(root, 2)
  }
  return poly
}

function rsRemainder(data, divisor) {
  const rem = new Uint8Array(divisor.length)
  for (const b of data) {
    const factor = b ^ rem[0]
    rem.copyWithin(0, 1)
    rem[rem.length - 1] = 0
    for (let i = 0; i < divisor.length; i++) rem[i] ^= gfMul(divisor[i], factor)
  }
  return rem
}

// ISO/IEC 18004 tables for Error Correction Level M, versions 1..10.
const EC_CW = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const EC_BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]
const ALIGN_POS = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]
const MASK_FN = [
  (r, c) => (r + c) % 2 === 0,
  r => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
]

function totalCodewords(ver) {
  let raw = (16 * ver + 128) * ver + 64
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2
    raw -= (25 * n - 10) * n - 55
    if (ver >= 7) raw -= 36
  }
  return Math.floor(raw / 8)
}

function buildMatrix(text) {
  const bytes = Buffer.from(text, 'utf8')
  let ver = 0
  for (let v = 1; v <= 10; v++) {
    const dataCw = totalCodewords(v) - EC_CW[v] * EC_BLOCKS[v]
    const countBits = v < 10 ? 8 : 16
    if (4 + countBits + bytes.length * 8 <= dataCw * 8) { ver = v; break }
  }
  if (!ver) throw new Error('QR_INPUT_TOO_LONG')

  const numBlocks = EC_BLOCKS[ver]
  const blockEccLen = EC_CW[ver]
  const rawCw = totalCodewords(ver)
  const dataCw = rawCw - blockEccLen * numBlocks
  const countBits = ver < 10 ? 8 : 16

  const bits = []
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1) }
  push(4, 4)
  push(bytes.length, countBits)
  for (const b of bytes) push(b, 8)
  push(0, Math.min(4, dataCw * 8 - bits.length))
  while (bits.length % 8) bits.push(0)
  const data = []
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0))
  for (let pad = 0xec; data.length < dataCw; pad ^= 0xec ^ 0x11) data.push(pad)

  const shortLen = Math.floor(dataCw / numBlocks)
  const longCount = dataCw % numBlocks
  const divisor = rsDivisor(blockEccLen)
  const blocks = []
  let offset = 0
  for (let i = 0; i < numBlocks; i++) {
    const len = shortLen + (i >= numBlocks - longCount ? 1 : 0)
    const chunk = data.slice(offset, offset + len)
    offset += len
    blocks.push({ data: chunk, ecc: Array.from(rsRemainder(chunk, divisor)) })
  }
  const codewords = []
  for (let i = 0; i <= shortLen; i++) for (const b of blocks) if (i < b.data.length) codewords.push(b.data[i])
  for (let i = 0; i < blockEccLen; i++) for (const b of blocks) codewords.push(b.ecc[i])

  const size = ver * 4 + 17
  const mod = Array.from({ length: size }, () => new Uint8Array(size))
  const isFn = Array.from({ length: size }, () => new Uint8Array(size))
  const setFn = (r, c, dark) => {
    if (r >= 0 && r < size && c >= 0 && c < size) { mod[r][c] = dark ? 1 : 0; isFn[r][c] = 1 }
  }

  for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0) }
  const finder = (cr, cc) => {
    for (let dr = -4; dr <= 4; dr++) for (let dc = -4; dc <= 4; dc++) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc))
      setFn(cr + dr, cc + dc, dist !== 2 && dist !== 4)
    }
  }
  finder(3, 3); finder(3, size - 4); finder(size - 4, 3)

  const ap = ALIGN_POS[ver]
  for (let i = 0; i < ap.length; i++) for (let j = 0; j < ap.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      setFn(ap[i] + dr, ap[j] + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1)
    }
  }

  // Reserve format info cells + dark module.
  for (let i = 0; i <= 8; i++) { if (i !== 6) { setFn(8, i, false); setFn(i, 8, false) } }
  for (let i = 0; i < 8; i++) { setFn(8, size - 1 - i, false); setFn(size - 1 - i, 8, false) }
  setFn(size - 8, 8, true)

  if (ver >= 7) {
    let rem = ver
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const vbits = (ver << 12) | rem
    for (let i = 0; i < 18; i++) {
      const bit = ((vbits >>> i) & 1) !== 0
      const a = size - 11 + (i % 3), b = Math.floor(i / 3)
      setFn(a, b, bit); setFn(b, a, bit)
    }
  }

  let bitIdx = 0, upward = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert
      for (let j = 0; j < 2; j++) {
        const c = right - j
        if (!isFn[r][c] && bitIdx < codewords.length * 8) {
          mod[r][c] = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1
          bitIdx++
        }
      }
    }
    upward = !upward
  }

  const drawFormat = mask => {
    let rem = mask
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const fbits = ((mask << 10) | rem) ^ 0x5412
    const bit = i => ((fbits >>> i) & 1) !== 0
    for (let i = 0; i <= 5; i++) mod[i][8] = bit(i) ? 1 : 0
    mod[7][8] = bit(6) ? 1 : 0
    mod[8][8] = bit(7) ? 1 : 0
    mod[8][7] = bit(8) ? 1 : 0
    for (let i = 9; i < 15; i++) mod[8][14 - i] = bit(i) ? 1 : 0
    for (let i = 0; i < 7; i++) mod[size - 1 - i][8] = bit(14 - i) ? 1 : 0
    for (let i = 0; i < 7; i++) mod[8][size - 1 - i] = bit(i) ? 1 : 0
    mod[size - 8][8] = 1
  }

  const penalty = () => {
    let score = 0
    const lines = [...mod, ...Array.from({ length: size }, (_, c) => mod.map(row => row[c]))]
    for (const line of lines) {
      let run = 1
      const s = line.join('')
      for (let i = 1; i < size; i++) {
        if (line[i] === line[i - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score++ }
        else run = 1
      }
      for (const pat of ['00001011101', '10111010000']) {
        let p = s.indexOf(pat)
        while (p !== -1) { score += 40; p = s.indexOf(pat, p + 1) }
      }
    }
    for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) {
      const v = mod[r][c]
      if (mod[r][c + 1] === v && mod[r + 1][c] === v && mod[r + 1][c + 1] === v) score += 3
    }
    let dark = 0
    for (const row of mod) for (const v of row) dark += v
    score += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10
    return score
  }

  const base = mod.map(row => Uint8Array.from(row))
  let bestMask = 0, bestScore = Infinity
  for (let m = 0; m < 8; m++) {
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) mod[r][c] = base[r][c]
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!isFn[r][c] && MASK_FN[m](r, c)) mod[r][c] ^= 1
    }
    drawFormat(m)
    const p = penalty()
    if (p < bestScore) { bestScore = p; bestMask = m }
  }
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) mod[r][c] = base[r][c]
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    if (!isFn[r][c] && MASK_FN[bestMask](r, c)) mod[r][c] ^= 1
  }
  drawFormat(bestMask)
  return mod
}

function qrSvg(text, { quiet = 2, dark = '#1E1C1A' } = {}) {
  const mod = buildMatrix(text)
  const size = mod.length
  const dim = size + quiet * 2
  const parts = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!mod[r][c]) continue
      let w = 1
      while (c + w < size && mod[r][c + w]) w++
      parts.push(`M${c + quiet} ${r + quiet}h${w}v1h${-w}z`)
      c += w - 1
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="个人直达二维码"><rect width="${dim}" height="${dim}" fill="#FFF"/><path fill="${dark}" d="${parts.join('')}"/></svg>`
}

module.exports = { qrSvg, buildMatrix }
