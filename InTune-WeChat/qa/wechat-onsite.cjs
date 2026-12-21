// Actual page handlers and mock WeChat shell. Does not read device state or make requests.
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'../miniapps/wechat-native')
const load=name=>require(path.join(root,name))
Date.now=()=>Date.parse('2026-12-18T18:00:00+08:00')
let pages=[],route='',definition,app
const storage=new Map()
global.wx={
  getAccountInfoSync:()=>({miniProgram:{envVersion:'trial'}}),getDeviceInfo:()=>({platform:'ios'}),
  getStorageSync:k=>structuredClone(storage.get(k)),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),
  showModal:o=>o.success({confirm:true}),navigateTo:o=>{route=o.url},navigateBack:()=>{route='back'},
  redirectTo:o=>{route=o.url},reLaunch:o=>{route=o.url},switchTab:o=>{route=o.url},showToast(){},nextTick:f=>f()
}
global.App=o=>app=o
global.Page=global.Component=o=>definition=o
global.getCurrentPages=()=>pages
load('app')
const store=load('data/store'), launch=load('data/launch'), codes=load('data/codes')
const tap=dataset=>({currentTarget:{dataset}})
const snap=global.recordStage||(()=>{})
function mount(name,params={}){
  const file=path.join(root,name,'index.js')
  delete require.cache[file];require(file)
  const obj={...definition,...definition.methods,route:name+'/index',data:structuredClone(definition.data),
    setData(patch,fn){Object.assign(this.data,patch);fn?.()},triggerEvent(){}}
  if(name.startsWith('pages/')){
    pages.push(obj);obj.onLoad?.(params);obj.onShow?.()
  }else{Object.assign(obj.data,params);obj.lifetimes?.attached?.call(obj)}
  return obj
}
function openApp(){
  pages=[];route=''
  app.onLaunch({path:'pages/register/index',query:{}})
  return mount('pages/register')
}
for(const e of launch.live){
  storage.clear()
  const reg=openApp()
  assert.equal(reg.data.first.id,'off26')
  assert.deepEqual(reg.data.poster.sessions.map(s=>s.id),['off26','tea26'])
  reg.selectSession(tap({id:e.id}));snap('home',reg)
  reg.firstAction();reg.confirmLogin()
  assert.ok(reg.data.paper)
  const fill=(key,value)=>reg.field({...tap({key}),detail:{value}})
  fill('nick','阿禾');fill('bio','喜欢拍胶片，想一起散步')
  reg.pickBadge(tap({label:reg.data.badgeIdeas[0]}))
  const title=reg.data.badgeTitle
  assert.ok(title)
  snap('badge',reg);reg.next()
  reg.pickDating(tap({k:'genderIdx',v:'0'}));reg.pickDating(tap({k:'seeksIdx',v:'2'}))
  reg.pickBirth({detail:{value:'1997-11-08'}});fill('bpSchool','清华大学')
  fill('industry','设计师');reg.topic(tap({label:'摄影'}));reg.sampleLink()
  reg.sampleLink()
  const profile='https://www.xiaohongshu.com/user/profile/example-qa'
  fill('profileLink',profile);reg.sampleLink();reg.sampleLink()
  assert.equal(reg.data.profileLink,profile)
  reg.sampleLink()
  snap('hobbies',reg);reg.next()
  reg.testPhoto(tap({photo:3}));reg.visibility(tap({mode:'event'}))
  assert.ok(reg.data.publicCard&&reg.data.eventPhoto)
  reg.consent({detail:{value:['ok','adult']}})
  reg.testPhoto(tap({photo:7}))
  assert.equal(reg.data.eventPhoto,false);assert.equal(reg.data.consent,false)
  reg.back();assert.equal(reg.data.step,2)
  assert.ok(reg.data.topics.includes('摄影'))
  reg.next()
  reg.testPhoto(tap({photo:7}));reg.consent({detail:{value:['ok','adult']}})
  assert.equal(reg.data.eventPhoto,false)
  snap('privacy',reg);reg.next()
  assert.equal(route,'/pages/event/index?id='+e.id)
  const ev=mount('pages/event',{id:e.id})
  assert.equal(ev.data.status,'pending');snap('waiting',ev)
  ev.simulate(tap({to:'approved',pay:true}))
  assert.equal(ev.data.sheet,'checkout')
  if(e.id==='tea26'){
    ev.close();ev.postpone()
    assert.ok(ev.data.moved)
    assert.notEqual(ev.data.moved.previous,ev.data.moved.next)
    assert.ok(!ev.data.canShowPass&&!ev.data.present)
    ev.reconfirm()
    assert.equal(ev.data.sheet,'checkout')
  }
  const pay=mount('components/checkout',{eventId:e.id,kind:'ticket'})
  assert.equal(pay.data.bill.total,e.fee)
  pay.failPayment()
  assert.ok(pay.data.retry)
  assert.equal(load('data/booking').receipt(store.snapshot(),e.id)||null,null)
  snap('checkout',pay);pay.confirm();ev.paid();snap('paid',ev)
  ev.controls()
  assert.equal(ev.data.admissionPayload,codes.ticket(e.id,ev.data.pass))
  snap('admit',ev)
  ev.simulate(tap({to:'arrived'}))
  assert.equal(route,'/pages/world/index')
  let w=mount('pages/world')
  assert.equal(store.snapshot().bingoProfile.school,'清华大学')
  assert.equal(store.snapshot().bingoProfile.mbti,'INFP')
  assert.equal(w.data.visit.title,title)
  assert.ok(w.data.visit.table)
  assert.equal(w.data.visit.step,0)
  snap('door',w)
  w.showGift(tap({kind:'welcome'}));snap('gift',w)
  assert.ok(w.data.gift.code)
  w.redeemGift();w.redeemGift();assert.ok(w.data.gift.used);w.close()
  w.toggleLane(tap({lane:'bingo'}))
  assert.equal(w.data.visit.step,1)
  assert.equal(w.data.visit.solvedCount,0)
  assert.equal(w.data.visit.candidates.length,e.id==='off26'?15:12)
  w.openCell(tap({index:3}))
  assert.equal(w.data.sheet,'cell')
  assert.equal(w.data.cellIndex,3)
  assert.equal(w.data.cellView.list.length,e.id==='off26'?15:12)
  const searchName=w.data.cellView.list[2].name
  w.searchGuest({detail:{value:searchName}})
  assert.ok(w.data.cellView.list.length>=1&&w.data.cellView.list.every(p=>p.name.includes(searchName)))
  w.searchGuest({detail:{value:'不存在'}})
  assert.equal(w.data.cellView.list.length,0)
  w.searchGuest({detail:{value:''}})
  assert.ok(w.data.cellView.desc)
  w.close()
  snap('game',w)
  // Taking a break collapses the board without stamping, and keeps gifts and matcher intact.
  w.restBingo()
  assert.equal(w.data.lane,'');assert.equal(w.data.visit.solvedCount,0)
  assert.equal(w.data.visit.gifts.find(g=>g.kind==='welcome').locked,false)
  w.toggleLane(tap({lane:'bingo'}));assert.equal(w.data.lane,'bingo')
  w.toggleLane(tap({lane:'match'}));snap('match',w)
  assert.ok(w.data.guestPick.here)
  const first=w.data.guestPick.id
  if(w.data.different){
    const id=w.data.different
    w.rotateGuest(tap({id,contrast:true}))
    assert.equal(w.data.otherSide,id)
    assert.ok(!w.data.guestPick.common)
    w.rotateGuest(tap({id:first}));assert.equal(w.data.otherSide,'')
  }
  w.rotateGuest();const second=w.data.guestPick.id
  assert.notEqual(first,second)
  assert.equal(new Set(w.data.stars.map(p=>p.incho)).size,w.data.stars.length)
  assert.ok(!w.data.stars.some(p=>p.face||p.photo||p.pass))
  w.rotateGuest(tap({id:first}));assert.equal(w.data.guestPick.id,first)
  w.startDial({touches:[{clientX:150,clientY:60}]})
  w.endDial({changedTouches:[{clientX:90,clientY:64}]})
  assert.equal(w.data.guestPick.id,second)
  const helper=mount('components/incho',{eventId:e.id,atCircle:true})
  w.selectComponent=()=>helper
  w.suggestGuest()
  assert.equal(helper.data.contact.id,second)
  assert.ok(helper.data.history[0].text.includes(w.data.guestPick.name))
  helper.respond('换一位')
  assert.notEqual(helper.data.contact.id,second)
  assert.ok(!w.data.guestPick.why.includes('undefined'))
  w.greetGuest(tap({id:first}))
  assert.equal(w.data.guestPick.id,second)
  w.greetGuest(tap({id:second}))
  if(!w.data.pair){
    assert.ok(w.data.pending.some(x=>x.id===second))
    w.replyGuest(tap({id:second}))
  }
  assert.equal(w.data.pair.id,second)
  assert.ok(store.snapshot().threads[second].opener.includes(w.data.visit.label))
  snap('pair',w)
  w.dismissPair()
  const circle=load('data/circle'),floor=load('data/floor')
  const solveCell=index=>{
    w.openCell(tap({index}))
    assert.equal(w.data.sheet,'cell')
    const fits=p=>p.here&&['ok','bingo','full'].includes(floor.verify(structuredClone(store.snapshot()),e,index,p.id,p.code))
    const m=circle.roster(e).find(p=>p.id===second&&fits(p))||circle.roster(e).find(fits)
    assert.ok(m)
    w.choosePal(tap({id:m.id}))
    assert.equal(w.data.pal?.id,m.id,'choosing a guest must render the code input dock')
    w.inputMeetCode({detail:{value:'0000'}})
    w.verifyGuest()
    assert.equal(w.data.cellView.marked,false)
    w.inputMeetCode({detail:{value:m.code}})
    w.verifyGuest()
    assert.ok(w.data.cellView.marked&&w.data.cellView.unlock.fact)
    w.close()
    return m
  }
  w.toggleLane(tap({lane:'bingo'}))
  const pal=solveCell(0)
  assert.equal(w.data.visit.solvedCount,1)
  assert.equal(w.data.visit.board[0].pal.id,pal.id)
  assert.ok(store.snapshot().threads[pal.id])
  assert.ok(w.data.mutual.some(p=>p.id===pal.id&&p.topic.includes('一起点亮')))
  const stale=store.snapshot()
  const blockedId=w.data.visit.candidates.find(p=>p.id!==second).id
  stale.blocked={...stale.blocked,[blockedId]:true};store.save(stale)
  w.choosePal(tap({id:blockedId}));w.inputMeetCode({detail:{value:'1234'}});w.verifyGuest()
  assert.equal(w.data.visit.solvedCount,1)
  const clean=store.snapshot();delete clean.blocked[blockedId];store.save(clean);w.refresh()
  w.switchSession(tap({id:launch.live.find(o=>o.id!==e.id).id}))
  assert.equal(w.data.visit,null)
  openApp();assert.equal(route,'/pages/world/index')
  w=mount('pages/world')
  assert.equal(w.data.visit.solvedCount,1);assert.equal(w.data.lane,'bingo')
  solveCell(1);solveCell(2)
  assert.equal(w.data.visit.step,3)
  assert.equal(w.data.visit.gifts.find(g=>g.kind==='bingo').locked,false)
  assert.equal(w.data.visit.gifts.find(g=>g.kind==='plus').locked,true)
  snap('bingo',w)
  w.showGift(tap({kind:'bingo'}));w.redeemGift();w.close()
  for(let i=3;i<9;i++)solveCell(i)
  assert.ok(w.data.visit.full)
  snap('plus',w)
  w.showGift(tap({kind:'plus'}));w.redeemGift();w.close()
  assert.ok(w.data.visit.gifts.every(g=>g.used))
  const me=mount('pages/me')
  route='';me.openEvent(tap({id:e.id}));assert.equal(route,'/pages/world/index')
  w.afterParty();assert.equal(w.data.visit,null);assert.ok(w.data.recap)
  assert.equal(w.data.keepsake.step,3)
  assert.equal(w.data.keepsake.num,store.snapshot().floor[e.id].num)
  assert.ok(w.data.mutual.some(p=>p.id===second))
  assert.ok(w.data.mutual.some(p=>p.id===pal.id))
  assert.ok(w.data.mutual.find(p=>p.id===second).topic.includes('一起点亮'))
  assert.equal(w.data.roster.length,0)
  assert.equal(load('data/circle').access(store.snapshot(),e),'')
  snap('recap',w)
  const list=mount('pages/chats')
  assert.ok(list.data.matches.some(m=>m.id===second&&m.pass==='票根'))
  const codePal=list.data.matches.find(m=>m.id===pal.id)
  assert.ok(codePal&&codePal.offerLabel==='礼券与票根 ›')
  if(pal.id!==second)assert.equal(codePal.source,'现场已认识 ›')
  route='';list.ticket(tap({id:e.id}));assert.equal(route,'/pages/world/index')
  route='';me.openEvent(tap({id:e.id}));assert.equal(route,'/pages/world/index')
  w.continueChat(tap({id:second}));assert.equal(w.data.threadId,second)
  w.closeThread();w.toMember();me.onShow()
  assert.equal(me.data.sheet,'vip')
  me.close();me.showCode(tap({site:''}));assert.equal(me.data.sheet,'vip')
  w.afterParty()
  assert.ok(w.data.visit.gifts.every(g=>g.used))
  const clock=Date.now
  const finish=store.event(e.id,store.snapshot()).end
  Date.now=()=>finish+1
  w.refresh()
  assert.ok(w.data.recap&&!w.data.visit&&!w.data.roster.length)
  w.continueChat(tap({id:second}));assert.equal(w.data.threadId,second)
  w.closeThread()
  const gone=store.snapshot()
  gone.blocked={...gone.blocked,[second]:true};store.save(gone)
  w.continueChat(tap({id:second}))
  assert.ok(!w.data.threadId&&!w.data.mutual.some(p=>p.id===second))
  Date.now=clock
  console.log('PASS',e.id,'onboarding, ticket, onsite tasks, matcher, draft, re-entry, gifts, recap and replay')
}
// Rehearsal shortcuts start with a fresh local actor and never grant a phone a ticket.
storage.clear()
for(const e of launch.live){
  const query={floorDemo:e.id}
  for(const platform of ['devtools','ios']){
    wx.getDeviceInfo=()=>({platform})
    pages=[];route=''
    app.onLaunch({path:'pages/register/index',query})
    mount('pages/register',query)
    if(platform==='devtools'){
      assert.equal(route,'/pages/world/index')
      const w=mount('pages/world')
      assert.equal(w.data.night.id,e.id)
      assert.equal(w.data.visit.step,0)
      const reg=openApp()
      assert.equal(route,'')
      assert.equal(reg.data.first.id,'off26')
      assert.ok(!store.snapshot().registered)
    }else{
      assert.equal(route,'')
      assert.ok(!store.snapshot().registered)
    }
  }
}
console.log('PASS DevTools direct entry, fresh compile and phone isolation')
// Channel attribution, same-theme fallback, declined opt-in and a zero-Bingo guest path.
{
  wx.getDeviceInfo=()=>({platform:'ios'})
  for(const e of launch.series){
    assert.equal(launch.nextSame(e),null,e.id+' must not fall through to another theme')
  }
  storage.clear();pages=[];route=''
  app.onLaunch({path:'pages/event/index',query:{id:'off26',via:'kol_jojo'}})
  const viaKol=mount('pages/event',{id:'off26',via:'kol_jojo'})
  const src=launch.source(store.snapshot(),launch.live[0])
  assert.equal(src.source,'channel');assert.equal(src.channel,'kol_jojo')
  assert.ok(!viaKol.onShareAppMessage().path.includes('kol_jojo'))
  pages=[];mount('pages/event',{id:'off26'})
  assert.equal(launch.source(store.snapshot(),launch.live[0]).channel,'kol_jojo')
  const st=store.snapshot()
  Object.assign(st,{registered:true,avatar:'/assets/19.jpg',proofs:{kind:'在职',selfie:'已通过',status:'已通过'},adult:true,name:'阿禾',bio:'测试',yearProfile:{reviewed:true,industry:'设计'}})
  const booking=load('data/booking')
  assert.ok(booking.apply(st,launch.live[0]))
  assert.ok(booking.review(st,launch.live[0],'declined'))
  store.save(st)
  const dec=mount('pages/event',{id:'off26'})
  assert.equal(dec.data.detail[0],'这次没能安排上');assert.match(dec.data.detail[1],/未收取费用/)
  dec.subscribeNext();assert.equal(store.snapshot().nextReminders.bistro,true)
  dec.subscribeNext();assert.equal(store.snapshot().nextReminders.bistro,false)
  route='';dec.nextNight();assert.equal(route,'/pages/register/index')
  // A guest who checks in and never plays Bingo still keeps gifts, VIP and the keepsake stub.
  storage.clear()
  pages=[];route=''
  wx.getDeviceInfo=()=>({platform:'devtools'})
  app.onLaunch({path:'pages/register/index',query:{floorDemo:'off26'}})
  mount('pages/register',{floorDemo:'off26'})
  const quiet=mount('pages/world')
  assert.equal(quiet.data.visit.step,0)
  quiet.showGift(tap({kind:'welcome'}));quiet.redeemGift();quiet.close()
  assert.equal(store.snapshot().floor.off26.step,0)
  quiet.afterParty()
  assert.ok(quiet.data.recap&&!quiet.data.visit)
  assert.equal(quiet.data.keepsake.step,0);assert.ok(store.snapshot().vip)
  // Expired bistro night with no same-theme successor returns to city discovery, not the tea house.
  const clock=Date.now;Date.now=()=>launch.live[0].end+1
  pages=[];route=''
  const closed=mount('pages/event',{id:'off26'})
  route='';closed.nextNight()
  assert.equal(route,'/pages/world/index')
  Date.now=clock
  console.log('PASS channel attribution, same-theme fallback, declined opt-in and zero-Bingo guest')
}
