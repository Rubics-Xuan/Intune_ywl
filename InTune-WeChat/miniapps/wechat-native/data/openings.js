// Only editorial scenes can travel in a friend link. No profile text or identity.
const moments = [
  {key:'books',photo:29, lines:['逛一家旧书店，','给彼此挑一本书。'], interest:'阅读'},
  {key:'film',photo:'photo-walk', lines:['带上胶片机，','一起等一束好光。'], interest:'摄影'},
  {key:'coffee',photo:28, lines:['在咖啡店靠窗坐，','聊到冰块融化。'], interest:'咖啡'},
  {key:'walk',photo:25, lines:['沿着水边散步，','到桥上看日落。'], interest:'散步'}
]
function welcomeCards(first, friend, key) {
  const cards=moments.map((m,index)=>({...m,index}))
  if(friend){
    const start=Math.max(0,cards.findIndex(m=>m.key===key))
    cards.push(...cards.splice(0,start))
    cards[0].shared=true
  }
  // Let a friend's chosen moment lead. The same event is still one swipe away.
  if(first)cards.splice(friend?1:0,0,{key:'event',event:true})
  return cards
}
function share(index,code){
  const m=moments[index]||moments[0]
  return {title:m.lines.join(''),imageUrl:'/assets/'+m.photo+'.jpg',
    path:'/pages/register/index?invite='+encodeURIComponent(code)+(m===moments[0]?'':'&moment='+m.key)}
}
module.exports={moments,welcomeCards,share}
