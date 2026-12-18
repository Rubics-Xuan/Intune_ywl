const store=require('../../data/store')
const venue=require('../../data/venue')
const codes=require('../../data/codes')
Component({
  properties:{benefit:{type:Object,observer:'changed'}},
  lifetimes:{attached(){this.active=true;this.refresh()},detached(){this.active=false;this.stop()}},
  pageLifetimes:{
    show(){this.active=true;this.refresh()},
    hide(){this.active=false;this.stop();this.setData({payload:'',code:''})}
  },
  methods:{
    changed(){if(this.active)this.refresh()},
    stop(){clearTimeout(this.timer)},
    refresh(){
      this.stop()
      const now=Date.now(),s=store.snapshot(),b=this.data.benefit
      const v=venue.pass(s,b,now)
      if(!v){this.setData({shop:null,code:'',payload:''});return}
      this.interval=Math.floor(now/60000)
      this.setData({shop:v.shop,used:v.used,code:v.used?'':v.code,
        payload:codes.benefit(b,v,now),seconds:v.seconds,usedAt:v.used?new Date(s.claims[v.claim]+28800000).toISOString().slice(11,16):''})
      if(!v.used)this.tick()
    },
    tick(){
      this.timer=setTimeout(()=>{
        if(!this.active)return
        const now=Date.now(),seconds=60-Math.floor(now/1000)%60
        if(Math.floor(now/60000)!==this.interval){this.refresh();return}
        this.setData({seconds})
        this.tick()
      },1010-Date.now()%1000)
      this.timer.unref?.()
    },
    redeem(){
      if(!this.data.payload||this.data.used)return
      const s=store.snapshot(),b=this.data.benefit,now=Date.now()
      if(codes.benefit(b,venue.pass(s,b,now),now)===this.data.payload&&venue.redeem(s,b,this.data.code))store.save(s)
      else wx.showToast?.({title:'请核对最新权益码',icon:'none'})
      this.refresh()
    },
    back(){this.triggerEvent('back')}
  }
})
