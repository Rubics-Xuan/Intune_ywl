const launch=require('../../data/launch')
const encounter=require('../../data/encounter')
const store=require('../../data/store')
const booking=require('../../data/booking')
const circle=require('../../data/circle')
const commit=require('../../data/render')
const reveal=require('../../data/reveal')
const entry=require('../../data/entry')
const codes=require('../../data/codes')
const cloudLive=require('../../data/cloudLive')

function deadline(ms){
  if(!ms)return ''
  const d=new Date(ms+8*3600000)
  return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日 '+d.toISOString().slice(11,16)
}
function description(s,e,status,order,closed){
  if(e.onsite&&status==='arrived')return !closed
    ?['已签到','九宫格与现场指南已开启。']
    :['纪念票根','和聊得来的朋友接着聊。']
  if(status==='arrived')return [(s.name.length>5?'我':s.name+' ')+'已下班','签到成功 · 同频会员已生效']
  if(!launch.active(e))return ['这场活动已结束','下次一起下班。']
  const change=s.timeChanges?.[e.id]
  if(status==='approved'&&change?.pending)return ['开场时间有变','原定 '+change.previous+'，请确认新时间。']
  if(e.onsite){
    if(status==='pending')return ['报名已提交','资料审核中，通过后再付款。']
    if(status==='approved'&&order)return ['出票成功',e.host]
    if(status==='declined')return ['这次没能安排上','本场未收取费用，可订阅下场同主题局提醒。']
  }
  if(e.depositFen){
    if(status==='approved'&&!order)return ['审核通过，待付定金','请在 '+deadline(s.holds?.[e.id])+' 前付定金锁位']
    if(status==='approved'&&order?.depositFen)return ['已锁位，'+e.day+'见',e.host]
    if(status==='pending')return ['等待主理人审核','通过后再付定金，进度可在「我的」查看。']
    if(status==='declined')return ['这次没能安排上','未收取费用。可订阅下场同主题局提醒。']
    if(status==='expired')return ['留位已过期','未收取定金，可重新申请。']
  }
  if(status==='approved')return order?['已购票，'+e.day+'见',e.host]:['审核通过，待付款','席位保留至 '+deadline(s.holds?.[e.id])]
  return {
    pending:['审核中','通过后再付款，进度可在「我的」查看。'],
    waiting:['已进入候补','有空位时依次递补，暂不用付款。'],
    revision:['还差一点资料','请核对个人主页，补齐后再提交。'],
    declined:['这次申请未通过','本场未扣费，换一场看看吧。'],
    expired:['保留时间已过','席位已释放，可重新申请。']
  }[status]||[]
}

Page({
  data:{guests:[],guest:'',storyOpen:false,sheet:'',loaded:false},
  onLoad(options){
    this.redirecting=entry.redirectOldEntry('pages/event/index',options)
    if(this.redirecting)return
    this.id=options.id
    this.sharedEntry=getCurrentPages().length===1
    this.openCheckout=options.checkout==='1'&&!this.sharedEntry&&!options.invite
    this.openPass=options.pass==='1'&&!this.sharedEntry
    const activity=store.event(this.id)
    if(launch.isLaunch(activity)){
      const s=store.snapshot()
      launch.stage(s,activity,'opened',options.via)
      this.friend=!!options.via && options.via===launch.source(s,activity).ref
      store.save(s)
    }
    if(options.invite){
      const s=store.snapshot(), event=store.event(this.id)
      if(event && booking.accept(s,options.invite,event))store.save(s)
      else this.setData({sheet:'invite',inviteError:'邀请未能识别，请核对口令。'})
    }
  },
  onShow(){this.openingRegistration=false;if(!this.redirecting)this.refresh()},
  onHide(){
    clearTimeout(this.expiry)
    if(this.data.admissionPayload)this.setData({sheet:'',admissionPayload:''})
  },
  onUnload(){clearTimeout(this.expiry)},
  refresh(){
    this.render(store.snapshot())
  },
  render(s,patch={}){
    const event=store.event(this.id,s)
    if(!event){this.setData({event:null,loaded:true,sheet:'',admissionPayload:'',invitePayload:''});return}
    const seasonal=launch.isLaunch(event)
    if(seasonal&&booking.expire(s,event))store.save(s)
    const status=s.applications[this.id]||''
    const recap=seasonal?null:encounter.recap(s,event,store.person)
    clearTimeout(this.expiry)
    const pendingTicket=booking.needsTicket(s,event), price=booking.price(s,event)
    const expiresAt=recap&&!recap.expired?s.recaps[this.id].ended+86400000:
      !seasonal?0:pendingTicket?s.holds?.[this.id]:event.end+(status==='arrived'&&!launch.active(event)?86400000:0)
    if(expiresAt>Date.now()){
      this.expiry=setTimeout(()=>this.refresh(),Math.min(2147483647,expiresAt-Date.now()+20))
      this.expiry.unref?.()
    }
    const visit=event.onsite&&status==='arrived'&&s.floor?.[event.id]
    const closed=seasonal && (!launch.active(event)||!!visit?.ended)
    const previousPass=s.passes?.[this.id], pass=booking.admissionNumber(s,event)
    if(pass && pass!==previousPass)store.save(s)
    const order=booking.receipt(s,this.id)
    const resume=s.pendingEvent===this.id && !status
    const locked=!booking.canApply(s,event)
    let action=resume?'确认申请':'申请参加'
    if(closed)action='看看其他场次'
    else if(seasonal)action=booking.ready(s,event)?'确认申请':resume?'继续报名':'申请'+event.short+'场'
    else if(locked)action='输入邀请口令'
    else if(!s.registered)action=s.openingCard?'继续填写名片':'注册并报名'
    else if(!booking.verified(s))action=s.proofs?.status==='待审核'?'模拟完成认证':'补全认证'
    if(seasonal){
      const eligible=event.onsite&&closed?'':circle.access(s,event)
      patch.present=!!eligible
      patch.localDemo=!cloudLive.enabled()
      patch.canShowPass=!!(eligible==='full' && pass && status==='approved' && !closed)
      patch.reviewing=!closed&&['pending','revision','waiting'].includes(status)
      patch.detail=description(s,event,status,order,closed)
      if(event.onsite){
        patch.badge=s.badgeTitles?.[event.id]||''
        // The poster already identifies a rehearsal. Keep the full venue for the map and the pass.
        patch.placeLabel=event.place.replace(/（示例）$/,'')
        const change=s.timeChanges?.[event.id]
        patch.moved=change?.pending&&status==='approved'&&!closed?{
          previous:change.previous.split(' ').pop(),next:event.time.split(' ').pop()
        }:null
        patch.stage=status==='arrived'?3:order?2:pendingTicket?1:0
        patch.stub=visit?{name:visit.name,title:visit.title,num:visit.num,caption:closed
          ?(visit.step===3?'点亮 Bingo':'下班快乐'):visit.table+'领卡'}:null
      }
      const visible=!!s.eventPhotos?.[event.id]
      patch.profile=eligible||patch.reviewing?{name:s.name,bio:s.bio,industry:s.yearProfile?.industry||'',photo:visible?s.avatar:'',pet:s.persona,visible}:null
      const admit=eligible==='full'&&status==='approved'&&order&&pass&&!closed
      if(this.openPass&&admit)patch.sheet='review'
      if(this.openCheckout&&eligible==='preview'&&pendingTicket&&!closed)patch.sheet='checkout'
      this.openCheckout=false
      this.openPass=false
      const sheet=patch.sheet??this.data.sheet
      if((sheet==='review'&&!admit&&!patch.reviewing) || (sheet==='checkout'&&eligible!=='preview') ||
        ((sheet==='profile'||sheet==='manage')&&!eligible) || (sheet==='share'&&(closed||s.timeChanges?.[event.id]?.pending)))patch.sheet=''
      patch.admissionPayload=admit&&sheet==='review'?codes.ticket(event.id,pass):''
      if((patch.sheet??sheet)!=='share')patch.invitePayload=''
    }
    commit(this,{...patch,change:s.timeChanges?.[this.id]||null,recap,seasonal,closed,friend:!!this.friend,late:!!s.late?.[this.id],sharedEntry:this.sharedEntry,pass,action,loaded:true,theme:store.theme(s),enjoyed:!!s.outingFeedback?.[this.id],event,guests:seasonal?[]:store.publicGuests(event,s),
      status,label:store.admission(s,event),applied:!!status,registered:s.registered,locked,subscribed:!!s.nextReminders?.[event.theme],hasNext:!!launch.nextSame(event),
      shareCode:event.inviteCode && booking.canApply(s,event)?event.inviteCode:'',
      pendingTicket,price:order||price,order:order||null,invited:!!s.eventInvites?.[this.id] || !!(s.invited&&event.inviteOnly)})
  },
  locate(){
    const url=this.data.seasonal&&!this.data.pass?'/pages/map/index?place='+encodeURIComponent(this.data.event.area):'/pages/map/index?event='+this.id
    wx.navigateTo({url})
  },
  showProgress(s=store.snapshot()){
    this.render(s,{sheet:''})
    wx.pageScrollTo?.({scrollTop:0,duration:220})
  },
  openInvite(){this.setData({sheet:'invite',inviteError:''})},
  inputCode(e){this.setData({inviteText:e.detail.value,inviteError:''})},
  redeem(){
    const s=store.snapshot()
    if(this.data.inviteText?.trim().toUpperCase()===booking.internalCode && !this.data.event.inviteOnly){
      this.setData({inviteError:'这是内测口令。活动优惠请使用朋友邀请卡上的活动口令。'});return
    }
    if(!booking.accept(s,this.data.inviteText,this.data.event)){this.setData({inviteError:'口令不匹配，请核对邀请卡。'});return}
    store.save(s);this.showProgress(s)
  },
  shareCard(){
    if(!this.data.seasonal){this.setData({sheet:'share'});return}
    const s=store.snapshot(),event=store.event(this.id,s)
    if(!event||!launch.active(event)||s.floor?.[event.id]?.ended||s.timeChanges?.[event.id]?.pending){this.render(s);return}
    const via=store.shareEvent(event,s).path.split('&via=')[1]
    this.render(s,{sheet:'share',invitePayload:codes.invite(event.id,via)})
  },
  copyCode(){if(this.data.shareCode)wx.setClipboardData({data:this.data.shareCode})},
  checkout(){
    this.refresh()
    if(this.data.pendingTicket&&!this.data.change?.pending)this.setData({sheet:'checkout'})
  },
  paid(){this.showProgress();if(this.data.event?.onsite&&!cloudLive.enabled())this.controls()},
  close(){this.render(store.snapshot(),{sheet:''})},
  nextNight(){
    const next=launch.nextSame(this.data.event)
    if(next){wx.redirectTo({url:'/pages/event/index?id='+next.id});return}
    if(this.data.status==='declined'){wx.reLaunch({url:'/pages/register/index'});return}
    this.world()
  },
  subscribeNext(){
    const s=store.snapshot(),e=this.data.event
    if(!e?.theme||this.data.status!=='declined')return
    s.nextReminders={...s.nextReminders,[e.theme]:!s.nextReminders?.[e.theme]}
    store.save(s);this.render(s)
  },
  world(){wx.switchTab({url:'/pages/world/index'})},
  chats(){wx.switchTab({url:'/pages/chats/index'})},
  keepsake(){
    const s=store.snapshot()
    if(s.applications[this.id]!=='arrived'||!s.floor?.[this.id]){this.render(s);return}
    s.currentEvent=this.id;s.openCircle=true;store.save(s);this.world()
  },
  vip(){
    const s=store.snapshot()
    if(s.vip){s.focusBenefit=this.id;store.save(s)}
    wx.switchTab({url:'/pages/me/index'})
  },
  pool(){
    const s=store.snapshot()
    if(booking.expire(s,this.data.event)||!circle.access(s,this.data.event)){
      store.save(s);this.showProgress(s);return
    }
    s.currentEvent=this.id;s.openCircle=true;store.save(s);this.world()
  },
  profile(){this.render(store.snapshot(),{sheet:'profile'})},
  visibility(e){
    const s=store.snapshot()
    if(booking.expire(s,this.data.event)||!circle.access(s,this.data.event)){
      store.save(s);this.showProgress(s);return
    }
    s.eventPhotos={...s.eventPhotos,[this.id]:!!e.detail.value}
    store.save(s);this.render(s)
  },
  toggleStory(){
    this.setData({storyOpen:!this.data.storyOpen,guest:''},()=>{
      if(this.data.storyOpen)reveal(this,'.storyBody','.actionDock')
    })
  },
  guest(e){const id=e.currentTarget.dataset.id;this.setData({guest:this.data.guest===id?'':id,storyOpen:false},()=>reveal(this,'.guestQuote','.actionDock'))},
  register(edit){
    if(this.openingRegistration)return
    this.openingRegistration=true
    wx.navigateTo({url:'/pages/register/index?event='+this.id+(edit?'&edit=1':''),
      fail:()=>{this.openingRegistration=false;wx.showToast?.({title:'请返回上一页再试',icon:'none'})}})
  },
  edit(){
    if(!['revision','pending'].includes(this.data.status))return
    this.close();this.register(true)
  },
  apply(){
    if(!store.event(this.id) || this.openingRegistration)return
    const s=store.snapshot()
    if(!booking.canApply(s,this.data.event)){this.openInvite();return}
    if(this.data.seasonal){
      if(!launch.active(this.data.event)){this.nextNight();return}
      if(s.applications[this.id]==='expired'){
        booking.withdraw(s,this.data.event)
        store.save(s)
      }
      if(s.applications[this.id])return
      this.register(false);return
    }
    if(this.data.applied)return
    if(!s.registered){
      s.pendingEvent=this.id
      store.save(s)
      this.register(false)
      return
    }
    if(!booking.verified(s)){
      if(booking.reviewSample(s)){
        s.pendingEvent=this.id;store.save(s);this.showProgress(s)
        wx.showToast?.({title:'模拟核验已通过',icon:'none'})
      }else wx.navigateTo({url:'/pages/register/index?event='+this.id+'&edit=1&proof=1'})
      return
    }
    if(!booking.apply(s,this.data.event))return
    store.save(s)
    this.showProgress(s)
  },
  simulate(e){
    if(cloudLive.enabled())return
    const s=store.snapshot(),from=s.applications[this.id],to=e.currentTarget.dataset.to
    if(this.data.seasonal){
      const event=store.event(this.id,s)
      if(!event)return
      if(to==='arrived'){
        if(event.onsite&&this.data.pass!==s.passes?.[event.id]){this.showProgress(s);return}
        if(booking.arrive(s,event)&&event.onsite){
          s.currentEvent=event.id
          s.openCircle=true
          store.save(s)
          this.render(s,{sheet:''})
          this.world()
          return
        }
      }else{
        if(!booking.review(s,event,to)){this.render(s);return}
        if(event.onsite&&to==='approved'&&e.currentTarget.dataset.pay)this.openCheckout=true
      }
      store.save(s);this.showProgress(s);return
    }
    const next={pending:['waiting','approved'],waiting:['approved'],approved:['arrived']}
    if(!(next[from]||[]).includes(to))return
    if(to==='arrived' && (s.timeChanges?.[this.id]?.pending||booking.needsTicket(s,this.data.event)))return
    launch.stage(s,this.data.event,to)
    s.applications[this.id]=to;store.save(s);this.showProgress(s)
  },
  postpone(){
    const s=store.snapshot(),e=store.event(this.id,s)
    if(!launch.isLaunch(e)||s.timeChanges?.[this.id]||s.applications[this.id]!=='approved'||!launch.active(e)){this.refresh();return}
    const start=e.start+1800000
    s.timeChanges={...s.timeChanges,[this.id]:{previous:e.time,time:deadline(start),start,pending:true}}
    store.save(s);this.showProgress(s)
  },
  reconfirm(){
    const s=store.snapshot(),change=s.timeChanges?.[this.id]
    const event=store.event(this.id,s)
    if(!change?.pending||s.applications[this.id]!=='approved'||!event||!launch.active(event)){this.refresh();return}
    if(booking.expire(s,event)){store.save(s);this.showProgress(s);return}
    change.pending=false
    if(event.onsite&&booking.needsTicket(s,event))this.openCheckout=true
    store.save(s);this.showProgress(s)
  },
  late(){
    const s=store.snapshot()
    if(s.applications[this.id]!=='approved' || booking.needsTicket(s,this.data.event))return
    s.late={...s.late,[this.id]:!s.late?.[this.id]}
    if(s.late[this.id])wx.showToast?.({title:'仅模拟，未通知主理人',icon:'none'})
    store.save(s);this.render(s)
  },
  finish(){
    const s=store.snapshot(),e=store.event(this.id)
    if(!encounter.finish(s,e))return
    launch.stage(s,e,'ended')
    store.save(s);this.showProgress(s)
  },
  reunion(e){
    const {action,id}=e.currentTarget.dataset
    const act=s=>{
      const event=store.event(this.id)
      if(!encounter.update(s,event,action,id,store.person)){this.render(s);return}
      if(action==='reciprocate')launch.stage(s,event,'mutual')
      store.save(s)
      this.render(s,{guest:action==='hide'?'':this.data.guest})
    }
    if(action==='join')store.requireAdult(act)
    else act(store.snapshot())
  },
  chat(e){
    const id=e.currentTarget.dataset.id,s=store.snapshot()
    if(!s.blocked?.[id] && s.recaps?.[this.id]?.matches[id] && s.threads[id])this.setData({threadId:id})
  },
  closeThread(){this.render(store.snapshot(),{threadId:''})},
  feedback(){
    const s=store.snapshot()
    if(s.applications[this.id]!=='arrived')return
    s.outingFeedback={...s.outingFeedback}
    if(s.outingFeedback[this.id])delete s.outingFeedback[this.id]
    else s.outingFeedback[this.id]=true
    store.save(s);this.render(s)
  },
  controls(){this.render(store.snapshot(),{sheet:'review'})},
  manage(){this.render(store.snapshot(),{sheet:'manage'})},
  leave(){
    const paid=!!this.data.order,deposit=!!this.data.order?.depositFen
    wx.showModal({title:deposit?'退定金并释放席位？':paid?'退票并释放席位？':'撤回这次申请？',
      content:paid?'模拟全额退款，原入场码将失效。':this.data.event.title,
      confirmText:deposit?'模拟退款':paid?'模拟退票':'撤回申请',success:r=>{
        if(!r.confirm)return
        const s=store.snapshot()
        if(s.applications[this.id]==='arrived')return
        booking.withdraw(s,this.data.event)
        store.save(s);this.showProgress(s)
        wx.showToast?.({title:paid?'已模拟退款':'已撤回',icon:'none'})
      }})
  },
  onShareAppMessage(){
    const e=this.data.event
    const card=e?store.shareEvent(e):{title:'InTune',path:'/'+entry.home}
    if(this.data.seasonal&&!e?.onsite&&this.data.status==='arrived')
      return {...card,title:'我已下班！ · '+e.title,imageUrl:e.photo}
    return e?.photo?{...card,imageUrl:e.photo}:card
  }
})
