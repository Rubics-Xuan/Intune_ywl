const store = require('../../data/store')
const booking = require('../../data/booking')
const launch = require('../../data/launch')
const cloudLive = require('../../data/cloudLive')
Component({
  properties:{kind:String, eventId:String, deadline:String},
  data:{method:'微信支付', methods:['微信支付','支付宝']},
  lifetimes:{
    attached(){
      const state=store.snapshot(),event=store.event(this.data.eventId,state)
      this.setData({bill:booking.quote(state,this.data.kind,event),year:launch.isLaunch(event),onsite:!!event?.onsite,includes:event?.includes||'',photo:event?.photo||''})
    },
    detached(){this.dismissed=true}
  },
  methods:{
    choose(e){if(!this.data.year)this.setData({method:e.currentTarget.dataset.method})},
    failPayment(){if(!this.submitted)this.setData({retry:true})},
    cancel(){if(this.data.year)this.dismissed=true;this.triggerEvent('cancel')},
    confirm(){
      if(this.dismissed || this.submitted || !this.data.bill)return
      const state=store.snapshot(), event=store.event(this.data.eventId,state)
      if(this.data.kind==='ticket'&&!event){this.cancel();return}
      if(this.data.year){
        if(booking.expire(state,event))store.save(state)
        if(state.timeChanges?.[event.id]?.pending){this.cancel();return}
      }
      const current=booking.quote(state,this.data.kind,event)
      if(!current){this.triggerEvent('cancel');return}
      if(current.total!==this.data.bill.total || current.detail!==this.data.bill.detail || current.eventId!==this.data.bill.eventId){
        this.setData({bill:current})
        wx.showToast?.({title:'订单有变，请再次确认',icon:'none'})
        return
      }
      if(this.data.kind==='ticket' && cloudLive.enabled() && wx.requestPayment){
        this.payOnline(state,event);return
      }
      this.finishLocal(state,event)
    },
    finishLocal(state,event){
      const order=booking.checkout(state,this.data.kind,event,this.data.method)
      if(!order)return
      store.save(state)
      this.paying=false;this.submitted=true
      this.triggerEvent('paid',{kind:order.kind})
    },
    async payOnline(state,event){
      if(this.paying)return
      this.paying=true
      try{
        const res=await cloudLive.request({action:'createOrder',eventId:event.id})
        if(this.dismissed){this.paying=false;return}
        if(res.alreadyPaid){this.finishLocal(state,event);return}
        wx.requestPayment({
          ...res.payment,
          success:async()=>{
            try{await cloudLive.request({action:'syncTicket',eventId:event.id})}catch{}
            if(!this.dismissed)this.finishLocal(state,event)
          },
          fail:err=>{
            this.paying=false;this.submitted=false
            if(!this.dismissed&&!/cancel/i.test(err?.errMsg||''))this.setData({retry:true})
          }
        })
      }catch(err){
        this.paying=false
        const msg=err.message==='REVIEW'?'审核通过后才能付款':err.message==='FULL'?'本场名额已满':err.message==='PAY_CONFIG'?'支付配置未完成':'下单失败，请重试'
        this.setData({retry:true})
        wx.showToast?.({title:msg,icon:'none'})
      }
    }
  }
})
