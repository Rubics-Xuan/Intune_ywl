const store=require('../../data/store'), regions=require('../../data/places')
Page({
  data:{cities:store.cities,district:'',opened:'',zoom:false},
  onLoad(q){
    const activity=store.event(q.event,store.snapshot())
    if(activity){
      this.tripCity=activity.city
      this.setData({district:activity.area,activity,opened:regions[activity.city].places.find(p=>p.name===activity.place)?.id||''})
      return
    }
    let target=''
    try{target=decodeURIComponent(q.place||'')}catch{target=''}
    this.tripCity=Object.keys(regions).find(city=>regions[city].places.some(p=>p.district===target||p.name===target))
    if(!this.tripCity && store.cities.includes(target))this.tripCity=target
    const found=this.tripCity&&regions[this.tripCity].places.find(p=>p.name===target||p.district===target)
    if(found)this.setData({district:found.district,opened:found.id})
  },
  onShow(){this.refresh()},
  refresh(){
    const s=store.snapshot(),city=this.tripCity||s.city,r=regions[city],sample=store.mode()!=='empty'
    const visited=new Set(Object.values(s.threads).flatMap(t=>store.itineraries(t).map(i=>i.where)))
    const places=(sample?r.places:[]).map(p=>({...p,lit:visited.has(p.name)||visited.has(p.district)}))
    const pins=r.pins.map(p=>({...p,count:places.filter(v=>v.district===p.area).length,lit:places.some(v=>v.district===p.area&&v.lit)}))
    this.setData({theme:store.theme(s),city,image:r.image,pins,count:places.length,lit:places.filter(p=>p.lit).length,
      places:places.filter(p=>!this.data.district||p.district===this.data.district),local:store.cityEvents({...s,city}).filter(e=>e.id!==this.data.activity?.id)})
  },
  cityChanged(e){const s=store.snapshot();s.city=e.currentTarget.dataset.city;store.save(s);this.tripCity='';this.setData({district:'',opened:'',zoom:false,activity:null});this.refresh()},
  district(e){this.setData({district:e.currentTarget.dataset.area||'',opened:''});this.refresh()},
  place(e){const id=e.currentTarget.dataset.id;this.setData({opened:this.data.opened===id?'':id})},
  zoom(){this.setData({zoom:!this.data.zoom})},
  backToEvent(){
    const pages=getCurrentPages(),id=this.data.activity.id
    if(pages[pages.length-2]?.route==='pages/event/index')wx.navigateBack()
    else wx.redirectTo({url:'/pages/event/index?id='+id})
  },
  select(e){wx.navigateTo({url:'/pages/event/index?id='+e.currentTarget.dataset.id})}
})
