let token = localStorage.getItem('intune_onsite_token') || ''
let view = null, sheet = '', cellIndex = -1, palId = '', meetCode = '', cellQuery = '', gift = null
let guideOpen = false, guideStep = 0, refreshTimer = null

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
async function api(path, body) {
  const res = await fetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-intune-token': token },
    body: JSON.stringify(body || {})
  })
  const data = await res.json()
  if (!data.ok) throw new Error(data.error || 'SERVER')
  return data
}
function toast(msg) {
  const t = document.getElementById('toast')
  t.textContent = msg; t.classList.add('show')
  clearTimeout(window._tt); window._tt = setTimeout(() => t.classList.remove('show'), 2200)
}

async function boot() {
  const urlT = new URLSearchParams(location.search).get('t')
  if (urlT) {
    try {
      const r = await fetch('/api/board?t=' + encodeURIComponent(urlT)).then(x => x.json())
      if (r.ok) { token = urlT; localStorage.setItem('intune_onsite_token', token); view = r; afterLoad(); return }
    } catch {}
  }
  if (!token) { renderLogin(); return }
  try {
    view = await api('/api/board', {})
    if (!view.arrived) view = await api('/api/checkin', {})
    afterLoad()
  } catch { localStorage.removeItem('intune_onsite_token'); token = ''; renderLogin() }
}
function afterLoad() {
  if (view.arrived && !view.guideSeen) { guideOpen = true; guideStep = 0 }
  render()
  clearInterval(refreshTimer)
  refreshTimer = setInterval(async () => {
    if (sheet || guideOpen || !view?.arrived) return
    try { const next = await api('/api/board', {}); if (!sheet && !guideOpen) { view = next; render() } } catch {}
  }, 15000)
}

function renderLogin(msg = '') {
  document.getElementById('liveBadge').hidden = true
  document.getElementById('screen').innerHTML = `
    <div class="formCard loginCard">
      <div class="field"><label>姓名 / 化名</label><input id="loginName" class="input" placeholder="报名时填的称呼" maxlength="16" autocomplete="off" onkeydown="if(event.key==='Enter')doLogin()"/></div>
      <div class="field"><label>手机号后 4 位</label><input id="loginTail" class="input" type="tel" inputmode="numeric" maxlength="4" placeholder="4 位数字" autocomplete="off" onkeydown="if(event.key==='Enter')doLogin()"/></div>
      <button class="cta" onclick="doLogin()">进入</button>
      ${msg ? `<div class="tip">${esc(msg)}</div>` : ''}
    </div>`
}
async function doLogin() {
  const name = document.getElementById('loginName').value.trim()
  const phoneTail = document.getElementById('loginTail').value.trim()
  if (!name || phoneTail.length !== 4) { toast('请填写化名和 4 位手机尾号'); return }
  try {
    const r = await api('/api/login', { name, phoneTail })
    token = r.token; localStorage.setItem('intune_onsite_token', token)
    view = await api('/api/checkin', {})
    afterLoad()
  } catch (e) { renderLogin(e.message === 'NOT_FOUND' ? '没找到这位朋友，请核对报名时填的化名与手机号' : '网络开小差了，请重试') }
}

function render() {
  if (!view?.arrived) { renderLogin(); return }
  document.getElementById('liveBadge').hidden = false
  const { me, board, gifts, rec } = view
  document.getElementById('screen').innerHTML = `
    <div class="idBar">
      <div class="idWho"><span class="idName">${esc(me.name)}</span><span class="idTable">${esc(me.table)}</span></div>
      <button class="idCode" onclick="toast('亮给对方输入这 4 位数字')"><small>同频码</small><b>${esc(me.code)}</b></button>
    </div>
    <div class="box">
      <div class="boxHead">
        <span class="boxTitle">真人九宫格</span>
        <div class="headRight"><span class="muted">${view.full ? '九格全满 ✓' : view.solvedCount + ' / 9'}</span><button class="guideEntry" onclick="openGuide()" aria-label="查看现场指南"><span class="guideQ">?</span>指南</button></div>
      </div>
      <div class="playGrid">
        ${board.map(c => `<button class="playCell ${c.marked ? 'inked' : ''} ${c.win ? 'winner' : ''}" onclick="openCell(${c.index})">
          ${c.marked
            ? `<div class="palMark"><img src="/assets/p${c.pal.incho}.png"/></div><div class="palName">${esc(c.pal.name)}</div><div class="cellSub">${esc(c.label)}</div>`
            : `<img class="emblem" src="/assets/icons/play-${c.art}.svg"/><span class="cellLabel">${esc(c.label)}</span>`}
        </button>`).join('')}
        ${view.line >= 0 ? `<div class="ribbon run${view.line}"></div>` : ''}
      </div>
      <div class="bingoFoot">
        <div class="giftPills">
          ${gifts.map(g => `<button class="giftPill ${g.locked ? 'isLocked' : g.used ? 'isUsed' : 'isReady'}" onclick="openGift('${g.kind}')">${g.used ? esc(g.name) + ' ✓' : g.locked ? (g.kind === 'bingo' ? '连线得礼' : '全满 Plus') : esc(g.name) + ' ›'}</button>`).join('')}
        </div>
      </div>
    </div>
    ${rec ? `<div class="box"><div class="boxHead"><span class="muted" style="font-weight:650">同频推荐</span><span class="muted">去聊聊看</span></div>
      <div class="recRow"><img class="recAvatar" src="/assets/p${rec.incho}.png"/><div style="flex:1;min-width:0"><div class="recName">${esc(rec.name)}<small>${esc(rec.industry)}</small></div><div class="recWhy">${esc(rec.why)}</div></div><button class="recGo" onclick="toast('去和 ${esc(rec.name)} 打个招呼吧')">想认识</button></div></div>` : ''}`
  renderSheet()
}

function openGuide() { guideOpen = true; guideStep = 0; renderSheet() }
function setGuideStep(i) { guideStep = Math.max(0, Math.min(2, Number(i) || 0)); renderSheet() }
function nextGuide() {
  if (guideStep < 2) { guideStep += 1; renderSheet() }
  else closeGuide(true)
}
function closeGuide(toWelcome = false) {
  guideOpen = false
  api('/api/guide-seen', {}).catch(() => {})
  if (view) view.guideSeen = true
  renderSheet()
  if (toWelcome) openGift('welcome')
}
function openCell(i) { cellIndex = i; cellQuery = ''; palId = ''; meetCode = ''; sheet = 'cell'; renderSheet() }
function searchGuest(v) {
  cellQuery = v; renderSheet()
  setTimeout(() => { const el = document.getElementById('cellSearch'); if (el) { el.focus(); el.setSelectionRange(v.length, v.length) } }, 0)
}
function choosePal(id) { palId = id; meetCode = ''; renderSheet() }
function inputCode(v) { meetCode = v }
async function verifyGuest() {
  if (!palId) return
  if (!/^\d{4}$/.test(meetCode)) { toast('请输入 TA 名牌上的 4 位同频码'); return }
  try {
    const res = await api('/api/verify', { cellIndex, guestId: palId, code: meetCode })
    palId = ''; meetCode = ''
    const itemOf = k => res.gifts?.find(g => g.kind === k)?.item || ''
    if (res.full) toast('九格全满！' + (itemOf('plus') || 'Plus 大奖') + '已解锁')
    else if (res.line >= 0) toast('连线成功！' + (itemOf('bingo') || 'Bingo 礼') + '已解锁')
    view = await api('/api/board', {})
    render(); sheet = 'cell'; renderSheet()
  } catch (e) {
    toast(e.message === 'CODE' ? '编码不对，当面问问 TA 的同频码' : e.message === 'MISMATCH' ? '编码对啦，但 TA 不符合这格条件' : '校验失败，请重试')
  }
}
function openGift(kind) {
  const g = view.gifts.find(x => x.kind === kind)
  if (!g) return
  if (!g.used && g.locked) { toast(kind === 'plus' ? '九格全满后解锁 Plus 大奖' : '连成任意一线解锁 Bingo 礼'); return }
  gift = g; sheet = 'gift'; renderSheet()
}
async function redeemGift() {
  if (!gift || gift.used) return
  if (!confirm('请店员确认核销，核销后不可撤回')) return
  const pin = document.getElementById('staffPin')?.value.trim() || ''
  try {
    await api('/api/redeem', { kind: gift.kind, staffPin: pin })
    gift = null; sheet = ''
    view = await api('/api/board', {})
    toast('核销成功，玩得开心！'); render()
  } catch (e) { toast(e.message === 'PIN' ? '核销码不对，请店员输入' : e.message === 'USED' ? '这份礼已经领过啦' : '暂不可核销') }
}

function renderSheet() {
  let out = ''
  if (guideOpen) {
    const tea = view?.event?.id === 'tea26'
    const bingoItem = view?.gifts?.find(g => g.kind === 'bingo')?.item || '第二杯饮品'
    const plusItem = (view?.gifts?.find(g => g.kind === 'plus')?.item || 'Plus 大奖').replace(/^Plus [^·]+·\s*/, '')
    const scene = guideStep === 0
      ? `<div class="gScene"><div class="gArt"><img class="gPet gpA" src="/assets/p4.png"/><img class="gCup" src="/assets/icons/play-cup.svg"/><img class="gPet gpB" src="/assets/p9.png"/></div><div class="gHead">${tea ? '到店茶点已备好' : '第一杯已含在套餐里'}</div><div class="gSub">向${tea ? '店员' : '吧台'}出示到店礼即可领取</div></div>`
      : guideStep === 1
      ? `<div class="gScene"><div class="gArt"><img class="gPet gpA" src="/assets/p4.png"/><div class="gCode">${esc(view?.me?.code || '')}</div><img class="gPet gpB" src="/assets/p5.png"/></div><div class="gHead">换同频码，点亮九宫格</div><div class="gSub">找到符合题目的朋友，输入 TA 的 4 位同频码</div></div>`
      : `<div class="gScene"><div class="gArt"><div class="gMiniGrid"><div>✓</div><div>✓</div><div>✓</div><div></div><div></div><div></div><div></div><div></div><div></div><div class="gLine"></div></div></div><div class="gHead">${tea ? '连线赢随行茶包' : '连线赢第二杯'}</div><div class="gSub">任意连成一线得${esc(bingoItem)}，九格全满得${esc(plusItem)}</div></div>`
    out = `<div class="guideMask" onclick="if(event.target===this){closeGuide()}"><div class="guideCard">
      <div class="guideStage">${scene}</div>
      <div class="guideDots">${[0, 1, 2].map(i => `<button class="gDot ${guideStep === i ? 'on' : ''}" aria-label="指南第 ${i + 1} 页" onclick="setGuideStep(${i})"></button>`).join('')}</div>
      <button class="cta guideCta" onclick="nextGuide()">${guideStep < 2 ? '下一页' : tea ? '去领茶点' : '去领第一杯'}</button></div></div>`
  } else if (sheet === 'cell') {
    const cell = view.board[cellIndex]
    const q = cellQuery.trim()
    const list = q ? view.candidates.filter(p => p.name.includes(q) || p.industry.includes(q)) : view.candidates
    out = `<div class="mask" onclick="if(event.target===this){sheet='';renderSheet()}"><div class="sheet"><div class="grip"></div><div class="sheetBody">
      <div class="qTitle">${esc(cell.desc)}</div>
      ${!cell.marked ? `
        <input id="cellSearch" class="input" value="${esc(cellQuery)}" oninput="searchGuest(this.value)" placeholder="搜索 TA 的化名"/>
        <div class="iconGrid">${list.map(p => `<button class="iconPerson ${palId === p.id ? 'picked' : ''}" onclick="choosePal('${p.id}')"><img src="/assets/p${p.incho}.png"/><span>${esc(p.name)}</span></button>`).join('')}</div>
        ${!list.length ? `<div class="tip">没有找到「${esc(cellQuery)}」</div>` : ''}
        ${palId ? `<div class="codeDock"><span style="flex:1">问 ${esc(list.find(x => x.id === palId)?.name || 'TA')} 要同频码</span><input class="input" type="tel" inputmode="numeric" maxlength="4" value="${esc(meetCode)}" oninput="inputCode(this.value)" placeholder="4 位数字"/><button class="miniPrimary" onclick="verifyGuest()">确认</button></div>` : ''}
      ` : `
        <div class="unlockBox"><div class="unlockFact">✓ ${esc(cell.unlock.fact)}</div><div>${esc(cell.unlock.bio)}</div></div>
        <button class="cta light" onclick="sheet='';render()">回九宫格</button>`}
    </div></div></div>`
  } else if (sheet === 'gift' && gift) {
    out = `<div class="mask" onclick="if(event.target===this){sheet='';renderSheet()}"><div class="sheet" style="max-height:none"><div class="grip"></div>
      <div class="muted" style="color:var(--accent);font-weight:650">${esc(gift.name)}</div>
      <div class="qTitle" style="font-size:23px;margin-top:4px">${esc(gift.item)}</div>
      ${gift.used
        ? `<div class="rewardCode" style="font:600 18px -apple-system,sans-serif;letter-spacing:0;color:#236B52">✓ 已领取</div><button class="cta light" onclick="sheet='';render()">完成</button>`
        : `<div class="rewardCode">${esc(gift.code)}</div>
      <div class="field"><label>请店员输入 4 位核销码完成兑换</label><input id="staffPin" class="input" type="password" inputmode="numeric" maxlength="4" placeholder="店员核销码"/></div>
      <button class="cta" onclick="redeemGift()">确认核销</button>`}</div></div>`
  }
  document.getElementById('sheetRoot').innerHTML = out
}
boot()
