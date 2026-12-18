const store=require('../../data/store')
Page({
  data:{story:'',meeting:'',age:'',gender:'',seeks:'',interest:'',genders:['男','女'],interests:['摄影','音乐','咖啡','散步','创作','电影'],source:'',sourceOpen:false,proposal:'',words:false,error:''},
  onLoad(){
    const s=store.snapshot()
    const profile=s.dateCard || {story:s.bio,interest:this.data.interests.includes(s.interest)?s.interest:''}
    this.setData({theme:store.theme(s),name:s.name,city:s.city,persona:s.persona,avatar:s.avatar||'',...profile,
      genderIndex:Math.max(0,this.data.genders.indexOf(profile.gender)),
      seeksIndex:Math.max(0,this.data.genders.indexOf(profile.seeks)),
      interestIndex:Math.max(0,this.data.interests.indexOf(profile.interest))})
  },
  field(e){
    const field=e.currentTarget.dataset.field
    if(field==='source')this.setData({proposal:'',sourceError:''})
    this.setData({[field]:e.detail.value,error:''})
  },
  select(e){
    const field=e.currentTarget.dataset.field,options=field==='interest'?this.data.interests:this.data.genders
    this.setData({[field]:options[e.detail.value],[field+'Index']:Number(e.detail.value),error:''})
  },
  sources(){this.setData({sourceOpen:!this.data.sourceOpen,proposal:'',sourceError:''})},
  file(){wx.chooseMessageFile({count:1,type:'file',extension:['txt'],success:r=>{
    const f=r.tempFiles[0];if(!f||f.size>65536){this.setData({sourceError:'请选择小于 64 KB 的文本。'});return}
    wx.getFileSystemManager().readFile({filePath:f.path,encoding:'utf8',success:r=>this.setData({source:String(r.data).slice(0,3500),proposal:'',sourceError:''}),fail:()=>this.setData({sourceError:'读取失败，可以直接粘贴。'})})
  }})},
  extract(){const raw=this.data.source.trim();if(!raw)return
    const excerpt=raw.split(/\n/).filter(s=>s.trim()&&!/^https?:/.test(s.trim())).join(' ').slice(0,160)
    this.setData({proposal:excerpt,sourceError:excerpt?'':'请粘贴简介正文。'})
  },
  accept(){if(!this.data.proposal)return;this.setData({story:this.data.proposal,proposal:'',sourceOpen:false,source:'',error:''})},
  voice(){this.setData({focus:true});wx.showToast({title:'轻点键盘上的麦克风',icon:'none'})},
  blur(){this.setData({focus:false})},
  words(){this.setData({words:!this.data.words})},
  save(){
    const {age,gender,seeks,interest,story,meeting}=this.data
    const error=!story.trim()?'写一句近况，让对方更容易接话。':
      !Number.isInteger(Number(age))||Number(age)<18||Number(age)>110?'请填写 18 至 110 岁的年龄。':
      !gender?'请选择自己的性别。':!seeks?'请选择希望认识的人。':!interest?'选一个想分享的兴趣。':''
    if(error){this.setData({error});return}
    const s=store.snapshot();s.dateCard={age,gender,seeks,interest,story:story.trim(),meeting:meeting.trim()};s.interest=interest;s.adult=true
    store.save(s);wx.switchTab({url:'/pages/world/index',success:()=>{const stack=getCurrentPages();stack[stack.length-1].enterDeck({currentTarget:{dataset:{}}})}})
  }
})
