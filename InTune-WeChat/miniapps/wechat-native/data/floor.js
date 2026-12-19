// People Bingo: every cell is a person category solvable by at least one checked-in guest.
const launch=require('./launch')
const circle=require('./circle')
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
const artMap={摄影:'photo',音乐:'song',创作:'art',科技:'code',旅行:'trip',阅读:'book',咖啡:'cup',散步:'walk',看展:'art',徒步:'walk',探店:'cup',换歌单:'song',聊AI:'code',约咖啡:'cup'}
const defaultMe={school:'清华',home:'四川',field:'科技',mbti:'INFP',sign:'射手'}

function visit(s,e){
  const row=s.floor?.[e?.id]
  if(!row||row.ended||!e.onsite||s.applications[e.id]!=='arrived'||!launch.active(e)||
    !row.pass||s.passes?.[e.id]!==row.pass||circle.access(s,e)!=='full')return null
  return row
}
function pool(s,e){
  const me={...(s.bingoProfile?{school:'',home:'',field:'',mbti:'',sign:''}:defaultMe),...s.bingoProfile}
  const qp=s.quizProfile||{}
  const roster=e?circle.roster(e).filter(p=>p.here):[]
  const top=k=>{const c={};roster.forEach(p=>{if(p[k])c[p[k]]=(c[p[k]]||0)+1});return Object.keys(c).sort((a,b)=>c[b]-c[a])[0]||''}
  const sch=me.school||top('school'),home=me.home||top('home'),field=me.field||top('field')
  const mine=new Set([...(s.yearProfile?.topics||[]),s.interest,'摄影'])
  const tagRules='摄影 音乐 咖啡 散步 阅读 旅行 创作 科技'.split(' ').map(t=>({
    id:'t_'+t,label:'喜欢'+t,desc:'找到喜欢「'+t+'」的人',art:artMap[t],ok:p=>p.tags.includes(t),
    fact:p=>'TA 喜欢「'+t+'」',mine:mine.has(t)?1:0
  }))
  const personal=[
    sch&&{id:'school',label:me.school?'同校校友':sch+'校友',desc:me.school?'找到和你同校的校友':'找到毕业于「'+sch+'」的朋友',art:'book',ok:p=>p.school===sch,fact:p=>'TA 毕业于「'+p.school+'」',mine:1},
    home&&{id:'home',label:me.home?'同乡老乡':home+'老乡',desc:me.home?'找到你的同乡':'找到来自「'+home+'」的朋友',art:'trip',ok:p=>p.home===home,fact:p=>'TA 来自「'+p.home+'」',mine:1},
    field&&{id:'field',label:'同行伙伴',desc:'找到「'+field+'」同行',art:'code',ok:p=>p.field===field,fact:p=>'TA 在「'+p.field+'」行业工作',mine:0},
    me.mbti&&{id:'mbti',label:'同为'+me.mbti,desc:'找到同为 '+me.mbti+' 的人',art:'cup',ok:p=>p.mbti===me.mbti,fact:p=>'TA 的 MBTI 是「'+p.mbti+'」',mine:0},
    me.sign&&{id:'sign',label:'同星座',desc:'找到同为「'+me.sign+'」的人',art:'photo',ok:p=>p.sign===me.sign,fact:p=>'TA 是「'+p.sign+'」',mine:0}
  ].filter(Boolean)
  const myTags=new Set(qp.tags||[])
  const quizRules=[
    {id:'q_direct',label:'直球选手',desc:'找到喜欢就主动约的「直球选手」',art:'trip',ok:p=>p.quiz?.pace==='direct',fact:()=>'TA 也是直球选手',mine:qp.pace==='direct'?1:0},
    {id:'q_slow',label:'慢热观察',desc:'找到喜欢慢慢了解的「慢热型」朋友',art:'book',ok:p=>p.quiz?.pace==='slow',fact:()=>'TA 喜欢慢慢了解',mine:qp.pace==='slow'?1:0},
    {id:'q_go',label:'说走就走',desc:'找到周五晚上能「说走就走」的人',art:'walk',ok:p=>p.quiz?.energy==='go',fact:()=>'TA 续摊说走就走',mine:qp.energy==='go'?1:0},
    {id:'q_home',label:'规律早鸟',desc:'找到 12 点前睡觉的「规律早鸟」',art:'cup',ok:p=>p.quiz?.energy==='home',fact:()=>'TA 作息很规律',mine:qp.energy==='home'?1:0},
    {id:'q_tipsy',label:'微醺即停',desc:'找到喝酒「微醺即停」的朋友',art:'cup',ok:p=>p.quiz?.drink==='tipsy',fact:()=>'TA 喝酒也是微醺即停',mine:myTags.has('微醺即停')?1:0},
    {id:'q_indie',label:'独立摇滚',desc:'找到常听「独立 / 摇滚」的乐迷',art:'song',ok:p=>p.quiz?.music==='indie',fact:()=>'TA 爱听独立摇滚',mine:myTags.has('独立摇滚')?1:0},
    {id:'q_banter',label:'接梗搭子',desc:'找到能接住烂梗的「接梗搭子」',art:'art',ok:p=>p.quiz?.vibe==='banter',fact:()=>'TA 聊天超会接梗',mine:myTags.has('接梗搭子')?1:0},
    {id:'q_host',label:'组局达人',desc:'找到周末爱组局的「组局达人」',art:'photo',ok:p=>p.quiz?.vibe==='host',fact:()=>'TA 周末常组局',mine:myTags.has('组局达人')?1:0}
  ]
  const wantRules='看展:想找人看展 徒步:想周末徒步 探店:想找饭搭子 换歌单:想换歌单 聊AI:想聊AI 约咖啡:想约咖啡'.split(' ').map(row=>{
    const [w,label]=row.split(':')
    return {id:'w_'+w,label,desc:'找到「'+label+'」的朋友',art:artMap[w],ok:p=>p.want===w,fact:p=>'今晚想一起「'+w+'」',mine:0}
  })
  const fallback=[
    {id:'e',label:'外向 E 人',desc:'找到一位 E 人',art:'song',ok:p=>p.mbti?.[0]==='E',fact:p=>'TA 是外向的「'+p.mbti+'」',mine:0},
    {id:'i',label:'内敛 I 人',desc:'找到一位 I 人',art:'book',ok:p=>p.mbti?.[0]==='I',fact:p=>'TA 是内敛的「'+p.mbti+'」',mine:0}
  ]
  return [...personal,...tagRules,...quizRules,...wantRules,...fallback]
}
function rulesFor(s,e){
  const here=circle.roster(e).filter(p=>p.here&&!s.blocked?.[p.id])
  const valid=pool(s,e).filter(r=>here.some(p=>r.ok(p)))
  valid.sort((a,b)=>b.mine-a.mine)
  return valid.slice(0,9)
}
function ensure(s,e,row){
  row.solved=row.solved||{}
  if(!row.cells?.length){
    row.cells=rulesFor(s,e).map(r=>r.id)
    if(row.selected===undefined||row.selected<0)row.selected=0
  }
  const map={}
  for(const r of pool(s,e))map[r.id]=r
  return map
}
function codeOf(str){let n=0;for(const c of str)n=(n*31+c.charCodeAt(0))%9000;return String(1000+n)}
function marksOf(row){return Object.keys(row.solved||{}).map(Number)}
function winning(marks){return lines.findIndex(l=>l.every(i=>marks.includes(i)))}
function syncStep(row){
  const marks=marksOf(row),win=winning(marks)
  row.step=marks.length===9||win>=0?3:marks.length?2:Math.max(1,row.step||0)
  row.selected=[0,1,2,3,4,5,6,7,8].find(i=>!(i in row.solved))??-1
}
function gifts(row,e){
  let n=0
  for(const c of row.pass)n=(n*31+c.charCodeAt(0))%100000
  const marks=marksOf(row),win=winning(marks),full=marks.length===9
  const names='到店礼,Bingo 礼,Plus 大奖'.split(',')
  return [0,1,2].flatMap(i=>{
    const perk=e.perks?.[i]
    if(!perk?.item)return []
    const kind='welcome,bingo,plus'.split(',')[i]
    const locked=i===1?win<0:i===2?!full:false
    const used=!!row.used[kind]
    const code=locked||used?'':String((e.id==='off26'?1:3)+i)+String(n).padStart(5,'0')
    return [{kind,name:names[i],item:perk.item,terms:perk.terms||'',locked,used,code}]
  })
}
function view(s,e){
  const row=visit(s,e)
  if(!row)return null
  const map=ensure(s,e,row)
  const marks=marksOf(row),line=winning(marks),full=marks.length===9
  const guests=circle.cards(s,e).filter(p=>p.here)
  const board=(row.cells||[]).map((id,index)=>{
    const r=map[id]||{id,label:'自由认识',desc:'认识一位同场新朋友',art:'cup',fact:()=>''}
    const gid=row.solved?.[index]
    const full_p=gid?circle.roster(e).find(x=>x.id===gid):null
    const pal=full_p?{id:full_p.id,name:full_p.name,incho:full_p.incho}:null
    const unlock=full_p?{fact:r.fact?r.fact(full_p):'',story:full_p.story,opener:full_p.opener,photo:full_p.open||s.threads?.[gid]?full_p.face:''}:null
    return {index,label:r.label,desc:r.desc,art:r.art,marked:!!gid,unlock,
      selected:index===row.selected&&row.step>0&&!full,
      win:line>=0&&lines[line].includes(index),
      near:!gid&&line<0&&winning(marks.concat(index))>=0,pal}
  })
  const selected=board[row.selected]||null
  const candidates=guests.map(({id,name,job,incho})=>({id,name,job,incho}))
  const people=guests.filter(p=>!p.liked&&!p.linked).map(p=>({...p,why:p.common?'同爱 '+p.common:(p.tags?.slice(0,2).join(' · ')||'同场新朋友')}))
  const step=row.step===0?0:full||line>=0?3:marks.length?2:1
  return {num:row.num,code:codeOf(row.pass),name:row.name,title:row.title,table:row.table,step,full,line,
    solvedCount:marks.length,board,selected:row.step===0?-1:row.selected,
    label:selected?.label||'',desc:selected?.desc||'',task:selected?.desc||'',
    candidates,gifts:gifts(row,e),people,count:guests.length}
}
function play(s,e,action,step,index){
  const row=visit(s,e)
  if(!row||String(row.step)!==String(step))return false
  ensure(s,e,row)
  if(action==='open'&&row.step===0){row.step=1;row.selected=0;return true}
  if(action==='pick'&&row.step>0){
    if(!/^[0-8]$/.test(String(index))||index in row.solved)return false
    row.selected=+index
    return true
  }
  return false
}
function verify(s,e,index,guestId,code){
  const row=visit(s,e)
  if(!row||row.step===0)return ''
  const map=ensure(s,e,row)
  if(!/^[0-8]$/.test(String(index))||index in row.solved)return ''
  const p=circle.roster(e).find(x=>x.id===guestId)
  if(!p||!p.here||s.blocked?.[guestId])return ''
  if(String(code||'').trim()!==p.code)return 'badcode'
  const rule=map[row.cells[+index]]
  if(!rule||!rule.ok(p))return 'mismatch'
  const hadLine=winning(marksOf(row))>=0
  row.solved[+index]=guestId
  row.toasts={...row.toasts,[+index]:{id:guestId,label:rule.label}}
  if(!s.threads[guestId])s.threads[guestId]={updated:Date.now(),messages:[],date:'',opener:p.opener,eventId:e.id,viaCode:true}
  delete s.hidden?.[guestId]
  syncStep(row)
  const marks=marksOf(row)
  return marks.length===9?'full':!hadLine&&winning(marks)>=0?'bingo':'ok'
}
function redeem(s,e,kind,code){
  const row=visit(s,e)
  if(!row||!code||!gifts(row,e).some(g=>g.kind===kind&&g.code===code))return false
  row.used[kind]=true
  return true
}
module.exports={view,play,verify,redeem}
