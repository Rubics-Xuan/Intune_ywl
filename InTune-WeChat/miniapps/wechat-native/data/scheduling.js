const {topicIn}=require('./outings')
const {slots}=require('./availability')
const districts=require('./places')
const areas=Object.values(districts).flatMap(c=>c.places.map(p=>p.district))
const clockDigits={'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'十一':11,'十二':12}
function parse(raw){
  const text=raw.replace(/(?:星期|礼拜)/g,'周').replace(/周天/g,'周日')
  const stop=/别再?帮我|不用再?帮|不用约|取消提议|先不约|下次吧|算了|别约|不约了/.test(text)
  let day='',topic='',period='',hour='',where='',negative=false,excluded='',excludedTopic=''
  for(const part of text.split(/[，,。！!？?；;]|但是|不过|改(?:成|到)|换(?:成|到)|还是|而是/)){
    const date=part.match(/(?:下|这)?周[一二三四五六日末]/)?.[0]?.replace(/^这/,'')||''
    const interest=topicIn(part)
    if(/不想|不能|没空|不去|不要|除外|别去|别约|不方便|不行|不是去|不拍|不听|别再|不喜欢|不感兴趣/.test(part)){
      negative=true
      if(date){excluded=date;if(day===date)day=''}
      if(interest && !/没空|不方便/.test(part))excludedTopic=interest
      continue
    }
    if(date && date!==excluded)day=date
    if(interest && interest!==excludedTopic)topic=interest
    const area=areas.find(a=>part.includes(a))
    if(area)where=area
    period=part.match(/上午|下午|傍晚|晚上|早上|中午/)?.[0]||period
    const clock=part.match(/(\d{1,2}|十一|十二|[一二两三四五六七八九十])(?:点(半)?|[:：](\d\d))/)
    if(clock){
      let h=Number(clock[1])||clockDigits[clock[1]]||0
      if(h<12 && (/下午|傍晚|晚上/.test(period)||(!period&&h<8)))h+=12
      hour=String(h).padStart(2,'0')+':'+(clock[2]?'30':clock[3]||'00')
    }
  }
  const explicit=/帮我约|对一下时间|约时间|碰时间|帮我问|问问.*时间/.test(text)
  const change=/改期|改到|改成|换到|换成|改时间|能不能改|地方不变|改(?:下)?周/.test(text)
  const ask=(!!(day||hour||period)&&/想去|想一起|一起|约|见面|有空|可以吗|拍照|街拍|一起去|看展|去哪|听歌/.test(text))
  return {stop,negative,excluded,excludedTopic,day,topic,period,hour,where,explicit,change,ask}
}
function choose(id,want){
  const free=slots(id)
  const dates=want.day && want.day!=='周末'?[want.day]:Object.keys(free)
  for(const day of dates){
    if(day===want.excluded)continue
    const options=free[day]||[]
    const time=options.find(t=>{
      if(want.hour)return t===want.hour
      if(/早上|上午/.test(want.period))return t<'12:00'
      if(want.period==='下午')return t>='13:00'&&t<'17:00'
      if(want.period==='傍晚')return t>='17:00'&&t<'19:00'
      if(want.period==='晚上')return t>='18:00'
      if(want.period==='中午')return t>='12:00'&&t<'13:00'
      return true
    })
    if(time)return {when:day+' '+time}
    if(!want.hour && want.period==='下午' && options.includes('17:00'))return {when:day+' 17:00',alternative:true}
  }
  return null
}
function line(t,who,text){t.messages.push({id:t.messages.length,who,text})}
function clear(t){
  t.date=t.confirmedAtMessage!=null?'confirmed':''
  delete t.needsPro
  delete t.askFirst
  delete t.want
  delete t.editKey
  delete t.prompt
  delete t.alternative
  delete t.accepted
  const last=t.trips?.[t.trips.length-1]
  if(last){t.where=last.where;t.when=last.when;t.date='confirmed'}
}
function trips(t){
  if(t.confirmedAtMessage!=null || t.date==='confirmed'&&!t.trips?.length){
    return (t.trips||[]).concat({when:t.when,where:t.where,after:t.confirmedAtMessage??t.messages.length,confirmedAt:t.confirmedAt||0})
  }
  return t.trips||[]
}
function migrate(t){
  t.trips=trips(t).map((v,i)=>v.key?v:{...v,key:'old'+i})
  delete t.confirmedAtMessage
  delete t.confirmedAt
}
function offer(s,t,id,request){
  if(!id || t.date==='mine'&&!request)return
  migrate(t)
  const want=request||t.want||{}
  t.want=want
  delete t.askFirst
  t.updated=Date.now()
  t.version=(t.version||0)+1
  delete t.accepted
  delete t.needsPro
  delete t.alternative
  t.date=''
  const slot=choose(id,want)
  if(!slot){
    t.prompt='没碰到合适的时间，换个时段？'
    return
  }
  if(!t.eventId && !s.pro && s.dateUses>0 && !t.editKey){
    t.needsPro=true
    delete t.prompt
    return
  }
  delete t.prompt
  t.date='offered';t.when=slot.when
  t.alternative=!!slot.alternative
  t.where=want.where||t.context?.area||(t.eventId?'北京':s.city)
  line(t,'agent','我来对一下你们的时间。')
  line(t,'peerAgent',slot.alternative?'下午赶不上，傍晚呢？':'可以提议'+slot.when+'。')
}
function respond(s,t,id,text){
  const q=parse(text)
  const pending=t.want||['mine','offered'].includes(t.date)
  const last=trips(t).slice(-1)[0]
  if(q.stop || q.negative&&!q.day || /取消约会|取消行程/.test(text)){
    clear(t)
    line(t,'agent',last?'不再提议。已确认的行程可在卡片里取消。':'好，这次先不安排。')
    return true
  }
  if(!q.explicit && !q.ask && !(q.change&&last) && !(pending&&(q.day||q.hour||q.where||q.period)))return false
  const old=t.want||{}
  if(q.change && last && !pending){
    migrate(t)
    t.editKey=t.trips[t.trips.length-1].key
  }
  const previous=t.trips?.find(v=>v.key===t.editKey)
  const day=q.day||old.day||previous?.when.split(' ')[0]||''
  const changedDay=day!==old.day
  const want={day,where:q.where||old.where||previous?.where||t.context?.area||(t.eventId?'北京':s.city),
    period:q.period||(!changedDay&&!q.hour?old.period:'')||'',
    hour:q.hour||(!changedDay&&!q.period?old.hour:'')||'',excluded:q.excluded}
  if((!want.hour&&!want.period&&day!=='周日'&&!q.explicit&&!q.change) || (q.change&&!q.day&&!q.hour&&!q.period)){
    t.want=want;t.date='';delete t.accepted;delete t.needsPro
    delete t.askFirst
    t.prompt=q.change?'想换到什么时候？':(day&&day!=='周末'?day:'周末')+'，上午还是下午？'
    return true
  }
  if(!t.eventId && !s.pro && s.dateUses>0 && !t.editKey && !q.explicit){
    delete t.needsPro
    t.want=want;t.prompt='要我帮忙对时间吗？';t.askFirst=true
    return true
  }
  offer(s,t,id,want)
  return true
}
function confirm(s,t,version,peer){
  if(!t || t.version!==version)return false
  if(!peer){
    if(t.date!=='offered')return false
    t.accepted=version;t.date='mine';t.updated=Date.now()
    return true
  }
  if(t.date!=='mine'||t.accepted!==version)return false
  migrate(t)
  const previous=t.trips.find(v=>v.key===t.editKey)
  if(t.editKey&&!previous)return false
  if(!t.eventId && !previous && s.dateUses>0&&!s.pro){clear(t);t.needsPro=true;return true}
  const trip={key:t.editKey||'v'+version,after:t.messages.length,where:t.where,when:t.when,confirmedAt:Date.now()}
  if(previous){
    if(previous.visit?.status==='booked')previous.visit.status='cancelled'
    t.trips=t.trips.filter(v=>v!==previous)
  }else if(!t.eventId)s.dateUses++
  t.trips.push(trip)
  clear(t);t.updated=Date.now()
  return true
}
function revise(t,key){
  migrate(t)
  const trip=t.trips.find(v=>v.key===key)
  if(!trip)return false
  clear(t)
  t.date='';t.editKey=key;t.want={where:trip.where}
  t.prompt='想改到什么时候？原行程先保留。'
  return true
}
function cancel(t,key){
  migrate(t)
  const trip=t.trips.find(v=>v.key===key)
  if(!trip)return false
  t.trips=t.trips.filter(v=>v!==trip)
  if(t.editKey===key || !t.want){t.date='';clear(t)}
  line(t,'agent',trip.when+' 的见面已取消。')
  t.updated=Date.now()
  return true
}
module.exports={parse,choose,offer,respond,confirm,clear,trips,revise,cancel}
