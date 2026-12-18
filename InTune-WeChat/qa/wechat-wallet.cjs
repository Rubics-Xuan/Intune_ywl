// Run native Page/Component handlers against isolated device storage. No account or network is used.
const assert=require('node:assert/strict')
const path=require('node:path')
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
  const file=require.resolve(folder.endsWith("/pass")?path.join(root,folder+".js"):path.join(root,folder,"index.js"))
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
const tap=dataset=>({currentTarget:{dataset},detail:{}})
const store=require(path.join(root,'data/store'))
const venue=require(path.join(root,'data/venue'))
let clock=Date.parse('2026-12-15T21:17:03+08:00')
Date.now=()=>clock
const id='bar26-5'
const s=store.snapshot()
Object.assign(s,{registered:true,avatar:'/assets/4.jpg',yearProfile:{industry:'产品',topics:['摄影','阅读'],reviewed:true},roles:['产品'],adult:true,bio:'周六去拍胶片。',name:'Jojo',focusMatch:id,currentEvent:'spa26',holds:{spa26:clock+86400000},applications:{bar26:'arrived',spa26:'approved'},eventPhotos:{bar26:true},threads:{[id]:{messages:[],eventId:'bar26',opener:'你好，来拍一卷胶片？',updated:Date.now()}}})
store.save(s)
const who=page('me')
assert.ok(!who.data.vip)
who.open(tap({sheet:'public'}))
assert.equal(who.data.showPhoto,false);assert.equal(who.data.preview.id,'spa26')
who.choose(tap({id:'bar26'}));assert.ok(who.data.showPhoto)
who.photo({detail:{value:false}});assert.equal(who.data.showPhoto,false);assert.equal(store.snapshot().eventPhotos.bar26,false)
who.choose(tap({id:'spa26'}));who.photo({detail:{value:true}})
assert.equal(store.snapshot().eventPhotos.spa26,true);assert.equal(store.snapshot().eventPhotos.bar26,false)
const list=page('chats')
assert.equal(list.data.tab,'matches');assert.equal(list.data.matches[0].id,id);assert.ok(!store.snapshot().focusMatch);list.match(tap({id,offer:true}));assert.equal(store.snapshot().focusBenefit,'bar26');who.onShow();assert.equal(who.data.sheet,'vip');assert.ok(!who.data.vip);who.close();list.match(tap({id}));assert.equal(store.draft(id),s.threads[id].opener);assert.equal(list.data.rows[0].event,'酒吧')
const chat=widget('chat',{peerId:id})
chat.opener();assert.equal(chat.data.draft,s.threads[id].opener);assert.equal(store.snapshot().threads[id].messages.length,0)
chat.send();assert.equal(store.snapshot().threads[id].messages[0].text,s.threads[id].opener)
chat.schedule();chat.confirm();chat.peerConfirm()
const key=chat.data.trips[0].key
const manage=action=>chat.manage(tap({key,action}))
manage('invite');assert.ok(!store.snapshot().threads[id].trips[0].visit)
const active=store.snapshot();active.vip={eventId:'bar26',number:'0028',at:Date.now()};store.save(active)
chat.refresh();manage('accept');assert.ok(!store.snapshot().threads[id].trips[0].visit)
manage('invite');manage('accept');manage('show')
const b=chat.data.benefit
assert.ok(b)
const token=venue.pass(store.snapshot(),b);clock+=60000
assert.notEqual(venue.pass(store.snapshot(),b).code,token.code);assert.equal(venue.redeem(store.snapshot(),b,token.code),false)
who.refresh();who.wallet();assert.equal(who.data.pairs.length,1)
who.showCode(tap({index:0}));assert.equal(who.data.benefit.key,b.key)
const w=widget('chat/pass',{benefit:b})
w.redeem();w.stop()
assert.equal(venue.redeem(store.snapshot(),b,w.data.code),false);assert.equal(w.data.used,true)
chat.hideBenefit();assert.equal(chat.data.trips[0].perk.status,'used')
who.wallet();assert.equal(who.data.pairs.length,0)
who.showCode(tap({site:'spa26'}));assert.equal(who.data.benefit.site,'spa26')
const z=widget('chat/pass',{benefit:who.data.benefit});z.redeem();z.stop();assert.equal(z.data.used,true)
who.wallet();assert.equal(who.data.shops[1].used,true)
assert.equal(who.data.shops[0].used,false)
manage('cancel');assert.equal(venue.pass(store.snapshot(),b),null)
assert.equal(store.snapshot().orders.length,0)
chat.showCard();chat.blockUser();list.onShow();assert.equal(list.data.matches.length,0);assert.equal(list.data.rows.length,0);assert.ok(store.snapshot().threads[id].messages.length)
console.log('PASS per-event privacy, interest prompt, inbox, fresh clocks, invalid/expired credentials, VIP required, itinerary confirmation, partner redemption, duplicated redemption, cancellation')
