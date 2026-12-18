// Two independent demo sessions. A shared cover or a referral never grants access.
const depositFen=1990
const feature={
  id:'bar26',short:'酒吧',title:'年末下班酒局',city:'北京',publicGuestIds:[],area:'东四',place:'低调唱片吧',
  day:'周五',time:'12月25日 19:30',date:'12.25',hours:'19:30–23:00',
  start:Date.parse('2026-12-25T19:30:00+08:00'),end:Date.parse('2026-12-25T23:00:00+08:00'),
  photo:'/assets/bar-night.jpg',tags:['音乐','创作'],depositFen,fee:depositFen/100,capacity:30,taken:18,includes:'凭票 8 折 · 饮品另付',
  cover:{tone:'amber',label:'东四黑胶夜',lines:['After','Hours']},
  opening:'如果要给今晚选一首歌，你会放哪首？',tagline:'今晚，遇见平时碰不到的人。',
  intro:'听张黑胶，和邻座聊聊喜欢的歌。一个人来也好，不用轮流自我介绍。喝什么自己选，也有无酒精饮品。',
  host:'进门右手边的唱片架旁，找拿着橙色票夹的主理人。'
}
const encore={
  id:'spa26',short:'汤泉',title:'泡汤放空局',city:'北京',publicGuestIds:[],area:'望京',place:'栖雾汤泉',
  day:'周六',time:'12月26日 15:00',date:'12.26',hours:'15:00–21:00',
  start:Date.parse('2026-12-26T15:00:00+08:00'),end:Date.parse('2026-12-26T21:00:00+08:00'),
  photo:'/assets/spa-night.jpg',tags:['阅读','旅行','咖啡'],fee:399,capacity:14,taken:9,includes:'浴资与茶歇',
  cover:{tone:'jade',label:'望京冬日汤泉',lines:['Soak','It In']},
  opening:'想给自己留一个不看手机的下午。',tagline:'泡完汤，围着茶桌慢慢聊。',
  intro:'在公共休息区碰面，喝茶、聊天，想泡汤就去。带好换洗衣物，泡汤区请勿拍照。',
  host:'先在一楼前台旁的茶桌集合，主理人会分发手牌。'
}
const series=[feature,encore]
function isLaunch(e){return series.some(item=>item.id===e?.id)}
function active(e=feature){return Date.now()<e.end}
function current(s){
  return series.find(e=>e.id===s.currentEvent && active(e)) || series.find(e=>active(e))
}
function canShow(s,e){return active(e)||!!s.applications[e.id]}
function source(s,e){return s.campaigns?.[e.id]}
function stage(s,e,key,via){
  if(!isLaunch(e))return
  if(!s.campaigns)s.campaigns={}
  if(!source(s,e)){
    const ref=/^r[a-z0-9]{12}$/.test(via||'')&&via!==s.outgoing?.[e.id]?via:''
    s.campaigns[e.id]={source:ref?'friend':via==='host'?'host':'home',ref}
  }
  const row=source(s,e)
  if(!row[key])row[key]=Date.now()
}
function start(s,e){
  if(!isLaunch(e)||!active(e)||s.applications[e.id])return false
  stage(s,e,'opened','home')
  stage(s,e,'started')
  s.pendingEvent=e.id
  if(s.openingCard)s.openingCard.eventId=e.id
  return true
}
function share(s,e){
  s.outgoing=s.outgoing||{}
  if(!s.outgoing[e.id])s.outgoing[e.id]='r'+Array.from({length:12},()=>Math.floor(Math.random()*36).toString(36)).join('')
  return {title:'年末下班 · '+e.date+' '+e.title+'，一起去吗？',imageUrl:e.photo,
    path:'/pages/event/index?id='+e.id+'&via='+s.outgoing[e.id]}
}
module.exports={feature,encore,series,current,source,canShow,isLaunch,active,stage,start,share}
