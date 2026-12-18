const openings=require('../../data/openings')
const launch=require('../../data/launch')
const venue=require('../../data/venue')
const commit=require('../../data/render')
const store=require('../../data/store')
const circle=require('../../data/circle')
const booking=require('../../data/booking')
Page({
  data:{persona:0,sheet:'',inviteIndex:0,invitation:openings.moments[0],threadId:'',palettes:store.palettes},
  onShow(){
    const s=store.snapshot()
    if(s.focusBenefit){
      this.focusSite=s.focusBenefit
      delete s.focusBenefit
      store.save(s)
      this.setData({sheet:'vip',benefit:null,threadId:''})
    }
    this.refresh()
  },
  refresh(){
    const s=store.snapshot(),source=store.person(s.memorySource,s)
    const programs=store.events(s).filter(e=>s.applications[e.id]).map(e=>({...e,status:store.admission(s,e),
      onFloor:e.onsite&&launch.active(e)&&s.applications[e.id]==='arrived'&&!s.floor?.[e.id]?.ended,
      canPay:launch.isLaunch(e)&&launch.active(e)&&!s.recaps?.[e.id]&&!s.timeChanges?.[e.id]?.pending&&
        booking.needsTicket(s,e)&&circle.access(s,e)==='preview',
      showPass:launch.isLaunch(e)&&launch.active(e)&&s.applications[e.id]==='approved'&&
        !s.timeChanges?.[e.id]?.pending&&!!booking.receipt(s,e.id)
    })).sort((a,b)=>Number(b.showPass)-Number(a.showPass)||Number(b.id===s.currentEvent)-Number(a.id===s.currentEvent))
    const orders=s.orders.map(o=>({...o,date:new Date(o.created).toLocaleDateString(),label:o.status==='cancelled'?'已取消':o.status==='refunded'?'已退款':'已完成'}))
    const pending=store.event(s.pendingEvent)
    const nextEvent=launch.isLaunch(pending)&&(!launch.active(pending)||!s.yearDrafts?.[pending.id])?null:pending
    const sessions=programs.filter(e=>launch.isLaunch(e)&&!['declined','expired','out'].includes(s.applications[e.id]))
    const relay=sessions.find(e=>e.id===s.currentEvent)||sessions[0]
    const preview=this.data.sheet==='public'&&sessions.find(e=>e.id===this.data.preview?.id)||relay
    const shops=venue.shops.map(shop=>({...shop,photo:store.event(shop.id)?.photo||'',used:!!venue.pass(s,{site:shop.id})?.used}))
    const activeSite=this.focusSite||s.vip?.eventId||s.currentEvent
    if(activeSite===shops[1].id)shops.reverse()
    const pairs=[]
    if(s.vip)for(const [peerId,t] of Object.entries(s.threads)){
      for(const trip of t.trips||[]){
        const {shop,status}=venue.offer(s,peerId,trip)
        if(status==='accepted')pairs.push({peerId,key:trip.key,at:trip.confirmedAt,site:shop.id,where:shop.name,name:store.person(peerId,s)?.name})
      }
    }
    const fastEntry=programs.find(p=>p.showPass && p.id===activeSite)||programs.find(p=>p.showPass)
    const homeSite=shops.find(shop=>shop.id===s.vip?.eventId)||null
    commit(this,{fastEntry:fastEntry||null,homeSite,relay:relay||null,sessions,preview:preview||null,showPhoto:!!s.eventPhotos?.[preview?.id],
      vip:s.vip||null,origin:store.event(s.vip?.eventId)?.title||'',shops,pairs,topics:s.yearProfile?.topics||[],
      orders,nextEvent:nextEvent||null,pending:!!nextEvent,publicLine:s.bio||s.roles.join(' · '),inviteCode:booking.internalCode,expires:s.pro?new Date(s.proUntil).toLocaleDateString():'',theme:store.theme(s),name:s.name,initial:s.name.slice(0,1),bio:s.bio,city:s.city,avatar:s.avatar||'',registered:s.registered,openingCard:!!s.openingCard,roles:s.roles,
      persona:s.persona,petName:store.personas[s.persona][0],personas:store.personas,palette:s.palette||'白瓷',interest:s.interest||'',
      rehearsal:store.inRehearsal(),trial:store.mode()==='trial',sample:store.mode()!=='empty',memory:s.photoPreference,source:source?.name||'',notes:s.notes,identity:s.identity||{},
      proofs:s.proofs,pro:s.pro,applications:programs,dates:store.upcomingDates(s)})
  },
  open(e){this.setData({sheet:e.currentTarget.dataset.sheet})},
  close(){const wallet=['vip','code'].includes(this.data.sheet);this.setData({sheet:'',benefit:null});if(wallet)this.refresh()},
  choose(e){
    const preview=this.data.sessions.find(c=>c.id===e.currentTarget.dataset.id)
    if(preview)this.setData({preview,showPhoto:!!store.snapshot().eventPhotos?.[preview.id]})
  },
  photo(e){
    const id=this.data.preview?.id,s=store.snapshot()
    if(!['waiting','pending','revision','approved','arrived'].includes(s.applications[id])||!s.avatar){this.refresh();return}
    s.eventPhotos={...s.eventPhotos,[id]:!!e.detail.value}
    if(s.yearDrafts?.[id])s.yearDrafts[id].eventPhoto=!!e.detail.value
    store.save(s);this.refresh()
  },
  ticket(e){
    const id=e.currentTarget.dataset.id
    if(!this.data.applications.some(p=>p.id===id&&p.showPass))return
    this.close()
    wx.navigateTo({url:'/pages/event/index?id='+id+'&pass=1'})
  },
  showCode(e){
    const {site,index}=e.currentTarget.dataset
    if(!site&&index==null){this.wallet();return}
    const benefit=site?{site}:this.data.pairs[index]
    if(venue.pass(store.snapshot(),benefit))this.setData({benefit,sheet:'code'})
  },
  wallet(){this.setData({sheet:'vip',benefit:null});this.refresh()},
  map(e){wx.navigateTo({url:'/pages/map/index?event='+e.currentTarget.dataset.id})},
  dateCard(){this.close();wx.navigateTo({url:'/pages/date-card/index'})},
  nextInvite(){
    const inviteIndex=(this.data.inviteIndex+1)%openings.moments.length
    this.setData({inviteIndex,invitation:openings.moments[inviteIndex]})
  },
  copyInvite(){wx.setClipboardData({data:booking.internalCode})},
  onShareAppMessage(){
    if(this.data.relay && this.data.sheet!=='invite')return store.shareEvent(this.data.relay)
    return openings.share(this.data.inviteIndex,booking.internalCode)
  },
  card(){this.setData({sheet:'proof'})},
  proofMaterials(){
    if(!this.data.registered){this.register();return}
    this.close()
    wx.navigateTo({url:'/pages/register/index?edit=1&proof=1'})
  },
  previewRegistration(){this.close();wx.navigateTo({url:'/pages/register/index?preview=1'})},
  resumeDevice(){
    if(!store.inRehearsal())return
    wx.showModal({title:'打开本机记录？',content:'将退出本次新用户体验。临时名片、聊天和报名不会保存。',confirmText:'打开',success:r=>{
      if(!r.confirm)return
      this.close()
      store.setRehearsal(false)
      wx.reLaunch({url:'/pages/register/index?resume=1',fail:()=>this.refresh()})
    }})
  },
  register(){this.close();wx.navigateTo({url:'/pages/register/index'+(this.data.registered?'?edit=1':'')})},
  world(){wx.switchTab({url:'/pages/world/index'})},
  pet(e){const s=store.snapshot();s.persona=Number(e.currentTarget.dataset.index);store.save(s);this.refresh()},
  appearance(e){const s=store.snapshot();s.palette=e.currentTarget.dataset.value;store.save(s);this.refresh();this.close()},
  proof(){const s=store.snapshot();if(store.mode()==='empty'||!booking.reviewSample(s))return;store.save(s);this.refresh()},
  visibility(e){const s=store.snapshot();if(!s.identity?.label)return;s.identity.visible=e.detail.value;store.save(s);this.refresh()},
  assistant(){this.selectComponent('#agent').open()},
  previewProfile(e){if(this.data.registered)this.open(e);else this.register()},
  checkout(e){wx.navigateTo({url:'/pages/event/index?id='+e.currentTarget.dataset.id+'&checkout=1'})},
  memory(){this.close();this.selectComponent('#agent').open('notes')},
  openEvent(e){
    const id=e.currentTarget.dataset.id,s=store.snapshot()
    if(store.event(id,s)?.onsite&&s.applications[id]==='arrived'&&s.floor?.[id]){
      s.currentEvent=id;s.openCircle=true;store.save(s)
      this.world();return
    }
    wx.navigateTo({url:'/pages/event/index?id='+id})
  },
  openThread(e){this.setData({threadId:e.detail.id||e.currentTarget.dataset.id})},
  closeThread(){this.setData({threadId:''});this.refresh()},
  // A separate in-memory trial for the simulator, never the device store.
  previewRoom(e){
    const unpaid=e?.currentTarget?.dataset?.stage==='unpaid'
    if(!store.inRehearsal()||store.mode()==='trial')return
    const event=launch.series.find(e=>launch.active(e))
    if(!event)return wx.showToast({title:'示例活动已结束',icon:'none'})
    store.startTrial()
    const s=store.snapshot()
    Object.assign(s,{name:'示例访客',bio:'周末喜欢逛咖啡店。',roles:['设计'],avatar:'/assets/10.jpg',
      adult:true,registered:true,proofs:{kind:'在职',selfie:'已通过',status:'已通过'},
      yearProfile:{industry:'设计',topics:['咖啡'],reviewed:true}})
    if(!booking.apply(s,event)||!booking.review(s,event,'approved')||(!unpaid&&!booking.checkout(s,'ticket',event,'微信支付'))){
      store.endTrial()
      return wx.showToast({title:'示例场次暂不可用',icon:'none'})
    }
    store.save(s)
    this.close()
    wx.switchTab({url:'/pages/world/index',fail:()=>{store.endTrial();this.refresh()}})
  },
  trial(e){
    if(store.mode()==='trial'){store.endTrial();this.close();this.refresh();return}
    store.startTrial();this.close();this.refresh()
    const scene=e?.currentTarget?.dataset?.scene
    const url=scene==='season'?'/pages/register/index?season=1':
      scene==='film'?openings.share(1,booking.internalCode).path:'/pages/event/index?id=e2&invite=PAPER'
    wx.navigateTo({url,fail:()=>{store.endTrial();this.refresh()}})
  },
  mode(){wx.showActionSheet({itemList:['示例内容','空数据'],success:r=>{store.setMode(r.tapIndex===0?'sample':'empty');this.refresh();this.close()}})},
  replay(){wx.showModal({title:'再看一轮示例名片？',content:'保留已有聊天和报名。',success:r=>{if(!r.confirm)return;const s=store.snapshot();s.seen=[];s.plazaSkipped=[];store.save(s);this.close();this.world()}})}
})
