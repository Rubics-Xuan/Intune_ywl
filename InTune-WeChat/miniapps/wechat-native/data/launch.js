// Two independent demo sessions. A shared cover or a referral never grants access.
const depositFen=1990
const feature={
  id:'bar26',theme:'bar',short:'酒吧',title:'年末下班酒局',city:'北京',publicGuestIds:[],area:'东四',place:'低调唱片吧',
  day:'周五',time:'12月25日 19:30',date:'12.25',hours:'19:30–23:00',
  start:Date.parse('2026-12-25T19:30:00+08:00'),end:Date.parse('2026-12-25T23:00:00+08:00'),
  photo:'/assets/bar-night.jpg',tags:['音乐','创作'],depositFen,fee:depositFen/100,capacity:30,taken:18,includes:'凭票 8 折 · 饮品另付',
  cover:{tone:'amber',label:'东四黑胶夜',lines:['After','Hours']},
  opening:'如果要给今晚选一首歌，你会放哪首？',tagline:'今晚，遇见平时碰不到的人。',
  intro:'听张黑胶，和邻座聊聊喜欢的歌。一个人来也好，不用轮流自我介绍。喝什么自己选，也有无酒精饮品。',
  host:'进门右手边的唱片架旁，找拿着橙色票夹的主理人。'
}
const encore={
  id:'spa26',theme:'spa',short:'汤泉',title:'泡汤放空局',city:'北京',publicGuestIds:[],area:'望京',place:'栖雾汤泉',
  day:'周六',time:'12月26日 15:00',date:'12.26',hours:'15:00–21:00',
  start:Date.parse('2026-12-26T15:00:00+08:00'),end:Date.parse('2026-12-26T21:00:00+08:00'),
  photo:'/assets/spa-night.jpg',tags:['阅读','旅行','咖啡'],fee:399,capacity:14,taken:9,includes:'浴资与茶歇',
  cover:{tone:'jade',label:'望京冬日汤泉',lines:['Soak','It In']},
  opening:'想给自己留一个不看手机的下午。',tagline:'泡完汤，围着茶桌慢慢聊。',
  intro:'在公共休息区碰面，喝茶、聊天，想泡汤就去。带好换洗衣物，泡汤区请勿拍照。',
  host:'先在一楼前台旁的茶桌集合，主理人会分发手牌。'
}
// Separate IDs keep the first two nights' deposits and photo grants isolated.
const off={
  id:'off26',theme:'bistro',onsite:true,short:'餐吧',title:'下班快乐',city:'北京',publicGuestIds:[],area:'三里屯',place:'Brunch 餐吧（示例）',
  day:'周五',time:'12月25日 18:00',date:'12.25',hours:'18:00–21:00',
  start:Date.parse('2026-12-25T18:00:00+08:00'),end:Date.parse('2026-12-25T21:00:00+08:00'),
  photo:'/assets/bar-night.jpg',tags:['音乐','摄影','创作'],fee:149,capacity:30,taken:18,includes:'餐吧套餐 · 含第一杯指定饮品',
  cover:{tone:'amber',label:'下班快乐',lines:['Off','Duty']},
  opening:'想给今天的下班路配一首什么歌？',tagline:'Back to Human',
  intro:'没有主理人，也不用轮流自我介绍。到店扫桌上二维码签到，领取桌号和 4 位同频码，第一杯已含在套餐里（可选无酒精）。按九宫格题目找到同场朋友，当面交换同频码点亮格子：任意连成一线再请你喝第二杯，九格全满得下次双人同行券。',
  host:'凭入场记录到店，扫桌面二维码签到领同频码，向吧台出示「到店礼」领取第一杯。',
  tables:['窗边 01 桌','唱片 02 桌','长廊 03 桌','吧台 04 桌'],
  perks:[{item:'指定饮品一杯',terms:'已含在套餐 · 吧台领取，可选无酒精'},{item:'第二杯指定饮品',terms:'任意连线解锁 · 吧台领取，可选无酒精'},{item:'Plus 大奖 · 双人同行券',terms:'九格全满专属 · 下次两人同行一人免单'}]
}
const tea={
  id:'tea26',theme:'tea',onsite:true,short:'茶馆',title:'茶间漫游',city:'北京',publicGuestIds:[],area:'什刹海',place:'湖畔茶馆（示例）',
  day:'周六',time:'12月26日 15:00',date:'12.26',hours:'15:00–18:00',
  start:Date.parse('2026-12-26T15:00:00+08:00'),end:Date.parse('2026-12-26T18:00:00+08:00'),
  photo:'/assets/tea-room.jpg',tags:['旅行','阅读','咖啡'],fee:199,capacity:12,taken:8,includes:'茶席套餐 · 含茶饮与当季茶点',
  cover:{tone:'jade',label:'围炉喝茶',lines:['Slow','Tea']},
  opening:'想带哪本书来交换？',tagline:'Back to Human',
  intro:'没有主理人，一壶热茶慢慢认识新朋友。到店扫桌上二维码签到，领取茶席桌号和 4 位同频码，当季茶点已含在茶席套餐里。按九宫格题目找到同场茶友，当面交换同频码点亮格子：任意连成一线得随行茶包一份，九格全满得 Plus 茶礼。',
  host:'凭入场记录到店，扫桌面二维码签到领同频码，向店员出示「到店礼」领取当季茶点。',
  tables:['听雨 01 桌','临窗 02 桌','望湖 03 桌'],
  perks:[{item:'当季茶点一碟',terms:'茶席 · 凭名牌领取'},{item:'随行茶包一份',terms:'前台 · 任意连线解锁'},{item:'Plus 茶礼一份',terms:'前台 · 九格全满专属'}]
}
const live=[off,tea],previous=[feature,encore]
const series=live.concat(previous)
function sessions(e){return e?.onsite?live:previous}
function isLaunch(e){return series.some(item=>item.id===e?.id)}
function active(e=feature){return Date.now()<e.end}
function current(s){
  return series.find(e=>e.id===s.currentEvent && active(e)) || live.find(e=>active(e))
}
function canShow(s,e){return (e.onsite&&active(e))||!!s.applications[e.id]}
function source(s,e){return s.campaigns?.[e.id]}
function stage(s,e,key,via){
  if(!isLaunch(e))return
  if(!s.campaigns)s.campaigns={}
  if(!source(s,e)){
    const ref=/^r[a-z0-9]{12}$/.test(via||'')&&via!==s.outgoing?.[e.id]?via:''
    const ch=!ref&&/^(mp|kol|partner)_[a-z0-9-]{1,20}$/.test(via||'')?via:''
    s.campaigns[e.id]={source:ref?'friend':via==='host'?'host':ch?'channel':'home',ref,channel:ch}
  }
  const row=source(s,e)
  if(!row[key])row[key]=Date.now()
}
function nextSame(e){
  return series.filter(x=>x.id!==e?.id&&x.theme===e?.theme&&x.city===e?.city&&active(x)).sort((a,b)=>a.start-b.start)[0]||null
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
  return {title:(e.onsite?'':'年末下班 · ')+e.date+' '+e.title+'，一起去吗？',imageUrl:e.photo,
    path:'/pages/event/index?id='+e.id+'&via='+s.outgoing[e.id]}
}
module.exports={feature,encore,series,sessions,live,current,source,canShow,isLaunch,active,stage,start,share,nextSame}
