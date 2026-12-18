const {png}=require('./encode')
Component({
  properties:{value:{type:String,observer:'update'}},
  lifetimes:{attached(){this.update(this.data.value)}},
  methods:{
    update(value){
      if(value===this.previous)return
      this.previous=value
      const src=value?'data:image/png;base64,'+wx.arrayBufferToBase64(png(value).buffer):''
      this.setData({src})
    }
  }
})
