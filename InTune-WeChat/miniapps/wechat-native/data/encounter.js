// Local fixtures. Public teasers, attendance, post-event visibility and a
// reciprocal selection are four independent permissions in the live service.
const artwork = {
  lake:['相册','蓝色门牌','柳影落在车铃上','最后一格留给水面'],
  e0:['相册','第一盏路灯','桥洞的蓝调','沿岸的风'],
  e1:['歌单','星星落在耳机里','换面之前','无声的十五秒'],
  e2:['书签','把春天夹在第七页','下次翻到这一页','前门的雨'],
  e3:['灵感簿','十分钟沙漏','一键调色','窗边番茄钟'],
  e4:['相册','水边的猫','岸边倒影','柳树下的红伞'],
  e5:['相册','旧城霓虹','手写招牌','转角的字'],
  e6:['歌单','风的那一边','靠岸','天黑前散步'],
  booksh:['书单','长日将尽','冬牧场','夜航西飞'],
  soundbj:['歌单','车窗旁的夏天','雨过七点','在凌晨醒来'],
  coffeebj:['风味笔记','青柠与蜂蜜','烤过的坚果','黑巧克力'],
  booksz:['书单','看不见的城市','悉达多','一间自己的房间']
}
// Only simulated attendees who separately agreed to appear and quote their pick.
const optIns={lake:['14','18'],e0:['1','9'],e1:['2','5'],e2:['14','8'],e3:['15'],e4:['4','13'],
  e5:['15','9'],e6:['16','12'],booksh:['3','6'],soundbj:['5','10'],coffeebj:[],booksz:['11']}
const limit=24*3600000
function finish(s,event){
  if(!event || s.applications[event.id]!=='arrived' || s.recaps?.[event.id])return false
  s.recaps={...s.recaps,[event.id]:{ended:Date.now(),visible:false,picks:{},matches:{}}}
  return true
}
function attendees(s,event){
  const r=s.recaps?.[event.id]
  if(!s.adult || !r?.visible || Date.now()>=r.ended+limit || s.applications[event.id]!=='arrived')return []
  return (optIns[event.id]||[]).filter(id=>!s.blocked?.[id])
}
function recap(s,event,lookup){
  const r=s.recaps?.[event.id]
  if(!r || s.applications[event.id]!=='arrived')return null
  const [kind,...items]=artwork[event.id]||['回忆',event.title]
  const expired=Date.now()>=r.ended+limit
  const people=attendees(s,event).map(id=>{
    const p=lookup(id)
    return p && {id,name:p.name,incho:p.incho,work:items[optIns[event.id].indexOf(id)],picked:!!r.picks[id],matched:!!r.matches[id]}
  }).filter(Boolean)
  return {kind,items,expired,people,visible:!expired&&r.visible,saved:!!r.saved,
    available:!expired && (optIns[event.id]||[]).some(id=>!s.blocked?.[id])}
}
function update(s,event,action,id,lookup){
  const view=recap(s,event,lookup)
  if(!view)return false
  const r=s.recaps[event.id]
  if(action==='save'){r.saved=!r.saved;return true}
  if(action==='hide'){r.visible=false;r.picks={};return true}
  if(!s.adult || !view.available)return false
  if(action==='join'){r.visible=true;return true}
  const peer=view.people.find(p=>p.id===id)
  if(!peer || peer.matched)return false
  if(action==='pick'&&!peer.picked){r.picks[id]=true;return true}
  if(action==='undo'){delete r.picks[id];return true}
  // No peer-facing record is created until a second opt-in is simulated.
  if(action!=='reciprocate'||!peer.picked)return false
  r.matches[id]=true
  delete r.picks[id]
  const thread=s.threads[id]||(s.threads[id]={messages:[],date:''})
  thread.context={eventId:event.id,title:event.title,kind:view.kind,work:peer.work,area:event.area}
  thread.updated=Date.now()
  delete s.hidden[id]
  return true
}
module.exports={finish,recap,update}
