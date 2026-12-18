// Render the original two-state WeChat tab glyphs. Run with node and sharp.
const path = require('node:path')
const sharp = require('sharp')
const tabs = require('../miniapps/wechat-native/app.json').tabBar
const icons = [
  // An admission stub, echoed in the event header.
  ['<path d="M2.5 9.6V7A2.5 2.5 0 0 1 5 4.5h14A2.5 2.5 0 0 1 21.5 7v2.6a2.4 2.4 0 0 0 0 4.8V17a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17v-2.6a2.4 2.4 0 0 0 0-4.8Z"/>',
   '<path d="M14.5 7.6v1.2m0 2.6v1.2m0 2.6v1.2"/>'],
  ['<path d="M12 3C6.4 3 2.4 6.6 2.4 11.2c0 2.7 1.5 5.1 4 6.7L6 21l4.5-1.8 1.5.1c5.6 0 9.6-3.5 9.6-8.1C21.6 6.6 17.6 3 12 3Z"/>',
   '<path stroke-width="2.5" d="M8 11.3h.01m3.99 0h.01m3.99 0h.01"/>'],
  ['<circle cx="12" cy="7.1" r="4.1"/><path d="M4.2 19.4c.7-3.7 3.7-5.5 7.8-5.5s7.1 1.8 7.8 5.5" />','']
]
async function render(){
  for (const [i, tab] of tabs.list.entries()) for (const active of [false,true]){
    const ink=active?tabs.selectedColor:tabs.color
    const [shape,detail]=icons[i]
    const pathData=active && i===2?shape.replace('5.5" />','5.5Q20 21 18 21H6Q4 21 4.2 19.4Z" />'):shape
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="81" height="81" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75">'+
      '<g stroke="'+ink+'" fill="'+(active?ink:'none')+'">'+pathData+'</g>'+
      '<g stroke="'+(active?'white':ink)+'" fill="none">'+detail+'</g></svg>'
    const out=path.resolve(__dirname,'../miniapps/wechat-native',active?tab.selectedIconPath:tab.iconPath)
    await sharp(Buffer.from(svg)).png({palette:true}).toFile(out)
  }
}
render().catch(e=>{console.error(e);process.exitCode=1})
