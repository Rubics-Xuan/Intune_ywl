// Local fixtures. Keep the attendee directory separate from the public explore deck.
// Each row is a voluntary card, not a proxy for the total number of tickets.
const launch=require('./launch')
const booking=require('./booking')
const {people}=require('./catalog')
const {topicIn}=require('./outings')
const sets={
  // Last two flags opt into this session's photo and the on-site matcher, respectively.
  off26:[
    [5,'Leo','软件工程师','科技 音乐','白天写代码，晚上在小乐队打鼓。','哪首歌一响，你就觉得下班了？',false,true],
    [9,'晚晴','杂志编辑','摄影 旅行','拍完一卷胶片再回家，每次都绕路。','你有一张舍不得删的照片吗？',true,true],
    [13,'见川','建筑师','散步 摄影','喜欢绕远路，找胡同里还亮灯的小店。','你走过最有趣的夜路是哪条？',false,true],
    [6,'小屿','交互设计','咖啡 科技','给独立咖啡店画地图，刚攒够二十家。','想给我的地图加一个坐标吗？',false,true],
    [7,'柚子','字幕译者','阅读 创作','想把喜欢的电影台词做成冰箱贴。','最近有什么电影让你想二刷？',false,true],
    [16,'舟舟','音乐老师','音乐 散步','把学生课间哼的旋律编成了一首歌。','你小时候最爱哼哪首歌？',true,true],
    [8,'栗栗','陶艺师','创作 咖啡','给朋友捏了一套怎么放都不倒的茶杯。','你喜欢怎样的杯子？',false,false]
  ],
  tea26:[
    [3,'小满','产品设计','咖啡 旅行','在大理拜师学泡茶，第一杯泡得像咖啡。','旅行时你喝过最特别的东西是什么？',false,true],
    [4,'阿远','纪录片剪辑','摄影 散步','夕阳落在茶汤里的时候，拍到了小月亮。','你见过最美的倒影在哪里？',true,true],
    [11,'丘丘','景观设计','散步 阅读','爱看旧地图，知道两棵藏在胡同里的古树。','散步时你会留意什么？',false,true],
    [15,'鹿鸣','独立开发','科技 创作','想做一个会把茶叶舒展过程画出来的时钟。','你最想让哪个瞬间慢下来？',false,true],
    [2,'南音','声音剪辑','音乐 旅行','采了一段山里的雨声，打算配着焙茶听。','你会带哪种声音回家？',false,true],
    [18,'安树','插画师','创作 摄影','画了十二只猫，打算做一套茶席垫。','如果请猫来喝茶，你想点哪一壶？',true,false]
  ],
  bar26:[
    [5,'Leo','AI 开发','科技 音乐','每天写代码，下班去听现场爵士。','你最想听哪首歌的现场版？'],
    [9,'Momo','品牌策划','摄影 旅行','出门带一卷胶片，喜欢老店的霓虹灯。','东四有哪块招牌最值得拍？',true],
    [13,'Ken','建筑设计','散步 旅行','看城市的方式，是提前两站下车。','附近哪条小路适合散步？'],
    [8,'莎莎','花艺师','创作 音乐','开了家花店，打烊后放黑胶。','你店里收工时会放什么歌？'],
    [6,'安迪','交互设计','咖啡 科技','正在做一张北京手冲地图。','最近发现了哪家小店？',true],
    [1,'阿禾','出版','阅读 摄影','收集有手写批注的旧书。','你见过最有趣的批注是什么？']
  ],
  spa26:[
    [3,'小满','产品设计','咖啡 旅行','刚从大理回来，想交换两家小店。','你最想再去哪家咖啡馆？'],
    [4,'阿远','纪录片剪辑','摄影 散步','在胡同里拍冬天的光。','昨天那场雪你拍到了吗？',true],
    [11,'丘丘','景观设计','散步 阅读','会在路边给每棵树认名字。','冬天怎么认出一棵树？'],
    [15,'小路','独立开发','科技 创作','最近在做个让人少看手机的小游戏。','你的小游戏玩一局要多久？'],
    [2,'南音','声音剪辑','音乐 旅行','用声音记录旅途，最喜欢山里的雨。','你录过冬天的风声吗？'],
    [17,'远山','工业设计','创作 阅读','在家修旧椅子，出门看新展。','最近有什么有意思的展？',true]
  ]
}
function roster(e){
  return (sets[e?.id]||[]).map(([n,name,job,topics,story,opener,open,here],i)=>{
    const base=people.find(p=>p.id===String(n))
    const face=e.onsite?base.face:n===3?'/assets/10.jpg':n===4?'/assets/16.jpg':base.face
    const quote=e.onsite?(i%2?'好呀，我也想听听你的故事。':'好呀，那我们当面聊？'):
      (i%2?'好呀！那天我打算早到一会儿。':'很高兴认识你！你也是一个人来吗？')
    return {id:e.id+'-'+n,eventId:e.id,name,job,story,opener,tags:topics.split(' '),open:!!open,here,
      incho:(e.id==='off26'&&({6:3,16:14})[n])||base.incho,
      face,age:base.age,area:e.city+' · '+e.area,photos:[],meeting:opener,quote}
  })
}
function access(s,e){
  if(!launch.isLaunch(e)||!s.adult||!s.registered||s.timeChanges?.[e.id]?.pending)return ''
  const state=s.applications[e.id]
  if(e.onsite&&(s.floor?.[e.id]?.ended||!launch.active(e)))return ''
  if(!['approved','arrived'].includes(state))return ''
  if(Date.now()>=e.end+(state==='arrived'?86400000:0))return ''
  if(booking.receipt(s,e.id))return 'full'
  return s.holds?.[e.id]>Date.now()?'preview':''
}
function matched(s,p){return s.threads[p.id]?.eventId===p.eventId&&!s.blocked?.[p.id]}
function contact(s,id){
  const e=launch.series.find(e=>e.id===s.threads[id]?.eventId)
  if(!e||s.blocked?.[id])return
  return roster(e).find(p=>p.id===id)
}
// A conversational detail from the guest's public line, distinct from the card itself.
const hooks={
  'bar26-5':'下班后的爵士现场','bar26-9':'东四最上镜的霓虹招牌','bar26-13':'值得早两站下车的小路',
  'bar26-8':'打烊前的最后一张唱片','bar26-6':'北京的手冲小店','bar26-1':'旧书里偶遇的手写批注',
  'spa26-3':'大理最想再去的小店','spa26-4':'胡同里冬天的光','spa26-11':'冬天怎么认出一棵树',
  'spa26-15':'最近做的小游戏','spa26-2':'旅途中录下的雨声','spa26-17':'藏在老椅子里的故事'
}
function cards(s,e,query=''){
  // Before payment, only the event's own topics are public, never roster fields.
  if(access(s,e)!=='full')return []
  const preferences=new Set([...(s.yearProfile?.topics||[]),s.interest])
  if(!/不喜欢|不感兴趣|不想/.test(s.bio||''))preferences.add(topicIn(s.bio))
  if(s.photoPreference)preferences.add('摄影')
  const topic=topicIn(query)||(/旅行|旅途|旅游/.test(query)?'旅行':'')
  const list=roster(e).filter(p=>!s.blocked?.[p.id]).map(p=>{
    const shared=p.tags.filter(t=>preferences.has(t))
    const common=shared[0]
    const hook=hooks[p.id]||p.tags[0]
    const linked=matched(s,p)
    const liked=!!s.circleLikes?.[e.id]?.[p.id]
    const photo=linked||p.open
    // Do not send private image paths or review data to the page.
    return {id:p.id,name:p.name,job:p.job,incho:p.incho,tags:p.tags,story:p.story,photo:photo?p.face:'',
      ...(e.onsite&&s.applications[e.id]==='arrived'&&launch.active(e)?{here:!!p.here,common:common||''}:{}),
      liked,linked,reason:(common?'你们都喜欢'+common+'。':'')+(e.onsite?p.opener:'聊聊'+hook+'？'),
      score:shared.length*4+(s.photoPreference&&p.tags.includes('摄影')?3:0)}
  }).sort((a,b)=>b.score-a.score)
  if(topic)list.sort((a,b)=>Number(b.tags.includes(topic))-Number(a.tags.includes(topic)))
  return list
}
function respond(s,e,id,action){
  if(access(s,e)!=='full'||s.blocked?.[id])return ''
  const p=roster(e).find(p=>p.id===id)
  if(!p||matched(s,p))return ''
  if(!s.circleLikes)s.circleLikes={}
  if(!s.circleLikes[e.id])s.circleLikes[e.id]={}
  const likes=s.circleLikes[e.id]
  if(action==='cancel'){delete likes[id];return 'removed'}
  if(action==='like'&&!likes[id]){
    likes[id]=true
    // Leo and Xiaoman have already opted in, regardless of the viewer's ranking.
    if(!['bar26-5','spa26-3','off26-5','tea26-3'].includes(id))return 'sent'
    action='return'
  }
  if(action!=='return'||!likes[id])return ''
  s.threads[id]={updated:Date.now(),messages:[],date:'',opener:p.opener,eventId:e.id}
  delete s.hidden[id]
  delete likes[id]
  launch.stage(s,e,'matched')
  return 'matched'
}
module.exports={access,contact,cards,respond}
