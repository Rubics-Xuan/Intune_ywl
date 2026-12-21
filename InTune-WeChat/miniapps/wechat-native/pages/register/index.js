const cloudSignup=require('../../data/cloudSignup')
const cloudLive=require('../../data/cloudLive')
const quiz=require('../../data/quiz')
function quizState(ans,step=0,done=false){
  const q=quiz.flow(ans)[step]
  const quizQ=q?.options?{...q,options:q.options.map(o=>({...o,on:ans[q.id]===o.v}))}:q
  return {quizAns:ans,quizStep:step,quizDone:done,quizQ,
    quizInterests:quiz.interests.map(it=>({...it,on:(ans.interests||[]).includes(it.v)})),
    quizSubs:(ans.interests||[]).map(v=>{const it=quiz.interests.find(x=>x.v===v)
      return it?.sub?{parent:v,title:it.sub.title,opts:it.sub.opts.map(o=>({...o,on:ans['sub_'+v]===o.v}))}:null}).filter(Boolean),
    quizReady:quiz.interestsReady(ans),quizTags:done?quiz.tags(ans):[]}
}
const launch=require('../../data/launch')
const store = require('../../data/store')
const booking = require('../../data/booking')
const commit = require('../../data/render')
const entry = require('../../data/entry')
const {topicIn} = require('../../data/outings')

function featuredEvent(state){
  const draft=store.event(state.pendingEvent,state)
  if(launch.isLaunch(draft) && launch.active(draft))return draft
  const campaign=store.event(launch.current(state)?.id,state)
  if(campaign)return campaign
  const local=store.cityEvents(state)
  return local.find(e=>!state.applications[e.id] && !e.fee && booking.canApply(state,e))||local[0]||null
}
function invitation(first,s){
  if(!first)return null
  const status=store.admission(s,first),year=launch.isLaunch(first)
  const sessions=year?launch.sessions(first).map(row=>{
    const e=store.event(row.id,s)
    return {...e,status:store.admission(s,e)||(!launch.active(e)?'已结束':'')}
  }):[]
  const action=status?'查看'+first.short+'场 · '+status:!launch.active(first)?'查看活动':
    s.yearDrafts?.[first.id]?'继续报名':'申请'+first.short+'场'
  return {status,year,sessions,ended:year&&!launch.active(first),action:year?action:'查看活动',label:'同城活动',when:first.time}
}
function topicPills(selected){
  const icons=['photo','code','song','trip','book','walk','cup','art']
  return ['摄影','科技','音乐','旅行','阅读','散步','咖啡','创作'].map((label,i)=>({label,icon:icons[i],on:selected.includes(label)}))
}
const mbtis=' INFP ENFP INTJ ENTP INFJ ENFJ ISTJ ESTJ ISFJ ESFJ ISTP ESTP ISFP ESFP'.split(' ')
const signs=' 白羊 金牛 双子 巨蟹 狮子 处女 天秤 天蝎 射手 摩羯 水瓶 双鱼'.split(' ')
const wantPills='看展 徒步 探店 换歌单 聊AI 约咖啡'.split(' ')
function signFromDate(date){
  const m=Number(String(date).slice(5,7)),d=Number(String(date).slice(8,10))
  if(!m||!d)return 0
  const edge=[20,19,21,21,21,22,23,23,23,24,23,22]
  return d<edge[m-1]?m:m%12+1
}
const fieldOf=t=>/软件|开发|算法|AI|产品/i.test(t)?'科技':/设计|建筑|插画/.test(t)?'设计':/投资|金融/.test(t)?'金融':/编辑|媒体|录音/.test(t)?'媒体':'其他'

// Only use the guest's public intro and chosen interests for printed title ideas.
function badgeIdeas(bio,topics){
  const ideas=[]
  for(const text of [topics.join(' '),bio]){
    for(const [pattern,title] of [
      [/胶片|拍照|摄影|街拍/,'胶片散步家'],[/旅行|旅游|远足/,'周末出逃家'],
      [/音乐|歌|唱片|黑胶/,'歌单收藏家'],[/读|书/,'书店常客'],
      [/咖啡|手冲/,'业余咖啡师'],[/散步|骑行/,'街角探险家'],
      [/茶/,'泡茶学徒'],[/创作|写作|画画/,'灵感收集员'],[/科技|代码|AI/i,'好奇心玩家']
    ])if(pattern.test(text))ideas.push(title)
  }
  return Array.from(new Set([...ideas,'日落收藏家','夜宵侦探'])).slice(0,2)
}

function sampleIntro(event){
  if(event.onsite)return event.cover.tone==='jade'?'旅行回家后，喜欢泡壶茶整理照片。':'最近在用胶片机拍下班路上的小店。'
  return event.short==='酒吧'?'最近在收集黑胶唱片。':event.opening
}

const {moments,welcomeCards:allCards}=require('../../data/openings')
// Invitations keep their selected icebreaker. Ordinary launch opens just the event.
function welcomeCards(first,friend,key){
  if(!friend && launch.isLaunch(first))return [{key:'event',event:true}]
  return allCards(first,friend,key)
}

function openingProfile(d) {
  const roles=d.path==='bubbles'||d.edit ? [...new Set(d.roles.concat(d.custom.trim()).filter(Boolean))] : []
  const bio=d.path==='bubbles'?'':d.bio.trim()
  const text=[bio,...roles].join(' ')
  const interest=(d.path==='moment' && d.moments[d.scene]?.interest) ||
    topicIn(text)
  return {name:d.nick.trim(), bio, roles, persona:d.persona, interest}
}
const families = {
  'AI Founder':['产品经理','独立开发者'], '开发者':['前端工程师','算法工程师'],
  '创作者':['摄影师','插画师'], '设计师':['交互设计师','视觉设计师'],
  '投资人':['早期投资人','天使投资人'], '学生':['研究生','本科生']
}

function personaFor(text) {
  if (/摄影|胶片|拍照|街拍/.test(text)) return 4
  if (/创作|插画/.test(text)) return 10
  if (/旅行|旅游/.test(text)) return 8
  return 0
}

Page({
  data:{persona:0,mbtis,signs,wantPills,bpMbtiIdx:0,bpSignIdx:0,bpSchool:'',bpHome:'',bpWant:'',
    step:-1, path:'', edit:false, humanOn:false, cardIndex:0, scene:0, moments, roles:[], samples:[3,4,7,14],
    custom:'', bio:'', nick:'', photo:'', selfie:false, proof:false, kind:'学生',
    consent:false, error:'', flights:[], petPlaying:false, steps:[0,1,2,3]
  },
  async cloudRequest(e){
    if(this.disposed||!this.data.cloudTest||this.data.busy)return
    const submit=e==='submit'
    this.setData({busy:true,error:''})
    try{
      if(this.data.operator){
        const decision=e?.currentTarget?.dataset?.decision
        if(decision){
          await cloudSignup.request('review',{...this.data,decision})
          if(this.disposed)return
          this.setData({record:null,cloudLabel:'已处理'})
        }
        const {record}=await cloudSignup.request('next',this.data)
        if(!this.disposed)this.setData({record,busy:false,cloudLabel:record?'待审核':'暂无待审核申请'})
        return
      }
      const r=await cloudSignup.request(submit?'submit':'status',this.data)
      if(this.disposed)return
      const editable=!r.closed&&['none','revision'].includes(r.status)
      this.setData({busy:false,cloudPanel:!editable,usingSample:false,step:editable?1:-1,version:r.version,
        cloudLabel:r.closed&&['none','revision'].includes(r.status)?'报名已结束':cloudSignup.labels[r.status],
        nick:'',bio:'',photo:'',industry:'',profileLink:'',topics:[],picks:topicPills([]),adult:false,consent:false,
        badgeTitle:'',badgeIdeas:editable&&this.data.paper?badgeIdeas('',[]):[],persona:0,titleFocus:false,publicCard:false})
    }catch(err){
      if(!this.disposed)this.setData({record:null,busy:false,error:cloudSignup.errors[err.message]||'连接失败，请重试或查询进度'})
    }
  },
  onLoad(q = {}) {
    if(q.cloud==='1'){
      const event=launch.series.find(e=>e.id===q.event)||launch.feature
      this.setData({cloudTest:true,operator:q.review==='1',cloudPanel:true,seasonal:true,theme:'theme0',event,request:{total:event.fee},
        cloudLabel:q.review==='1'?'主理人审核':'云端报名联调',line:event.onsite?sampleIntro(event):event.opening,
        paper:!!event.onsite,record:null,badgeTitle:'',badgeIdeas:[],topics:[],picks:topicPills([]),industry:'',profileLink:''})
      return
    }
    const s=store.snapshot(), explicitEdit=q.edit==='1'
    this.root=getCurrentPages().length===1
    // Custom DevTools compile targets are isolated from real phone accounts.
    if(this.root&&store.inRehearsal()&&q.floorDemo&&!s.registered){
      const scene=launch.live.find(e=>e.id===q.floorDemo&&launch.active(e))
      if(scene){
        const guest={...s,registered:true,adult:true,name:'阿禾',avatar:'/assets/7.jpg',persona:4,
          bio:'下班后随身带一台胶片机。',interest:'摄影',roles:['设计'],
          proofs:{kind:'在职',selfie:'已通过',status:'已通过'},
          yearProfile:{industry:'设计',topics:['摄影','旅行'],reviewed:true},
          badgeTitles:{[scene.id]:'胶片散步家'}}
        if(booking.apply(guest,scene)&&booking.review(guest,scene,'approved')&&
          booking.checkout(guest,'ticket',scene,'微信支付')&&booking.arrive(guest,scene)){
          store.save(guest)
          this.setData({routing:true})
          this.reopen()
          return
        }
      }
    }
    // Keep a clean simulator build and explicit invitations independent of ticket recovery.
    if(this.root&&!q.event&&!q.invite&&!q.season&&!q.preview&&!explicitEdit&&!store.inRehearsal()&&s.registered){
      const tickets=launch.live.filter(e=>launch.active(e)&&['approved','arrived'].includes(s.applications[e.id])&&booking.receipt(s,e.id))
      const resume=tickets.find(e=>e.id===s.currentEvent)||tickets.find(e=>s.applications[e.id]==='arrived')||tickets[0]
      if(resume){
        s.currentEvent=resume.id;s.openCircle=true
        store.save(s)
        this.setData({routing:true})
        this.reopen()
        return
      }
    }
    this.preview=q.preview==='1'
    const previous=getCurrentPages().slice(-2,-1)[0]?.route
    this.fromEvent=!!q.event&&previous==='pages/event/index'
    this.fromWorld=launch.isLaunch({id:q.event})&&previous==='pages/world/index'
    const welcome=entry.welcomeFirst() && !this.preview && !explicitEdit && (this.root || !!q.invite || (!!q.event && !this.fromEvent && !this.fromWorld))
    const returning=welcome && !!s.registered
    const edit=explicitEdit || returning
    const draft=!edit && !this.preview && !s.registered ? s.openingCard : null
    const friendEntry=!this.preview && !explicitEdit && !q.event && booking.invitation(q.invite)==='member'
    // A general invitation must never silently resume a different event.
    const pending=!friendEntry && !this.preview && !explicitEdit && (s.pendingEvent || draft?.eventId)
    const event=store.event(q.event || (launch.isLaunch({id:pending})?'':pending),s) || null
    const standalone=!this.preview && !explicitEdit && !this.fromEvent
    const first=standalone && (event || ((this.root || q.invite || q.season==='1') && featuredEvent(s)))
    const deck=welcomeCards(first,friendEntry,q.moment)
    const suggestedScene=event ? moments.findIndex(m=>event.tags.includes(m.interest)) : 0
    const embedded=q.invite && !this.preview ? booking.accept(s,q.invite,event) : false
    if(embedded)store.save(s)
    if(!welcome && !edit && !this.preview && !launch.isLaunch(event) && (s.registered && (this.root || q.invite) || this.root && !event && !q.invite && !draft && s.browsed)){
      this.setData({routing:true,persona:s.persona,event,theme:store.theme(s)})
      this.reopen()
      return
    }
    const proofOnly=explicitEdit && q.proof==='1' && !!s.avatar
    const draftStep=draft && !welcome && !friendEntry ? (draft.step ?? 2) : -1
    const savedScene=returning?moments.findIndex(m=>m.lines.join('')===s.bio):-1
    this.setData({
      returning,friendEntry,deck,showDeck:!event && !!(first || friendEntry),poster:invitation(first,s), firstState:first?store.admission(s,first):'', first:first||null, cities:store.cities, canResumeDraft:!!((welcome||friendEntry) && draft),
      canChooseAvatar:!!wx.canIUse?.('button.open-type.chooseAvatar'),rootEntry:this.root, preview:this.preview, localDemo:!cloudLive.enabled(), theme:store.theme(s), event, edit, invited:!this.preview && (!!s.invited || !!s.eventInvites?.[event?.id]),
      inviteError:q.invite&&!embedded?'这张邀请卡未能识别，可重新输入。':'', inviteOpen:!!q.invite&&!embedded,
      canKeepOpening:edit && !!(s.bio || s.roles.length),
      nick:edit?s.name:draft?.nick ?? (draft?s.name:''), bio:edit?s.bio:draft?.bio ?? (draft?s.bio:''),
      roles:edit?s.roles:draft?.roles ?? (draft?s.roles:[]), custom:draft?.custom||'',
      persona:edit?s.persona:draft?.persona ?? (draft?s.persona:0), photo:edit?(s.avatar||''):draft?.photo||'',
      kind:edit?(s.proofs.kind||'学生'):draft?.kind||'学生', selfie:edit&&s.proofs.selfie?'已提交':false,
      proof:edit&&s.proofs.status?'已提交':false, consent:!!(edit&&s.proofs.status),
      step:proofOnly?3:draftStep,
      path:proofOnly?(s.bio?'note':'bubbles'):draftStep>=0?draft.path:'',
      scene:draft?.scene ?? (event?Math.max(0,suggestedScene):Math.max(0,savedScene))
    })
    if(explicitEdit && !event && s.yearProfile?.reviewed && !this.preview){this.editMember();return}
    if(!this.preview&&launch.isLaunch(event)){
      if(!launch.active(event)||s.applications[event.id]&&(!explicitEdit||!['revision','pending'].includes(s.applications[event.id]))){this.done();return}
      this.beginLaunch(event.id,explicitEdit);return
    }
    this.bubbles()
  },
  scan(){require('../../data/codes').scan()},
  selectSession(e){
    const s=store.snapshot(),first=store.event(e.currentTarget.dataset.id,s)
    if(this.data.step!==-1 || !launch.isLaunch(first))return
    this.setData({first,poster:invitation(first,s),firstState:store.admission(s,first)})
  },
  firstAction(){
    const {first,step}=this.data
    if(step!==-1||!first||this.data.loginOpen)return
    const s=store.snapshot()
    if(!launch.isLaunch(first)||!launch.active(first)||s.applications[first.id])this.firstSheet()
    else this.beginLaunch(first.id)
  },
  firstSheet(){
    const first=this.data.first
    if(!first)return
    if(this.data.firstState || launch.isLaunch(first)){
      wx.navigateTo({url:'/pages/event/index?id='+first.id+'&via=home'})
      return
    }
    this.showCity(first.city,first.id)
  },
  openSession(e){
    const id=e.currentTarget.dataset.id
    if(!id||!store.event(id))return
    wx.navigateTo({url:'/pages/event/index?id='+id+'&via=home'})
  },
  toggleHuman(){
    this.setData({humanOn:!this.data.humanOn})
    wx.vibrateShort?.({type:'light',fail(){}})
  },
  editMember(){
    this.beginLaunch(launch.feature.id,true,true)
  },
  editYear(){this.setData({step:1,error:''})},
  closeLogin(){
    if(!this.data.loginOpen)return
    this.setData({loginOpen:false})
    if(this.fromWorld)wx.navigateBack()
    else if(this.fromEvent)this.done()
  },
  confirmLogin(){
    if(!this.data.loginOpen)return
    this.setData({loginOpen:false})
    this.startYear(this.data.loginId,this.loginEdit)
  },
  beginLaunch(id,editing=false,profileOnly=false){
    const s=store.snapshot()
    if(s.registered || profileOnly){this.startYear(id,editing,profileOnly);return}
    const first=store.event(id,s)
    if(!first)return
    this.loginEdit=editing
    const backdrop=this.data.showDeck?{}:{
      step:-1,first,showDeck:true,deck:welcomeCards(first,false),poster:invitation(first,s)}
    this.setData({...backdrop,loginOpen:true,loginId:id})
  },
  startYear(id,editing=false,profileOnly=false){
    const s=store.snapshot(),event=profileOnly?launch.current(s)||launch.feature:store.event(id,s)
    if(!launch.isLaunch(event))return
    if(!profileOnly&&!s.applications[id]&&!launch.start(s,event)){this.done();return}
    const ready=booking.ready(s,event)
    const review=profileOnly?'':s.applications[id]
    const fix=editing||review==='revision'||review==='pending'
    const pending=profileOnly?null:s.yearDrafts?.[id], old=s.openingCard
    const draft=pending || (!s.registered ? old : null)
    const topics=pending?.topics||s.yearProfile?.topics||[]
    const reuse=ready&&review!=='revision'
    const industry=pending?.industry??s.yearProfile?.industry??s.roles[0]??''
    const step=reuse&&!fix&&!pending?4:Math.min(pending?.step||1,reuse?3:2)
    const nick=draft?.nick??(s.registered?s.name:'')
    const bio=draft?.bio??s.bio
    const photo=draft?.photo??s.avatar??''
    const paper=!!event.onsite&&!this.data.cloudTest
    const badgeTitle=pending?.badgeTitle??(!profileOnly?s.badgeTitles?.[id]:null)??s.yearProfile?.badgeTitle??''
    const bp=pending?.bp||s.bingoProfile||(!cloudLive.enabled()&&store.mode()!=='empty'?{school:'清华',home:'四川',mbti:'INFP',sign:'射手',want:'看展'}:{})
    // Keep private verification input off disk, including while resuming drafts.
    this.manualLink=''
    this.savedOpening={nick:this.data.nick,bio:this.data.bio,photo:this.data.photo,persona:this.data.persona,
      consent:this.data.consent,proof:this.data.proof,selfie:this.data.selfie}
    this.setData({showExit:this.root,event,profileOnly,first:event,firstOpen:false,seasonal:true,showDeck:false,error:'',step,
      bpSchool:bp.school||'',bpHome:bp.home||'',bpMbtiIdx:Math.max(0,mbtis.indexOf(bp.mbti||'')),bpSignIdx:Math.max(0,signs.indexOf(bp.sign||'')),bpWant:bp.want||'',
      paper,badgeTitle,badgeIdeas:paper?badgeIdeas(bio,topics):[],publicCard:paper&&step===3&&!profileOnly,titleFocus:false,
      line:sampleIntro(event),
      usingSample:false,writing:false,nick,bio,industry,photo,topics,picks:topicPills(topics),persona:pending?.persona??s.persona,
      profileLink:'',reuse:reuse?s.yearProfile.industry:'',adult:reuse,consent:reuse&&photo===s.avatar,
      eventPhoto:pending?.eventPhoto??!!s.eventPhotos?.[id],request:booking.price(s,event),review:review||'',
      manualBio:false,bonusOpen:false,customWant:pending?.customWant??s.bingoProfile?.customWant??'',
      genderIdx:['女','男'].indexOf(s.dateCard?.gender||''),seeksIdx:['女','男','不限'].indexOf(s.dateCard?.seeks||''),
      birthDate:s.dateCard?.birthDate||'',birthYear:s.dateCard?.birthYear||'',
      ...quizState(pending?.quiz?.answers||s.quizProfile?.answers||{},0,!!(pending?.quiz?.done??s.quizProfile?.done))})
    if(!profileOnly&&!review)store.save(s)
    wx.pageScrollTo?.({scrollTop:0,duration:0})
  },
  saveYear(){
    const d=this.data
    if(d.cloudTest||d.profileOnly||this.applied||!d.seasonal||this.preview||d.step<1||d.step>4||d.step===4&&!this.changed)return
    const s=store.snapshot()
    const {nick,bio,industry,topics,photo,persona,eventPhoto}=d
    const draft={nick,bio,industry,topics,photo,persona,eventPhoto,step:d.step,customWant:d.customWant,birthDate:d.birthDate,
      bp:{school:d.bpSchool,home:d.bpHome,mbti:mbtis[d.bpMbtiIdx]||'',sign:signs[d.bpSignIdx]||'',want:d.bpWant,customWant:d.customWant}}
    if(d.paper)draft.badgeTitle=d.badgeTitle
    draft.quiz={answers:d.quizAns,done:d.quizDone}
    s.yearDrafts={...s.yearDrafts,[d.event.id]:draft}
    store.save(s)
  },
  yearBack(){
    const d=this.data
    if(d.step>1&&d.step<4){
      this.setData({step:d.step-1,error:'',writing:false,titleFocus:false})
      wx.pageScrollTo?.({scrollTop:0,duration:0})
      return
    }
    if(d.step<4)this.saveYear()
    if(this.fromWorld){wx.navigateBack();return}
    if(this.fromEvent||d.profileOnly){this.done();return}
    const s=store.snapshot()
    this.changed=false
    this.manualLink=''
    this.setData({...this.savedOpening,step:-1,event:null,seasonal:false,showDeck:true,poster:invitation(d.first,s),error:'',profileLink:'',request:null})
  },
  sampleLine(){
    const {line,paper,topics}=this.data
    this.setData({bio:line,error:'',...(paper?{badgeIdeas:badgeIdeas(line,topics)}:{})})
  },
  pickBadge(e){
    const label=e.currentTarget.dataset.label
    this.changed=true
    this.setData({badgeTitle:this.data.badgeTitle===label?'':label})
    this.playPet()
  },
  focusTitle(){this.setData({titleFocus:true})},
  blurTitle(){this.setData({titleFocus:false})},
  flipCard(){this.setData({publicCard:!this.data.publicCard})},
  nextField(){
    if(this.data.step===1||this.data.step===2&&!this.data.usingSample)this.setData({writing:true})
  },
  releaseField(){if(this.data.writing)this.setData({writing:false})},
  sampleLink(){
    const usingSample=!this.data.usingSample
    if(usingSample)this.manualLink=this.data.profileLink
    this.setData({usingSample,profileLink:usingSample?'https://www.xiaohongshu.com/user/profile/intune-demo':this.manualLink||'',
      writing:!usingSample,consent:false,error:''})
  },
  topic(e){
    const label=e.currentTarget.dataset.label,t=this.data.topics
    const topics=t.includes(label)?t.filter(x=>x!==label):t.concat(label)
    this.setData({topics,picks:topicPills(topics),error:'',persona:this.data.edit?this.data.persona:personaFor(topics.join(' ')),
      ...(this.data.paper?{badgeIdeas:badgeIdeas(this.data.bio,topics)}:{})})
  },
  pickBp(e){this.changed=true;this.setData({[e.currentTarget.dataset.k]:+e.detail.value})},
  pickBirth(e){
    const birthDate=e.detail.value
    this.changed=true
    this.setData({birthDate,birthYear:birthDate.slice(0,4),error:'',
      ...(!this.data.bpSignIdx?{bpSignIdx:signFromDate(birthDate)}:{})})
  },
  pickWant(e){const l=e.currentTarget.dataset.label;this.changed=true;this.setData({bpWant:this.data.bpWant===l?'':l})},
  visibility(e){
    this.changed=true
    this.setData({eventPhoto:e.currentTarget.dataset.mode==='event',publicCard:!!this.data.paper,error:''})
  },
  skipQuizToManual(){clearTimeout(this.quizTimer);this.setData({manualBio:true})},
  pickDating(e){const {k,v}=e.currentTarget.dataset;this.changed=true;this.setData({[k]:Number(v)})},
  toggleBonus(){this.setData({bonusOpen:!this.data.bonusOpen})},
  quickFloor(){
    if(cloudLive.enabled()){this.firstSheet();return}
    const scene=this.data.first?.onsite?this.data.first:launch.live[0]
    if(!scene||!launch.active(scene))return
    const s=store.snapshot()
    if(s.applications[scene.id]!=='arrived'){
      const guest={...s,registered:true,adult:true,name:s.name||'阿禾',bio:s.bio||'周五能说走就走的直球选手，喜欢小酌微醺即停。',avatar:s.avatar||'/assets/7.jpg',persona:s.persona||4,interest:'摄影',roles:['科技'],
        proofs:{kind:'在职',selfie:'已通过',status:'已通过'},
        yearProfile:{industry:'科技',topics:['摄影'],reviewed:true},
        bingoProfile:{school:'清华',home:'四川',field:'科技',mbti:'INFP',sign:'射手',want:'看展'},
        quizProfile:{intent:'serious',energy:'go',pace:'direct',follow:'direct2',tags:['认真恋爱','说走就走','直球主动'],interests:['小酌微醺'],done:true},
        badgeTitles:{[scene.id]:'下班同频人'},applications:{...s.applications,[scene.id]:''}}
      delete guest.applications[scene.id]
      if(!(booking.apply(guest,scene)&&booking.review(guest,scene,'approved')&&booking.checkout(guest,'ticket',scene,'微信支付')&&booking.arrive(guest,scene)))return
      store.save(guest)
    }
    const next=store.snapshot();next.currentEvent=scene.id;next.openCircle=true;store.save(next)
    wx.switchTab({url:'/pages/world/index'})
  },
  pickQuiz(e){
    const {qid,val}=e.currentTarget.dataset
    const step=this.data.quizStep
    this.setData(quizState(quiz.answer(this.data.quizAns,qid,val),step,false))
    clearTimeout(this.quizTimer)
    this.quizTimer=setTimeout(()=>{
      if(!this.disposed&&this.data.quizStep===step&&step<4)this.setData(quizState(this.data.quizAns,step+1,false))
    },220)
    this.quizTimer.unref?.()
  },
  toggleQuizInterest(e){this.setData(quizState(quiz.toggleInterest(this.data.quizAns,e.currentTarget.dataset.v),4,false))},
  pickQuizSub(e){const {parent,v}=e.currentTarget.dataset;this.setData(quizState({...this.data.quizAns,['sub_'+parent]:v},4,false))},
  backQuiz(){if(this.data.quizStep>0){clearTimeout(this.quizTimer);this.setData(quizState(this.data.quizAns,this.data.quizStep-1,false))}},
  resetQuiz(){clearTimeout(this.quizTimer);this.setData(quizState({},0,false))},
  finishQuiz(){
    if(!quiz.interestsReady(this.data.quizAns))return
    const d=quiz.derived(this.data.quizAns),topics=[...new Set([...this.data.topics,...d.topics])]
    this.changed=true
    this.setData({...quizState(this.data.quizAns,4,true),bio:d.bio,topics,picks:topicPills(topics),bpWant:d.want||this.data.bpWant,
      badgeIdeas:this.data.paper?badgeIdeas(d.bio,topics):this.data.badgeIdeas,error:''})
  },
  yearValid(last){
    const d=this.data
    let step=1,error=''
    if(!d.nick.trim())error='请填写化名'
    else if(last>=2){
      step=2
      if(d.genderIdx<0)error='请选择性别'
      else if(d.seeksIdx<0)error='请选择想认识谁'
      else if(!/^\d{4}-\d{2}-\d{2}$/.test(d.birthDate||''))error='请选择生日'
      else if(!d.bpSchool.trim())error='请填写毕业院校'
      else if(!d.topics.length)error='请至少选一项兴趣'
      else if(!d.industry.trim())error='请填写职业'
      else if((d.profileLink||((d.cloudTest||cloudLive.enabled())&&d.reuse!==d.industry.trim())) &&
        !/^https?:\/\/(?:(?:www|m|cn)\.)?(?:xiaohongshu\.com\/user\/profile|linkedin\.com\/in|maimai\.cn\/(?:profile|contact)|xhslink\.com)\/[a-z0-9._-]+(?:[/?#]\S*)?$/i.test(d.profileLink.trim()))error='请填有效主页链接，或选「用示例」'
      else if(last>=3){
        step=3
        if(!d.bio.trim())error='写一句自我介绍，或在第二步完成场景问答自动生成'
        else if(!d.photo)error='请选择照片'
        else if(!d.adult)error='仅限年满 18 岁者报名'
        else if(!d.consent)error='请确认核验授权'
      }
    }
    if(error)this.setData({error,step})
    return !error
  },
  submitYear(){
    const d=this.data
    if(this.applied){this.done();return}
    if(!this.yearValid(3))return
    if(d.cloudTest)return this.cloudRequest('submit')
    const s=store.snapshot(),e=store.event(d.event.id,s),id=d.event.id
    if(!d.profileOnly&&(!e||!launch.active(e)||(s.applications[id]||'')!==d.review)){
      this.done();return
    }
    const industry=d.industry.trim(),topics=d.topics
    if(!d.profileOnly&&!s.registered)launch.stage(s,e,'registered')
    // A different photo never inherits an earlier audience.
    if(s.avatar!==d.photo){s.eventPhotos={};delete s.yearDrafts}
    const kind=/在读|学生|研究生/.test(industry)?'学生':'在职'
    Object.assign(s,{name:d.nick.trim(),bio:d.bio.trim(),roles:[industry],adult:true,persona:d.persona,
      interest:topicIn(topics.join(' '))||topics[0],registered:true,avatar:d.photo,
      yearProfile:{industry,topics,reviewed:true,badgeTitle:d.paper?d.badgeTitle.trim():s.yearProfile?.badgeTitle||''},
      bingoProfile:{school:d.bpSchool.trim(),home:d.bpHome.trim(),field:fieldOf(industry),mbti:mbtis[d.bpMbtiIdx]||'',sign:signs[d.bpSignIdx]||'',want:d.bpWant,customWant:(d.customWant||'').trim()},
      quizProfile:d.quizDone?{...quiz.derived(d.quizAns),answers:d.quizAns,done:true}:s.quizProfile,
      dateCard:{...s.dateCard,gender:['女','男'][d.genderIdx]||'',seeks:['女','男','不限'][d.seeksIdx]||'',
        birthDate:d.birthDate||'',birthYear:(d.birthDate||'').slice(0,4),age:d.birthDate?String(2026-Number(d.birthDate.slice(0,4))):'',story:d.bio.trim()},
      proofs:{kind,selfie:'已通过',status:'已通过'}})
    if(s.identity?.label!==(kind==='学生'?'在读':'在职'))s.identity={label:kind==='学生'?'在读':'在职',visible:false}
    if(d.paper&&!d.profileOnly)s.badgeTitles={...s.badgeTitles,[id]:s.yearProfile.badgeTitle}
    if(!d.profileOnly){
      s.eventPhotos={...s.eventPhotos,[id]:d.eventPhoto}
      launch.stage(s,e,'verified')
      if(d.review==='revision')booking.review(s,e,'pending')
      else if(!d.review)booking.apply(s,e)
      if(s.applications[id]!=='pending'){this.setData({error:'申请状态已变化，请返回活动查看。'});return}
      if(s.yearDrafts)delete s.yearDrafts[id]
      if(s.pendingEvent===id)delete s.pendingEvent
    }
    delete s.openingCard
    store.save(s)
    cloudLive.saveProfileQuietly(s)
    this.applied=true
    this.manualLink=''
    this.setData({profileLink:''})
    this.done()
  },
  showCity(city,id){
    const s=store.snapshot()
    const choices=store.recommendedEvents(s,{city}).map(({event:e})=>({
      ...e,amount:booking.price(s,e).total,locked:!booking.canApply(s,e),status:store.admission(s,e)
    }))
    const selected=choices.find(e=>e.id===id)||choices[0]
    if(selected)this.setData({firstOpen:true,choices,selected,code:'',inviteError:''})
  },
  firstCity(e){this.showCity(e.currentTarget.dataset.city)},
  firstPick(e){this.showCity(this.data.selected.city,e.currentTarget.dataset.id)},
  closeFirst(){this.setData({firstOpen:false,inviteError:''})},
  clearFirst(){
    const s=store.snapshot()
    delete s.pendingEvent
    const draft=s.openingCard
    if(draft){
      draft.eventId=''
      if(draft.path==='moment'){
        const scene=moments.findIndex(m=>m.lines.join('')===draft.bio)
        if(scene<0)draft.path='note'
        draft.scene=Math.max(0,scene)
      }
    }
    store.save(s)
    const first=featuredEvent(s)
    this.setData({event:null,first,showDeck:!!first,canResumeDraft:!!s.openingCard,poster:invitation(first,s),firstState:first?store.admission(s,first):'',
      firstOpen:false,invited:!!s.invited,seasonal:false,scene:0,moments})
  },
  chooseFirst(){
    const s=store.snapshot(),event=store.event(this.data.selected?.id)
    if(!event || !this.data.firstOpen)return
    if(!booking.canApply(s,event) && !booking.accept(s,this.data.code,event)){
      this.setData({inviteError:'请核对这场活动的邀请口令。'});return
    }
    this.setData({firstOpen:false,first:event,event,showDeck:false,seasonal:false,firstState:store.admission(s,event),moments,invited:!!(s.invited||s.eventInvites?.[event.id]),
      scene:Math.max(0,moments.findIndex(m=>event.tags.includes(m.interest)))})
    if(launch.isLaunch(event)){this.beginLaunch(event.id);return}
    if(!s.applications[event.id])s.pendingEvent=event.id
    if(s.openingCard)s.openingCard.eventId=event.id
    store.save(s)
    if(s.applications[event.id] || booking.verified(s)){this.done();return}
    if(this.data.canResumeDraft)this.resumeDraft()
    else if(this.data.canKeepOpening)this.keepOpening()
  },
  onShow(){
    if(this.data.first && !this.preview){
      const s=store.snapshot()
      const first=store.event(this.data.first.id,s)||featuredEvent(s)
      commit(this,{first:first||null,poster:invitation(first,s),firstState:first?store.admission(s,first):''})
    }
  },
  reopen(){
    const fail=()=>this.setData({retry:true})
    if(this.data.event)wx.redirectTo({url:'/pages/event/index?id='+this.data.event.id,fail})
    else wx.switchTab({url:'/pages/world/index',fail})
  },
  saveDraft(){
    if(this.data.cloudTest)return
    const d=this.data
    if(d.seasonal){this.saveYear();return}
    if(this.preview || this.original || d.edit || d.routing || d.step<0 || d.step>=4)return
    const s=store.snapshot()
    if(s.registered)return
    const card={step:d.step,path:d.path,scene:d.scene,nick:d.nick,bio:d.bio,roles:d.roles,custom:d.custom,
      persona:d.persona,photo:d.photo,kind:d.kind,eventId:d.event?.id||''}
    if(JSON.stringify(s.openingCard)===JSON.stringify(card))return
    s.openingCard=card
    store.save(s)
  },
  resumeDraft(){
    const draft=store.snapshot().openingCard
    if(!this.data.canResumeDraft || !draft)return
    const scene=this.data.moments.findIndex(m=>m.lines.join('')===draft.bio)
    const path=draft.path==='moment' && scene<0?'note':draft.path||'note'
    let step=Math.min(3,Math.max(0,draft.step ?? 2))
    if(!draft.photo)step=Math.min(step,2)
    if(!draft.nick?.trim())step=Math.min(step,1)
    this.setData({step,path,scene:path==='moment'?scene:0,error:''})
    this.bubbles()
  },
  onHide(){this.stopFlight();this.saveDraft()},
  onUnload(){this.saveDraft();this.disposed=true;this.stopFlight();clearTimeout(this.petTimer);clearTimeout(this.quizTimer)},
  openInvite(){this.setData({companionOpen:false,inviteOpen:true,inviteError:''})},
  closeInvite(){this.setData({inviteOpen:false})},
  invitation(){
    const s=store.snapshot()
    if(!booking.accept(s,this.data.inviteText,this.data.event)){this.setData({inviteError:'没有认出这个口令，再核对一下。'});return}
    if(!this.preview)store.save(s)
    const patch={invited:true,inviteOpen:false,inviteError:''}
    if(!this.data.event && booking.invitation(this.data.inviteText)==='member'){
      Object.assign(patch,{friendEntry:true,showDeck:true,cardIndex:0,deck:welcomeCards(this.data.first,true)})
    }
    this.setData(patch)
  },
  playPet(){
    clearTimeout(this.petTimer)
    this.setData({petPlaying:true})
    this.petTimer=setTimeout(()=>this.setData({petPlaying:false}),720)
  },
  openCompanion(){this.playPet();this.setData({companionOpen:true})},
  closeCompanion(){this.setData({companionOpen:false})},
  swipeCard(e){this.selectCard(e.detail.current)},
  jumpCard(e){this.selectCard(Number(e.currentTarget.dataset.index))},
  selectCard(cardIndex){
    if(!this.data.deck[cardIndex]||this.data.cardIndex===cardIndex)return
    this.setData({cardIndex})
  },
  nextCard(){this.selectCard((this.data.cardIndex+1)%this.data.deck.length)},
  swipeMoment(e){this.setData({scene:e.detail.current})},
  nextMoment(){this.setData({scene:(this.data.scene+1)%this.data.moments.length})},
  pick(e){this.startMoment(Number(e.currentTarget.dataset.index))},
  startMoment(index){
    const m=this.data.moments[index]
    if(!m)return
    const bio=m.lines.join('')
    this.stopFlight()
    this.advance({scene:index,bio,path:'moment',persona:this.data.edit?this.data.persona:personaFor(bio),step:1,error:''})
  },
  keepOpening(){
    const s=store.snapshot()
    if(!this.data.event && s.yearProfile?.reviewed){this.editMember();return}
    if(!this.data.edit || !(s.bio || s.roles.length))return
    const original=this.data.moments.findIndex(m=>m.lines.join('')===s.bio)
    this.setData({bio:s.bio,roles:s.roles,custom:'',scene:Math.max(0,original),
      path:original>=0?'moment':s.bio?'note':'bubbles',step:1,error:''})
    this.bubbles()
  },
  choose(e){this.bubbles({companionOpen:false,path:e.currentTarget.dataset.path,step:0,error:''})},
  field(e){
    const key=e.currentTarget.dataset.key
    const patch={[key]:e.detail.value,error:'',inviteError:''}
    if(this.data.seasonal){
      if(key==='industry'||key==='profileLink')patch.consent=false
      if(key==='badgeTitle')this.changed=true
      if(key==='bio'&&this.data.paper)patch.badgeIdeas=badgeIdeas(patch.bio,this.data.topics)
      commit(this,patch)
    }else if(key==='custom'||key==='bio')this.bubbles(patch)
    else commit(this,patch)
  },
  bubbles(patch={}){
    const d={...this.data,...patch}, selected=d.roles
    const visible=[...new Set([...Object.keys(families),...selected.flatMap(t=>families[t]||[]),...selected])]
    const roleLine=selected.concat(d.custom.trim()).filter(Boolean).join(' · ')
    const changes={roleLine,choices:visible.map(label=>({label,on:selected.includes(label),branch:!families[label]}))}
    if(d.path && !d.edit && d.step<2 && !(patch.revising===false && patch.persona!==undefined))changes.persona=personaFor(d.path==='bubbles'?roleLine:d.bio)
    commit(this,{...patch,...changes},()=>this.measureBubbles())
  },
  bubble(e){
    const role=e.currentTarget.dataset.label, roles=this.data.roles
    this.bubbles({roles:roles.includes(role)?roles.filter(x=>x!==role):roles.concat(role),error:''})
  },
  editPrevious(){
    const step=this.data.step
    if(this.original || step<2 || step>3)return
    wx.showActionSheet({
      itemList:['改开场白','改昵称','换照片'].slice(0,step),
      success:({tapIndex})=>{
        if(!this.disposed && this.data.step===step && tapIndex>=0 && tapIndex<step)this.reviseStep(tapIndex)
      }
    })
  },
  revise(e){this.reviseStep(Number(e.currentTarget.dataset.step))},
  reviseStep(step){
    this.stopFlight()
    wx.pageScrollTo?.({scrollTop:0,duration:0})
    if(!this.original){
      const {step,path,bio,roles,custom,nick,photo,persona,selfie,proof,consent}=this.data
      this.original={step,path,bio,roles,custom,nick,photo,persona,selfie,proof,consent}
    }
    this.bubbles({step,revising:true,path:step===0&&this.data.path==='moment'?'note':this.data.path,error:''})
  },
  back(){
    if(this.data.seasonal){this.yearBack();return}
    this.stopFlight()
    if(this.original){
      const saved=this.original;this.original=null
      this.bubbles({...saved,revising:false,companionOpen:false,error:''})
      wx.pageScrollTo?.({scrollTop:0,duration:0})
      return
    }
    const d=this.data,step=d.path==='moment'&&d.step===1?-1:d.step-1
    wx.pageScrollTo?.({scrollTop:0,duration:0})
    if(step<0 && !this.preview && !d.edit){
      this.saveDraft()
      this.setData({canResumeDraft:true})
    }
    this.bubbles({step,path:step<0?'':d.path,error:''})
  },
  // Measure chips while the user is choosing. Navigation never waits for layout or animation.
  measureBubbles(){
    const token=this.flightToken=(this.flightToken||0)+1
    this.sources=null
    if(this.data.step!==0 || this.data.path!=='bubbles' || !this.createSelectorQuery || !this.data.roleLine)return
    const q=this.createSelectorQuery()
    q.selectAll('.chosen, .customSource').boundingClientRect()
    q.selectViewport?.().scrollOffset()
    q.exec(([boxes,viewport])=>{
      if(token!==this.flightToken || this.disposed || !boxes)return
      this.sources=boxes.filter(b=>b.width&&b.height).map(b=>({...b,top:b.top+(viewport?.scrollTop||0)}))
    })
  },
  stopFlight(){
    this.flightToken=(this.flightToken||0)+1
    clearTimeout(this.flightTimer)
    if(this.data.flights.length&&!this.disposed)this.setData({flights:[]})
  },
  advance(changes){
    const before=this.data.step===0 && this.data.path==='bubbles'?this.sources:null
    const token=this.flightToken
    this.sources=null
    this.setData(changes,()=>{
      if(this.disposed || token!==this.flightToken)return
      wx.pageScrollTo?.({scrollTop:0,duration:0})
      if(!before?.length)return
      this.createSelectorQuery().select('#reply0').boundingClientRect().exec(([target])=>{
        if(this.disposed || !target || token!==this.flightToken)return
        const flights=before.map((b,i)=>({
          id:i,label:b.dataset?.label||'',
          style:'left:'+b.left+'px;top:'+b.top+'px;width:'+b.width+'px;height:'+b.height+
            'px;--dx:'+(target.left+target.width/2-b.left-b.width/2)+'px;--dy:'+
            (target.top+target.height/2-b.top-b.height/2)+'px;--sx:'+Math.min(1,target.width/b.width)+
            ';--sy:'+Math.min(1,target.height/b.height)+';'
        }))
        this.setData({flights})
        this.flightTimer=setTimeout(()=>{if(!this.disposed&&token===this.flightToken)this.setData({flights:[]})},290)
      })
    })
    this.saveDraft()
  },
  signature(e){
    if(this.data.step!==1)return
    const value=e.detail.value
    const nick=String(typeof value==='string'?value:value.nick||'').trim()
    if(nick!==this.data.nick)this.setData({nick})
    this.next()
  },
  selectAvatar(e){
    if(e.detail.avatarUrl)this.keepPhoto(e.detail.avatarUrl)
    else if(e.detail.errMsg && !e.detail.errMsg.includes('cancel'))this.setData({error:'头像暂时无法使用，请从相册选择或拍摄一张本人照片。'})
  },
  changePhoto(photo){
    if(this.disposed)return
    if(photo!==this.data.photo)this.setData({photo,selfie:false,consent:false,eventPhoto:!this.data.photo&&!!this.data.eventPhoto,error:'',
      ...(this.data.paper&&!this.data.profileOnly&&!this.data.cloudTest?{publicCard:true}:{})})
  },
  keepPhoto(path){
    if(this.data.cloudTest||this.preview || store.inRehearsal()){this.changePhoto(path);return}
    wx.getFileSystemManager().saveFile({tempFilePath:path,
      success:file=>this.changePhoto(file.savedFilePath),
      fail:()=>this.setData({error:'照片没有保存成功，请重试。'})
    })
  },
  photo(){
    wx.chooseMedia({count:1,mediaType:['image'],sourceType:['album','camera'],success:r=>{
      const f=r.tempFiles[0];if(!f)return
      this.keepPhoto(f.tempFilePath)
    },fail:err=>{if(!err.errMsg?.includes('cancel'))this.setData({error:'无法打开相册，请检查相册权限后重试。'})}})
  },
  testPhoto(e){this.changePhoto('/assets/'+(e?.currentTarget.dataset.photo||3)+'.jpg')},
  samplesForProof(){
    if(this.data.step!==3 || this.data.selfie && this.data.proof)return
    this.setData({selfie:this.data.selfie||'示例已选',proof:this.data.proof||'示例已选',consent:false,error:''})
  },
  material(e){
    const key=e.currentTarget.dataset.key
    wx.showActionSheet({itemList:['使用示例材料',key==='selfie'?'拍一张核验自拍':'选择本机照片'],success:answer=>{
      if(answer.tapIndex===0){this.setData({[key]:'示例已选',consent:false,error:''});return}
      wx.chooseMedia({count:1,mediaType:['image'],sourceType:key==='selfie'?['camera']:['album','camera'],success:r=>{
        if(r.tempFiles.length)this.setData({[key]:'已选好',consent:false,error:''})
      },fail:err=>{if(!err.errMsg?.includes('cancel'))this.setData({error:'未能选取材料，可以改用示例。'})}})
    }})
  },
  kind(e){const kind=e.currentTarget.dataset.kind;if(kind!==this.data.kind)this.setData({kind,proof:false,consent:false})},
  consent(e){
    const v=e.detail.value
    this.setData(this.data.seasonal?{consent:v.includes('ok'),adult:v.includes('adult'),error:''}:{consent:v.length>0,error:''})
  },
  next(e){
    const source=e?.currentTarget?.dataset?.step
    if(source!==undefined && Number(source)!==this.data.step)return
    this.stopFlight()
    const d=this.data
    if(d.seasonal){
      if(d.step===3){if(!this.leaving)this.submitYear();return}
      if(d.step<3&&this.yearValid(d.step)){
        this.advance({step:d.step+1,error:'',writing:false,titleFocus:false,
          publicCard:d.step===2&&d.paper&&!d.cloudTest&&!d.profileOnly})
      }
      return
    }
    let error=''
    if(d.step===0 && d.path==='note'&&!d.bio.trim())error='写下你此刻想做的事。'
    if(d.step===0 && d.path==='bubbles'&&!d.roles.length&&!d.custom.trim())error='点一个像你的气泡。'
    if(d.step===1 && !d.nick.trim())error='留一个朋友们能叫你的名字。'
    if(d.step===2 && !d.photo)error='先选一张名片照片。'
    if(d.step===3 && !(d.selfie&&d.proof&&d.consent))error='请选好两份材料并确认核验用途。'
    if(error){this.setData({error});return}
    if(d.step<3){
      const step=this.original?.step??d.step+1
      this.original=null
      this.advance({step,revising:false,error:''});return
    }
    if(d.step!==3)return
    let status='待审核',request=null
    if(!this.preview){
      const s=store.snapshot()
      const profile=openingProfile(d)
      if(d.edit){
        profile.persona=s.persona
        if(profile.bio===s.bio && profile.roles.join()===s.roles.join())delete profile.interest
      }
      if(!s.registered)launch.stage(s,d.event,'registered')
      if(s.avatar!==d.photo){s.eventPhotos={};delete s.yearDrafts}
      Object.assign(s,profile,{registered:true,avatar:d.photo})
      delete s.openingCard
      if(!(d.edit && d.selfie==='已提交' && d.proof==='已提交' && s.proofs.kind===d.kind)){
        s.proofs={selfie:'待审核',kind:d.kind,status:'待审核'}
        s.identity={}
      }
      if(d.event && store.mode()!=='empty')booking.reviewSample(s)
      if(booking.verified(s))launch.stage(s,d.event,'verified')
      status=s.proofs.status
      if(d.event && !s.applications[d.event.id]){
        s.pendingEvent=d.event.id
        if(booking.verified(s) && booking.canApply(s,d.event) && (!launch.isLaunch(d.event)||launch.active(d.event)))request=booking.price(s,d.event)
      }
      store.save(s)
    }
    this.advance({step:4,status,request})
  },
  applyAndReturn(){
    if(this.preview || this.data.step!==4 || !this.data.request || this.leaving)return
    if(this.data.seasonal){this.submitYear();return}
    const s=store.snapshot(),event=store.event(this.data.event?.id)
    if(booking.apply(s,event))store.save(s)
    this.done()
  },
  done(){
    if(this.leaving)return
    this.leaving=true
    const complete=()=>{this.leaving=false}
    const fail=()=>{complete();wx.showToast?.({title:'页面暂时没有打开，请重试',icon:'none'})}
    const world=()=>wx.switchTab({url:'/pages/world/index',complete,fail})
    if(!this.data.profileOnly && this.data.event && !this.preview && (!this.data.edit || this.data.returning || this.fromEvent || this.data.seasonal)){
      const event=()=>wx.redirectTo({url:'/pages/event/index?id='+this.data.event.id,complete,fail})
      if(this.fromEvent)wx.navigateBack({complete,fail:event})
      else event()
      return
    }
    if(this.data.returning || this.data.friendEntry || (!this.root && !this.preview && !this.data.edit && this.data.step===4)){
      world()
      return
    }
    if(this.root){
      if(this.data.step<4&&!this.preview){const s=store.snapshot();s.browsed=true;store.save(s)}
      world()
    }else wx.navigateBack({complete,fail:world})
  }
})
