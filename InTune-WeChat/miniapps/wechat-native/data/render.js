// Diff only bounded view models. Large chat lists append by index in components/chat.
function commit(view,values,done){
  const patch={}
  for(const key of Object.keys(values)){
    const before=view.data[key],next=values[key]
    if(next===undefined || before===next)continue
    if(next && typeof next==='object' && JSON.stringify(before)===JSON.stringify(next))continue
    patch[key]=next
  }
  if(Object.keys(patch).length)view.setData(patch,done)
  else done?.()
}
module.exports=commit
