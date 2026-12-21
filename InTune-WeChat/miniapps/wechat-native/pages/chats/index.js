const store=require('../../data/store')
const commit=require('../../data/render')
const regions=require('../../data/places')
const circle=require('../../data/circle')
const navigation=require('../../data/navigation')
Page({
  data:{persona:0,tab:'inbox',search:'',rows:[],swiped:'',side:'',ready:false,undoId:'',card:null},
  onShow(){
    const s=store.snapshot()
    const focus=s.focusMatch
    if(focus){
      delete s.focusMatch
      store.save(s);this.focus=focus
      wx.pageScrollTo?.({scrollTop:0,duration:0})
    }
    const session=focus||!Object.keys(s.threads).length||s.yearProfile?.reviewed||s.applications.bar26||s.applications.spa26||Object.values(s.threads).some(t=>t.eventId)
    const opening=focus||session&&(this.lastMode!==store.mode()||!this.data.season&&s.yearProfile?.reviewed)
    const hasChat=opening&&!focus&&Object.entries(s.threads).some(([id,t])=>
      t.messages.length&&s.hidden[id]!==t.updated&&!s.blocked?.[id]&&store.person(id,s))
    const patch=opening?{tab:hasChat?'inbox':'matches',swiped:'',search:'',card:null,threadId:''}:{}
    if(focus&&s.threads[focus]?.eventId&&!s.blocked?.[focus]&&store.person(focus,s)){
      this.prepareChat(s,focus)
      patch.threadId=focus
    }
    this.render(s,{...patch,navStyle:navigation.style()})
  },
  onResize:navigation.resize,
  onHide(){this.origin=null},
  onUnload(){this.onHide()},
  refresh(){this.render(store.snapshot())},
  render(s,changes={}){
    if(this.lastMode && this.lastMode!==store.mode()){
      changes={tab:'inbox',search:'',threadId:'',card:null,swiped:'',undoId:'',...changes}
    }
    this.lastMode=store.mode()
    const matches=[]
    const visible=Object.entries(s.threads).map(([id,t])=>{
      const p=store.person(id,s)
      if(!p || s.blocked?.[id])return null
      const event=t.eventId?store.event(t.eventId,s):null,draft=store.draft(id)
      if(t.eventId){
        if(!event)return null
        const arrived=s.applications[event.id]==='arrived'
        const onsitePerks=arrived&&!!event.onsite&&!!event.perks?.length
        matches.push({id,updated:t.updated,name:p.name,face:p.face,job:p.job,story:p.story,
          place:event.title,photo:event.photo,date:event.date,pass:arrived?(event.onsite&&event.end>Date.now()&&!s.floor?.[event.id]?.ended?'回到现场':'票根'):s.timeChanges?.[event.id]?.pending?'确认改期':circle.access(s,event)==='full'?'入场码':'活动详情',
          event:event.id,source:t.viaCode?'现场已认识 ›':'已互选 ›',
          offerLabel:onsitePerks?'礼券与票根 ›':event.onsite?'':'同行礼遇 ›',
          tags:(p.tags||[]).join(' · '),draft:!!draft&&draft!==t.opener,
          opener:draft||(!t.messages.length?t.opener:'')})
      }
      if(s.hidden[id]===t.updated)return null
      const last=t.messages[t.messages.length-1]
      const d=new Date(t.updated)
      return {id,event:event?.short||'',name:p.name,face:p.face,pinned:!!s.pins[id],updated:t.updated,time:d.toTimeString().slice(0,5),
        preview:draft?'［草稿］'+draft:t.date==='confirmed' && t.messages.length===(t.confirmedAtMessage??t.trips?.[t.trips.length-1]?.after)?'约好了 · '+t.when+' · '+t.where:last?last.text:t.eventId?'已互选，打个招呼吧':t.context?'同场 · '+t.context.title:p.quote}
    }).filter(Boolean)
    matches.sort((a,b)=>Number(b.id===this.focus)-Number(a.id===this.focus)||b.updated-a.updated)
    // Group by the most recent match in each session so every portrait sits
    // under the correct event, even when recent conversations interleave.
    const order=[...new Set(matches.map(m=>m.event))]
    matches.sort((a,b)=>order.indexOf(a.event)-order.indexOf(b.event))
    const shown=new Set()
    for(const m of matches){
      m.cover=!shown.has(m.event)
      shown.add(m.event)
    }
    this.visibleRows=visible.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updated-a.updated)
    const freshMatches=matches.filter(m=>!s.threads[m.id]?.messages?.length).map(m=>{
      const memory=Object.values(s.floor?.[m.event]?.toasts||{}).find(t=>t.id===m.id)
      return {...m,why:memory?'一起点亮了「'+memory.label+'」':m.place+(m.tags?' · '+m.tags:'')}
    })
    const chatRows=this.visibleRows.filter(r=>s.threads[r.id]?.messages?.length||r.preview.startsWith('［草稿］'))
    this.dates=store.upcomingDates(s)
    const result=this.filtered(changes.search??this.data.search)
    const available=store.deck(s).filter(p=>!s.threads[p.id]&&!s.likes?.[p.id])
    const candidates=available.filter(p=>!s.plazaSkipped.includes(p.id))
    const interest=s.photoPreference?'摄影':(s.interest || '')
    const candidate=candidates.find(p=>p.tags.includes(interest))||candidates[0]||null
    commit(this,{...changes,...result,matches,freshMatches,chatRows,season:!!s.yearProfile?.reviewed,ready:!!candidate,theme:store.theme(s),threadCount:visible.length,
      canRevisit:available.length>0,candidate,persona:s.persona,
      reason:candidate && (interest&&candidate.tags.includes(interest)?'你们都喜欢'+interest+'。':'TA 喜欢'+candidate.tags[0]+'，也许会聊得来。')})
  },
  filtered(text){
    const query=text.trim().toLowerCase()
    const rows=this.visibleRows.filter(r=>(r.name+' '+r.preview+' '+r.event).toLowerCase().includes(query))
    const trip=this.dates.find(t=>rows.some(row=>row.id===t.id))
    if(!trip)return {rows,nextMeet:null}
    const city=store.cities.find(c=>trip.where===c||regions[c].places.some(p=>p.name===trip.where||p.district===trip.where))
    return {rows,nextMeet:{...trip,image:city?regions[city].image:''}}
  },
  tab(e){
    const tab=e.currentTarget.dataset.tab
    if(this.data.tab===tab)return
    commit(this,{tab,swiped:'',search:'',...this.filtered('')})
    wx.pageScrollTo?.({scrollTop:0,duration:0})
  },
  skipIntro(){const p=this.data.candidate;if(!p)return;const s=store.snapshot();s.plazaSkipped.push(p.id);store.save(s);this.render(s)},
  revisit(){const s=store.snapshot();s.plazaSkipped=[];store.save(s);this.render(s)},
  locate(){
    const place=this.data.nextMeet?.where
    if(!place)return
    const event=place==='东四'?'bar26':place==='望京'?'spa26':''
    wx.navigateTo({url:'/pages/map/index?'+(event?'event='+event:'place='+encodeURIComponent(place))})
  },
  toPlaza(){this.tab({currentTarget:{dataset:{tab:'plaza'}}})},
  introduce(){
    const p=this.data.candidate
    if(!p)return
    store.requireAdult(state=>{
      if(this.data.candidate?.id!==p.id)return
      if(!store.deck(state).some(item=>item.id===p.id)){this.closeCard();this.refresh();return}
      state.seen.push(p.id)
      if(store.startConversation(p.id,state)){
        this.render(state,{threadId:p.id,swiped:'',tab:'inbox',card:null,search:''})
      }else{
        this.render(state,{card:null})
        wx.showToast?.({title:'互选后即可开聊',icon:'none'})
      }
    })
  },
  search(e){
    const search=e.detail.value||''
    commit(this,{search,swiped:'',...this.filtered(search)})
  },
  agentThread(e){this.enter(e.detail.id,{tab:'inbox',search:''})},
  enter(id,changes={}){this.render(store.snapshot(),{...changes,threadId:id,swiped:'',card:null})},
  closeThread(){this.render(store.snapshot(),{threadId:''})},
  ticket(e){
    const id=e.currentTarget.dataset.id
    if(this.data.matches.some(m=>m.event===id&&(m.pass==='回到现场'||m.pass==='票根'&&store.event(id)?.onsite))){
      const s=store.snapshot()
      s.currentEvent=id;s.openCircle=true;store.save(s)
      this.world();return
    }
    const ticket=this.data.matches.some(m=>m.event===id&&m.pass==='入场码')
    wx.navigateTo({url:'/pages/event/index?id='+id+(ticket?'&pass=1':'')})
  },
  match(e){
    const id=e.currentTarget.dataset.id,s=store.snapshot(),t=s.threads[id]
    if(!t?.eventId||!store.person(id,s))return
    if(e.currentTarget.dataset.offer){
      if(s.applications[t.eventId]==='arrived'&&store.event(t.eventId)?.perks?.length){this.ticket({currentTarget:{dataset:{id:t.eventId}}});return}
      s.focusBenefit=t.eventId
      store.save(s)
      wx.switchTab({url:'/pages/me/index'})
      return
    }
    this.prepareChat(s,id)
    this.render(s,{threadId:id,swiped:'',card:null})
  },
  prepareChat(s,id){
    const t=s.threads[id]
    if(!store.draft(id)&&!t.messages.length)store.keepDraft(id,t.opener)
    delete s.hidden[id]
    store.save(s)
  },
  open(e){
    const id=e.currentTarget.dataset.id
    if(this.blocked===id)return
    if(this.data.swiped===id){this.setData({swiped:''});return}
    this.enter(id)
  },
  touchStart(e){this.blocked='';this.origin=e.touches[0]},
  touchEnd(e){
    if(!this.origin)return
    const p=e.changedTouches[0],dx=p.clientX-this.origin.clientX,dy=p.clientY-this.origin.clientY
    this.origin=null
    if(Math.abs(dx)<=36 || Math.abs(dx)<=1.3*Math.abs(dy))return
    this.blocked=e.currentTarget.dataset.id
    const side=dx>0?'left':'right'
    const close=this.data.swiped===this.blocked && this.data.side!==side
    this.setData({swiped:close?'':this.blocked,side})
  },
  menu(e){
    const id=e.currentTarget.dataset.id
    this.setData({swiped:this.data.swiped===id?'':id,side:'both'})
  },
  pin(){
    const s=store.snapshot(),id=this.data.swiped
    if(!s.threads[id])return
    s.pins[id]=!s.pins[id];store.save(s)
    this.render(s,{swiped:''})
  },
  remove(){
    const s=store.snapshot(),id=this.data.swiped
    if(!s.threads[id])return
    s.hidden[id]=s.threads[id].updated
    store.keepDraft(id,'');store.save(s)
    this.render(s,{swiped:'',undoId:id})
  },
  undo(){
    const s=store.snapshot()
    delete s.hidden[this.data.undoId];store.save(s)
    this.render(s,{undoId:''})
  },
  showCard(e){
    const tapped=e?.currentTarget?.dataset?.id
    if(tapped && this.blocked===tapped && this.data.swiped===tapped)return
    const id=tapped||this.data.swiped
    const known=this.data.rows.some(row=>row.id===id)||this.data.matches.some(row=>row.id===id)
    if(!known && (!this.data.ready || this.data.candidate?.id!==id))return
    this.setData({card:store.person(id),known,swiped:''})
  },
  cardChat(){
    const id=this.data.card?.id
    if(!id)return
    if(this.data.card.eventId){this.match({currentTarget:{dataset:{id}}});return}
    if(this.data.known && this.data.rows.some(row=>row.id===id)){
      this.enter(id)
    }else if(id===this.data.candidate?.id)this.introduce()
  },
  closeCard(){this.setData({card:null})},
  world(){wx.switchTab({url:'/pages/world/index'})}
})
