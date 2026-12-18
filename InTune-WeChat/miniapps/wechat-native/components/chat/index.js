const schedule=require('../../data/scheduling')
const venue=require('../../data/venue')
const store=require('../../data/store')
const commit=require('../../data/render')
const pageSize=36
Component({
  properties:{peerId:{type:String,observer:'peerChanged'}},
  data:{persona:0,draft:'',messages:[],agentOpen:false,cardOpen:false,older:false,animateLog:false},
  lifetimes:{
    attached(){this.active=true;this.refresh()},
    detached(){this.active=false}
  },
  pageLifetimes:{show(){this.refresh()}},
  methods:{
    peerChanged(){if(this.active)this.refresh()},
    refresh(){this.render(store.snapshot())},
    earlier(){
      if(!this.data.older)return
      this.render(store.snapshot(),{},true)
    },
    render(s,patch={},earlier=false){
      const id=this.data.peerId,peer=store.person(id,s),t=s.threads[id]
      const all=t?.messages||[],count=all.length
      const trips=t?store.itineraries(t).map(trip=>({...trip,perk:venue.offer(s,id,trip)})):[]
      const fresh=this.thread!==id || this.mode!==store.mode() || count<(this.total||0)
      if(fresh){
        this.thread=id;this.mode=store.mode()
        this.start=Math.max(0,count-pageSize)
        Object.assign(patch,{draft:store.draft(id),cardOpen:false,agentOpen:false,checkingOut:false,benefit:null})
      }
      const previousStart=this.start
      if(earlier)this.start=Math.max(0,this.start-pageSize)
      // The bottom anchor is keyed by rendered rows, even with older history offscreen.
      const nextAnchor='end'+(count-this.start)+'t'+trips.length
      const tailChanged=fresh || this.total!==count || this.data.trips?.length!==trips.length
      this.total=count
      // Only the newly appended rows and newly confirmed trip need to cross the bridge.
      const changed=JSON.stringify(this.data.trips||[])!==JSON.stringify(trips)
      const full=fresh||earlier
      const begin=full?this.start:this.start+this.data.messages.length
      const rows=all.slice(begin).map(m=>({...m}))
      const updated=new Map()
      if(!full&&changed){
        for(const previous of this.data.trips||[]){
          const at=previous.after-1
          if(at>=this.start&&at<begin)updated.set(at,{...all[at],trips:[]})
        }
      }
      for(const trip of trips){
        const at=(trip.after||count)-1
        if(at<this.start || at>=count)continue
        if(at>=begin){
          const row=rows[at-begin]
          ;(row.trips||(row.trips=[])).push(trip)
        }else if(changed){
          if(!updated.has(at))updated.set(at,{...all[at],trips:[]})
          updated.get(at).trips.push(trip)
        }
      }
      if(full)patch.messages=rows
      else{
        rows.forEach((row,i)=>{patch['messages['+(begin-this.start+i)+']']=row})
        for(const [at,row] of updated){
          const i=at-this.start
          if(JSON.stringify(row.trips)!==JSON.stringify(this.data.messages[i]?.trips))patch['messages['+i+']']=row
        }
      }
      if(earlier || tailChanged){
        patch.animateLog=!full
        patch.anchor=earlier?'msg'+all[previousStart].id:count?nextAnchor:''
      }
      commit(this,{...patch,older:this.start>0,pay:!!t?.needsPro&&!s.pro,peer:peer&&t&&!s.blocked?.[id]?peer:null,persona:s.persona,
        eventTitle:t?.eventId?store.event(t.eventId)?.title||'同场':'',openerText:t?.opener||'',
        context:t?.context||null,version:t?.version||0,alternative:!!t?.alternative,
        question:t?.prompt||'',askFirst:!!t?.askFirst,
        trips,date:t?.date||'',when:t?.when||'',where:t?.where||s.city,
        memoryPrompt:!!t&&!s.asked&&store.photoMentions(t)>=2})
    },
    showCard(){if(this.data.peer)this.setData({cardOpen:true,focus:false})},
    blockUser(){
      const id=this.data.peerId
      if(!this.data.eventTitle)return
      wx.showModal({title:'屏蔽这位同场成员？',content:'隐藏会话，双方不再展示名片与同行权益，聊天记录保留在本机。',confirmText:'屏蔽',success:r=>{
        if(!r.confirm||id!==this.data.peerId)return
        const s=store.snapshot()
        if(!s.threads[id]?.eventId)return
        s.blocked={...s.blocked,[id]:true}
        store.keepDraft(id,'')
        store.save(s)
        this.triggerEvent('close')
      }})
    },
    backToChat(){this.setData({cardOpen:false})},
    close(){if(this.data.benefit){this.hideBenefit();return}if(this.data.cardOpen){this.backToChat();return}if(this.data.checkingOut){this.cancelCheckout();return}this.triggerEvent('close')},
    opener(){
      const p=this.data.peer
      const draft=this.data.openerText||(this.data.context?'你是怎么发现「'+this.data.context.work+'」的？':'看到你喜欢'+p.tags[0]+'，最近有什么新发现？')
      store.keepDraft(p.id,draft)
      this.setData({draft,focus:true})
    },
    blur(){this.setData({focus:false})},
    input(e){
      const draft=e.detail.value
      store.keepDraft(this.data.peerId,draft)
      this.setData({draft})
    },
    send(e){
      const text=(e?.type==='confirm'?e.detail.value:this.data.draft).trim()
      if(!text || !this.data.peer)return
      const s=store.send(this.data.peerId,text)
      if(!s)return
      store.keepDraft(this.data.peerId,'')
      this.render(s,{draft:'',agentOpen:false})
    },
    remember(){const s=store.snapshot();s.photoPreference=true;s.asked=true;s.memorySource=this.data.peerId;store.save(s);this.render(s)},
    dismiss(){const s=store.snapshot();s.asked=true;store.save(s);this.render(s)},
    agent(){this.setData({agentOpen:!this.data.agentOpen})},
    dismissTime(){
      const s=store.snapshot(),t=s.threads[this.data.peerId]
      if(!t||!t.want&&!['mine','offered'].includes(t.date))return
      schedule.clear(t)
      t.messages.push({id:t.messages.length,who:'agent',text:'这次先不定，想好了再约。'})
      t.updated=Date.now()
      store.save(s);this.render(s)
    },
    schedule(){
      const s=store.snapshot(),t=s.threads[this.data.peerId];if(!t)return
      store.offerDate(s,t);store.save(s);this.render(s,{agentOpen:false})
    },
    upgrade(){this.setData({checkingOut:true})},
    cancelCheckout(){
      const s=store.snapshot(),t=s.threads[this.data.peerId]
      if(t?.needsPro){schedule.clear(t);store.save(s)}
      this.render(s,{checkingOut:false,pay:false})
    },
    paid(){this.setData({checkingOut:false});this.schedule()},
    propose(){const s=store.snapshot(),p=this.data.peer,e=store.cityEvents(s)[0];if(!e||!p)return
      const t=s.threads[p.id];t.messages.push({id:t.messages.length,who:'me',text:'一起去「'+e.title+'」？',eventId:e.id});t.updated=Date.now();store.save(s);this.render(s,{agentOpen:false})},
    event(e){wx.navigateTo({url:'/pages/event/index?id='+e.currentTarget.dataset.id})},
    confirm(){this.accept(false)},
    peerConfirm(){this.accept(true)},
    accept(peer){
      const s=store.snapshot(),t=s.threads[this.data.peerId]
      if(schedule.confirm(s,t,this.data.version,peer))store.save(s)
      this.render(s)
    },
    revise(e){
      const s=store.snapshot(),t=s.threads[this.data.peerId]
      if(!t||!schedule.revise(t,e.currentTarget.dataset.key))return
      store.save(s);this.render(s,{focus:true,agentOpen:false})
    },
    manage(e){
      const {key,action}=e.currentTarget.dataset
      const trip=this.data.trips.find(item=>item.key===key)
      if(!trip)return
      const id=this.data.peerId
      const benefit={peerId:id,key,at:trip.confirmedAt,site:trip.perk.shop?.id}
      if(action==='show'){
        if(venue.pass(store.snapshot(),benefit))this.setData({benefit})
        return
      }
      const apply=()=>{
        if(id!==this.data.peerId)return
        const s=store.snapshot(),t=s.threads[id]
        if(!t?.trips?.some(v=>v.key===key&&v.confirmedAt===trip.confirmedAt))return
        const ok=action==='cancel'?schedule.cancel(t,key):venue.visit(s,benefit,action)
        if(ok)store.save(s)
        this.render(s)
      }
      if(action==='cancel')wx.showModal({title:'取消这次见面？',content:'本次行程的同行码也将失效。',success:r=>{if(r.confirm)apply()}})
      else apply()
    },
    hideBenefit(){this.render(store.snapshot(),{benefit:null})},
    map(e){
      const place=e?.currentTarget?.dataset?.place||this.data.where
      const partner=venue.shops.find(p=>p.area===place||p.name===place)
      wx.navigateTo({url:'/pages/map/index?'+(partner?'event='+partner.id:'place='+encodeURIComponent(place))})
    }
  }
})
