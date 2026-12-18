// Model 2, version 2-M. A single block of 28 bytes plus 16 correction bytes.
// Fixed short ASCII payloads avoid network requests and native canvas timing.
function multiply(a,b){
  let product=0
  while(b){
    if(b&1)product^=a
    a=(a<<1)^((a&128)?0x11d:0)
    b>>=1
  }
  return product
}
function words(text){
  if(!/^[\x20-\x7e]{1,26}$/.test(text))throw Error('Invalid QR payload')
  let bits='0100'+text.length.toString(2).padStart(8,'0')
  for(const c of text)bits+=c.charCodeAt(0).toString(2).padStart(8,'0')
  const data=(bits+'0000').match(/.{8}/g).map(b=>parseInt(b,2))
  for(let i=0;data.length<28;i++)data.push(i%2?17:236)
  let polynomial=[1],root=1
  for(let i=0;i<16;i++){
    const next=polynomial.concat(0)
    polynomial.forEach((v,k)=>next[k+1]^=multiply(v,root))
    polynomial=next
    root=multiply(root,2)
  }
  const block=data.concat(Array(16).fill(0))
  for(let i=0;i<28;i++){
    const factor=block[i]
    for(let j=0;j<=16;j++)block[i+j]^=multiply(factor,polynomial[j])
  }
  return data.concat(block.slice(28))
}
function matrix(text){
  const bytes=words(text),m=Array.from({length:25},()=>Array(25).fill(null))
  for(let i=0;i<25;i++)m[i][6]=m[6][i]=1-i%2
  function target(x,y,radius){
    for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
      const r=Math.max(Math.abs(i),Math.abs(j))
      if(m[y+j]&&x+i>=0&&x+i<25)m[y+j][x+i]=Number(radius===4?r<2||r===3:r!==1)
    }
  }
  target(3,3,4);target(21,3,4);target(3,21,4);target(18,18,2)
  // Level M, mask 0, including BCH and the format XOR.
  for(let i=0;i<15;i++){
    const bit=(0x5412>>i)&1
    if(i<8)m[i<6?i:i+1][8]=bit
    else m[8][i===8?7:14-i]=bit
    if(i<8)m[8][24-i]=bit
    else m[i+10][8]=bit
  }
  m[17][8]=1
  let k=0,up=true
  for(let right=24;right>0;right-=2){
    if(right===6)right--
    for(let r=0;r<25;r++){
      const y=up?24-r:r
      for(const x of [right,right-1]){
        if(m[y][x]!==null)continue
        const bit=bytes[k>>3]>>(7-k%8)&1
        m[y][x]=bit^Number((x+y)%2===0)
        k++
      }
    }
    up=!up
  }
  return m
}
// Monochrome PNG, six physical pixels per module, four blank modules on all sides.
const u32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255]
function chunk(type,content){
  const bytes=Array.from(type,c=>c.charCodeAt(0)).concat(content)
  let c=-1
  for(const v of bytes){
    c^=v
    for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)
  }
  return u32(content.length).concat(bytes,u32(~c))
}
function png(text){
  const grid=matrix(text),size=198,raw=[]
  for(let y=-4;y<29;y++){
    const row=Array(25).fill(255)
    for(let i=0;i<size;i++)if(grid[y]?.[Math.floor(i/6)-4])row[i>>3]^=128>>(i%8)
    for(let i=0;i<6;i++)raw.push(0,...row)
  }
  let a=1,b=0
  for(const v of raw){a=(a+v)%65521;b=(b+a)%65521}
  const n=raw.length
  const deflate=[120,1,1,n&255,n>>8,~n&255,~n>>8&255].concat(raw,u32((b<<16)|a))
  return Uint8Array.from([137,80,78,71,13,10,26,10].concat(
    chunk('IHDR',[...u32(size),...u32(size),1,0,0,0,0]),chunk('IDAT',deflate),chunk('IEND',[])))
}
module.exports={png,matrix}
