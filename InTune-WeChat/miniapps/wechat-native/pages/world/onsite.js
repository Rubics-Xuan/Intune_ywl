// The existing World tab owns the ticket, task, match and voucher surfaces.
const store=require('../../data/store')
const floor=require('../../data/floor')
const launch=require('../../data/launch')
const reveal=require('../../data/reveal')
const circle=require('../../data/circle')
const art=['photo','song','art','code','','trip','book','cup','walk']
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
  const recap=!!(row&&s.registered&&s.adult&&s.applications[night.id]==='arrived'&&(row.ended||!launch.active(night)))
  const visit=row&&!recap?floor.view(s,night):null
  const lane=visit&&(d.lane??row.lane)||''
  const clink=visit&&lane==='bingo'&&d.clink?.event===night.id&&visit.selected===d.clink.index&&
    d.clink.step===visit.step&&(!d.clink.id||roster.some(p=>p.id===d.clink.id&&p.here&&p.linked))?d.clink:null
  const pick=visit?.people.find(p=>p.id===d.suggestionId)||visit?.people[0]
  const pending=roster.filter(p=>p.here&&p.liked)
  const mutual=visit||recap?introductions(s,night):[]
  const gift=visit?.gifts.find(g=>g.kind===d.giftKind)
  const stamp=visit?.gifts.find(g=>g.kind==='bingo')
  const stars=lane==='match'?sky(visit.people):[]
  const contrast=visit&&opposite(visit,pick?.id)
  const token=visit?.board.filter(c=>c.marked&&c.index!==4).map(c=>c.label).join(' · ')
  for(const cell of visit?.board||[]){
    const pal=row.toasts?.[cell.index]
    if(cell.marked&&pal&&mutual.some(p=>p.id===pal.id))cell.pal={incho:store.person(pal.id,s).incho}
  }
  return {
    clink,stars,art,token:token||'',seat:stars.findIndex(p=>p.id===pick?.id),
    different:contrast?.id||'',otherSide:pick&&pick.id===d.otherSide?d.otherSide:'',
    visit,recap,lane,guestPick:pick||null,suggestionId:pick?.id||'',
    keepsake:recap?{num:row.num,name:row.name,title:row.title,step:row.step}:null,
    pending,mutual,stamp:stamp||null,gift:gift||null,
    greeting:visit?.step===1?'相遇':visit?.step===2?'交换':'',
    ...(d.sheet==='reward'&&!gift?{sheet:'',giftKind:''}:{})
  }
}
function refresh(view,s,change){
  view.render(s,change)
  wx.nextTick?.(()=>reveal(view,'.floorPanel'))
}
function opposite(visit,id){
  return visit.people.slice(1).reverse().find(p=>p.id!==id&&!p.common&&!p.tags.includes(visit.tag))
}
const actions={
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
  playCard(e){
    const {action,step,index}=e.currentTarget.dataset
    if(this.data.clink||this.data.lane!=='bingo')return
    const s=store.snapshot(),night=store.event(this.data.night?.id,s)
    if(!floor.play(s,night,action,step,index)){this.refresh();return}
    s.floor[night.id].lane='bingo'
    store.save(s)
    refresh(this,s,{lane:'bingo',suggestionId:''})
    if(action==='stamp')wx.vibrateShort?.({type:'light',fail(){}})
  },
  startClink(e){
    const {night,visit,pair}=this.data
    const id=e.currentTarget.dataset.id||''
    if(!visit||visit.step>=3||this.data.clink||id&&pair?.id!==id&&!this.data.mutual.some(p=>p.id===id))return
    const s=store.snapshot(),event=store.event(night.id,s)
    const friend=id&&circle.cards(s,event).find(p=>p.id===id&&p.here&&p.linked)
    if(id&&!friend||!floor.view(s,event))return this.refresh()
    if(!visit.step){
      if(!floor.play(s,event,'open',0))return this.refresh()
      const cell=floor.view(s,event).board.find(c=>friend&&friend.tags.includes(c.tag))
      if(cell)floor.play(s,event,'pick',1,cell.index)
    }
    const active=floor.view(s,event)
    if(visit.step&&visit.selected!==active.selected)return this.refresh()
    s.floor[event.id].lane='bingo'
    store.save(s)
    const clink={event:event.id,step:active.step,index:active.selected,id,name:friend?.name||'朋友',side:''}
    refresh(this,s,{clink,lane:'bingo',pair:null,myFace:'',notice:false})
  },
  touchCup(e){
    const c=this.data.clink,side=e.currentTarget.dataset.side
    if(!c||!['a','b'].includes(side)||side===c.side||c.side==='both')return
    if(!c.side){this.setData({clink:{...c,side}});return}
    const s=store.snapshot(),event=store.event(c.event,s),v=floor.view(s,event)
    if(!v||v.selected!==c.index||v.step!==c.step||this.data.night?.id!==c.event||
      c.id&&!circle.cards(s,event).some(p=>p.id===c.id&&p.here&&p.linked)||
      !floor.play(s,event,'stamp',c.step,c.index)){
      this.render(s,{clink:null});return
    }
    if(c.id){
      const row=s.floor[c.event]
      row.toasts={...row.toasts,[c.index]:{id:c.id,label:v.label}}
    }
    store.save(s)
    wx.vibrateShort?.({type:'medium',fail(){}})
    this.setData({clink:{...c,side:'both'}})
    clearTimeout(this.completing)
    this.completing=setTimeout(()=>{
      if(this.data.clink?.side==='both')this.closeClink()
    },800)
  },
  closeClink(){
    clearTimeout(this.completing)
    refresh(this,store.snapshot(),{clink:null,suggestionId:''})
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
    if(!list?.length||this.data.lane!=='match')return
    const id=e?.currentTarget.dataset.id
    const next=id?list.findIndex(p=>p.id===id):(this.data.seat+dir+list.length)%list.length
    if(next<0||next===this.data.seat)return
    const p=list[next]
    const different=opposite(this.data.visit,p.id)
    this.setData({guestPick:p,suggestionId:p.id,seat:next,different:different?.id||'',
      otherSide:e?.currentTarget.dataset.contrast?p.id:''})
    wx.vibrateShort?.({type:'light',fail(){}})
  },
  greetGuest(e){
    const p=this.data.guestPick
    if(!p||this.data.lane!=='match'||this.data.pair||e&&p.id!==e.currentTarget.dataset.id)return
    const s=store.snapshot(),night=store.event(this.data.night.id,s)
    if(!floor.view(s,night)?.people.some(x=>x.id===p.id)){this.refresh();return}
    this.react({currentTarget:{dataset:{action:'like'}}},p.id)
    if(!this.data.pair)wx.nextTick?.(()=>reveal(this,'.sentGuest'))
  },
  replyGuest(e){
    const id=e.currentTarget.dataset.id
    if(!this.data.visit||this.data.lane!=='match'||!this.data.pending.some(p=>p.id===id))return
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
    this.render(store.snapshot(),{sheet:'reward',giftKind})
  },
  redeemGift(){
    const {night,gift,sheet}=this.data
    if(!gift?.code||sheet!=='reward')return
    const s=store.snapshot()
    if(floor.redeem(s,store.event(night.id,s),gift.kind,gift.code)){
      store.save(s)
      wx.vibrateShort?.({type:'light',fail(){}})
    }else wx.showToast({title:'这张券已不可用',icon:'none'})
    this.render(s)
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
