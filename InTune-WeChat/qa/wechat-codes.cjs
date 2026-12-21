// Offline regression checks for the four types of rehearsal codes.
const assert=require('node:assert/strict')
const zlib=require('node:zlib')
const codes=require('../miniapps/wechat-native/data/codes')
const venue=require('../miniapps/wechat-native/data/venue')
const qr=require('../miniapps/wechat-native/components/qr/encode')
const now=Date.parse('2026-12-15T17:00:35+08:00')
Date.now=()=>now
let scanner,opens=0,route='',tip=''
global.wx={
  scanCode:o=>{scanner=o;opens++},showToast:o=>{tip=o.title},
  navigateTo:o=>{route=o.url},arrayBufferToBase64:b=>Buffer.from(b).toString('base64')
}
let def
global.Component=o=>{def=o}
require('../miniapps/wechat-native/components/qr/index')
function verifyImage(value){
  const c={data:{value},...def.methods,setData(patch){Object.assign(this.data,patch)}}
  def.lifetimes.attached.call(c)
  assert.match(c.data.src,/^data:image\/png;base64,/)
  const bytes=Buffer.from(c.data.src.split(',')[1],'base64')
  assert.equal(bytes.readUInt32BE(16),198)
  assert.equal(bytes.readUInt32BE(20),198)
  assert.equal(bytes.toString('ascii',37,41),'IDAT')
  const raw=zlib.inflateSync(bytes.subarray(41,41+bytes.readUInt32BE(33)))
  assert.equal(raw.length,198*26)
  const grid=qr.matrix(value)
  for(let i=0;i<198;i++){
    assert.equal(raw[i*26],0)
    for(let j=0;j<198;j++){
      const expected=grid[Math.floor(i/6)-4]?.[Math.floor(j/6)-4]||0
      assert.equal(raw[i*26+1+(j>>3)]>>(7-j%8)&1,1-expected)
    }
  }
  c.update('')
  assert.equal(c.data.src,'')
}
function simulate(result,cancel=false){
  route=tip=''
  const before=opens
  codes.scan();codes.scan()
  assert.equal(opens,before+1)
  assert.deepEqual(scanner.scanType,['qrCode'])
  if(cancel)scanner.fail({errMsg:'scanCode:fail cancel'})
  else scanner.success({result})
  scanner.complete()
  return route
}
for(const site of ['bar26','spa26','off26','tea26']){
  for(const via of ['host','r0123456789ab']){
    const msg=codes.invite(site,via)
    if(via==='host'&&['off26','tea26'].includes(site)){
      const name=site==='off26'?'餐吧':'茶馆'
      const image=require('node:fs').readFileSync(require('node:path').join(__dirname,'../docs',name+'场-报名邀请.png'))
      assert.deepEqual(image,Buffer.from(qr.png(msg)))
    }
    assert.equal(simulate(msg),'/pages/event/index?id='+site+'&via='+via)
    assert.equal(tip,'')
    verifyImage(msg)
  }
  const t=codes.ticket(site,'IT-7C8DEFG')
  assert.ok(t);assert.equal(simulate(t),'')
  verifyImage(t)
  if(['off26','tea26'].includes(site)){
    const gift='INTUNE.D:G:'+site+':123456'
    verifyImage(gift);assert.equal(simulate(gift),'')
    continue
  }
  for(const peerId of ['','p']){
    const trip={where:'北京',confirmedAt:123,key:'trip',visit:{status:'accepted'}}
    const state={vip:{number:'DEMO-1'},threads:{p:{eventId:site,trips:[trip]}}}
    const benefit={site,peerId,key:trip.key,at:trip.confirmedAt}
    const token=venue.pass(state,benefit,now)
    const msg=codes.benefit(benefit,token,now)
    assert.ok(msg.includes(peerId?':D:':':S:'));verifyImage(msg)
    assert.equal(simulate(msg),'')
    const next=venue.pass(state,benefit,now+60000)
    assert.notEqual(msg,codes.benefit(benefit,next,now+60000))
    assert.equal(venue.redeem(state,benefit,next.code),false)
    if(peerId){
      assert.equal(venue.pass({...state,blocked:{p:true}},benefit),null)
      assert.equal(venue.pass({...state,threads:{}},benefit),null)
      assert.equal(venue.pass(state,{...benefit,at:124}),null)
    }
    assert.equal(venue.redeem(state,benefit,token.code),true)
    assert.equal(venue.redeem(state,benefit,token.code),false)
    assert.equal(codes.benefit(benefit,venue.pass(state,benefit),now),'')
  }
  console.log('PASS',site,'host, referral, admission, single and pair codes, clearing, rotation and redemption')
}
assert.equal(codes.invite('__proto__','host'),'')
assert.equal(codes.invite('bar26','host&pass=1'),'')
assert.equal(codes.ticket('spa26','bad'),'')
assert.throws(()=>qr.png('X'.repeat(27)))
for(const msg of ['','https://example.invalid','INTUNE.D:I:B:host&pass=1','INTUNE.D:I:X:host','INTUNE.D:I:S:rabc']){
  assert.equal(simulate(msg),'');assert.ok(tip)
}
assert.equal(simulate('',true),'');assert.equal(tip,'')
console.log('PASS no private voucher, foreign URL or malformed invitation can open a page. Camera cancellation is silent.')
