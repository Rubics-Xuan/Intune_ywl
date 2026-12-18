const launch=require('./launch')
// Local experience build. Only a live backend can issue admission or collect money.
const entry = require('./entry')
const internalCode = 'INCHO'
const term = 30 * 86400000
const proPrice = 49

function invitation(code, event) {
  const key = String(code || '').trim().toUpperCase()
  if (key === internalCode) return 'member'
  if (event && event.inviteCode && key === event.inviteCode) return 'event'
  return ''
}
function accept(state, code, event) {
  const kind = invitation(code, event)
  if (kind === 'member') state.invited = true
  if (kind === 'event') state.eventInvites = {...state.eventInvites, [event.id]: true}
  return !!kind
}
function canApply(state, event) {
  return !event.inviteOnly || !!(state.invited || state.eventInvites?.[event.id])
}
function hasProof(state) {
  return !!(state.registered && state.avatar && ['学生','在职'].includes(state.proofs?.kind))
}
function verified(state) {
  return hasProof(state) && state.proofs.selfie==='已通过' && state.proofs.status==='已通过'
}
// Experience build only. Live verification must be issued by the review service.
function reviewSample(state) {
  if(!hasProof(state) || state.proofs.selfie!=='待审核' || state.proofs.status!=='待审核')return false
  state.identity={label:state.proofs.kind==='学生'?'在读':'在职',visible:false}
  state.proofs={...state.proofs,selfie:'已通过',status:'已通过'}
  return true
}
function ready(s,e){
  return verified(s) && (!launch.isLaunch(e) || !!(s.yearProfile?.reviewed && s.adult && s.name?.trim() && s.bio?.trim() && s.yearProfile.industry?.trim()))
}
// A held seat, a receipt and a visit have separate lifetimes.
function expire(s,e){
  if(!launch.isLaunch(e)||s.applications[e.id]!=='approved'||receipt(s,e.id))return false
  if(s.holds?.[e.id]>Date.now() && launch.active(e))return false
  s.applications[e.id]='expired'
  clearSeat(s,e.id)
  return true
}
function review(s,e,to){
  const from=s.applications[e?.id]
  const moves={pending:['approved','waiting','revision','declined'],waiting:['approved','declined'],revision:['pending']}
  if(!launch.isLaunch(e)||!launch.active(e)||!moves[from]?.includes(to)||!ready(s,e))return false
  if(to==='approved'){
    if(e.taken>=e.capacity)to='waiting'
    else s.holds={...s.holds,[e.id]:Math.min(Date.now()+86400000,Math.max(Date.now()+60000,e.start),e.end)}
  }
  if(to==='declined')clearSeat(s,e.id)
  s.currentEvent=e.id
  s.applications[e.id]=to
  launch.stage(s,e,to)
  return true
}
function arrive(s,e){
  if(!launch.isLaunch(e)||s.applications[e.id]!=='approved'||s.timeChanges?.[e.id]?.pending||
      (e.onsite&&(!s.registered||!s.adult))||
      !receipt(s,e.id)||!launch.active(e)||!admissionNumber(s,e))return false
  if(e.onsite){
    // One local attendee follows the fixture admissions. Freeze the printed badge on arrival.
    const index=e.taken||0,tables=e.tables?.length?e.tables:['入口领卡台']
    s.floor=s.floor||{}
    s.floor[e.id]={pass:s.passes[e.id],num:String(index+1).padStart(3,'0'),
      table:tables[index%tables.length],name:s.name,title:s.badgeTitles?.[e.id]||'',
      step:0,used:{}}
  }
  s.applications[e.id]='arrived'
  if(!s.vip)s.vip={eventId:e.id,at:Date.now(),number:String(1000+Math.floor(Math.random()*9000))}
  launch.stage(s,e,'arrived')
  return true
}
function clearSeat(s,id){
  for(const field of ['eventPhotos','holds','late','passes','circleLikes','yearDrafts','floor']){
    if(s[field])delete s[field][id]
  }
  if(s.timeChanges?.[id])s.timeChanges[id].pending=false
}
function apply(state,event){
  if(!event || !ready(state,event) || !canApply(state,event) || state.applications[event.id])return false
  if(launch.isLaunch(event) && !launch.active(event))return false
  if(launch.isLaunch(event))state.currentEvent=event.id
  state.applications[event.id]='pending'
  launch.stage(state,event,'applied')
  if(state.pendingEvent===event.id)delete state.pendingEvent
  return true
}
function price(state, event) {
  // A seat deposit is fixed per session, independent of ticket discounts.
  if(event.depositFen){
    const total=event.depositFen/100
    return {list:total,total,member:0,invite:0,depositFen:event.depositFen}
  }
  const list = state.legacyPasses?.includes(event.id) ? 0 : event.fee || 0
  const member = state.pro && list ? list - (event.memberFee ?? list) : 0
  const invite = state.eventInvites?.[event.id] ? Math.min(10, list - member) : 0
  return {list, member, invite, total: list - member - invite}
}
function receipt(state, eventId) {
  return state.orders.find(o => o.eventId === eventId && o.status === 'complete')
}
function needsTicket(state, event) {
  return !!event?.fee && (event.depositFen || !state.legacyPasses?.includes(event.id)) && state.applications[event.id] === 'approved' && !receipt(state, event.id)
}
function admissionNumber(state,event) {
  const status=state.applications[event.id]
  if(!['approved','arrived'].includes(status) || needsTicket(state,event))return ''
  state.passes=state.passes||{}
  if(!state.passes[event.id]){
    // Visual identifier for a local ticket. Venue validation belongs to the backend.
    const sequence=Date.now().toString(36).slice(-5)
    const suffix=Math.floor(Math.random()*1296).toString(36).padStart(2,'0')
    state.passes[event.id]=('IT-'+sequence+suffix).toUpperCase()
  }
  return state.passes[event.id]
}
function quote(state, kind, event) {
  if (kind === 'pro' && !state.pro) {
    return {kind, title:'incho Pro', detail:'30 天 · 每日最多 12 张名片 · 20 万 token', list:proPrice, total:proPrice}
  }
  if(kind==='ticket' && launch.isLaunch(event) && (expire(state,event)||state.timeChanges?.[event.id]?.pending||!launch.active(event)))return null
  if (kind === 'ticket' && needsTicket(state, event)) {
    return {kind, eventId:event.id, title:event.title, detail:event.time+' · '+event.place, ...price(state,event)}
  }
  return null
}
function checkout(state, kind, event, method) {
  const bill = quote(state,kind,event)
  if (!bill || !['微信支付','支付宝'].includes(method)) return null
  const order = {...bill, method, paid:0, status:'complete', created:Date.now()}
  state.orders.unshift(order)
  if(kind==='ticket' && launch.isLaunch(event)){
    if(state.holds)delete state.holds[event.id]
    state.currentEvent=event.id
    launch.stage(state,event,'paid')
    admissionNumber(state,event)
  }
  if (kind === 'pro') {
    state.pro = true
    state.proUntil = order.created + term
  }
  return order
}
function withdraw(state, event) {
  if (!event || !state.applications[event.id] || state.applications[event.id] === 'arrived') return
  const ticket = receipt(state,event.id)
  if (ticket) ticket.status = launch.isLaunch(event)?'refunded':'cancelled'
  clearSeat(state,event.id)
  if(state.passes)delete state.passes[event.id]
  if(state.legacyPasses)state.legacyPasses=state.legacyPasses.filter(id=>id!==event.id)
  if(state.timeChanges?.[event.id])state.timeChanges[event.id].pending=false
  if(state.late)delete state.late[event.id]
  delete state.applications[event.id]
}
function share(event, state) {
  const code = event.inviteCode && (!event.inviteOnly || canApply(state,event)) ? event.inviteCode : ''
  return {title:event.title, path:entry.invitePath(event.id,code)}
}
module.exports = {ready,expire,review,arrive,verified,reviewSample,internalCode,term,invitation,accept,canApply,apply,price,receipt,needsTicket,admissionNumber,quote,checkout,withdraw,share}
