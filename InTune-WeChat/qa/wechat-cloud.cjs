// Run the actual page, client and service. Substitute only the WeChat runtime and DB.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {handle}=require('../miniapps/cloudfunctions/intuneSignup/service')
const root='../miniapps/wechat-native'
const now=Date.parse('2026-12-15T08:00:00Z')
const appid=require(root+'/project.config.json').appid
const auth=OPENID=>({APPID:appid,OPENID})
const rows=new Map()
const db={
  command:{neq:value=>x=>x!==value},
  collection(name){
    assert.equal(name,'intune_applications')
    return {
      async add({data}){
        if(rows.has(data._id))throw Error('duplicate')
        rows.set(data._id,structuredClone(data))
      },
      where(query){
        const matches=()=>[...rows.values()].filter(row=>Object.entries(query).every(([k,v])=>
          typeof v==='function'?v(row[k]):row[k]===v))
        return {
          orderBy(){return this},limit(n){this.count=n;return this},
          field(keys){this.keys=keys;return this},
          async get(){return {data:matches().slice(0,this.count).map(row=>
            Object.fromEntries(Object.entries(row).filter(([k])=>this.keys[k])))}},
          async update({data}){
            const list=matches()
            for(const item of list)Object.assign(item,data)
            return {stats:{updated:list.length}}
          }
        }
      }
    }
  }
}
let actor='guest',page,offline=false
process.env.INTUNE_REVIEWERS='host'
global.Page=definition=>{page=definition}
global.wx={
  getAccountInfoSync:()=>({miniProgram:{envVersion:'develop'}}),
  getFileSystemManager:()=>({readFile:({success})=>success({data:fs.readFileSync(__dirname+'/'+root+'/assets/3.jpg','base64')})}),
  cloud:{init(){},async callFunction({name,data}){
    if(offline)throw Error('offline')
    assert.equal(name,'intuneSignup')
    return {result:await handle(data,auth(actor),db,now)}
  }}
}
const env=require.resolve(root+'/data/cloudEnv')
require(env)
require.cache[env].exports='offline-test'
require(root+'/pages/register/index')
function mount(event,review){
  const p={...page,data:structuredClone(page.data),setData(patch){Object.assign(this.data,patch)}}
  p.onLoad({cloud:'1',event,review})
  p.onShow()
  return p
}
async function run(){
  for(const eventId of ['bar26','spa26','off26','tea26']){
    actor='guest'
    const p=mount(eventId)
    const call=(action,extra={},who=actor)=>handle({eventId,action,...extra},auth(who),db,now)
    assert.equal((await call('next',{operator:true,OPENID:'host'})).error,'DENIED')
    assert.equal((await call('submit',{adult:true})).error,'FORM')
    assert.equal((await call('status',{},'')).error,'AUTH')
    await p.cloudRequest()
    assert.equal(p.data.step,1)
    const fields={nick:'测试',bio:'喜欢音乐',industry:'设计',topics:['音乐'],photo:'/assets/3.jpg',adult:true,consent:true,profileLink:'https://www.xiaohongshu.com/user/profile/intune-demo',step:3,bpSchool:'清华',bpHome:'四川',bpWant:'看展',genderIdx:0,seeksIdx:2,birthDate:'1996-08-15'}
    if(p.data.event.onsite)fields.badgeTitle='黑胶收藏家'
    const validExtra={nick:fields.nick,bio:fields.bio,industry:fields.industry,topics:fields.topics,adult:true,consent:true,profileLink:fields.profileLink,photo:'aGVsbG8='}
    assert.equal((await call('submit',{...validExtra,bp:{mbti:'XXXX'}})).error,'FORM')
    p.setData(fields)
    offline=true
    await p.submitYear()
    assert.ok(p.data.error)
    assert.equal((await call('status')).status,'none')
    offline=false
    await Promise.all([p.submitYear(),p.submitYear()])
    assert.equal(p.data.cloudLabel,'审核中')
    assert.equal(p.data.photo,'')
    assert.equal((await call('status',{OPENID:'guest'},'guest2')).status,'none')
    assert.deepEqual(Object.keys(await call('status')).sort(),['closed','eventId','ok','status','version'])
    const host=mount(eventId,'1')
    actor='host'
    await host.cloudRequest()
    const record=host.data.record._id
    if(p.data.event.onsite)assert.equal(host.data.record.badgeTitle,fields.badgeTitle)
    assert.equal(host.data.record.bp.school,'清华')
    assert.equal(host.data.record.bp.want,'看展')
    const review={record,version:1,decision:'approved'}
    assert.equal((await call('review',review,'guest')).error,'DENIED')
    assert.equal((await call('review',{...review,decision:'revision'})).reviewed,true)
    actor='guest'
    await p.cloudRequest()
    assert.equal(p.data.step,1)
    p.setData(fields)
    await p.submitYear()
    actor='host'
    assert.equal((await call('review',review)).error,'STALE')
    await host.cloudRequest()
    await host.cloudRequest({currentTarget:{dataset:{decision:'approved'}}})
    assert.equal(host.data.record,null)
    actor='guest'
    const again=mount(eventId)
    await again.cloudRequest()
    assert.equal(again.data.cloudLabel,'审核通过')
    assert.equal((await handle({action:'submit',eventId},auth(actor),db,now+30*86400000)).error,'CLOSED')
    p.onUnload()
  }
  assert.equal(rows.size,4)
  console.log('PASS cloud signup, identity isolation, review authorization, stale revision, retry, offline error and return status (local DB double)')
}
run().catch(err=>{console.error(err);process.exitCode=1})
