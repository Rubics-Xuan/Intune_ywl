// Native tabs sit above a normal view. Hide them while any visible sheet is open.
const visibleSheets=new Set()
let queued=false, hidden=false
// One tab-bar operation after all sheets have settled, even during card -> chat.
function syncTabs(){
  if(queued)return
  queued=true
  wx.nextTick(()=>{
    queued=false
    const stack=getCurrentPages(),route=stack[stack.length-1]?.route
    if(!['pages/world/index','pages/chats/index','pages/me/index'].includes(route))return
    const target=visibleSheets.size>0
    if(target===hidden)return
    hidden=target
    const options={animation:false,fail:()=>{if(hidden===target)hidden=!target}}
    if(target)wx.hideTabBar(options)
    else wx.showTabBar(options)
  })
}
Component({
  properties:{open:{type:Boolean,observer:'sync'},title:String},
  lifetimes:{attached(){this.active=true;this.sync()},detached(){this.release()}},
  pageLifetimes:{
    show(){
      this.active=true
      this.sync()
      if(!visibleSheets.size)syncTabs()
    },
    hide(){this.active=false;this.release()}
  },
  methods:{
    sync(){if(!this.active)return;if(this.data.open){visibleSheets.add(this);syncTabs()}else this.release()},
    release(){if(visibleSheets.delete(this))syncTabs()},
    close(){this.triggerEvent('close')},
    noop(){}
  }
})
