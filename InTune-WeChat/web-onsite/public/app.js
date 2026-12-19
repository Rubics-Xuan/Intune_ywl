let token = localStorage.getItem('intune_onsite_token') || ''
let view = null, sheet = '', cellIndex = -1, palId = '', meetCode = '', cellQuery = '', gift = null
let guideOpen = false, guideStep = -1, refreshTimer = null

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
      if (r.ok) { token = r.me.id; localStorage.setItem('intune_onsite_token', token); view = r; afterLoad(); return }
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
  if (view.arrived && !view.guideSeen) { guideOpen = true; guideStep = -1 }
  render()
  clearInterval(refreshTimer)
  refreshTimer = setInterval(async () => {
    if (sheet || guideOpen || !view?.arrived) return
    try { const next = await api('/api/board', {}); if (!sheet && !guideOpen) { view = next; render() } } catch {}
  }, 15000)
}

function renderLogin(msg = '') {
  document.getElementById('screen').innerHTML = `
    <div class="hero"><h1>下班后的三小时，<br>留给同频的人。</h1><p>输入报名时的化名与手机号后 4 位，领取你的同频码。</p></div>
    <div class="formCard">
      <div class="field"><label>你的化名 / 姓名</label><input id="loginName" class="input" placeholder="如：阿禾" maxlength="16"/></div>
      <div class="field"><label>手机号后 4 位</label><input id="loginTail" class="input" type="tel" inputmode="numeric" maxlength="4" placeholder="如：1025（演示用户）"/></div>
      <button class="cta" onclick="doLogin()">进入今晚现场 →</button>
      <div class="tip">${esc(msg || '第 1 杯已含在套餐里 · 连成一线再请喝第 2 杯')}</div>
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
  const { me, board, gifts, rec } = view
  document.getElementById('screen').innerHTML = `
    <div class="idBar">
      <div class="idWho"><span class="idName">${esc(me.name)}</span><span class="idTable">${esc(me.table)}</span></div>
      <button class="idCode" onclick="toast('亮给对方输入这 4 位数字')"><small>同频码</small><b>${esc(me.code)}</b></button>
    </div>
    <div class="box">
      <div class="boxHead">
        <span class="boxTitle">真人九宫格</span>
        <div class="headRight"><span class="muted">${view.full ? '九格全满 ✓' : view.solvedCount + ' / 9'}</span><button class="guideEntry" onclick="openGuide()"><span class="guideQ">?</span>玩法</button></div>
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
        <button class="textBtn" onclick="toast('先放下手机聊聊，进度已保存')">歇会儿</button>
      </div>
    </div>
    ${rec ? `<div class="box"><div class="boxHead"><span class="muted" style="font-weight:650">同频推荐</span><span class="muted">去聊聊看</span></div>
      <div class="recRow"><img class="recAvatar" src="/assets/p${rec.incho}.png"/><div style="flex:1;min-width:0"><div class="recName">${esc(rec.name)}<small>${esc(rec.industry)}</small></div><div class="recWhy">${esc(rec.why)}</div></div><button class="recGo" onclick="toast('去和 ${esc(rec.name)} 打个招呼吧')">想认识</button></div></div>` : ''}`
  renderSheet()
}

function openGuide() { guideOpen = true; guideStep = -1; renderSheet() }
function setGuideStep(i) { guideStep = i; renderSheet() }
function closeGuide(toWelcome = false) {
  guideOpen = false
  api('/api/guide-seen', {}).catch(() => {})
  view.guideSeen = true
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
    if (res.full) toast('九格全满！解锁 Plus 大奖')
    else if (res.line >= 0) toast('连线成功！解锁 Bingo 礼')
    view = await api('/api/board', {})
    render(); sheet = 'cell'; renderSheet()
  } catch (e) {
    toast(e.message === 'CODE' ? '编码不对，当面问问 TA 的同频码' : e.message === 'MISMATCH' ? '编码对啦，但 TA 不符合这格条件' : '校验失败，请重试')
  }
}
function openGift(kind) {
  const g = view.gifts.find(x => x.kind === kind)
  if (!g || g.used) return
  if (g.locked) { toast(kind === 'plus' ? '九格全满后解锁 Plus 大奖' : '连成任意一线解锁 Bingo 礼'); return }
  gift = g; sheet = 'gift'; renderSheet()
}
async function redeemGift() {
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
    out = `<div class="guideMask"><div class="guideCard ${guideStep >= 0 ? 'manual' : ''}">
      <div class="guideTop"><span class="guideTitle">15 秒看懂今晚怎么玩</span><button class="textBtn" onclick="closeGuide()">跳过</button></div>
      <div class="guideStage">
        <div class="gScene gs0" ${guideStep === 0 ? 'style="opacity:1"' : ''}><div class="gArt"><img class="gPet gpA" src="/assets/p4.png"/><img class="gCup" src="/assets/icons/play-cup.svg"/><img class="gPet gpB" src="/assets/p9.png"/></div><div class="gHead">第 1 杯，已在套餐里啦</div><div class="gSub">点下方「到店礼」，去吧台直接领</div></div>
        <div class="gScene gs1" ${guideStep === 1 ? 'style="opacity:1"' : ''}><div class="gArt"><img class="gPet gpA" src="/assets/p4.png"/><div class="gCode">${esc(view?.me?.code || '8739')} ⇄ 同频码</div><img class="gPet gpB" src="/assets/p5.png"/></div><div class="gHead">去聊真人，问 TA 要同频码</div><div class="gSub">点格子选人，输对 4 位码盖章解锁</div></div>
        <div class="gScene gs2" ${guideStep === 2 ? 'style="opacity:1"' : ''}><div class="gArt"><div class="gMiniGrid"><div>✓</div><div>✓</div><div>✓</div><div></div><div></div><div></div><div></div><div></div><div></div><div class="gLine"></div></div></div><div class="gHead">连成一线，再请喝第 2 杯！</div><div class="gSub">9 格全满再得 Plus 双人同行券</div></div>
      </div>
      <div class="guideDots">${[0, 1, 2].map(i => `<button class="gDot gd${i} ${guideStep === i ? 'on' : ''}" onclick="setGuideStep(${i})"></button>`).join('')}</div>
      <div class="guideBar"><div class="guideFill"></div></div>
      <button class="cta" onclick="closeGuide(true)">知道了，先领第 1 杯 →</button></div></div>`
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
      <div class="rewardCode">${esc(gift.code)}</div>
      <div class="field"><label>请吧台/店员输入 4 位核销码完成兑换</label><input id="staffPin" class="input" type="password" inputmode="numeric" maxlength="4" placeholder="店员核销码"/></div>
      <button class="cta" onclick="redeemGift()">确认核销</button></div></div>`
  }
  document.getElementById('sheetRoot').innerHTML = out
}
boot()
