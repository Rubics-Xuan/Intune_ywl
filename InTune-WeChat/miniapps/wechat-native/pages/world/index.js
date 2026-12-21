const circle=require('../../data/circle')
const launch=require('../../data/launch')
const store=require('../../data/store')
const booking=require('../../data/booking')
const commit=require('../../data/render')
const regions=require('../../data/places')
const reveal=require('../../data/reveal')
const entry=require('../../data/entry')
const navigation=require('../../data/navigation')
const onsite=require('./onsite')
const cloudLive=require('../../data/cloudLive')
const liveFloor=require('../../data/liveFloor')
Page({
  ...onsite.actions,
  data:{persona:0,outingDay:'',outingTopic:'',outingPeriod:'',outingHour:'',days:['周六','周日'],cities:store.cities,deckOpen:false,photo:0,reason:false,matched:null,sheet:'',expanded:'',details:false},
  onLoad(){this.redirecting=entry.redirectOldEntry('pages/world/index')},
  onResize:navigation.resize,
  onShow(){
    if(!this.redirecting){
      const s=store.snapshot(),navStyle=navigation.style()
      if(s.currentEvent && (this.lastSelected!==s.currentEvent||s.openCircle)){
        delete s.openCircle;store.save(s)
        this.render(s,{navStyle,exploring:false,deckOpen:false,sheet:'',focusGuest:'',threadId:'',pair:null,lane:null,suggestionId:'',giftKind:''})
        wx.pageScrollTo?.({scrollTop:0,duration:0})
      }else this.render(s,{navStyle})
    }
  },
  onHide(){
    clearTimeout(this.refreshAt);this.hideNotice();if(this.data.pair)this.dismissPair()
  },
  onUnload(){this.disposed=true;this.onHide()},
  refresh(){this.render(store.snapshot())},
  render(state,changes={}){
    const mode=store.mode()
    if(this.lastMode && this.lastMode!==mode){
      this.focusId=''
      changes={exploring:false,deckOpen:false,matched:null,threadId:'',sheet:'',peek:false,railAnchor:'',expanded:'',focusGuest:'',queryGuest:'',pair:null,...changes}
    }
    if(this.lastCity!==state.city || this.lastMode!==mode)
      Object.assign(changes,{outingDay:'',outingTopic:'',outingPeriod:'',outingHour:'',guest:'',details:false,expanded:''})
    this.lastCity=state.city;this.lastMode=mode
    const d={...this.data,...changes}
    const selection=state.currentEvent||launch.current(state)?.id
    const night=store.event(selection,state)
    const offerNight=!!night&&launch.isLaunch(night)&&(state.city===night.city||!!state.applications[night.id])&&
      (launch.active(night)||!!state.applications[night.id])
    this.lastSelected=state.currentEvent
    const showNight=offerNight&&!d.exploring&&!d.deckOpen
    const access=showNight?circle.access(state,night):''
    if(cloudLive.enabled()&&showNight&&night?.onsite&&access==='full'&&launch.active(night)&&!d.remoteVisit&&!this.syncingRemote){
      this.syncingRemote=true
      liveFloor.sync(this,night.id).catch(()=>{}).finally(()=>{this.syncingRemote=false})
    }
    const ended=night?.onsite&&(state.floor?.[night.id]?.ended||!launch.active(night))
    const roster=access&&!ended?circle.cards(state,night,d.queryGuest):[]
    const focus=roster.find(person=>person.id===d.focusGuest)
    const pair=access==='full'&&roster.find(p=>p.linked&&p.id===d.pair?.id)
    if(!focus&&d.sheet==='person')changes.sheet=''
    const stage=offerNight?state.applications[night.id]:''
    const label=offerNight?store.admission(state,night):''
    const sessions=offerNight?launch.sessions(night).map(e=>({id:e.id,date:e.date,short:e.short,photo:e.photo,selected:e.id===night.id})): []
    clearTimeout(this.refreshAt)
    if(access){
      const until=access==='preview'?state.holds[night.id]:night.end+(stage==='arrived'&&!launch.active(night)?86400000:0)
      this.refreshAt=setTimeout(()=>this.refresh(),Math.max(300,Math.min(2147483000,until-Date.now()+20)))
      this.refreshAt.unref?.()
    }
    const poolPanel={
      ...onsite.panel(state,showNight&&night,roster,d),
      nightLive:!!night&&launch.active(night),
      showNight,offerNight,night:showNight?night:null,sessions,roster,access,nightStatus:label,
      roomPrice:access==='preview'?booking.price(state,night).total:0,
      nextTitle:access==='preview'?(night.depositFen?'付定金':'去付款'):stage==='arrived'?'查看纪念票':access==='full'?'出示入场码':
        state.timeChanges?.[night?.id]?.pending?'确认改期':stage==='revision'?'补充资料':stage==='expired'?'重新申请':
        stage==='declined'?'查看结果':stage?'查看进度':!showNight||!launch.active(night)?'查看活动':
        state.yearDrafts?.[night.id]?'继续报名':'申请'+night.short+'场',
      focus:focus||null,focusGuest:focus?.id||'',pair:pair||null,
      myFace:pair?state.avatar:'',
      paused:!!state.timeChanges?.[night?.id]?.pending,stage:stage||'',featuredGuest:roster.find(p=>!p.linked&&!p.liked)||null
    }
    // The attendee sheet doesn't need a rebuild of the unrelated discovery feed.
    if(showNight&&access)return commit(this,{...changes,...poolPanel,theme:store.theme(state),persona:state.persona})
    const ranked=store.recommendedEvents(state),events=ranked.map(row=>row.event)
    const intent={day:d.outingDay,topic:d.outingTopic,period:d.outingPeriod,hour:d.outingHour}
    const filtered=!!(intent.day||intent.period||intent.hour||intent.topic)
    const row=filtered?store.recommendedEvents(state,intent)[0]:ranked[0]
    const feature=row?.event||null
    if(feature?.id!==this.data.feature?.id)Object.assign(changes,{guest:'',details:false})
    const featuredId=launch.current(state)?.id
    const activityRows=events.map(e=>{
      const cost=booking.price(state,e).total
      return {id:e.id,featured:e.id===featuredId,photo:e.photo,title:e.title,time:e.time,area:e.area,
        offer:cost?'¥'+cost:e.inviteOnly?'邀请制':'免费',status:store.admission(state,e)}
    }).sort((a,b)=>Number(b.featured)-Number(a.featured))
    const presented=activityRows.find(e=>e.id===feature?.id)
    const cards=store.deck(state,intent).map(p=>({
      ...p,city:p.area.split(' · ')[0],
      shared:p.tags.find(t=>t===state.interest || state.photoPreference && t==='摄影')||''
    }))
    const peer=cards.find(p=>p.id===this.focusId)||cards[0]||null
    const same=peer && peer.id===this.data.peer?.id
    const intro=cards.find(p=>p.id===d.expanded)||null
    const next=cards.find(p=>p.id!==peer?.id)
    const matched=d.matched && store.person(d.matched.id)?d.matched:null
    commit(this,{departing:[],...changes,...poolPanel,adult:state.adult,theme:store.theme(state),cityMap:regions[state.city]?.image||'',offer:presented?.offer||'',activityRows,
      album:peer?[peer.face,...peer.photos]:[],intro,expanded:intro?.id||'',nextCover:next?.face||'',
      matchReason:peer?(peer.shared?'你们都喜欢'+peer.shared+'。'+peer.name+'说，“'+peer.story+'”':peer.name+'喜欢'+peer.tags[0]+'。'+peer.meeting):'',
      outingReason:row?.reason||'',outingTopics:[...new Set(events.flatMap(e=>e.tags))],cards,peer,feature,events,city:state.city,cityIndex:store.cities.indexOf(state.city),
      registered:state.registered,myEvents:store.events(state).filter(e=>state.applications[e.id]).map(e=>({...e,status:store.admission(state,e)})),
      pending:store.event(state.pendingEvent)||null,sample:mode!=='empty',reason:!!same&&d.reason,photo:same?d.photo:0,
      profileOpen:!!same&&!!d.profileOpen,persona:state.persona,photoPreference:state.photoPreference,
      status:presented?.status||'',filtered,canMore:!state.pro && state.seen.length>=5 && !!store.deck({...state,pro:true},intent).length,
      guests:store.publicGuests(feature,state),matched})
  },
  switchSession(e){
    const id=e.currentTarget.dataset.id
    if(!launch.isLaunch({id})||id===this.data.night?.id)return
    this.hideNotice()
    const s=store.snapshot()
    s.currentEvent=id;store.save(s)
    this.render(s,{focusGuest:'',pair:null,queryGuest:'',sheet:'',lane:null,suggestionId:'',giftKind:''})
    wx.pageScrollTo?.({scrollTop:0,duration:0})
  },
  explore(){this.render(store.snapshot(),{exploring:true,focusGuest:'',sheet:'',queryGuest:''});wx.pageScrollTo?.({scrollTop:0,duration:0})},
  returnNight(){this.render(store.snapshot(),{exploring:false,deckOpen:false,sheet:'',matched:null,peek:false});wx.pageScrollTo?.({scrollTop:0,duration:0})},
  showNightDetails(){
    this.openNight()
  },
  showNightTicket(){
    const {access,stage,night}=this.data
    if(!stage&&launch.isLaunch(night)&&launch.active(night)){
      const s=store.snapshot()
      if(!booking.canApply(s,night)||s.applications[night.id]){this.showNightDetails();return}
      wx.navigateTo({url:'/pages/register/index?event='+night.id})
      return
    }
    this.openNight(access==='preview'?'&checkout=1':access==='full'&&stage==='approved'?'&pass=1':'')
  },
  openNight(suffix=''){
    const id=this.data.night?.id
    if(id){
      this.close();wx.navigateTo({url:'/pages/event/index?id='+id+suffix})
    }
  },
  hideNotice(){
    clearTimeout(this.messageTimer)
    if(this.data.notice)this.setData({notice:false})
  },
  meet(e){
    this.hideNotice()
    const id=e.currentTarget.dataset.id
    if(!id)return
    this.render(store.snapshot(),{focusGuest:id,sheet:'person'})
  },
  react(e,guestId){
    const s=store.snapshot(),night=store.event(this.data.night?.id,s)
    const id=guestId||this.data.focusGuest
    const result=circle.respond(s,night,id,e.currentTarget.dataset.action)
    if(!result){this.render(s,{sheet:'',focusGuest:''});return}
    const row=s.floor?.[night.id],v=this.data.visit
    if(row&&v){
      const invite=guestId&&e.currentTarget.dataset.action==='like'&&v.label?
        {label:v.label,task:v.task}:row.invites?.[id]
      if(invite&&result==='sent')row.invites={...row.invites,[id]:invite}
      if(invite&&result==='matched'){
        // This stays a private, editable opener. Only the user can send it.
        s.threads[id].opener='一起玩「'+invite.label+'」吗？'+invite.task
      }
      if(result!=='sent'&&row.invites)delete row.invites[id]
    }
    store.save(s)
    const sent=result==='sent'
    this.render(s,{sheet:'',notice:sent,focusGuest:sent?id:'',pair:result==='matched'?{id}:null})
    clearTimeout(this.messageTimer)
    if(sent){
      this.messageTimer=setTimeout(()=>this.hideNotice(),3400)
      this.messageTimer.unref?.()
    }
  },
  stopScroll(){},
  dismissPair(){this.setData({pair:null,myFace:''})},
  matches(source){
    const id=typeof source==='string'?source:this.data.pair?.id||this.data.focusGuest
    const s=store.snapshot()
    if(!s.threads[id]||!store.person(id,s)){this.dismissPair();this.close();this.refresh();return}
    delete s.hidden[id]
    if(this.data.pair&&!this.data.night?.onsite){
      s.focusMatch=id;store.save(s)
      wx.switchTab({url:'/pages/chats/index'})
    }else{
      if(!s.threads[id].messages.length&&!store.draft(id))store.keepDraft(id,s.threads[id].opener)
      store.save(s)
      this.setData({sheet:'',threadId:id,focus:null,focusGuest:'',pair:null,myFace:''})
    }
  },
  agentGuest(e){this.render(store.snapshot(),{queryGuest:e.detail.query,focusGuest:e.detail.id||'',sheet:e.detail.id?'person':''})},
  agentOuting(e){this.render(store.snapshot(),{exploring:true,outingDay:e.detail.day,outingTopic:e.detail.topic,outingPeriod:e.detail.period||'',outingHour:e.detail.hour||''})},
  tune(){this.setData({sheet:'tune'})},
  adjust(e){
    const {field,value}=e.currentTarget.dataset
    if(!['outingDay','outingTopic'].includes(field))return
    this.render(store.snapshot(),{outingPeriod:'',outingHour:'',[field]:this.data[field]===value?'':value})
  },
  resetOuting(){this.render(store.snapshot(),{outingDay:'',outingTopic:'',outingPeriod:'',outingHour:''})},
  cityChanged(e){const s=store.snapshot();s.city=store.cities[Number(e.detail.value)];store.save(s);this.render(s)},
  map(){wx.navigateTo({url:'/pages/map/index'})},
  mine(){
    if(this.data.myEvents.length===1){wx.navigateTo({url:'/pages/event/index?id='+this.data.myEvents[0].id});return}
    this.setData({sheet:'mine'})
  },
  booked(e){this.close();wx.navigateTo({url:'/pages/event/index?id='+e.currentTarget.dataset.id})},
  all(){this.setData({sheet:'events'})}, close(){this.setData({sheet:'',focusGuest:'',focus:null,giftKind:'',gift:null})},
  openEvent(){this.setData({peek:false});if(this.data.feature)wx.navigateTo({url:'/pages/event/index?id='+this.data.feature.id})},
  detail(){this.setData({details:!this.data.details,guest:''},()=>reveal(this,'.detail'))},
  guest(e){const id=e.currentTarget.dataset.id;this.setData({guest:this.data.guest===id?'':id},()=>reveal(this,'.detail'))},
  expand(e){
    const id=e.currentTarget.dataset.id
    const intro=this.data.expanded===id?null:this.data.cards.find(p=>p.id===id)
    this.setData({expanded:intro?.id||'',intro:intro||null},()=>{if(intro)reveal(this,'.whisper')})
  },
  browse(){if(!this.data.deckOpen)this.enterDeck()},
  enterDeck(e){
    this.focusId=e?.currentTarget?.dataset?.id
    wx.pageScrollTo?.({scrollTop:0,duration:0})
    const s=store.snapshot(), key=this.data.feature?.id
    const show=!!key && !!this.data.cards.length && !s.applications[key] && !(s.handoffs||[]).includes(key)
    if(show){s.handoffs=(s.handoffs||[]).concat(key);store.save(s)}
    this.render(s,{deckOpen:true,matched:null,peek:show,profileOpen:false,reason:false,photo:0,sheet:''})
  },
  dismissPeek(){this.setData({peek:false})},
  peekStart(e){this.peekPoint=e.touches[0]},
  peekEnd(e){if(this.peekPoint && Math.abs(e.changedTouches[0].clientX-this.peekPoint.clientX)>45)this.setData({peek:false});this.peekPoint=null},
  home(){
    if(!this.data.deckOpen)return
    const index=this.data.cards.findIndex(p=>p.id===this.data.peer?.id)
    this.focusId=''
    this.render(store.snapshot(),{deckOpen:false,matched:null,expanded:'',peek:false,railAnchor:index>1?'person'+this.data.peer.id:''})
    wx.pageScrollTo?.({scrollTop:0,duration:0})
  },
  gallery(){if(this.data.cards.length)this.setData({sheet:'gallery'})},
  galleryCard(e){this.enterDeck(e)},
  flip(){if(this.data.album.length)this.setData({photo:(this.data.photo+1)%this.data.album.length})},
  showPhoto(e){
    this.setData({photo:Number(e.currentTarget.dataset.index)})
    wx.pageScrollTo?.({scrollTop:0,duration:180})
  },
  why(){this.setData({reason:!this.data.reason,profileOpen:false},()=>reveal(this,'.encounter .reveal'))},
  profile(){this.setData({profileOpen:!this.data.profileOpen,reason:false},()=>reveal(this,'.encounter .reveal'))},
  skip(e){this.choose(false,e?.currentTarget?.dataset?.id)},
  like(e){this.choose(true,e?.currentTarget?.dataset?.id)},
  swiped({id,like,x}){this.choose(like,id,x)},
  choose(like,id,x=0){
    const peer=this.data.peer
    if(!peer||this.data.matched||!this.data.deckOpen||id&&id!==peer.id)return
    store.requireAdult(state=>{
      if(peer.id!==this.data.peer?.id || !this.data.deckOpen)return
      this.focusId=''
      const matched=store.decide(peer.id,like,state,{day:this.data.outingDay,topic:this.data.outingTopic,period:this.data.outingPeriod,hour:this.data.outingHour})?peer:null
      const from=this.data.adult?x:0
      const departing=!matched&&this.data.cards.length>1?[{
        id:peer.id,name:peer.name,age:peer.age,cover:this.data.album[this.data.photo],line:peer.area+' · '+peer.job,
        style:'--from:'+from+'px;--turn:'+(from/22)+'deg;--to:'+(like?'102%':'-102%')+';--tilt:'+(like?10:-10)+'deg'
      }]:[]
      const expanded=this.data.profileOpen||this.data.reason
      this.render(state,{matched,peek:false,departing})
      if(expanded)wx.pageScrollTo?.({scrollTop:0,duration:140})
    })
  },
  continue(){this.setData({matched:null})},
  talk(){const p=this.data.matched;if(p){this.setData({threadId:p.id,matched:null})}},
  openThread(e){this.setData({threadId:e.detail.id})},closeThread(){this.render(store.snapshot(),{threadId:''})},
  pro(){this.setData({sheet:'pro'})},
  paid(){this.render(store.snapshot(),{sheet:''});wx.showToast?.({title:'Pro 已生效',icon:'success'})},
  suggestGuest(){
    const agent=this.selectComponent('#agent')
    if(this.data.visit&&this.data.lane){
      agent?.onsiteHint(this.data.lane==='match'?this.data.guestPick?.id:'')
    }else agent?.open()
  },
  askPeer(e){this.selectComponent('#agent').open('peer',e.currentTarget.dataset.id)},
  onShareAppMessage(){const e=this.data.showNight?this.data.night:this.data.feature;return e?store.shareEvent(e):{title:'InTune',path:'/'+entry.home}}
})
