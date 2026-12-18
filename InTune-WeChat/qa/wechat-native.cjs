// Run native Page/Component handlers against isolated device storage. No account or network is used.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
require("./wechat-size.cjs")()
const root=path.resolve(__dirname,'../miniapps/wechat-native'),values=new Map()
let lastRoute='',choice=0, depth=2,previous='pages/event/index'
global.getCurrentPages=()=>Array.from({length:depth},(_,i)=>({route:i===depth-2?previous:''}))
global.wx={
  getAccountInfoSync:()=>({miniProgram:{envVersion:'release'}}),
  getStorageSync:k=>structuredClone(values.get(k)),setStorageSync:(k,v)=>values.set(k,structuredClone(v)),
  showModal:o=>o.success({confirm:true}),showActionSheet:o=>o.success({tapIndex:choice}),
  redirectTo:o=>{lastRoute=o.url},navigateTo:o=>{lastRoute=o.url},switchTab:o=>{lastRoute=o.url},navigateBack:()=>{lastRoute='back'},
  setNavigationBarTitle(){}
}
function load(folder, props={}){
  let definition
  global.Page=p=>definition=p;global.Component=c=>definition=c
  const file=require.resolve(path.join(root,folder,'index.js'))
  delete require.cache[file];require(file)
  const instance={...definition,...definition.methods,data:{...structuredClone(definition.data||{}),...props},events:[],
    setData(updates,done){
      for(const [key,value] of Object.entries(updates)){
        const item=/^(\w+)\[(\d+)\]$/.exec(key)
        if(item)this.data[item[1]][item[2]]=value
        else this.data[key]=value
      }
      done?.()
    },triggerEvent(name,detail){this.events.push([name,detail])}}
  return instance
}
function page(name,q={}){const p=load('pages/'+name);p.onLoad?.(q);p.onShow?.();return p}
function widget(name,props){const c=load('components/'+name,props);c.lifetimes?.attached?.call(c);return c}
// Run the view-layer handlers against a component descriptor, including gesture cancellation.
function gestures(view){
  const swipe=require(path.join(root,'pages/world/swipe.wxs'))
  const state={},styles={'.yes':{},'.no':{},'.encounter':{}}
  const owner={getState:()=>state,selectComponent:key=>({setStyle:patch=>Object.assign(styles[key],patch)}),
    callMethod:(name,args)=>view[name](args)}
  const run=key=>e=>swipe[key]({...e,currentTarget:{dataset:{peer:view.data.peer.id,adult:view.data.adult}}},owner)
  return {start:run('start'),move:run('move'),end:run('end'),cancel:run('cancel'),styles}
}
const tap=dataset=>({currentTarget:{dataset},detail:{}})
const input=(key,value)=>({...tap({key}),detail:{value}})
const store=require(path.join(root,'data/store')), manifest=require(path.join(root,'app.json'))
assert.deepEqual(manifest.tabBar.list.map(x=>x.text),['同场','匹配','我的'])
for(const route of manifest.pages) for(const ext of ['.js','.wxml'])assert.ok(fs.existsSync(path.join(root,route+ext)))
for(const p of store.people()) for(const src of [p.face,...p.photos,'/assets/p'+p.incho+'.png'])assert.ok(fs.existsSync(path.join(root,src)))
assert.equal(manifest.pages[0],'pages/register/index')
depth=1
const fresh=page('register');assert.equal(fresh.data.step,-1);assert.equal(fresh.data.rootEntry,true)
fresh.done();assert.equal(lastRoute,'/pages/world/index');assert.ok(store.snapshot().browsed)
const returning=page('register');assert.equal(returning.data.routing,true)
depth=2
const w=page('world');assert.equal(w.data.deckOpen,false);assert.equal(w.data.feature.title,'留一格给胡同')
const id=w.data.cards[0].id
w.expand(tap({id}));assert.equal(w.data.expanded,id);w.enterDeck(tap({id}));w.flip();w.why();assert.equal(w.data.photo,1);assert.ok(w.data.reason)
const swipe=gestures(w)
swipe.start({touches:[{clientX:10,clientY:10}]});swipe.end({changedTouches:[{clientX:100,clientY:12}]});assert.equal(w.data.matched.id,id)
w.talk();assert.equal(w.data.threadId,id)
const chat=widget('chat',{peerId:id})
for(const m of ['我喜欢胶片','常去街拍','周日下午想去什刹海拍照']){chat.input(input('',m));chat.send()}
assert.equal(chat.data.messages.length,7);assert.ok(chat.data.memoryPrompt);chat.remember();chat.confirm();assert.equal(chat.data.date,'mine');chat.peerConfirm();chat.peerConfirm();assert.equal(store.snapshot().dateUses,1);assert.equal(chat.data.date,'confirmed')
assert.equal(chat.data.where,'什刹海');chat.map();assert.ok(lastRoute.includes('/pages/map/index?place='))
const map=page('map',{place:'什刹海'});assert.equal(map.data.city,'北京');assert.ok(map.data.places.some(p=>p.lit));chat.schedule();assert.equal(chat.data.pay,true);assert.equal(chat.data.trips.length,1)
const plaza=page('chats');assert.equal(plaza.data.tab,'inbox');plaza.toPlaza();assert.equal(plaza.data.tab,'plaza');assert.ok(plaza.data.candidate)
plaza.introduce();assert.equal(plaza.data.tab,'inbox');assert.ok(plaza.data.threadId)
plaza.closeThread();plaza.touchStart({touches:[{clientX:130,clientY:0}]})
plaza.touchEnd({...tap({id}),changedTouches:[{clientX:30,clientY:2}]});assert.equal(plaza.data.side,'right')
plaza.remove();assert.ok(!plaza.data.rows.some(r=>r.id===id));plaza.undo();assert.ok(plaza.data.rows.some(r=>r.id===id))
plaza.menu(tap({id}));plaza.pin();assert.equal(plaza.data.rows[0].id,id);plaza.onHide()
const eventId=w.data.feature.id, activity=page('event',{id:eventId});activity.apply()
assert.equal(lastRoute,'/pages/register/index?event='+eventId)
const reg=page('register',{event:eventId});assert.equal(reg.data.step,-1);assert.equal(reg.data.scene,1);reg.nextMoment();assert.equal(reg.data.scene,2);reg.pick(tap({index:1}));assert.match(reg.data.bio,/胶片机/)
reg.field(input('nick','Jojo'));reg.next();reg.testPhoto();reg.next()
reg.material(tap({key:'selfie'}));reg.material(tap({key:'proof'}));reg.consent({detail:{value:['ok']}});reg.next();assert.equal(reg.data.step,4)
assert.equal(store.snapshot().persona,4);reg.done();activity.onShow();assert.equal(activity.data.applied,false);activity.apply();assert.equal(activity.data.status,'pending')
for(const to of ['waiting','approved','arrived']){activity.simulate(tap({to}));assert.equal(activity.data.status,to)}
w.onShow();w.mine();assert.equal(w.data.myEvents[0].status,'已签到');w.booked(tap({id:eventId}));assert.equal(lastRoute,'/pages/event/index?id='+eventId)
const me=page('me');assert.equal(me.data.name,'Jojo');assert.ok(me.data.memory);assert.equal(me.data.dates.length,1);assert.equal(me.data.applications[0].status,'已签到')
me.proof();assert.equal(me.data.identity.visible,false);me.visibility({detail:{value:true}});assert.ok(me.data.identity.visible)
me.pet(tap({index:15}));assert.equal(me.data.petName,'Fig');me.appearance(tap({value:'蓝晒'}));assert.equal(me.data.theme,'theme2')
const agent=widget('incho',{persona:15});agent.open();agent.input(input('','记住周末喜欢听音乐'));agent.command();assert.equal(agent.data.notes[0],'周末喜欢听音乐')
agent.open('peer',id);agent.recommend();agent.invite();assert.equal(agent.events.at(-1)[0],'talk');chat.refresh();assert.ok(chat.data.messages.at(-1).eventId)
const bubbles=page('register');bubbles.choose(tap({path:'bubbles'}));bubbles.bubble(tap({label:'设计师'}));assert.ok(bubbles.data.choices.some(c=>c.label==='视觉设计师'));bubbles.next();assert.equal(bubbles.data.step,1)
// Exercise both native layout measurements during the reply transition.
const moving=page('register',{preview:'1'}),selectors=[]
const source={left:12,top:250,width:90,height:44,dataset:{label:'摄影师'}}
const destination={left:32,top:84,width:72,height:32}
moving.createSelectorQuery=()=>({
  selectAll(selector){selectors.push(selector);this.result=[source];return this},
  select(selector){selectors.push(selector);this.result=destination;return this},
  boundingClientRect(){return this},exec(done){done([this.result])}
})
moving.choose(tap({path:'bubbles'}));moving.bubble(tap({label:'创作者'}));moving.bubble(tap({label:'摄影师'}));moving.next()
assert.equal(moving.data.persona,4);assert.equal(selectors.at(-1),'#reply0')
assert.equal(moving.data.flights[0].label,'摄影师');assert.match(moving.data.flights[0].style,/--dy:-172px/)
assert.equal(moving.data.step,1);moving.onUnload()
const note=page('register');note.choose(tap({path:'note'}));note.next();assert.equal(note.data.step,0);note.field(input('bio','路过书店'));note.next();assert.equal(note.data.step,1)
const beforePreview=store.snapshot()
me.previewRegistration();assert.equal(lastRoute,'/pages/register/index?preview=1')
const rehearsal=page('register',{preview:'1'});rehearsal.pick(tap({index:0}));rehearsal.back();assert.equal(rehearsal.data.step,-1)
rehearsal.choose(tap({path:'note'}));rehearsal.field(input('bio','我喜欢旅行'));rehearsal.next()
rehearsal.field(input('nick','另一张名片'));rehearsal.next();assert.equal(rehearsal.data.step,2);rehearsal.testPhoto();rehearsal.next()
rehearsal.material(tap({key:'selfie'}));rehearsal.material(tap({key:'proof'}));rehearsal.consent({detail:{value:['ok']}});rehearsal.next()
assert.equal(rehearsal.data.step,4);assert.deepEqual(store.snapshot(),beforePreview)
choice=1;me.mode();w.onShow();assert.equal(w.data.peer,null);assert.equal(w.data.events.length,0);assert.equal(me.data.applications.length,0)
choice=0;me.mode();assert.equal(me.data.name,'Jojo');assert.equal(me.data.persona,15)
// Signing the first card continues into the photo step. A new event entry can resume the draft.
values.clear();depth=1
const firstVisit=page('register');firstVisit.swipeMoment({detail:{current:1}})
assert.equal(store.snapshot().interest,undefined)
lastRoute='';firstVisit.pick(tap({index:1}));firstVisit.field(input('nick','南南'));firstVisit.next()
assert.equal(lastRoute,'');assert.equal(firstVisit.data.step,2);assert.equal(store.snapshot().registered,false)
assert.equal(store.snapshot().openingCard.nick,'南南');assert.equal(page('register').data.step,2)
depth=2
const resume=page('register',{event:eventId})
assert.equal(resume.data.step,2);assert.equal(resume.data.nick,'南南');assert.match(resume.data.bio,/胶片机/)
resume.testPhoto();resume.next();resume.material(tap({key:'selfie'}));resume.material(tap({key:'proof'}))
resume.consent({detail:{value:['ok']}});resume.next()
assert.equal(store.snapshot().openingCard,undefined);assert.equal(store.snapshot().registered,true)
resume.done();assert.equal(lastRoute,'back');assert.equal(store.snapshot().pendingEvent,eventId)
console.log('PASS world feed + card gestures, plaza + private chat, inbox actions, invite, event return + admission, profile visibility, onboarding paths, memory, themes and empty data')

// The same mock data powers World, the assistant and the admission card.
values.clear()
const sample=store.snapshot();sample.city='北京';sample.interest='阅读';store.save(sample)
const feed=page('world'), chips=(field,value)=>feed.adjust(tap({field,value}))
assert.equal(feed.data.feature.id,'e2')
assert.match(feed.data.outingReason,/名片.*阅读/)
feed.tune();chips('outingDay','周日');chips('outingTopic','音乐')
assert.equal(feed.data.feature.id,'soundbj');assert.equal(store.snapshot().interest,'阅读')
chips('outingDay','周六');assert.equal(feed.data.feature,null)
feed.resetOuting();assert.equal(feed.data.feature.id,'e2')
const assistant=widget('incho',{persona:0})
assistant.open();assistant.input(input('','周日想听歌'));assistant.command()
assert.equal(assistant.data.suggestion.id,'soundbj')
const correction=assistant.events.find(([action])=>action==='outing')
feed.agentOuting({detail:correction[1]});assert.equal(feed.data.feature.id,'soundbj')
assistant.input(input('','恢复推荐'));assistant.command()
assert.equal(assistant.data.suggestion.id,'e2')
const visit=page('event',{id:'lake'}), other=page('event',{id:'soundbj'})
assert.notDeepEqual(visit.data.guests.map(p=>p.id),other.data.guests.map(p=>p.id))
assert.deepEqual(store.publicGuests({publicGuestIds:[]}),[])
assert.ok(visit.data.guests.every(p=>!p.face&&!p.photos))
visit.feedback();assert.ok(!store.snapshot().outingFeedback)
const checked=store.snapshot();checked.applications.lake='arrived';store.save(checked)
visit.feedback();assert.ok(visit.data.enjoyed)
assert.equal(store.recommendedEvents(store.snapshot())[0].event.id,'e4')
assert.match(store.recommendedEvents(store.snapshot())[0].reason,/留一格给胡同/)
visit.feedback();assert.equal(store.recommendedEvents(store.snapshot())[0].event.id,'e2')
for(const event of store.events()){
  assert.ok(event.tags.length>0)
  for(const id of event.publicGuestIds)assert.ok(store.person(id))
}
console.log('PASS city and topic ranking, agent correction, no-match recovery, public seats and reversible post-check-in feedback')

// A colleague opens a shared card with empty device storage and completes the real first-run path.
values.clear();depth=1
const host=page('me'), ticketId='e2', invite=page('event',{id:ticketId}).onShareAppMessage()
const query=Object.fromEntries(new URLSearchParams(invite.path.split('?')[1]))
assert.equal(query.invite,'PAPER')
const invitedPage=page('event',query)
assert.equal(invitedPage.data.price.total,58);invitedPage.apply()
assert.equal(lastRoute,'/pages/register/index?event=e2')
depth=2
const guest=page('register',{event:ticketId})
guest.pick(tap({index:1}));guest.field(input('nick','小林'));guest.next();guest.next()
assert.match(guest.data.error,/照片/);guest.testPhoto();guest.next();guest.kind(tap({kind:'在职'}));guest.next()
assert.match(guest.data.error,/材料/);guest.material(tap({key:'selfie'}));guest.material(tap({key:'proof'}))
guest.consent({detail:{value:['ok']}});guest.next()
assert.equal(guest.data.step,4);assert.equal(store.snapshot().registered,true);assert.equal(store.snapshot().proofs.kind,'在职')
guest.done();assert.equal(lastRoute,'back')
invitedPage.onShow();invitedPage.apply();invitedPage.checkout();assert.notEqual(invitedPage.data.sheet,'checkout')
invitedPage.simulate(tap({to:'waiting'}));invitedPage.simulate(tap({to:'approved'}))
assert.equal(invitedPage.data.label,'待领票')
invitedPage.simulate(tap({to:'arrived'}));assert.equal(invitedPage.data.status,'approved')
invitedPage.checkout();assert.equal(invitedPage.data.sheet,'checkout')
const payment=widget('checkout',{kind:'ticket',eventId:ticketId})
assert.equal(payment.data.bill.total,58);payment.cancel();assert.equal(store.snapshot().orders.length,0)
payment.choose(tap({method:'支付宝'}));payment.confirm();payment.confirm();invitedPage.paid()
assert.match(invitedPage.data.pass,/^IT-[A-Z0-9]{7}$/);assert.equal(page('event',{id:ticketId}).data.pass,invitedPage.data.pass);
assert.equal(invitedPage.data.order.method,'支付宝');assert.equal(invitedPage.data.order.paid,0)
assert.equal(store.snapshot().orders.length,1)
invitedPage.leave();assert.equal(store.snapshot().orders[0].status,'cancelled')
invitedPage.apply();invitedPage.simulate(tap({to:'approved'}))
widget('checkout',{kind:'ticket',eventId:ticketId}).confirm()
invitedPage.simulate(tap({to:'arrived'}));assert.equal(invitedPage.data.status,'arrived')
assert.equal(page('me').data.orders.length,2)
assert.equal(page('register').data.routing,undefined)
depth=1;assert.equal(page('register').data.routing,true)
// Internal invitations and scoped codes remain distinct across devices.
const sharePath=host.onShareAppMessage().path
assert.equal(sharePath,'/pages/register/index?invite=INCHO')
values.clear()
const locked=page('event',{id:'soundbj',invite:'PAPER'});locked.apply()
assert.equal(locked.data.sheet,'invite');assert.ok(locked.data.locked)
assert.doesNotMatch(locked.onShareAppMessage().path,/invite=/)
locked.inputCode(input('','nonsense'));locked.redeem();assert.ok(locked.data.inviteError)
const landing=page('register',{invite:'incho'})
assert.ok(landing.data.invited);locked.onShow();assert.equal(locked.data.locked,false)
assert.match(locked.onShareAppMessage().path,/invite=B-SIDE/)
assert.equal(page('event',{id:'e2'}).data.price.total,68)
const badInvite=page('register',{invite:'invalid'});assert.ok(badInvite.data.inviteOpen)
badInvite.field(input('inviteText',' incho '));badInvite.invitation();assert.equal(badInvite.data.inviteOpen,false)
// Finishing the first date is free. Cancelling Pro keeps the conversation and the first itinerary.
const initial=store.snapshot();initial.adult=true;initial.registered=true;store.save(initial)
store.startConversation(id)
const dates=widget('chat',{peerId:id});dates.schedule();dates.confirm();dates.peerConfirm()
assert.equal(dates.data.trips.length,1);assert.equal(store.snapshot().orders.length,0)
dates.schedule();dates.upgrade();assert.ok(dates.data.checkingOut)
dates.cancelCheckout();assert.equal(store.snapshot().pro,false);assert.equal(dates.data.date,'confirmed')
const pro=widget('checkout',{kind:'pro'});assert.equal(pro.data.bill.total,49)
pro.confirm();pro.confirm();dates.paid();assert.equal(dates.data.date,'offered');assert.equal(dates.data.trips.length,1)
assert.equal(store.snapshot().orders.length,1);assert.equal(store.snapshot().pro,true)
assert.equal(page('event',{id:'e2',invite:'PAPER'}).data.price.total,48)
const expired=store.snapshot();expired.proUntil=Date.now()-1;store.save(expired)
assert.equal(store.snapshot().pro,false);assert.equal(page('me').data.orders.length,1)
console.log('PASS first-run continuation, scoped invites across fresh storage, review before payment, cancellations, idempotent receipts, first date and Pro expiry')
// Replay from Me is an isolated onboarding journey, even for existing testers in empty-data mode.
store.setMode('empty');const original=store.snapshot();original.name='原来的名片';original.registered=true;store.save(original)
const account=page('me');account.trial();assert.equal(store.mode(),'trial');assert.match(lastRoute,/id=e2&invite=PAPER/)
assert.ok(store.events().length);assert.equal(store.snapshot().registered,false)
account.trial();assert.equal(store.mode(),'empty');assert.deepEqual(store.snapshot(),original)
store.setMode('sample');values.set('intune.native.preview.v1.sample',{applications:{e2:'approved'},registered:true,pro:true})
const legacy=page('event',{id:'e2'});assert.equal(legacy.data.pendingTicket,false);assert.equal(legacy.data.price.total,0)
assert.ok(store.snapshot().proUntil>Date.now());legacy.simulate(tap({to:'arrived'}));assert.equal(legacy.data.status,'arrived')
console.log('PASS isolated guest rehearsal and legacy free tickets')
values.clear();depth=1
const nativeForm=page('register')
nativeForm.pick(tap({index:2}));nativeForm.signature({detail:{value:{nick:'  小白  '}}})
assert.equal(nativeForm.data.nick,'小白');assert.equal(nativeForm.data.step,2)
wx.getFileSystemManager=()=>({saveFile:args=>args.success({savedFilePath:'wxfile://saved-avatar'})})
nativeForm.selectAvatar({detail:{avatarUrl:'wxfile://temp-avatar'}});assert.equal(nativeForm.data.photo,'wxfile://saved-avatar')
nativeForm.next();nativeForm.material(tap({key:'proof'}));nativeForm.onHide()
const continued=page('register');assert.equal(continued.data.step,3);assert.equal(continued.data.photo,'wxfile://saved-avatar');assert.equal(continued.data.proof,false)
console.log('PASS native nickname, avatar, and private material selection on resume')

// Cold shared entry, returning from the meeting point, and a late invitation.
{
  values.clear();depth=1
  const shared=page('event',{id:'e2'})
  assert.equal(shared.data.sharedEntry,true)
  shared.locate();assert.equal(lastRoute,'/pages/map/index?event=e2')
  depth=2;previous='pages/event/index'
  const venue=page('map',{event:'e2'})
  assert.equal(venue.data.city,shared.data.event.city)
  assert.equal(venue.data.district,shared.data.event.area)
  venue.backToEvent();assert.equal(lastRoute,'back')
  assert.equal(page('map',{place:'%xx'}).data.city,store.snapshot().city)
  assert.equal(page('event',{id:'missing'}).data.event,null)
  const entry=page('register',{event:'e2'})
  assert.equal(entry.data.scene,0)
  entry.pick(tap({index:0}));entry.field(input('nick','小林'));entry.next();entry.testPhoto()
  entry.next();entry.material(tap({key:'selfie'}));entry.material(tap({key:'proof'}))
  entry.consent({detail:{value:['ok']}});entry.next();entry.done()
  assert.equal(lastRoute,'back')
  depth=1
  shared.onShow();assert.equal(shared.data.action,'确认申请')
  shared.apply();shared.simulate(tap({to:'approved'}));assert.equal(shared.data.pendingTicket,true)
  shared.openInvite();shared.inputCode(input('','PAPER'));shared.redeem()
  assert.equal(shared.data.price.total,58);assert.equal(shared.data.pendingTicket,true)
  const pay=widget('checkout',{kind:'ticket',eventId:'e2'})
  pay.confirm();shared.paid();const pass=shared.data.pass
  assert.ok(pass)
  shared.locate();shared.onShow();assert.equal(shared.data.pass,pass)
  const me=page('me');me.openEvent(tap({id:me.data.applications[0].id}))
  assert.equal(lastRoute,'/pages/event/index?id=e2')
  assert.equal(page('event',{id:'e2'}).data.pass,pass)
  const edit=page('register',{edit:'1',proof:'1'})
  assert.equal(edit.data.step,3);assert.ok(edit.data.selfie)
  edit.testPhoto(tap({photo:4}));assert.equal(edit.data.selfie,false)
}
console.log('PASS shared activity, invalid link recovery, late discount, return from map, stable ticket and proof revision')

// A draft is private until Send. Confirmed plans remain where they happened in the conversation.
{
  values.clear();depth=1
  const s=store.snapshot();s.adult=true;s.registered=true;s.bio='爱逛旧书店';store.save(s)
  const home=page('world')
  home.enterDeck(tap({id}));const drag=gestures(home);drag.start({touches:[{clientX:10,clientY:20}]})
  drag.move({touches:[{clientX:70,clientY:22}]})
  assert.match(drag.styles['.encounter'].transform,/translate3d\(52px/)
  drag.cancel();assert.match(drag.styles['.encounter'].transform,/translate3d\(0px/)
  drag.start({touches:[{clientX:10,clientY:24}]})
  drag.move({touches:[{clientX:15,clientY:66}]})
  drag.end({changedTouches:[{clientX:110,clientY:23}]})
  assert.equal(store.snapshot().seen.length,0)
  home.peekStart({touches:[{clientX:140}]});home.peekEnd({changedTouches:[{clientX:64}]})
  assert.equal(home.data.peek,false)
  home.enterDeck(tap({id}));assert.equal(home.data.peek,false)
  const profile=page('date-card');assert.equal(profile.data.story,s.bio)
  profile.sources();profile.field({currentTarget:{dataset:{field:'source'}},detail:{value:'摄影爱好者'}});profile.extract()
  assert.ok(profile.data.proposal);profile.field({currentTarget:{dataset:{field:'source'}},detail:{value:'喜欢音乐'}})
  assert.equal(profile.data.proposal,'');profile.extract();profile.accept()
  profile.save();assert.match(profile.data.error,/年龄/)
  Object.assign(profile.data,{age:28,gender:'女',seeks:'男',interest:'摄影'})
  const origSwitch=wx.switchTab,origPages=global.getCurrentPages
  global.getCurrentPages=()=>[home];wx.switchTab=o=>{origSwitch(o);o.success?.()}
  profile.save();wx.switchTab=origSwitch;global.getCurrentPages=origPages
  assert.equal(lastRoute,'/pages/world/index');assert.ok(home.data.deckOpen)
  assert.ok(home.data.peer && home.data.cards.every(p=>p.gender==='男'))
  assert.equal(home.focusId,undefined)
  store.startConversation(id)
  const talk=widget('chat',{peerId:id})
  talk.opener();assert.ok(talk.data.draft);assert.equal(store.snapshot().threads[id].messages.length,0)
  const say=text=>{talk.input(input('',text));talk.send()}
  say('周末没空');say('周末好');assert.equal(talk.data.date,'')
  talk.schedule();talk.confirm();talk.dismissTime();talk.peerConfirm()
  assert.equal(store.snapshot().dateUses,0);assert.equal(talk.data.trips.length,0)
  say('周日下午想去什刹海拍照');talk.confirm();talk.peerConfirm()
  const position=talk.data.messages.length-1
  assert.equal(talk.data.messages[position].trips[0].where,'什刹海')
  say('我带相机');assert.equal(talk.data.messages[position].trips[0].where,'什刹海')
  assert.ok(!talk.data.messages.at(-1).trips)
  talk.schedule();talk.upgrade();talk.close();assert.equal(talk.data.checkingOut,false)
  assert.equal(talk.data.pay,false);assert.equal(store.snapshot().threads[id].needsPro,undefined)
  assert.equal(talk.events.length,0)
  talk.schedule();say('好的，到时见。')
  assert.equal(talk.data.pay,false);assert.match(talk.data.messages.at(-1).text,/什刹海见/)
  const list=page('chats');list.tab(tap({tab:'inbox'}))
  assert.equal(list.data.nextMeet.where,'什刹海')
  assert.equal(list.data.rows[0].preview,talk.data.messages.at(-1).text)
  list.locate();assert.ok(lastRoute.endsWith(encodeURIComponent('什刹海')))
  list.search(input('','没这个人'));assert.equal(list.data.nextMeet,null)
  list.tab(tap({tab:'plaza'}));assert.equal(list.data.search,'');list.onHide()
  say('周日一起去苏州河？');talk.upgrade()
  const pro=widget('checkout',{kind:'pro'});pro.confirm();talk.paid();talk.confirm();talk.peerConfirm()
  assert.equal(talk.data.trips.length,2);assert.equal(talk.data.trips[1].where,'苏州河')
  const restored=widget('chat',{peerId:id})
  assert.equal(restored.data.messages[position].trips[0].where,'什刹海')
  assert.equal(restored.data.messages.at(-1).trips[0].where,'苏州河')
  assert.equal(page('me').data.dates[0].where,'苏州河')
}
console.log('PASS drag and vertical cancel, dating filters, unsent opener, itinerary order, inbox and Pro dismissal')

// Photos, tabs and the gallery lead to the same daily deck. Browsing doesn't spend a decision.
{
  values.clear()
  const s=store.snapshot()
  s.registered=true;s.interest='摄影';store.save(s)
  const world=page('world')
  const [first,second,third]=world.data.cards
  assert.equal(first.shared,'摄影')
  world.browse()
  assert.ok(world.data.deckOpen);assert.equal(world.data.peer.id,first.id)
  world.flip();world.browse();assert.equal(world.data.photo,1)
  world.home()
  world.expand(tap({id:second.id}));assert.equal(world.data.intro.id,second.id)
  world.enterDeck(tap({id:second.id}))
  assert.equal(world.data.peer.id,second.id)
  assert.deepEqual(world.data.album,[second.face,...second.photos])
  world.flip();world.flip();world.flip();assert.equal(world.data.photo,0)
  world.profile();world.showPhoto(tap({index:2}))
  assert.equal(world.data.album[world.data.photo],second.photos[1])
  world.gallery();world.galleryCard(tap({id:third.id}))
  assert.equal(world.data.peer.id,third.id);assert.equal(world.data.sheet,'')
  assert.equal(world.data.photo,0);assert.equal(world.data.profileOpen,false)
  world.home();assert.equal(world.data.railAnchor,'person'+third.id)
  assert.equal(world.data.intro,null);assert.deepEqual(store.snapshot().seen,[])
  world.enterDeck(tap({id:third.id}))
  for(const dx of [70,-70]){
    const drag=gestures(world)
    drag.start({touches:[{clientX:100,clientY:20}]})
    drag.move({touches:[{clientX:100+dx,clientY:22}]})
    const label=drag.styles[dx>0?'.yes':'.no']
    assert.equal(label.opacity,'1')
    drag.cancel();assert.equal(label.opacity,'0')
  }
  assert.equal(store.snapshot().seen.length,0)
  world.skip();assert.deepEqual(store.snapshot().seen,[third.id])
  for(let i=0;i<4;i++)world.skip()
  world.home();world.browse()
  assert.equal(world.data.peer,null);assert.equal(world.data.canMore,true)
  assert.equal(world.data.sheet,'');assert.deepEqual(world.data.album,[])
}
console.log('PASS direct world profiles, photo album, gallery return, drag cues and quota')

// Opening a card never starts a thread or sends an in-progress message.
{
  values.clear()
  const list=page('chats'),id=list.data.candidate.id
  list.data.ready=true
  list.showCard(tap({id}));assert.equal(list.data.card.id,id)
  assert.equal(list.data.known,false);assert.equal(store.snapshot().threads[id],undefined)
  const modal=wx.showModal;wx.showModal=o=>o.success({confirm:false})
  list.cardChat();assert.equal(store.snapshot().threads[id],undefined)
  wx.showModal=modal
  list.cardChat();assert.equal(list.data.threadId,id);assert.equal(list.data.card,null)
  list.closeThread()
  list.showCard(tap({id}));assert.ok(list.data.known)
  list.cardChat();assert.equal(list.data.threadId,id);list.closeThread()
  list.menu(tap({id}));list.showCard();assert.equal(list.data.card.id,id)
  list.closeCard();list.showCard(tap({id:'missing'}));assert.equal(list.data.card,null)
  const chat=widget('chat',{peerId:id})
  chat.input(input('','我想问你个事'));chat.showCard();assert.ok(chat.data.cardOpen)
  chat.close();assert.equal(chat.data.cardOpen,false);assert.equal(chat.events.length,0)
  chat.showCard();chat.backToChat();assert.equal(chat.data.draft,'我想问你个事')
  assert.equal(store.snapshot().threads[id].messages.length,0)
  list.onHide()
}
console.log('PASS plaza, avatar and chat profile entries, consent and unsent draft')

// Check every statically bound native event, including lesser-used sheets.
for(const name of ['components','pages']){
  const dirs=fs.readdirSync(path.join(root,name),{withFileTypes:true}).filter(ent=>ent.isDirectory())
  for(const dir of dirs){
    const folder=name+'/'+dir.name
    const template=fs.readFileSync(path.join(root,folder,'index.wxml'),'utf8')
    const def=load(folder)
    for(const [,fn] of template.matchAll(/\b(?:bind|catch):?\w+="(\w+)"/g)){
      assert.equal(typeof def[fn],'function',folder+' missing handler '+fn)
    }
  }
}
console.log('PASS native event bindings on all pages and components')

// A regular IDE build always begins at the welcome card. Never erase the
// stored profile, even when the tester opens a nested trial or edits a card.
{
  let app
  global.App=definition=>{app=definition}
  require(path.join(root,'app.js'))
  const launch=(platform='devtools',query={},route=manifest.pages[0])=>{
    wx.getDeviceInfo=()=>({platform})
    lastRoute=''
    app.onLaunch({path:route,query})
  }
  values.clear();depth=1;choice=0
  const original=store.snapshot()
  Object.assign(original,{registered:true,name:'已有用户',bio:'周末散步',persona:6,avatar:'/assets/7.jpg',
    proofs:{kind:'在职',selfie:'已通过',status:'已通过'},identity:{visible:true,label:'在职'},
    applications:{e2:'pending'},threads:{[id]:{messages:[],updated:1}}})
  store.save(original)
  const device=structuredClone(values)
  launch()
  const first=page('register')
  assert.equal(first.data.step,-1);assert.equal(first.data.nick,'');assert.equal(lastRoute,'')
  assert.deepEqual(store.snapshot().applications,{})
  first.done();assert.equal(lastRoute,'/pages/world/index')
  launch()
  const again=page('register')
  assert.equal(again.data.step,-1);assert.equal(lastRoute,'')
  again.pick(tap({index:1}));again.field(input('nick','新用户'));again.next()
  again.onHide();assert.equal(store.snapshot().openingCard.nick,'新用户')
  again.testPhoto();again.next()
  again.material(tap({key:'selfie'}));again.material(tap({key:'proof'}))
  again.consent({detail:{value:['ok']}});again.next();again.done()
  assert.equal(lastRoute,'/pages/world/index');assert.equal(page('me').data.name,'新用户')
  store.startTrial();store.endTrial()
  assert.equal(store.snapshot().name,'新用户');assert.deepEqual(values,device)
  launch();assert.equal(page('register').data.step,-1);assert.equal(lastRoute,'')
  const testMe=page('me')
  wx.reLaunch=o=>{lastRoute=o.url}
  testMe.resumeDevice();assert.equal(lastRoute,'/pages/register/index?resume=1')
  assert.equal(store.inRehearsal(),false);assert.deepEqual(store.snapshot(),original)
  for(const platform of ['ios','android']){
    launch(platform);assert.ok(page('register').data.routing);assert.equal(lastRoute,'/pages/world/index')
  }
  launch('devtools',{invite:'PAPER',id:'e2'},'pages/event/index')
  assert.equal(store.inRehearsal(),false)
  launch('devtools',{invite:'INCHO'});assert.equal(store.inRehearsal(),false)
  launch('devtools',{resume:'1'});assert.ok(page('register',{resume:'1'}).data.routing)
  depth=2
  const me=page('me');me.register();assert.equal(lastRoute,'/pages/register/index?edit=1')
  const editor=page('register',{edit:'1'})
  assert.equal(editor.data.step,-1);assert.equal(editor.data.nick,original.name)
  editor.choose(tap({path:'note'}));editor.back();assert.equal(editor.data.step,-1)
  editor.pick(tap({index:1}));assert.equal(editor.data.persona,original.persona)
  editor.back();editor.done();assert.equal(lastRoute,'back');assert.deepEqual(values,device)
  editor.keepOpening();assert.equal(editor.data.bio,original.bio);assert.equal(editor.data.step,1)
  editor.field(input('nick','新昵称'));editor.next();editor.next();editor.next()
  assert.equal(editor.data.step,4);assert.deepEqual(store.snapshot(),{...original,name:'新昵称'})
  const saved=store.snapshot()
  store.save({...saved,registered:false,openingCard:{step:2,path:'note',nick:'草稿'}})
  depth=1;launch();assert.equal(page('register').data.step,-1)
  launch('ios');assert.equal(page('register').data.step,2)
}
console.log('PASS simulator first visit on every ordinary build, phone resume, invitation entry and profile editing')

// Real trial builds keep their device-local state, but every ordinary entry
// must land on the opening card even when that device has already registered.
{
  let app
  global.App=definition=>{app=definition}
  const file=require.resolve(path.join(root,'app.js'))
  delete require.cache[file];require(file)
  const launch=(platform,query={},path=manifest.pages[0],version='trial')=>{
    wx.getDeviceInfo=()=>({platform})
    wx.getAccountInfoSync=()=>({miniProgram:{envVersion:version}})
    lastRoute='';depth=1
    app.onLaunch({path,query})
    app.onShow({path,query,scene:1017})
  }
  const opening=(query={})=>{
    const screen=page('register',query)
    assert.equal(lastRoute,'')
    assert.equal(screen.data.step,-1)
    assert.ok(!screen.data.routing)
    assert.equal(store.inRehearsal(),false)
    return screen
  }
  for(const os of ['ios','android']){
    values.clear();launch(os)
    const first=opening();assert.equal(first.data.nick,'')
    first.done();assert.equal(lastRoute,'/pages/world/index')
    launch(os)
    const start=opening();start.pick(tap({index:1}))
    start.field(input('nick','南南'));start.next();start.testPhoto();start.next()
    start.kind(tap({kind:'在职'}));start.material(tap({key:'proof'}));start.onHide()
    launch(os)
    const draft=opening();assert.ok(draft.data.canResumeDraft)
    assert.equal(draft.data.nick,'南南');assert.equal(draft.data.proof,false)
    draft.resumeDraft();assert.equal(draft.data.step,3);assert.equal(draft.data.kind,'在职')
    assert.equal(draft.data.photo,'/assets/3.jpg')
    draft.material(tap({key:'selfie'}));draft.material(tap({key:'proof'}))
    draft.consent({detail:{value:['ok']}});draft.next();draft.done()
    assert.equal(lastRoute,'/pages/world/index')
    const me=page('me');me.proof();me.visibility({detail:{value:true}})
    const original=store.snapshot()
    original.applications.lake='pending'
    original.threads[id]={messages:[{who:'me',text:'早上好',id:0}],date:''}
    store.save(original)
    launch(os)
    const saved=opening()
    assert.ok(saved.data.returning);assert.ok(saved.data.canKeepOpening)
    assert.equal(saved.data.nick,'南南');assert.equal(saved.data.photo,original.avatar)
    assert.equal(saved.data.persona,original.persona);assert.equal(saved.data.bio,original.bio)
    saved.choose(tap({path:'note'}));saved.field(input('bio','临时修改'));saved.back();saved.done()
    assert.equal(lastRoute,'/pages/world/index');assert.deepEqual(store.snapshot(),original)
    launch(os)
    const change=opening();change.keepOpening();change.next();change.testPhoto(tap({photo:4}))
    assert.equal(change.data.selfie,false);assert.equal(change.data.consent,false)
    assert.deepEqual(store.snapshot(),original)
    launch(os)
    const editor=opening();editor.keepOpening();assert.equal(editor.data.step,1)
    editor.field(input('nick','小北'));editor.next();editor.next()
    assert.ok(editor.data.selfie && editor.data.proof)
    editor.next();editor.done()
    assert.equal(lastRoute,'/pages/world/index')
    assert.deepEqual(store.snapshot(),{...original,name:'小北'})
    launch(os,{invite:'INCHO'})
    const internal=opening({invite:'INCHO'})
    assert.ok(internal.data.invited);assert.equal(internal.data.nick,'小北')
    const linked=page('event',{id:'e2'}).onShareAppMessage()
    assert.equal(linked.path,'/pages/register/index?event=e2&invite=PAPER')
    const query={event:'e2',invite:'PAPER'}
    launch(os,query)
    const invited=opening(query);invited.keepOpening();invited.next();invited.next();invited.next()
    assert.equal(store.snapshot().applications.e2,undefined)
    invited.done();assert.equal(lastRoute,'/pages/event/index?id=e2')
    const ticket=page('event',{id:'e2'});assert.equal(ticket.data.price.total,58)
    assert.equal(ticket.data.action,'确认申请');ticket.apply()
    assert.equal(store.snapshot().applications.e2,'pending')
    assert.equal(store.snapshot().pendingEvent,undefined)
    launch(os,query)
    const booked=opening(query);booked.keepOpening();booked.next();booked.next();booked.next();booked.done()
    assert.equal(store.snapshot().pendingEvent,undefined)
    launch(os,{},manifest.pages[0],'develop')
    assert.equal(opening().data.nick,'小北')
  }
  launch('ios',{},'pages/world/index')
  page('world');assert.equal(lastRoute,'/pages/register/index')
  lastRoute='';page('world');assert.equal(lastRoute,'')
  launch('ios',{id:'e2',invite:'PAPER'},'pages/event/index')
  page('event',{id:'e2',invite:'PAPER'})
  assert.equal(lastRoute,'/pages/register/index?event=e2&invite=PAPER')
  lastRoute='';page('event',{id:'e2'});assert.equal(lastRoute,'')
  // Recents can reuse the same JS runtime. Switching back from a native picker
  // must not kick someone out halfway through choosing their profile picture.
  const oldStack=global.getCurrentPages
  launch('ios')
  global.getCurrentPages=()=>[{route:'pages/world/index',data:{}}]
  app.onHide();app.onShow({scene:1089});assert.equal(lastRoute,'/pages/register/index')
  lastRoute='';app.onShow({scene:1089});assert.equal(lastRoute,'')
  app.onHide();app.onShow({scene:1001,path:'pages/world/index'});assert.equal(lastRoute,'/pages/register/index')
  lastRoute=''
  app.onHide();app.onShow({scene:1038});assert.equal(lastRoute,'')
  global.getCurrentPages=()=>[{route:'pages/register/index',data:{step:2}}]
  app.onHide();app.onShow({scene:1001});assert.equal(lastRoute,'')
  global.getCurrentPages=oldStack
  launch('ios',{},manifest.pages[0],'release')
  assert.ok(page('register').data.routing);assert.equal(lastRoute,'/pages/world/index')
}
console.log('PASS iOS and Android trial welcome, saved card, interrupted draft, invitations, old QR codes and warm returns')
