// All credentials and redemptions here are local to this demonstration.
const shops=[
  {id:'bar26',area:'东四',name:'低调唱片吧',solo:'酒水 9 折',duo:'双人 8 折'},
  {id:'spa26',area:'望京',name:'栖雾汤泉',solo:'浴资 9 折',duo:'双人赠茶点与果盘'}
]
const find=id=>shops.find(p=>p.id===id)
function partner(t,trip){
  const direct=shops.find(p=>[p.name,p.area].includes(trip.where))
  if(direct)return direct
  if(trip.where==='北京')return find(t.eventId)||shops[0]
  if(['什刹海','前门','三里屯'].includes(trip.where))return shops[0]
  return trip.where==='酒仙桥'?shops[1]:null
}
function eligible(state,id,trip){
  return state.vip && trip?.key && trip.confirmedAt && !state.blocked?.[id]
}
function claimKey(id,trip){return 'duo:'+id+':'+trip.key}
function offer(state,id,trip){
  const t=state.threads[id]
  if(!t||!eligible(state,id,trip))return {}
  const shop=partner(t,trip)
  if(!shop)return {}
  const status=state.claims?.[claimKey(id,trip)]?'used':trip.visit?.status
  return {shop,status:status||''}
}
function visit(state,b,action){
  const trip=state.threads[b.peerId]?.trips?.find(x=>x.key===b.key&&x.confirmedAt===b.at)
  const {shop,status}=offer(state,b.peerId,trip)
  if(!shop||shop.id!==b.site||status==='used')return false
  if(action==='invite'&&!status)trip.visit={status:'invited'}
  else if(action==='accept'&&status==='invited')trip.visit.status='accepted'
  else if(action==='undo'&&(status==='invited'||status==='accepted'))delete trip.visit
  else return false
  return true
}
function pass(state,b,now=Date.now()){
  if(!state.vip||!b)return null
  const shop=find(b.site)
  if(!shop)return null
  let claim='solo:'+shop.id+':'+new Date(now+28800000).toISOString().slice(0,10)
  if(b.peerId){
    const trip=state.threads[b.peerId]?.trips?.find(x=>x.key===b.key&&x.confirmedAt===b.at)
    const {shop:current,status}=offer(state,b.peerId,trip)
    if(current?.id!==shop.id||!['accepted','used'].includes(status))return null
    claim=claimKey(b.peerId,trip)
  }
  let n=0
  for(const c of state.vip.number+':'+claim+':'+(b.at||0))n=(31*n+c.charCodeAt(0))%1000000
  const code=String((n+Math.floor(now/60000)*57419)%1000000).padStart(6,'0')
  return {shop,claim,code,used:!!state.claims?.[claim],seconds:60-Math.floor(now/1000)%60}
}
function redeem(state,b,code){
  const token=pass(state,b)
  if(!token||token.used||token.code!==code)return false
  state.claims={...state.claims,[token.claim]:Date.now()}
  return true
}
module.exports={shops,offer,visit,pass,redeem}
