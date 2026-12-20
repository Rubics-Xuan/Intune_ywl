// The existing World tab owns the ticket, task, match and voucher surfaces.
const store=require('../../data/store')
const floor=require('../../data/floor')
const launch=require('../../data/launch')
const reveal=require('../../data/reveal')
const circle=require('../../data/circle')
const cloudLive=require('../../data/cloudLive')
const liveFloor=require('../../data/liveFloor')
// These positions are decorative. No location information is used.
function sky(people){
  return people.map((p,i)=>{
    const a=2*Math.PI*i/people.length-Math.PI/2,x=36*Math.cos(a),y=33*Math.sin(a)
    return {id:p.id,name:p.name,incho:p.incho,
      spot:'left:'+(50+x)+'%;top:'+(50+y)+'%;animation-delay:-'+(i*.73)+'s',
      beam:'width:'+Math.hypot(x,y*.66)+'%;transform:rotate('+Math.atan2(y*.66,x)+'rad)'}
  })
}
const tabs=['bingo','match']
// Keep confirmed introductions even when the event directory expires. Never
// copy an expired roster, chat text, pass or redemption code into the stub.
function introductions(s,night){
  return Object.keys(s.threads).filter(id=>s.threads[id].eventId===night.id&&!s.blocked?.[id])
    .sort((a,b)=>s.threads[b].updated-s.threads[a].updated)
    .map(id=>{
      const p=store.person(id,s)
      if(!p)return null
      const memory=Object.values(s.floor?.[night.id]?.toasts||{}).find(t=>t.id===id)
      return {id,name:p.name,photo:p.face,here:!!p.here,topic:memory?'一起点亮了「'+memory.label+'」':p.tags.join(' · '),known:!!s.threads[id].messages.length}
    }).filter(Boolean)
}
function panel(s,night,roster,d){
  const row=night?.onsite&&s.floor?.[night.id]
  const remote=night?.onsite&&launch.active(night)&&d.remoteVisit?.remote&&d.remoteVisit?.code?d.remoteVisit:null
  const recap=!!(!remote&&row&&s.registered&&s.adult&&s.applications[night.id]==='arrived'&&(row.ended||!launch.active(night)))
  const visit=remote||(row&&!recap?floor.view(s,night):null)
  const lane=visit&&(d.lane??row?.lane)||''
  const pick=visit?.people.find(p=>p.id===d.suggestionId)||visit?.people[0]
  const pending=remote?[]:roster.filter(p=>p.here&&p.liked)
  const mutual=(visit||recap)&&!remote?introductions(s,night):[]
  const gift=visit?.gifts.find(g=>g.kind===d.giftKind)
  const stars=lane==='match'?sky(visit.people):[]
  const contrast=visit&&opposite(visit,pick?.id)
  const q=(d.cellQuery||'').trim()
  const cell=visit&&d.sheet==='cell'?visit.board[d.cellIndex??visit.selected]:null
  const cellView=cell?{...cell,list:q?visit.candidates.filter(p=>p.name.includes(q)||p.job.includes(q)):visit.candidates}:null
  const guideOpen=!!(visit&&(d.guideOpen===true||(d.guideOpen===undefined&&!row?.guideSeen&&!d.sheet)))
  return {
    guideOpen,guideStep:d.guideStep??0,remoteVisit:remote,
    stars,seat:stars.findIndex(p=>p.id===pick?.id),cellView,pal:visit?.candidates.find(p=>p.id===d.palId)||null,
    different:contrast?.id||'',otherSide:pick&&pick.id===d.otherSide?d.otherSide:'',
    visit,recap,lane,guestPick:pick||null,suggestionId:pick?.id||'',
    keepsake:recap?{num:row.num,name:row.name,title:row.title,step:row.step}:null,
    pending,mutual,gift:gift||null,
    ...(d.sheet==='reward'&&!gift?{sheet:'',giftKind:''}:{}),
    ...(d.sheet==='cell'&&!cellView?{sheet:''}:{})
  }
}
function refresh(view,s,change){
  view.render(s,change)
  wx.nextTick?.(()=>reveal(view,'.floorPanel'))
}
function opposite(visit,id){
  return visit.people.slice(1).reverse().find(p=>p.id!==id&&!p.common)
}
const actions={
  showCodeHint(){wx.showToast?.({title:'把这 4 位数字告诉对方即可',icon:'none'})},
  openGuide(){this.render(store.snapshot(),{guideOpen:true,guideStep:0})},
  setGuideStep(e){this.setData({guideStep:Number(e.currentTarget.dataset.step)||0})},
  nextGuide(){const s=this.data.guideStep??0;if(s<2)this.setData({guideStep:s+1});else this.guideToGift()},
  closeGuide(){
    const s=store.snapshot(),id=this.data.night?.id
    if(id&&s.floor?.[id]){s.floor[id].guideSeen=true;store.save(s)}
    this.render(s,{guideOpen:false})
  },
  guideToGift(){
    this.closeGuide()
    this.showGift({currentTarget:{dataset:{kind:'welcome'}}})
  },
  toggleLane(e){
    const lane=e.currentTarget.dataset.lane
    if(!tabs.includes(lane))return
    if(!this.data.visit){this.showNightTicket();return}
    const s=store.snapshot(),night=store.event(this.data.night.id,s)
    if(!floor.view(s,night)){this.refresh();return}
    const selected=this.data.lane===lane?'':lane
    const first=selected==='bingo'&&s.floor[night.id].step===0
    if(first&&!floor.play(s,night,'open',0))return
    s.floor[night.id].lane=selected
    store.save(s)
    refresh(this,s,{lane:selected,notice:false,clink:null,...(first?{suggestionId:''}:{})})
  },
  openCell(e){
    const index=e.currentTarget.dataset.index
    if(!this.data.visit)return
    const s=store.snapshot()
    if(this.data.visit.remote){refresh(this,s,{lane:'bingo',sheet:'cell',cellIndex:+index,cellQuery:'',palId:'',meetCode:'',suggestionId:'',guideOpen:false});return}
    const night=store.event(this.data.night?.id,s),row=s.floor?.[night?.id]
    if(!row)return
    if(row.step===0)floor.play(s,night,'open',0)
    row.solved=row.solved||{}
    if(!(index in row.solved)&&!floor.play(s,night,'pick',row.step,index)){this.refresh();return}
    row.lane='bingo';row.guideSeen=true
    store.save(s)
    refresh(this,s,{lane:'bingo',sheet:'cell',cellIndex:+index,cellQuery:'',palId:'',meetCode:'',suggestionId:'',guideOpen:false})
  },
  searchGuest(e){this.render(store.snapshot(),{cellQuery:e.detail.value||'',palId:this.data.palId})},
  choosePal(e){this.render(store.snapshot(),{palId:e.currentTarget.dataset.id,meetCode:''})},
  inputMeetCode(e){this.setData({meetCode:e.detail.value})},
  likePal(e){this.react({currentTarget:{dataset:{action:'like'}}},e.currentTarget.dataset.id)},
  nextCell(){
    const next=this.data.visit?.selected??-1
    if(next<0){this.close();return}
    const s=store.snapshot(),night=store.event(this.data.night?.id,s)
    floor.play(s,night,'pick',s.floor[night.id].step,next)
    store.save(s)
    refresh(this,s,{sheet:'cell',cellIndex:next,cellQuery:'',palId:'',meetCode:''})
  },
  verifyGuest(){
    const id=this.data.palId,code=this.data.meetCode,night=this.data.night,v=this.data.visit
    const idx=this.data.sheet==='cell'?this.data.cellIndex:v?.selected
    if(!id||!night||this.data.lane!=='bingo'||idx===undefined||idx<0)return
    if(!/^\d{4}$/.test(code||'')){wx.showToast({title:'请输入 TA 的 4 位同频码',icon:'none'});return}
    if(v?.remote){this.verifyRemote(night.id,idx,id,code);return}
    const s=store.snapshot(),event=store.event(night.id,s)
    const res=floor.verify(s,event,idx,id,code)
    if(res==='badcode'){wx.showToast({title:'同频码不对，再核对一下',icon:'none'});return}
    if(res==='mismatch'){wx.showToast({title:'同频码正确，但 TA 不符合这一格',icon:'none'});return}
    if(!['ok','bingo','full'].includes(res)){this.refresh();return}
    s.floor[event.id].lane='bingo'
    store.save(s)
    wx.vibrateShort?.({type:'light',fail(){}})
    if(res==='full')wx.showToast({title:'九格全满！'+(event.perks?.[2]?.item||'Plus 大奖')+'已解锁',icon:'none'})
    else if(res==='bingo')wx.showToast({title:'连线成功！'+(event.perks?.[1]?.item||'Bingo 礼')+'已解锁',icon:'none'})
    refresh(this,s,{lane:'bingo',palId:'',meetCode:'',...(this.data.sheet==='cell'?{sheet:'cell',cellIndex:idx}:{})})
  },
  restBingo(){
    const s=store.snapshot(),id=this.data.night?.id
    if(!id||this.data.lane!=='bingo'||!s.floor?.[id])return
    s.floor[id].lane=''
    store.save(s)
    wx.showToast?.({title:'先放下手机聊聊，进度已保存',icon:'none'})
    refresh(this,s,{lane:'',notice:false})
  },
  startDial(e){this.dial=e.touches.length===1?e.touches[0]:null},
  endDial(e){
    const point=e.changedTouches[0],start=this.dial
    this.dial=null
    if(!point||!start)return
    const x=point.clientX-start.clientX,y=point.clientY-start.clientY
    if(Math.abs(x)>34&&Math.abs(x)>1.4*Math.abs(y))this.rotateGuest(null,x<0?1:-1)
  },
  rotateGuest(e,dir=1){
    const list=this.data.visit?.people
    if(!list?.length)return
    const cur=list.findIndex(p=>p.id===this.data.guestPick?.id)
    const id=e?.currentTarget.dataset.id
    const next=id?list.findIndex(p=>p.id===id):((cur<0?0:cur)+dir+list.length)%list.length
    if(next<0||next===cur)return
    const p=list[next]
    const different=opposite(this.data.visit,p.id)
    this.setData({guestPick:p,suggestionId:p.id,seat:next,different:different?.id||'',
      otherSide:e?.currentTarget.dataset.contrast?p.id:''})
    wx.vibrateShort?.({type:'light',fail(){}})
  },
  greetGuest(e){
    const p=this.data.guestPick
    if(!p||this.data.pair||e&&p.id!==e.currentTarget.dataset.id)return
    const s=store.snapshot(),night=store.event(this.data.night.id,s)
    if(!floor.view(s,night)?.people.some(x=>x.id===p.id)){this.refresh();return}
    this.react({currentTarget:{dataset:{action:'like'}}},p.id)
    if(!this.data.pair)wx.nextTick?.(()=>reveal(this,'.recBox'))
  },
  replyGuest(e){
    const id=e.currentTarget.dataset.id
    if(!this.data.visit||!this.data.pending.some(p=>p.id===id))return
    this.react({currentTarget:{dataset:{action:'return'}}},id)
  },
  showGift(e){
    const giftKind=e.currentTarget.dataset.kind
    const g=this.data.visit?.gifts.find(p=>p.kind===giftKind)
    if(!g||g.used)return
    if(g.locked){
      if(this.data.lane!=='bingo')this.toggleLane({currentTarget:{dataset:{lane:'bingo'}}})
      else reveal(this,'.floorPanel')
      return
    }
    const s=store.snapshot(),id=this.data.night?.id
    if(id&&s.floor?.[id]){s.floor[id].guideSeen=true;store.save(s)}
    this.render(s,{sheet:'reward',giftKind,guideOpen:false})
  },
  async verifyRemote(eventId,cellIndex,guestUid,code){
    try{
      const res=await cloudLive.request({action:'verifyCell',eventId,cellIndex,guestUid,code})
      wx.vibrateShort?.({type:'light',fail(){}})
      const plusItem=res.gifts?.find(g=>g.kind==='plus')?.item||'Plus 大奖'
      const bingoItem=res.gifts?.find(g=>g.kind==='bingo')?.item||'Bingo 礼'
      if(res.full)wx.showToast({title:'九格全满！'+plusItem+'已解锁',icon:'none'})
      else if(res.line>=0)wx.showToast({title:'连线成功！'+bingoItem+'已解锁',icon:'none'})
      const remoteVisit=await liveFloor.sync(null,eventId)
      if(!this.disposed)refresh(this,store.snapshot(),{remoteVisit,lane:'bingo',palId:'',meetCode:'',sheet:'cell',cellIndex})
    }catch(err){
      const msg=err.message==='CODE'?'编码不对，当面问问 TA 的同频码':err.message==='MISMATCH'?'编码对啦，但 TA 不符合这格':'校验失败，请重试'
      wx.showToast({title:msg,icon:'none'})
    }
  },
  inputStaffPin(e){this.setData({staffPin:e.detail.value})},
  async redeemRemote(eventId,kind){
    try{
      await cloudLive.request({action:'redeemGift',eventId,kind,staffPin:this.data.staffPin||''})
      wx.showToast({title:'核销成功',icon:'none'})
      const remoteVisit=await liveFloor.sync(null,eventId)
      if(!this.disposed)this.render(store.snapshot(),{remoteVisit,staffPin:''})
    }catch(err){
      wx.showToast({title:err.message==='DENIED'?'核销码不对，请店员输入':'暂不可核销',icon:'none'})
    }
  },
  redeemGift(){
    const {night,gift,sheet}=this.data
    if(!gift?.code||sheet!=='reward')return
    const remote=!!this.data.visit?.remote
    wx.showModal({
      title:'请店员确认核销',content:'核销后礼券将标记为已使用。',confirmText:'确认核销',cancelText:'再等等',
      success:({confirm})=>{
        if(!confirm)return
        if(remote){this.redeemRemote(night.id,gift.kind);return}
        const s=store.snapshot()
        if(floor.redeem(s,store.event(night.id,s),gift.kind,gift.code)){
          store.save(s)
          wx.vibrateShort?.({type:'light',fail(){}})
        }else wx.showToast({title:'这张券已不可用',icon:'none'})
        this.render(s)
      }
    })
  },
  afterParty(){
    const night=this.data.night
    if(!night?.onsite||!launch.active(night))return
    const ending=!this.data.recap
    wx.showModal({
      title:ending?'模拟散场？':'回到现场？',
      content:ending?'收起任务和兑换券，保留互选和聊天。之后可以继续演练。':'恢复本次进度。已使用的礼券不会重发。',
      confirmText:ending?'看票根':'继续',
      success:({confirm})=>{
        if(!confirm||night.id!==this.data.night?.id)return
        const s=store.snapshot()
        if(!s.floor?.[night.id]||!launch.active(night))return
        s.floor[night.id].ended=ending
        store.save(s)
        this.render(s,{lane:null,sheet:'',pair:null,focusGuest:'',giftKind:''})
        wx.pageScrollTo?.({scrollTop:0,duration:180})
      }
    })
  },
  continueChat(e){
    const id=e.currentTarget.dataset.id,s=store.snapshot()
    if(!this.data.mutual.some(p=>p.id===id)||this.data.night?.id!==s.threads[id]?.eventId||
      s.blocked?.[id]||!store.person(id,s)){this.refresh();return}
    this.matches(id)
  },
  toMember(){
    const s=store.snapshot()
    if(this.data.night&&s.vip){s.focusBenefit=this.data.night.id;store.save(s)}
    wx.switchTab({url:'/pages/me/index'})
  }
}
module.exports={actions,panel}
