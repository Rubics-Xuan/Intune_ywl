// On-device rehearsal. Only the public session cards participate in suggestions.
const launch=require('./launch')
const circle=require('./circle')

// Indices run left to right. Check-in owns the middle stamp.
const topics=['摄影','音乐','创作','科技','签到','旅行','阅读','咖啡','散步']
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
const menus={
  off26:[
    ['封面搭档','用桌上的东西，一起摆一张乐队封面照片。','和邻座各选一个今晚最上镜的角落。'],
    ['下班金曲','轮流哼三秒，猜猜对方的下班歌。','给刚进门的对方点一首歌。'],
    ['无名特调','替对方的饮料取个电影名。','一起画张只能用三笔的杯垫。'],
    ['一键下班','一起发明一个下班键，按下去会怎样？','设计一条今晚最想收到的系统通知。'],
    null,
    ['末班车','如果今晚的末班车哪儿都去，你们各去哪儿？','给对方推荐一座适合吃夜宵的城市。'],
    ['台词接龙','一人说一句，替隔壁空桌写段对白。','交换一句想印在杯垫上的台词。'],
    ['隐藏菜单','交换一家招牌比门还小的咖啡店。','各用一种饮料形容今天的心情。'],
    ['夜游地图','交换一条值得多走两站的夜游路线。','从门口出发，一人指路一人猜目的地。']
  ],
  tea26:[
    ['借个窗景','问同桌，哪张照片最想变成窗外的风景？','一起找找杯里的倒影，给它起个名字。'],
    ['听茶配乐','给这壶茶各选一首歌，交换听听。','一起静听三秒，说说听见的第一种声音。'],
    ['一杯一画','把茶叶当成云，猜猜对方看到了什么。','一人画枚茶标，一人替它起名。'],
    ['暂停一刻','如果茶凉前能暂停时间，你们各想做什么？','一起给茶壶设计一个奇怪的隐藏功能。'],
    null,
    ['一口远方','第一口让你们各自想起哪座城市？','交换一种只在旅途中喝过的味道。'],
    ['茶室短诗','一人说上句，一人接下句，题目是窗外。','交换一本适合配这壶茶的书。'],
    ['风味盲猜','各说一种和这壶茶味道相似的甜点。','替对方搭一份不存在的茶点。'],
    ['湖边漫步','沿着湖边走，各自最想在哪儿停一下？','用手指在桌上画一段周末散步路线。']
  ]
}
const tips=['不必真的拍照。','也可以一起听听四周。','不用纸笔。','不用真做出来。','','远到哪儿都行。','一句话就够了。','不用真的下单。','坐着聊就好。']

function visit(s,e){
  const row=s.floor?.[e?.id]
  if(!row||row.ended||!e.onsite||s.applications[e.id]!=='arrived'||!launch.active(e)||
    !row.pass||s.passes?.[e.id]!==row.pass||circle.access(s,e)!=='full')return null
  return row
}

// Read old two-round rehearsals without erasing the pending topic or reissuing a gift.
// The old save kept just the last pick. Its opposite represents the previous stamp.
function progress(row,e){
  if(row.boardState)return row.boardState
  const late=row.step>=2,tea=e.id==='tea26'
  const order=late?[tea?1:2,5,8,2,7]:[tea?5:1,0,1,3,6]
  const cell=order[row.pick]??order[0]
  const marks=late?[4,8-cell]:[4]
  if(row.step===3)marks.push(cell)
  return {marks,cell:row.step===1||row.step===2?cell:-1,alt:false}
}
function winning(marks){
  return lines.findIndex(line=>line.every(i=>marks.includes(i)))
}
function play(s,e,action,expectedStep,index){
  const row=visit(s,e)
  if(!row||String(row.step)!==String(expectedStep)||row.step===3)return false
  const {cell,marks,alt}=progress(row,e)
  const next={cell,marks,alt:false}
  if(!row.step){
    if(action!=='open')return false
    const tags=[...(s.yearProfile?.topics||[]),s.interest,e.id==='tea26'?'旅行':'音乐']
    next.cell=topics.indexOf(tags.find(t=>t!=='签到'&&topics.includes(t)))
    row.step=1
  }else if(action==='pick'){
    if(!/^[0-8]$/.test(String(index))||marks.includes(+index)||+index===cell)return false
    next.cell=+index
  }else if(action==='swap'){
    if(row.step===1)next.cell=cell===3?5:(cell+1)%9
    else next.alt=!alt
  }else if(action==='stamp'){
    if(marks.includes(cell)||index!==undefined&&String(index)!==String(cell))return false
    next.marks=marks.concat(cell)
    row.step=winning(next.marks)<0?2:3
    next.cell=row.step===2?8-cell:-1
  }else return false
  row.boardState=next
  return true
}

// Demo numbers are deliberately separate from entry and everyday member passes.
function gifts(row,e){
  let n=0
  for(const c of row.pass)n=(n*31+c.charCodeAt(0))%100000
  return ['welcome','bingo'].flatMap((kind,i)=>{
    const perk=e.perks?.[i]
    if(!perk?.item)return []
    const locked=i===1&&row.step!==3,used=!!row.used[kind]
    const code=locked||used?'':String((e.id==='off26'?1:3)+i)+String(n).padStart(5,'0')
    return [{kind,name:i?'Bingo 礼':'到店礼',item:perk.item,terms:perk.terms||'',locked,used,code}]
  })
}
function redeem(s,e,kind,code){
  const row=visit(s,e)
  if(!row||!code||!gifts(row,e).some(g=>g.kind===kind&&g.code===code))return false
  row.used[kind]=true
  return true
}

// Short bridges use only the voluntary line on each demo guest's card.
// The full question stays inside incho until the guest asks for help.
const hooks={
  'off26-5':'聊聊鼓手的下班歌单', 'off26-9':'从那卷胶片聊起',
  'off26-13':'交换一条夜逛路线', 'off26-6':'为咖啡地图添一站',
  'off26-7':'交换一句电影台词', 'off26-16':'一起哼一段儿时的歌',
  'tea26-3':'聊聊大理的第一杯茶', 'tea26-4':'一起找找杯中的倒影',
  'tea26-11':'一起翻翻胡同旧地图', 'tea26-15':'聊聊茶叶时钟的点子',
  'tea26-2':'听听山里的雨声'
}
function view(s,e){
  const row=visit(s,e)
  if(!row)return null
  const {num,name,title,table,step}=row
  const {marks,cell:selected,alt}=progress(row,e)
  const menu=menus[e.id],line=winning(marks)
  const board=topics.map((tag,index)=>{
    const marked=marks.includes(index)
    return {index,tag,label:menu[index]?.[0]||'已下班',marked,selected:index===selected,
      win:line>=0&&lines[line].includes(index),near:!marked&&line<0&&winning(marks.concat(index))>=0}
  })
  const tag=topics[selected]||'',label=board[selected]?.label||''
  const task=menu[selected]?.[alt?2:1]||'',hint=tips[selected]||''
  const guests=circle.cards(s,e).filter(p=>p.here)
  const people=guests.filter(p=>!p.liked&&!p.linked).map(p=>{
    const fit=p.tags.includes(tag)
    const shared=p.common?'你们都喜欢'+p.common+'，':fit?'这格聊'+tag+'，':''
    const why=shared+(hooks[p.id]||'从'+p.tags[0]+'聊起')+'？'
    return {...p,why,score:p.score+(fit?12:0)}
  }).sort((a,b)=>b.score-a.score)
  return {num,name,title,table,step,task,hint,board,selected,line,tag,label,
    gifts:gifts(row,e),people,count:guests.length}
}
module.exports={view,play,redeem}
