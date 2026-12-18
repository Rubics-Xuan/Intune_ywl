// Local bridge workload for a fixed tap sequence. Measures payloads, not on-device FPS.
const path=require('node:path'), assert=require('node:assert/strict')
const root=path.resolve(process.argv[2]||path.join(__dirname,'../miniapps/wechat-native'))
let stats, def
const values=new Map()
global.wx={getStorageSync(key){stats.reads++;return structuredClone(values.get(key))},
  setStorageSync(key,value){stats.writes++;values.set(key,structuredClone(value))},
  getAccountInfoSync:()=>({miniProgram:{envVersion:'trial'}}),getDeviceInfo:()=>({platform:'ios'})}
global.Page=global.Component=x=>{def=x}
global.getCurrentPages=()=>[{},{}]
function mount(route,props={}){
  const file=require.resolve(path.join(root,route,'index.js'))
  delete require.cache[file]
  require(file)
  const inst={...def,...def.methods,data:{...structuredClone(def.data),...props},setData(patch,cb){
    stats.commits++
    stats.bytes+=Buffer.byteLength(JSON.stringify(patch))
    for(const [key,value] of Object.entries(patch)){
      const arr=/^(\w+)\[(\d+)\]$/.exec(key)
      if(arr)this.data[arr[1]][arr[2]]=value
      else this.data[key]=value
    }
    cb?.()
  }}
  inst.onLoad?.(props);inst.onShow?.();inst.lifetimes?.attached?.call(inst)
  return inst
}
function reset(){stats={reads:0,writes:0,commits:0,bytes:0}}
function check(name,work,limit){
  reset();work();console.log(name,stats)
  if(!process.argv[2])for(const [k,v] of Object.entries(limit))assert.ok(stats[k]<=v,name+' '+k+' exceeded '+v)
}
reset()
const store=require(path.join(root,'data/store'))
store.setRehearsal(false)
const state=store.snapshot()
Object.assign(state,{registered:true,adult:true,interest:'摄影'})
state.threads['1']={messages:Array.from({length:500},(_,id)=>({id,who:id%2?'me':'peer',text:'平时周末喜欢走走，最近常去河边看日落。'})),date:'',updated:10}
store.save(state)
let world,chat,list
check('world open',()=>{world=mount('pages/world')},{reads:2,commits:1})
check('world revisit',()=>{world.onShow()},{commits:0,reads:1})
check('open second profile',()=>world.enterDeck({currentTarget:{dataset:{id:world.data.cards[1].id}}}),{commits:1,bytes:2300})
check('pass',()=>world.skip(),{commits:1,reads:2,bytes:5000})
check('inbox open',()=>{list=mount('pages/chats')},{commits:1,reads:1})
check('inbox search',()=>list.search({detail:{value:'阿禾'}}),{reads:0,commits:1})
list.onHide?.()
check('500-message thread open',()=>{chat=mount('components/chat',{peerId:'1'})},{commits:1,bytes:8000})
chat.input({detail:{value:'见面聊'}})
check('send after 500 messages',()=>chat.send(),{reads:1,commits:1,bytes:1600})
assert.equal(chat.data.messages.at(-2).text,'见面聊')
assert.equal(store.snapshot().threads['1'].messages.length,502)
if(process.argv[2])process.exit(0) // Compare the same sequence against an older checkout.

// Full history is still reachable. Expansion keeps the previous first row in view.
assert.equal(chat.data.anchor,'end'+chat.data.messages.length+'t0')
assert.equal(chat.data.older,true)
const anchorId=chat.data.messages[0].id
chat.earlier()
assert.equal(chat.data.anchor,'msg'+anchorId)
while(chat.data.older)chat.earlier()
assert.equal(chat.data.messages.length,502)
assert.equal(new Set(chat.data.messages.map(m=>m.id)).size,502)
assert.equal(chat.data.messages.at(-2).text,'见面聊')
chat.input({detail:{value:'这句还没有发送'}})
const reload=()=>{chat.refresh();return chat.data.draft}
assert.equal(reload(),'这句还没有发送')
const resumed=mount('components/chat',{peerId:'1'})
assert.equal(resumed.data.draft,'这句还没有发送')
assert.equal(store.draft('2'),'')
resumed.input({detail:{value:'周日傍晚想去什刹海拍照'}})
resumed.send();resumed.confirm();resumed.peerConfirm()
assert.equal(store.draft('1'),'')
assert.equal(resumed.data.messages.at(-1).trips[0].where,'什刹海')
assert.equal(resumed.data.anchor,'end'+resumed.data.messages.length+'t1')
resumed.earlier()
assert.equal(resumed.data.messages.at(-1).trips[0].where,'什刹海')
console.log('PASS paged history, draft across conversation closes, local itinerary')

const tap=dataset=>({currentTarget:{dataset}})
const mode=store.mode()
store.setMode('trial')
const register=mount('pages/register',{event:'e2',invite:'PAPER'})
// A native render may report its layout after the next interaction.
let measure
register.createSelectorQuery=()=>({
  selectAll(){return this},select(){return this},boundingClientRect(){return this},
  selectViewport(){return this},scrollOffset(){return this},exec(cb){measure=cb}
})
register.choose(tap({path:'bubbles'}))
register.bubble(tap({label:'创作者'}))
measure([[{width:90,height:44,left:10,top:90,dataset:{label:'创作者'}}],{scrollTop:0}])
register.next()
assert.equal(register.data.step,1)
const late=measure
register.signature({detail:{value:'桃子'}})
late([{width:42,height:44,top:50,left:50}])
assert.equal(register.data.flights.length,0)
assert.equal(register.data.step,2)
register.testPhoto(tap({photo:3}));register.next()
register.next(tap({step:2}))
assert.equal(register.data.error,'')
register.samplesForProof();register.next()
assert.equal(register.data.step,3,'explicit consent required')
register.revise(tap({step:1}));register.signature({detail:{value:'桃桃'}})
assert.equal(register.data.step,3,'return to editing context')
assert.equal(register.data.nick,'桃桃')
register.revise(tap({step:2}));register.testPhoto(tap({photo:4}));register.onHide()
assert.equal(store.snapshot().openingCard.photo,'/assets/3.jpg')
register.back()
assert.equal(register.data.photo,'/assets/3.jpg')
register.consent({detail:{value:['ok']}});register.next()
assert.equal(register.data.request.total,58);assert.equal(store.snapshot().applications.e2,undefined)
let navigated=0
wx.redirectTo=({url})=>{navigated++;assert.equal(url,'/pages/event/index?id=e2')}
register.applyAndReturn();register.applyAndReturn()
assert.equal(navigated,1);assert.equal(store.snapshot().applications.e2,'pending')
assert.equal(store.snapshot().orders.length,0)
store.setMode(mode)
console.log('PASS immediate registration, correction and cancellation, explicit admission and repeat taps')

// One batched tab-bar update per frame, including the handoff from card to conversation.
const ticks=[],changes=[]
global.getCurrentPages=()=>[{route:'pages/chats/index'}]
wx.nextTick=fn=>ticks.push(fn)
wx.showTabBar=()=>changes.push('show');wx.hideTabBar=()=>changes.push('hide')
const sheet=mount('components/sheet',{open:true})
ticks.shift()()
sheet.data.open=false;sheet.sync()
sheet.data.open=true;sheet.sync()
ticks.shift()()
assert.deepEqual(changes,['hide'])
const slide=require(path.join(root,'components/sheet/slide.wxs'))
const tracking={},style={}
let closed=0
const owner={getState:()=>tracking,selectComponent:()=>({setStyle:p=>Object.assign(style,p)}),callMethod:name=>{assert.equal(name,'close');closed++}}
for(const distance of [21,91]){
  slide.start({touches:[{clientY:30}]},owner)
  slide.move({touches:[{clientY:30+distance}]},owner)
  assert.ok(style.transform.includes(distance+'px'))
  slide.end({changedTouches:[{clientY:30+distance}]},owner)
}
assert.equal(closed,1)
sheet.release();ticks.shift()()
assert.deepEqual(changes,['hide','show'])
console.log('PASS sheet drag, rebound and tab bar continuity')

const dock=require(path.join(root,'components/incho/dock.wxs'))
let opened=0
const pet={getState:()=>tracking,selectComponent:()=>({setStyle:p=>Object.assign(style,p)}),callMethod(name){assert.equal(name,'toggle');opened++}}
dock.start({touches:[{clientY:260}]},pet)
dock.move({touches:[{clientY:200}]},pet)
assert.match(style.top,/175px/)
dock.tap({},pet);assert.equal(opened,0)
dock.start({touches:[{clientY:200}]},pet);dock.tap({},pet);assert.equal(opened,1)
const agent=mount('components/incho',{persona:0})
let target
wx.navigateTo=({url})=>{target=url}
agent.triggerEvent=()=>{}
check('assistant open',()=>agent.toggle(),{reads:1,commits:1})
check('assistant recommendation',()=>agent.suggest(),{reads:1,commits:1})
agent.invite()
assert.equal(target,'/pages/event/index?id='+agent.data.suggestion.id)
assert.equal(agent.data.panel,'assistant')
agent.input({detail:{value:'改成周日呢'}})
agent.tool(tap({panel:'notes'}));agent.back()
assert.equal(agent.data.draft,'改成周日呢')
agent.command()
assert.equal(agent.data.history.length,4)
assert.equal(agent.data.history[2].text,'改成周日呢')
agent.open('peer','1')
assert.equal(agent.data.history.length,0)
agent.recommend()
check('incho invitation',()=>agent.invite(),{reads:1,writes:1,commits:1})
target=''
agent.invite()
assert.equal(target,'')
assert.equal(store.snapshot().threads['1'].messages.filter(m=>m.eventId).length,1)
console.log('PASS incho drag, return from event, tool draft, context and single invite')
