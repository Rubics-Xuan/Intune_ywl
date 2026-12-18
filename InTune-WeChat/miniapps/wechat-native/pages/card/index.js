const store=require('../../data/store')
Page({
  onLoad(){
    const s=store.snapshot()
    this.setData({name:s.registered?s.name:'我的名片',theme:store.theme(s),photo:s.avatar||'/assets/p'+s.persona+'.png'})
    this.open()
  },
  open(){
    wx.switchTab({url:'/pages/me/index',success:()=>{
      const stack=getCurrentPages()
      stack[stack.length-1]?.card?.()
    },fail:()=>this.setData({retry:true})})
  }
})
