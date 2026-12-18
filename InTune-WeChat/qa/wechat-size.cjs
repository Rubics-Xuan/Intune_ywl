// node qa/wechat-size.cjs checks the source budget without dependencies.
// Add --optimize to rebuild only the scene and map JPEGs from originals (requires sharp).
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const repo = path.resolve(__dirname, '..')
const root = path.join(repo, 'miniapps/wechat-native')

// Local headroom for compiler output. This is not the size reported by WeChat.
const budget = 1740 * 1024

function sourceBytes(dir) {
  let bytes = 0
  for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
    if (file.name.startsWith('.') || file.name === 'project.private.config.json') continue
    const full = path.join(dir, file.name)
    bytes += file.isDirectory() ? sourceBytes(full) : fs.statSync(full).size
  }
  return bytes
}

function checkSize() {
  const bytes = sourceBytes(root)
  console.log('WeChat native source ' + (bytes / 1024).toFixed(1) + ' KiB / ' + budget / 1024 + ' KiB')
  assert.ok(bytes <= budget, 'Source budget exceeded. Check new media and verify the compiled size in WeChat DevTools.')
}

async function rebuildMedia() {
  const sharp = require('sharp')
  const images = [
    ['bar-night','design/year-end/bar-night.png',780],
    ['tea-room','design/tea-room.png',740],
    ['hutong','design/scenes/hutong.jpg',638],
    ['photo-walk','design/scenes/photo-walk.jpg',608],
    ['spa-night','design/year-end/spa-night.png',780],
    ['shanghai', 'shanghai-map.png', 840, 600],
    ['beijing', 'maps/beijing.png', 691, 620],
    ['shenzhen', 'maps/shenzhen.png', 686, 620]
  ]
  for (let i = 19; i <= 35; i++) images.push([String(i), 'portraits/' + i + '.jpg', [31,32,34].includes(i)?422:520])
  for (const [name, original, width, height] of images) {
    const dest = path.join(root, 'assets', name + '.jpg')
    const source = sharp(path.join(repo, original))
    const originalSize = await source.metadata()
    const data = await source.resize(height ? { width, height, fit: 'fill' } : { width })
      .jpeg({ mozjpeg: true, quality: name.endsWith('-night') ? 76 : 70 }).toBuffer()
    const dimensions = await sharp(data).metadata()
    assert.equal(dimensions.width, width)
    assert.equal(dimensions.height, height || Math.round(originalSize.height * width / originalSize.width))
    const previous = fs.readFileSync(dest)
    if (!previous.equals(data)) fs.writeFileSync(dest, data)
  }
}

module.exports = checkSize
if (require.main === module) {
  if (process.argv.includes('--optimize')) rebuildMedia().then(checkSize)
  else checkSize()
}
