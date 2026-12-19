// People Bingo: personalized solvable board, system verification, line & full-house rewards.
const assert=require('node:assert/strict')
const load=name=>require('../miniapps/wechat-native/data/'+name)
const store=load('store'),launch=load('launch'),booking=load('booking')
const circle=load('circle'),floor=load('floor')
const now=Date.parse('2026-12-18T15:00:00+08:00')
Date.now=()=>now
const events=launch.series.filter(e=>e.onsite)
assert.equal(events.length,2)
store.setRehearsal(true)
let s=store.snapshot()
Object.assign(s,{registered:true,adult:true,avatar:'/assets/1.jpg',name:'阿禾',bio:'胶片摄影',
  proofs:{kind:'在职',status:'已通过',selfie:'已通过'},
  yearProfile:{reviewed:true,topics:['摄影'],industry:'审核私密字段'},
  badgeTitles:{off26:'胶片散步家',tea26:'湖边漫游者'}})
const persist=()=>{store.save(s);s=store.snapshot()}
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
const allCodes=new Set()
function solver(state,e,cellIndex){
  const ruleLabel=floor.view(state,e).board[cellIndex].label
  const match=circle.roster(e).find(p=>{
    if(!p.here)return false
    const probe=structuredClone(state)
    return ['ok','bingo','full'].includes(floor.verify(probe,e,cellIndex,p.id,p.code))
  })
  assert.ok(match,e.id+' cell '+cellIndex+' ('+ruleLabel+') must have a real checked-in match')
  return match
}
for(const e of events){
  const read=()=>floor.view(s,e)
  assert.equal(read(),null)
  assert(booking.apply(s,e));assert(booking.review(s,e,'approved'))
  assert(!booking.arrive(s,e));assert.equal(read(),null)
  assert(booking.checkout(s,'ticket',e,'微信支付'));assert.equal(read(),null)
  assert(!floor.verify(s,e,0,e.id+'-5'))
  assert(booking.arrive(s,e))
  const first=read()
  assert.equal(first.step,0);assert.equal(first.solvedCount,0)
  assert.equal(first.board.length,9)
  assert.equal(new Set(first.board.map(c=>c.label)).size,9)
  assert.equal(first.candidates.length,e.id==='off26'?15:12)
  const raw=JSON.stringify(first)
  assert(!raw.includes('审核私密字段'));assert(!raw.includes(s.passes[e.id]))
  for(const secret of ['清华','复旦','央美','北电','浙大','四川','ENTP','摩羯','水瓶'])assert(!raw.includes(secret),'leaked private profile field: '+secret)
  assert(first.board.some(c=>c.label==='同校校友'))
  assert(first.board.some(c=>c.label==='同乡老乡'))
  assert(first.board.some(c=>c.label==='喜欢摄影'))
  const [door,bingoGift,plusGift]=first.gifts
  assert.deepEqual(first.gifts.map(g=>g.kind),['welcome','bingo','plus'])
  assert(!door.locked&&bingoGift.locked&&plusGift.locked)
  assert.equal(plusGift.name,'Plus 大奖')
  // Open board, reject a wrong guess, then verify a correct match.
  assert(floor.play(s,e,'open',0))
  const target=solver(s,e,0)
  const wrong=circle.roster(e).find(p=>p.here&&p.id!==target.id&&floor.verify(structuredClone(s),e,0,p.id,p.code)==='mismatch')
  assert.ok(wrong)
  assert.equal(floor.verify(s,e,0,wrong.id,wrong.code),'mismatch')
  assert.equal(read().solvedCount,0)
  assert.equal(floor.verify(s,e,0,target.id,'0000'),'badcode')
  assert.equal(floor.verify(s,e,0,target.id,''),'badcode')
  assert.equal(floor.verify(s,e,0,target.id,target.code),'ok')
  assert.equal(read().solvedCount,1);assert.equal(read().board[0].pal.id,target.id)
  assert.equal(floor.verify(s,e,0,target.id,target.code),'')
  // Any of the 8 lines unlocks Bingo but not Plus.
  for(const path of lines){
    const shot=structuredClone(s)
    for(const i of path){
      if(i in shot.floor[e.id].solved)continue
      const m=solver(shot,e,i)
      assert.ok(['ok','bingo'].includes(floor.verify(shot,e,i,m.id,m.code)))
    }
    const v=floor.view(shot,e)
    assert(v.line>=0&&!v.full)
    assert(!v.gifts[1].locked&&v.gifts[2].locked)
    assert.match(v.gifts[1].code,/^\d{6}$/)
    assert(floor.redeem(shot,e,'bingo',v.gifts[1].code))
    assert(!floor.redeem(shot,e,'bingo',v.gifts[1].code))
  }
  // Complete all 9 cells for Plus reward.
  for(let i=0;i<9;i++){
    if(i in s.floor[e.id].solved)continue
    const m=solver(s,e,i)
    floor.verify(s,e,i,m.id,m.code)
  }
  const done=read()
  assert(done.full&&done.step===3&&done.solvedCount===9&&done.selected===-1)
  assert(!done.gifts[1].locked&&!done.gifts[2].locked)
  for(const g of done.gifts){
    assert.match(g.code,/^\d{6}$/);assert(!allCodes.has(g.code));allCodes.add(g.code)
    assert(floor.redeem(s,e,g.kind,g.code));assert(!floor.redeem(s,e,g.kind,g.code))
  }
  assert(read().gifts.every(g=>g.used&&!g.code))
  persist()
  assert(read().full&&read().gifts.every(g=>g.used))
  for(const forbidden of [
    {...s,registered:false},{...s,adult:false},{...s,orders:[]},
    {...s,passes:{[e.id]:'IT-INVALID'}},{...s,timeChanges:{[e.id]:{pending:true}}}
  ]){
    assert.equal(floor.view(forbidden,e),null)
    assert(!floor.redeem(forbidden,e,'plus','100000'))
  }
  Date.now=()=>e.end
  assert.equal(read(),null)
  Date.now=()=>now
  console.log('PASS',e.id,'people bingo solvability, privacy, system verification, 8 lines, plus full house and single-use gifts')
}
assert.equal(floor.view(s,launch.feature),null)
