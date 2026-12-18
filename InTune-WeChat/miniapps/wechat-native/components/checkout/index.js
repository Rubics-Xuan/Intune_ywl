const store = require('../../data/store')
const booking = require('../../data/booking')
const launch = require('../../data/launch')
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
      const order=booking.checkout(state,this.data.kind,event,this.data.method)
      if(!order)return
      store.save(state)
      this.submitted=true
      this.triggerEvent('paid',{kind:order.kind})
    }
  }
})
