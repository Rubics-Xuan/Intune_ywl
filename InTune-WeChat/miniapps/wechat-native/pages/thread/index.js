const store=require('../../data/store')
Page({
  onLoad(q){const s=store.snapshot();this.setData({persona:s.persona,theme:store.theme(s),peerId:store.person(q.id)&&s.threads[q.id]?q.id:''})},
  chats(){wx.switchTab({url:'/pages/chats/index'})},
  close(){wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/chats/index'})})}
})
