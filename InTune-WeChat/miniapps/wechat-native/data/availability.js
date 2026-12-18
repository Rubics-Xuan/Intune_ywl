const {atTime}=require('./outings')
// Opt-in meeting city for this sample week, separate from profile residence.
// Only the overlap is shown. Neither party receives the other's calendar.
const week={
  '北京':{'1':'六日','5':'日','8':'日','10':'六日','14':'六日','17':'六','18':'六日'},
  '上海':{'2':'日','3':'六日','4':'六日','6':'六日','9':'六','13':'六'},
  '深圳':{'7':'六日','11':'日','12':'六日','15':'六','16':'六日'}
}
function slots(id) {
  if(/^(bar|spa|off|tea)26-/.test(id))return {'周六':['10:00','15:00','17:00','19:00'],'周日':['15:00','17:00','19:00']}
  const city=Object.keys(week).find(c=>week[c][id])
  const days=city?week[city][id]:''
  const result={}
  if(days.includes('六'))result['周六']=['10:00','15:00','17:00']
  if(days.includes('日'))result['周日']=id==='1'?['17:00']:['15:00','16:00','17:00']
  return result
}
function pool(people,state,intent={}){
  const available=week[state.city]||{}
  const rank=p=>8*Number(!!intent.topic&&p.tags.includes(intent.topic))+
    4*Number(state.photoPreference&&p.tags.includes('摄影'))+2*Number(p.tags.includes(state.interest))
  const fits=id=>Object.entries(slots(id)).some(([day,times])=>
    (!intent.day||intent.day===day)&&times.some(time=>atTime({time},intent)))
  return people.filter(p=>available[p.id] && fits(p.id) &&
    !state.blocked?.[p.id] && (!state.dateCard?.seeks||p.gender===state.dateCard.seeks)
  ).sort((a,b)=>rank(b)-rank(a)).map(p=>({...p,area:state.city+' · '+(intent.day||
    (available[p.id]==='六日'?'周末':'周'+available[p.id]))+'可见面'}))
}
module.exports={pool,slots}
