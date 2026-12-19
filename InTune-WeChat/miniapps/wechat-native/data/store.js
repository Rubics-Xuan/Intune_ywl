const circle=require('./circle')
const schedule=require('./scheduling')
// Device-local fixtures for the experience build. Never send preview actions to a live account.
const availability = require('./availability')
const launch = require('./launch')
const catalog = require('./catalog')
const outings = require('./outings')
const booking = require('./booking')
const modeKey = 'intune.native.preview.mode.v1'
const palettes=['白瓷','雾松','蓝晒','无花果','焙茶','银盐','石榴皮']
function theme(s){return 'theme'+Math.max(0,palettes.indexOf(s.palette))}
const modes = ['sample', 'empty', 'trial']
const cities = ['上海', '北京', '深圳']
// A simulator rehearsal has the same state transitions as normal use, but
// nothing in it (including any nested invitation trial) replaces device data.
let rehearsal = null
// Mode changes only through setMode or a fresh launch, not per catalog lookup.
let currentMode
const drafts=new Map()
function draft(id){return drafts.get(id)||''}
function keepDraft(id,text){
  if(!id)return
  if(text)drafts.set(id,text)
  else drafts.delete(id)
}
function setRehearsal(enabled) {
  currentMode=undefined;drafts.clear()
  rehearsal = enabled ? new Map() : null
}
function inRehearsal(){return rehearsal !== null}
function read(key) {
  if (!rehearsal) return wx.getStorageSync(key)
  return rehearsal.has(key) ? JSON.parse(rehearsal.get(key)) : undefined
}
function write(key, value) {
  if (rehearsal) rehearsal.set(key, JSON.stringify(value))
  else wx.setStorageSync(key, value)
}
function mode() {
  if(!currentMode){
    const value=read(modeKey)
    currentMode=modes.includes(value)?value:'sample'
  }
  return currentMode
}
function setMode(value) {
  if(!modes.includes(value))return
  write(modeKey,value)
  if(currentMode!==value)drafts.clear()
  currentMode=value
}
function startTrial() {
  if(mode()==='trial')return
  const previousMode=mode()
  setMode('trial')
  save({previousMode,version:2})
}
function endTrial() {
  if(mode()==='trial')setMode(snapshot().previousMode==='empty'?'empty':'sample')
}
function snapshot() {
  const key = 'intune.native.preview.v1.' + mode()
  const stored=read(key)
  const state = Object.assign({
    name: '体验名片', bio: '', city: '北京', adult: false, persona: 0, registered:false,
    orders:[], notes:[], roles:[], pro:false, dateUses:0, proofs:{}, hidden:{}, pins:{}, plazaSkipped:[], mood:'',
    seen: [], threads: {}, applications: {}, photoPreference: false, asked: false
  }, stored || {})
  if(stored && !stored.version){
    state.legacyPasses=Object.keys(state.applications).filter(id=>catalog.events.some(e=>e.id===id && e.fee))
    state.version=2;save(state)
  }
  state.version=2
  for(const e of launch.series)if(booking.expire(state,e))save(state)
  if (state.pro && !state.proUntil) {
    state.proUntil = Date.now() + booking.term
    save(state)
  } else if (state.pro && state.proUntil <= Date.now()) {
    state.pro = false
    save(state)
  }
  return state
}
function save(state) {
  write('intune.native.preview.v1.' + mode(), state)
}
function people() { return mode() !== 'empty' ? catalog.people : [] }
function events(state) {
  if(mode()==='empty')return []
  return catalog.events.concat(launch.series.map(e=>{
    const change=state?.timeChanges?.[e.id]
    return change?{...e,time:change.time,start:change.start,hours:change.time.split(' ')[1]+'–'+e.hours.split('–')[1]}:e
  }))
}
function person(id,state) {
  if(mode()!=='empty' && /^(bar|spa|off|tea)26-/.test(id))return circle.contact(state||snapshot(),id)
  const snap=state||snapshot()
  for(const group of Object.values(snap.liveContacts||{}))if(group[id])return group[id]
  return people().find(item => item.id === id)
}
function event(id,state) { return events(state).find(item => item.id === id) }
function today(){
  return new Date(Date.now()+8*3600000).toISOString().slice(0,10)
}
function daily(state){
  if(state.day!==today()){
    state.day=today(); state.seen=[]; state.plazaSkipped=[]; save(state)
  }
}
function deck(state,intent) {
  daily(state)
  return availability.pool(people(),state,intent).filter(p=>!state.seen.includes(p.id))
    .slice(0,Math.max(0,(state.pro ? 12 : 5)-state.seen.length))
}
function recommendedEvents(state, intent) {
  return outings.recommend(events(state).filter(e=>!launch.isLaunch(e)||launch.canShow(state,e)),state,intent)
}
function cityEvents(state) {
  return recommendedEvents(state).map(row=>row.event)
}
function publicGuests(event,state=snapshot()) {
  if(launch.isLaunch(event))return []
  return outings.publicGuests(event,people(),state)
}
function decide(id, like, state=snapshot(), intent) {
  const peer = person(id,state)
  if (!peer || !deck(state,intent).some(p=>p.id===id) || !state.adult) return false
  state.seen.push(id)
  if(like)return startConversation(id,state)
  save(state)
  return false
}
function offerDate(state,thread){
  const id=Object.keys(state.threads).find(k=>state.threads[k]===thread)
  if(id&&!state.blocked?.[id])schedule.offer(state,thread,id)
}
const itineraries=schedule.trips
function upcomingDates(state) {
  return Object.entries(state.threads).flatMap(([id,thread])=>{
    const peer=person(id,state)
    if(!peer)return []
    return itineraries(thread).map((trip,index)=>({
      ...trip, id, key:id+'-'+index, name:peer.name, face:peer.face
    }))
  }).reverse().sort((a,b)=>(b.confirmedAt||0)-(a.confirmedAt||0))
}
function send(id, value) {
  const state = snapshot(), thread = state.threads[id], peer = person(id,state)
  const text = String(value || '').trim().slice(0, 500)
  if (!peer || !thread || !text || state.blocked?.[id]) return
  const first = !thread.messages.length
  const photo = /胶片|街拍|摄影|拍照|相机/.test(text)
  const farewell = /到时见|到时候见|不见不散|周日见|回头见/.test(text)
  const answer = farewell && itineraries(thread).length ? '好，'+thread.where+'见！' :
    /没空|下次吧|先不约/.test(text) ? '好呀，等有空再说。' :
    photo ? (photoMentions(thread)?'那我想看看你最喜欢的一张，拍的是哪里？':'我也想带相机。碰到好看的光，你会先拍人还是街景？') :
    first ? peer.quote : '听起来挺有意思，想听你再说一点。'
  const sequence = thread.messages.length
  thread.messages.push({id:sequence,who:'me',text})
  if(!schedule.respond(state,thread,id,text)){
    if(thread.needsPro)schedule.clear(thread)
    thread.messages.push({id:sequence+1,who:'peer',text:answer})
  }
  thread.updated = Date.now()
  save(state)
  return state
}
function photoMentions(thread) {
  return thread.messages.filter(m=>m.who==='me' && /胶片|街拍|摄影|拍照|相机/.test(m.text)
    && !/不想|不爱|不喜欢|没兴趣|别去|不是去|不拍|不要/.test(m.text)).length
}
function startConversation(id,state=snapshot(),invitation){
  const peer=person(id,state)
  if(!peer||!state.adult||state.blocked?.[id])return false
  if(!state.threads[id]&&!peer.mutual){
    state.likes={...state.likes,[id]:true}
    save(state)
    return false
  }
  if(!state.threads[id])state.threads[id]={messages:[],updated:Date.now(),date:''}
  if(invitation){
    const thread=state.threads[id]
    thread.messages.push({id:thread.messages.length,who:'me',text:'一起去「'+invitation.title+'」？',eventId:invitation.id})
    thread.updated=Date.now()
  }
  delete state.hidden[id]
  save(state)
  return true
}
function requireAdult(done){
  const initial=snapshot()
  if(initial.adult)return done(initial)
  wx.showModal({title:'已满 18 岁？',content:'匹配与约会仅限成年人。',confirmText:'已满 18',success:r=>{
    if(!r.confirm)return
    const state=snapshot();state.adult=true;save(state);done(state)
  }})
}
function eventStatus(value){
  return ({pending:'待审核',waiting:'候补中',approved:'已留位',arrived:'已签到',declined:'未通过',revision:'待补充',expired:'已过期'})[value] || ''
}
function admission(state, activity){
  if(state.floor?.[activity.id]&&(state.floor[activity.id].ended||!launch.active(activity)))return '已散场'
  const recap=state.recaps?.[activity.id]
  if(recap)return recap.saved?'已收藏 · 回看':'散场回忆'
  if(state.timeChanges?.[activity.id]?.pending)return '时间有变'
  if(booking.needsTicket(state,activity))return activity.depositFen?'待付定金':launch.isLaunch(activity)?'待付款':'待领票'
  if(state.applications[activity.id]==='approved' && booking.receipt(state,activity.id))return booking.receipt(state,activity.id).depositFen?'已锁位':'已领票'
  return eventStatus(state.applications[activity.id])
}
function shareEvent(event,s=snapshot()){
  if(!launch.isLaunch(event))return booking.share(event,s)
  if(!launch.active(event)||s.recaps?.[event.id])return {title:'来看看同城的下一场',path:'/'+require('./entry').home}
  const share=launch.share(s,event)
  if(launch.source(s,event))launch.stage(s,event,'preparedShare')
  save(s)
  return share
}
const personas=catalog.personas
module.exports = {shareEvent,draft,keepDraft,setRehearsal,inRehearsal,upcomingDates,startTrial,endTrial,admission,recommendedEvents,publicGuests,offerDate,itineraries,theme,palettes,today,personas,startConversation,requireAdult,eventStatus,mode,setMode,cities,snapshot,save,people,events,person,event,deck,cityEvents,decide,send,photoMentions}
