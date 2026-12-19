const crypto = require('node:crypto')
const events = new Map([
  ['off26', Date.parse('2026-12-25T18:00:00+08:00')],
  ['tea26', Date.parse('2026-12-26T15:00:00+08:00')],
  ['bar26', Date.parse('2026-12-25T19:30:00+08:00')],
  ['spa26', Date.parse('2026-12-26T15:00:00+08:00')]
])
const interests = new Set(['摄影','科技','音乐','旅行','阅读','散步','咖啡','创作'])
const states = new Set(['pending','approved','declined','revision'])
const fail = error => ({ok:false,error})
function clean(input) {
  const text = (key,max) => typeof input[key]==='string' && input[key].trim().length<=max ? input[key].trim() : ''
  const nick=text('nick',16), bio=text('bio',70), industry=text('industry',18), link=text('profileLink',300)
  if(!nick||!bio||!industry||input.adult!==true||input.consent!==true)return
  if(!/^https?:\/\/(?:(?:www|m|cn)\.)?(?:xiaohongshu\.com\/user\/profile|linkedin\.com\/in|maimai\.cn\/(?:profile|contact)|xhslink\.com)\/[a-z0-9._-]+(?:[/?#]\S*)?$/i.test(link))return
  if(!Array.isArray(input.topics)||!input.topics.length||input.topics.length>8||!input.topics.every(t=>interests.has(t)))return
  const photo=input.photo
  if(typeof photo!=='string'||photo.length>400000||!/^[a-zA-Z0-9+/]+={0,2}$/.test(photo))return
  const bytes=Buffer.from(photo,'base64')
  if(bytes.toString('base64')!==photo||bytes.length<100)return
  const jpeg=bytes.readUInt16BE(0)===0xffd8 && bytes.readUInt16BE(bytes.length-2)===0xffd9
  const png=bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'
  if(!jpeg&&!png)return
  const details={nick,bio,industry,link,topics:[...new Set(input.topics)],photo,format:jpeg?'jpeg':'png',adult:true,consentVersion:1}
  if(['off26','tea26'].includes(input.eventId)){
    const title=input.badgeTitle??''
    if(typeof title!=='string'||title.trim().length>12||/[\r\n]/.test(title))return
    details.badgeTitle=title.trim()
  }
  const b=input.bp||{}
  const str=(k,max)=>typeof b[k]==='string'&&b[k].trim().length<=max&&!/[\r\n]/.test(b[k])?b[k].trim():''
  const school=str('school',10),home=str('home',8),mbti=b.mbti??'',sign=b.sign??'',want=b.want??''
  if(!' INFP ENFP INTJ ENTP INFJ ENFJ ISTJ ESTJ ISFJ ESFJ ISTP ESTP ISFP ESFP'.split(' ').includes(mbti))return
  if(!' 白羊 金牛 双子 巨蟹 狮子 处女 天秤 天蝎 射手 摩羯 水瓶 双鱼'.split(' ').includes(sign))return
  if(!' 看展 徒步 探店 换歌单 聊AI 约咖啡'.split(' ').includes(want))return
  details.bp={school,home,mbti,sign,want}
  return details
}
async function handle(input,auth,db,now=Date.now()){
  if(auth?.APPID!=='wxfdec2a64057c1ba7'||!auth.OPENID)return fail('AUTH')
  const {eventId,action}=input||{}
  if(!events.has(eventId))return fail('EVENT')
  const id=crypto.createHash('sha256').update(JSON.stringify([auth.APPID,auth.OPENID,eventId])).digest('hex').slice(0,32)
  const collection=db.collection('intune_applications')
  if(action==='next'||action==='review'){
    const reviewers=(process.env.INTUNE_REVIEWERS||'').split(',').map(s=>s.trim())
    if(!reviewers.includes(auth.OPENID))return fail('DENIED')
    const pending={eventId,status:'pending',_id:db.command.neq(id)}
    if(action==='review'){
      const {decision,record,version}=input
      if(!['approved','revision','declined'].includes(decision)||typeof record!=='string'||
        !/^[a-f0-9]{32}$/.test(record)||record===id||!Number.isSafeInteger(version))return fail('INVALID')
      const changed=await collection.where({eventId,status:'pending',_id:record,version})
        .update({data:{status:decision,reviewer:id,updatedAt:now}})
      if(changed.stats.updated!==1)return fail('STALE')
      return {ok:true,eventId,reviewed:true}
    }
    const rows=await collection.where(pending).orderBy('updatedAt','asc').limit(1)
      .field({_id:true,nick:true,bio:true,industry:true,link:true,photo:true,format:true,version:true,badgeTitle:true,bp:true}).get()
    return {ok:true,eventId,record:rows.data[0]||null}
  }
  const read=async()=> (await collection.where({_id:id}).field({status:true,version:true}).get()).data[0]
  const result=row=>{
    if(row&&!states.has(row.status))return fail('STATUS')
    return {ok:true,eventId,status:row?row.status:'none',version:row?row.version:0,closed:now>=events.get(eventId)}
  }
  if(action==='status')return result(await read())
  if(action!=='submit')return fail('ACTION')
  if(now>=events.get(eventId))return fail('CLOSED')
  const fields=clean(input)
  if(!fields)return fail('FORM')
  const old=await read()
  if(old&&old.status!=='revision')return result(old)
  if(input.version!==(old?old.version:0))return fail('STALE')
  const data={eventId,...fields,status:'pending',updatedAt:now,version:input.version+1}
  if(old){
    const change=await collection.where({_id:id,status:'revision',version:old.version}).update({data})
    if(change.stats.updated!==1)return fail('STALE')
  }else{
    try{await collection.add({data:{_id:id,...data,createdAt:now}})}
    catch(error){
      const concurrent=await read()
      if(concurrent)return result(concurrent)
      throw error
    }
  }
  return result(data)
}
module.exports={handle}
