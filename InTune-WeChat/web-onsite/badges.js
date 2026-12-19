const { qrSvg } = require('./qr')
const { events } = require('../miniapps/cloudfunctions/intuneLive/config')

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function renderBadges({ guests = [], eventId = 'off26', baseUrl = '' } = {}) {
  const event = events[eventId]
  const origin = String(baseUrl || '').replace(/\/+$/, '')
  const cards = guests.map(g => {
    const directUrl = `${origin}/?t=${encodeURIComponent(g.token)}`
    return `<section class="badge">
  <div class="bMain">
    <div class="bBrand">InTune <em>同频</em><span class="bNum">#${esc(g.num)}</span></div>
    <div class="bName">${esc(g.name)}</div>
    <div class="bTable">${esc(g.table)}</div>
    <div class="bCodeRow"><span class="bCodeLabel">同频码</span><span class="bCode">${esc(g.code)}</span></div>
  </div>
  <div class="bSide">
    <div class="bQr">${qrSvg(directUrl)}</div>
    <div class="bHint">扫码直达九宫格</div>
    <div class="bUrl">/?t=${esc(g.token)}</div>
  </div>
</section>`
  }).join('\n')

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>InTune 同频 · 现场名牌（${esc(event?.title || eventId)}）</title>
<style>
:root{--ink:#1E1C1A;--muted:#7B756D;--line:#D8D1C7;--accent:#B14E2C;--paper:#FFFDF9}
*{box-sizing:border-box}
body{margin:0;background:#EFEDE8;color:var(--ink);font:14px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.toolbar{max-width:190mm;margin:18px auto;padding:14px 18px;background:#FFF;border:1px solid var(--line);border-radius:14px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.toolbar h1{font-size:16px;margin:0 0 4px}
.toolbar p{margin:0;font-size:12px;color:var(--muted)}
.printBtn{border:0;border-radius:10px;background:var(--ink);color:#FFF;padding:10px 18px;font:600 14px/1 inherit;cursor:pointer;flex:none}
.sheet{width:190mm;margin:0 auto 24px;display:grid;grid-template-columns:repeat(2,93mm);gap:4mm}
.badge{height:60mm;background:var(--paper);border:.3mm dashed #B8B0A4;border-radius:4mm;padding:5mm 5.5mm;display:flex;align-items:center;justify-content:space-between;gap:4mm;break-inside:avoid;page-break-inside:avoid;overflow:hidden}
.bMain{flex:1;min-width:0;display:flex;flex-direction:column;align-self:stretch}
.bBrand{font-size:11pt;font-weight:800;letter-spacing:-.02em;display:flex;align-items:baseline;justify-content:space-between}
.bBrand em{font-style:normal;font-size:9pt;color:var(--accent);margin-left:3px}
.bNum{font:600 8.5pt/1 Menlo,monospace;color:var(--muted)}
.bName{font-size:22pt;font-weight:750;letter-spacing:-.01em;margin-top:3mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bTable{font-size:10pt;color:var(--muted);margin-top:.5mm}
.bCodeRow{margin-top:auto;display:flex;align-items:baseline;gap:2.5mm}
.bCodeLabel{font-size:9pt;color:var(--muted)}
.bCode{font:800 23pt/1 Menlo,"SF Mono",monospace;letter-spacing:.08em;color:var(--accent)}
.bSide{width:34mm;flex:none;display:flex;flex-direction:column;align-items:center;text-align:center}
.bQr{width:30mm;height:30mm;background:#FFF;border:.2mm solid #EEE7DD;border-radius:2mm;padding:1mm}
.bQr svg{width:100%;height:100%;display:block}
.bHint{font-size:8pt;color:var(--ink);margin-top:1.5mm;font-weight:600}
.bUrl{font:6.5pt/1.2 Menlo,monospace;color:var(--muted);margin-top:.8mm;word-break:break-all}
.empty{grid-column:1/-1;padding:40px;text-align:center;color:var(--muted);background:#FFF;border-radius:12px}
@page{size:A4 portrait;margin:10mm}
@media print{
  body{background:#FFF}
  .noPrint{display:none!important}
  .sheet{margin:0 auto;width:190mm}
  .badge{box-shadow:none}
}
</style></head><body>
<div class="toolbar noPrint">
  <div><h1>InTune 同频 · ${esc(event?.title || eventId)} 现场名牌</h1><p>共 ${guests.length} 张 · A4 每页 8 张 · 打印时勾选「背景图形」，边距选「默认」。二维码指向 ${esc(origin)}/?t=&lt;token&gt;</p></div>
  <button class="printBtn" onclick="window.print()">打印名牌</button>
</div>
<main class="sheet">
${cards || '<div class="empty">暂无名单，请先通过 /api/import 导入本场嘉宾。</div>'}
</main>
</body></html>`
}

module.exports = { renderBadges }
