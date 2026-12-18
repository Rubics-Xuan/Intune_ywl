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
  redirectTo:o=>{route=o.url},switchTab:o=>{route=o.url},showToast(){},nextTick:f=>f()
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
  assert.equal(w.data.visit.title,title)
  assert.ok(w.data.visit.table)
  assert.equal(w.data.visit.step,0)
  snap('door',w)
  w.showGift(tap({kind:'welcome'}));snap('gift',w)
  assert.ok(w.data.gift.code)
  w.redeemGift();w.redeemGift();assert.ok(w.data.gift.used);w.close()
  w.toggleLane(tap({lane:'bingo'}))
  assert.equal(w.data.visit.step,1)
  assert.equal(w.data.visit.board.filter(c=>c.marked).length,1)
  w.playCard(tap({action:'pick',index:6,step:1}))
  assert.equal(w.data.visit.tag,'阅读')
  w.playCard(tap({action:'pick',index:0,step:1}))
  const task=w.data.visit.task
  assert.ok(task);w.playCard(tap({step:1,action:'swap'}))
  assert.notEqual(w.data.visit.task,task)
  snap('game',w)
  w.toggleLane(tap({lane:'match'}));snap('match',w)
  assert.ok(w.data.guestPick.here)
  const first=w.data.guestPick.id
  if(w.data.different){
    const id=w.data.different
    w.rotateGuest(tap({id,contrast:true}))
    assert.equal(w.data.otherSide,id)
    assert.ok(!w.data.guestPick.common&&!w.data.guestPick.tags.includes(w.data.visit.tag))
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
  const before=store.snapshot()
  w.startClink(tap({id:second}))
  assert.equal(w.data.clink.id,second)
  snap('cups',w)
  w.touchCup(tap({side:'a'}));w.touchCup(tap({side:'a'}))
  assert.equal(store.snapshot().floor[e.id].step,1)
  const stale=store.snapshot()
  stale.blocked={...stale.blocked,[second]:true}
  store.save(stale)
  w.touchCup(tap({side:'b'}))
  assert.equal(store.snapshot().floor[e.id].step,1)
  store.save(before)
  w.render(store.snapshot(),{pair:{id:second},lane:'match'})
  snap('pair',w)
  w.startClink(tap({id:second}))
  w.touchCup(tap({side:'b'}))
  w.touchCup(tap({side:'a'}))
  w.touchCup(tap({side:'a'}));snap('cheer',w)
  w.closeClink();snap('oneMark',w)
  assert.equal(w.data.visit.step,2)
  assert.equal(w.data.visit.board.filter(p=>p.pal).length,1)
  assert.ok(w.data.mutual[0].topic.includes('一起点亮'))
  assert.ok(w.data.visit.board[w.data.visit.selected].near)
  w.toggleLane(tap({lane:'match'}))
  w.render(store.snapshot(),{pair:{id:second}})
  w.matches()
  assert.equal(w.data.threadId,second)
  assert.ok(store.draft(second))
  assert.equal(store.snapshot().threads[second].messages.length,0)
  w.closeThread();w.toggleLane(tap({lane:'bingo'}))
  w.startClink(tap({id:second}));assert.equal(w.data.clink.id,second)
  w.closeClink()
  const stamp=step=>w.playCard(tap({step,action:'stamp'}))
  stamp(1);stamp(1);assert.equal(w.data.visit.step,2)
  w.switchSession(tap({id:launch.live.find(o=>o.id!==e.id).id}))
  assert.equal(w.data.visit,null)
  openApp()
  assert.equal(route,'/pages/world/index')
  w=mount('pages/world')
  assert.equal(w.data.visit.step,2);assert.equal(w.data.lane,'bingo')
  w.startClink(tap({}));w.touchCup(tap({side:'b'}));w.closeClink()
  assert.equal(store.snapshot().floor[e.id].step,2)
  stamp(2);assert.equal(w.data.visit.step,3);snap('bingo',w)
  w.showGift(tap({kind:'bingo'}));w.redeemGift();w.close()
  assert.ok(w.data.visit.gifts.every(g=>g.used))
  const me=mount('pages/me')
  route='';me.openEvent(tap({id:e.id}));assert.equal(route,'/pages/world/index')
  w.afterParty();assert.equal(w.data.visit,null);assert.ok(w.data.recap)
  assert.equal(w.data.keepsake.step,3)
  assert.equal(w.data.keepsake.num,store.snapshot().floor[e.id].num)
  assert.deepEqual(w.data.mutual.map(p=>p.id),[second])
  assert.ok(w.data.mutual[0].topic.includes('一起点亮'))
  assert.equal(w.data.roster.length,0)
  assert.equal(load('data/circle').access(store.snapshot(),e),'')
  snap('recap',w)
  const list=mount('pages/chats')
  assert.equal(list.data.matches[0].id,second)
  assert.equal(list.data.matches[0].pass,'票根')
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
  assert.ok(!w.data.threadId&&!w.data.mutual.length)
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
