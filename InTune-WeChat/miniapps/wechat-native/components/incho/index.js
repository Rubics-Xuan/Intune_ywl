const circle=require('../../data/circle')
const floor=require('../../data/floor')
const launch=require('../../data/launch')
const store=require('../../data/store')
const commit=require('../../data/render')
const {parse}=require('../../data/scheduling')
Component({
  properties:{floating:Boolean,persona:Number,eventId:String,peerId:String,atCircle:Boolean},
  data:{panel:'',draft:'',history:[],peer:null},
  pageLifetimes:{
    show(){
      if(this.data.panel==='trips'){
        const {trips,events}=this.context(store.snapshot())
        commit(this,{trips,events})
      }
    }
  },
  methods:{
    context(s){
      const source=store.person(s.memorySource,s)
      const trips=store.upcomingDates(s)
      const events=store.events(s).filter(e=>s.applications[e.id]).map(e=>({...e,status:store.admission(s,e)}))
      const suggestion=store.event(this.data.eventId,s)||store.cityEvents(s)[0]||null
      return {sameNight:!!(this.data.atCircle&&circle.access(s,suggestion)),owner:s.registered?s.name:'',city:s.city,notes:s.notes,memory:s.photoPreference,source:source?.name||'',trips,events,suggestion}
    },
    open(panel='assistant',id=''){
      this.outingIntent=null
      this.intros=null
      const s=store.snapshot(),peer=store.person(id,s)||null
      this.savedDraft=''
      commit(this,{...this.context(s),panel:typeof panel==='string'?panel:'assistant',peer,contact:null,history:[],draft:'',offered:false,editing:-1,anchor:'',learnedOpen:false})
    },
    onsiteHint(id){
      const s=store.snapshot(), night=store.event(this.data.eventId,s)
      const live=this.data.atCircle&&floor.view(s,night)
      if(!live){this.open();return}
      const person=id?live.people.find(p=>p.id===id):live.people[0]
      this.open()
      const task=live.step===1||live.step===2
      const text=id&&person?'可以问问 '+person.name+'「'+person.reason.replace(/^你们都喜欢[^。]+。/,'')+'」':
        task&&person?'找 '+person.name+' 试试。'+person.why:live.step===3?'三格集齐了。聊得来的人，在「匹配」里还能找到。':
        live.step===0?'到'+live.table+'领卡就好，想坐哪儿都行。':'可以换一张，或者先歇一会儿。'
      const show=person&&(task||id)
      this.intros={id:night.id,wanted:'',seen:show?[person.id]:[]}
      this.setData({history:[{who:'incho',text}],contact:show?{id:person.id,name:person.name,incho:person.incho}:null})
    },
    toggle(){
      const id=this.data.peerId
      if(id)this.open('peer',id)
      else this.open()
    },
    back(){
      const panel=this.data.panel==='edit'?'notes':this.data.peer?'peer':'assistant'
      this.setData({panel,draft:panel==='notes'?'':this.savedDraft,editing:-1})
    },
    close(){this.setData({panel:'',peer:null})},
    input(e){this.setData({draft:e.detail.value})},
    tool(e){
      const panel=e.currentTarget.dataset.panel
      if(panel==='home'){this.close();wx.switchTab({url:'/pages/me/index'});return}
      this.savedDraft=this.data.draft
      this.setData({panel,draft:''})
    },
    change(s,patch={}){
      store.save(s)
      const context=this.context(s)
      if(this.data.offered)delete context.suggestion
      commit(this,{...context,...patch})
      this.triggerEvent('update')
    },
    command(){this.respond(this.data.draft.trim())},
    respond(raw,s=store.snapshot()){
      if(!raw)return
      const i=this.data.history.length,patch={draft:'',anchor:'agent'+(i+1)}
      let answer='',changed=false
      const note=raw.match(/^(?:请)?(?:帮我)?(?:记住|记下|记一下)[，,：:\s]*(.+)/)
      const city=store.cities.find(c=>raw.includes(c))
      const parsed=parse(raw), {day,topic}=parsed
      const outing=!!this.data.peer || !!parsed.hour || !!parsed.period || parsed.stop || parsed.negative || !!day || !!topic || /想去|想拍|想听|找个|推荐|活动|去哪里/.test(raw)
      const night=store.event(this.data.eventId,s)
      const atEvent=!note&&!this.data.peer&&this.data.atCircle&&launch.isLaunch(night)
      const live=atEvent&&floor.view(s,night)
      const more=atEvent&&this.intros?.id===night.id&&/换一?[个人位]|下一个|再来|还有谁|再推荐/.test(raw)
      const looking=atEvent&&(more||/谁|认识|找个人|打招呼|推荐个人|同场的[人朋友]/.test(raw))
      if(atEvent&&/入场码|入场券|出示门票|打开门票|签到码/.test(raw)&&circle.access(s,night)==='full'&&s.applications[night.id]==='approved'){
        this.close()
        this.triggerEvent('ticket')
        return
      }
      patch.contact=null
      if(live&&/领卡|桌号|哪桌|哪一桌|坐哪|名牌/.test(raw)){
        answer='名牌在入口，去'+live.table+'拿任务卡，之后想坐哪儿都行。'
      }else if(live&&/兑换|奖励|到店礼|领饮品/.test(raw)){
        answer=live.gifts.map(g=>g.name+' · '+(g.used?'已兑换':g.locked?'连成一线后解锁':g.item+'，'+g.terms)).join('。')||'这场没有设置兑换。'
      }else if(live&&!looking&&/bingo|任务|盲盒|盖章/i.test(raw)){
        answer=live.task|| (live.step===3?'三格都集齐了，去看看你的 Bingo 礼吧。':'在 Bingo 台拆开盲盒，聊两件小事就能连成一线。')
      }else if(looking){
        const wanted=topic||(/旅行|旅游|旅途/.test(raw)&&!parsed.negative?'旅行':'')||(more&&!parsed.negative?this.intros.wanted:'')
        if(!more||this.intros.wanted!==wanted)this.intros={id:night.id,wanted,seen:[]}
        const scope=circle.access(s,night)
        const people=(live?live.people:circle.cards(s,night,wanted)).filter(p=>
          (!wanted||p.tags.includes(wanted))&&!p.tags.includes(parsed.excludedTopic)&&!this.intros.seen.includes(p.id))
        const person=people.find(p=>!p.liked&&!p.linked)||people[0]
        patch.offered=false
        if(person){
          this.intros.seen.push(person.id)
          patch.contact={name:person.name,incho:person.incho,id:person.id}
          answer=person.name+'。'+(person.why||person.reason)
        }else if(!scope){
          answer='等这场开放同场名片，我再帮你找。'
        }else{
          answer=scope==='preview'?'确认参加后才能查看本场名片。':'暂时没有更多人选，换个话题试试？'
        }
      }else if(!note&&!this.data.peer&&launch.isLaunch(night)&&/一个人|在哪|怎么去|我买|几点|入场|签到|带什么|票价|定金|酒水|饮品|折扣|多少钱|名额|审核|付款/.test(raw)){
        patch.suggestion=night;patch.offered=true
        const admission=store.admission(s,night)
        answer=/一个人/.test(raw)?'当然可以一个人来。'+(['已领票','已锁位'].includes(admission)?night.host:night.tagline):
          /审核|付款|入场|签到|我买/.test(raw)?(admission?'这场'+admission+'。':'先提交申请，通过后再付款。')+(['已领票','已锁位'].includes(admission)?night.host:''):
          night.time+' · '+night.area+(night.depositFen?'，审核通过后付定金 ¥'+night.fee+'，'+night.includes:'，¥'+night.fee+' 含'+night.includes)+'。'
      }else if(/^(恢复推荐|清除这次安排)$/.test(raw)){
        this.outingIntent=null;patch.offered=false
        patch.suggestion=store.cityEvents(s)[0]||null
        if(!this.data.peer)this.triggerEvent('outing',{day:'',topic:''})
        answer='已恢复平常的推荐。'
      }else if(!note && /记忆|记得|行程|我的报名/.test(raw)){
        this.savedDraft=''
        this.setData({panel:/记忆|记得/.test(raw)?'notes':'trips',draft:''});return
      }
      else if(!note && outing){
        if(parsed.stop || parsed.negative&&!day&&!topic){
          this.outingIntent=null
          answer='好，这次先不安排。'
          patch.offered=false;patch.suggestion=null
          if(!this.data.peer)this.triggerEvent('outing',{day:'',topic:''})
        }else if(!day && !topic && !city && !parsed.period && !parsed.hour && !/推荐|活动|去哪里/.test(raw)){
          answer='你想看哪类活动？可以说「周日听歌」或「拍照」。'
          patch.offered=false
        }else{
          const prior=this.outingIntent||{}
          const intent={city:city||prior.city||s.city,day:day==='周末'?'':day||(prior.day!==parsed.excluded?prior.day:'')||'',topic:topic||(prior.topic!==parsed.excludedTopic?prior.topic:'')||'',period:parsed.period||(!day&&!parsed.hour?prior.period:'')||'',hour:parsed.hour||(!day&&!parsed.period?prior.hour:'')||''}
          const row=store.recommendedEvents(s,intent)[0]
          this.outingIntent=intent
          patch.suggestion=row?.event||null;patch.offered=!!row
          answer=row ? '可以去「'+row.event.title+'」，'+row.event.time+'在'+row.event.area+'。' : intent.city+'暂时没有符合这次安排的场次。'
          if(!this.data.peer && intent.city===s.city)this.triggerEvent('outing',{day:intent.day,topic:intent.topic,hour:intent.hour,period:intent.period})
        }
      }
      else if(note){const value=note[1].trim().slice(0,200);if(value&&!s.notes.includes(value))s.notes.unshift(value);changed=true;answer='记下了。'}
      else if(city){s.city=city;changed=true;patch.offered=false;this.outingIntent=null;answer='城市已改为'+city+'。'}
      else if(/我的主页|打开我的/.test(raw)){this.close();wx.switchTab({url:'/pages/me/index'});return}
      else answer='可以和我聊想去的地方，也可以让我记下一件关于你的事。'
      patch['history['+i+']']={who:'me',text:raw}
      patch['history['+(i+1)+']']={who:'incho',text:answer}
      if(changed)this.change(s,patch)
      else commit(this,patch)
    },
    meetGuest(){
      if(!this.data.contact)return
      const id=this.data.contact.id
      this.close()
      this.triggerEvent('guest',{id})
    },
    suggest(){
      if(this.data.sameNight&&!this.data.peer){this.respond('想认识同场的人，你推荐谁？');return}
      const topic=this.data.peer?.tags[0],s=store.snapshot()
      const supported=topic && store.cityEvents(s).some(e=>e.tags.includes(topic))
      this.respond(supported?'想找一场'+topic+'活动':'推荐一场同城活动',s)
    },
    recommend(){const s=store.snapshot();this.respond('想和 TA 在'+s.city+'找个地方拍照',s)},
    invite(){const e=this.data.suggestion,p=this.data.peer
      if(!e || !this.data.offered || !['assistant','peer'].includes(this.data.panel))return
      if(!p){wx.navigateTo({url:'/pages/event/index?id='+e.id});return}
      store.requireAdult(s=>{
        if(!this.data.panel || this.data.peer?.id!==p.id)return
        if(!store.startConversation(p.id,s,e)){
          wx.showToast?.({title:'互选后才能发送活动',icon:'none'})
          return
        }
        this.close();this.triggerEvent('talk',{id:p.id})
      })
    },
    learn(){this.setData({learnedOpen:!this.data.learnedOpen})},
    forget(){const s=store.snapshot();s.photoPreference=false;delete s.memorySource;this.change(s)},
    edit(e){const i=Number(e.currentTarget.dataset.i);this.setData({panel:'edit',editing:i,draft:this.data.notes[i]})},
    saveNote(){const s=store.snapshot(),v=this.data.draft.trim();if(!v)return;s.notes.splice(this.data.editing,1,v);this.change(s,{panel:'notes',draft:''})},
    removeNote(){const s=store.snapshot();s.notes.splice(this.data.editing,1);this.change(s,{panel:'notes',draft:''})},
    trip(e){const id=e.currentTarget.dataset.id;this.close();this.triggerEvent('talk',{id})},
    event(e){wx.navigateTo({url:'/pages/event/index?id='+e.currentTarget.dataset.id})}
  }
})
