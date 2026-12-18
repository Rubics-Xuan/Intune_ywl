// Keep the custom tab headers beside the native menu, including after rotation.
function style(){
  let viewport,menu
  try{
    viewport=wx.getWindowInfo?.() || wx.getSystemInfoSync?.()
    menu=wx.getMenuButtonBoundingClientRect?.()
  }catch(_){ /* use the reserved space below */ }
  if(!viewport&&!menu && !wx.getWindowInfo && !wx.getSystemInfoSync)return ''
  const width=viewport?.windowWidth||375
  const status=viewport?.statusBarHeight??viewport?.safeArea?.top??24
  const valid=menu?.width>0&&menu.height>0&&menu.left>0&&menu.left<width&&menu.top>=status
  const side=width<=360?12:16
  const top=valid?Math.max(status,Math.round(menu.top+menu.height/2-22)):status+2
  const right=valid?Math.ceil(width-menu.left+10):110
  const end=Math.max(side,right-Math.max(0,(width-560)/2))
  const room=Math.min(width,560)-side-end
  // In very narrow windows keep the system row completely free.
  const below=room<174||!valid
  const y=below?(valid?menu.top+menu.height+5:status+42):top
  const tight=!below&&room<248
  return '--nav-top:'+y+'px;--nav-end:'+(below?side:end)+'px;--nav-extra:'+(tight?'none':'inline-flex')+';--nav-gap:'+(tight?12:18)+'px;--nav-label:'+(tight?16:18)+'px;'
}
function resize(){this.setData({navStyle:style()})}
module.exports={style,resize}
