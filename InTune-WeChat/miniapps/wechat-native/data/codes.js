// Offline demo only. The camera opens event invitations, never private vouchers or URLs.
const sites={bar26:'B',spa26:'S',off26:'O',tea26:'T'}
function encode(kind,site,code){
  return Object.prototype.hasOwnProperty.call(sites,site)?'INTUNE.D:'+kind+':'+sites[site]+':'+code:''
}
function ticket(id,pass){
  return /^IT-[0-9A-Z]{7}$/.test(pass)?encode('T',id,pass):''
}
function invite(id,via){
  return /^(host|r[a-z0-9]{12})$/.test(via)?encode('I',id,via):''
}
function benefit(b,token,now){
  if(!token||token.used||!/^\d{6}$/.test(token.code))return ''
  return encode(b.peerId?'D':'S',b.site,Math.floor(now/60000).toString(36)+':'+token.code)
}
function invitationPath(value){
  const match=/^INTUNE\.D:I:([BSTO]):(host|r[a-z0-9]{12})$/.exec(value)
  const id=match&&Object.keys(sites).find(k=>sites[k]===match[1])
  return id?'/pages/event/index?id='+id+'&via='+match[2]:''
}
let reading=false
function scan(){
  if(reading)return
  const tip=title=>wx.showToast({title,icon:'none'})
  if(!wx.scanCode){tip('请在手机小程序中扫码');return}
  reading=true
  wx.scanCode({scanType:['qrCode'],
    success({result}){
      const url=invitationPath(result)
      if(!url){tip('请扫活动邀请卡上的二维码');return}
      wx.navigateTo({url,fail:()=>tip('邀请暂时打不开，请稍后再试')})
    },
    fail(err){if(!/cancel/i.test(err.errMsg||''))tip('未能识别，可从相册选择邀请图')},
    complete(){reading=false}
  })
}
module.exports={ticket,invite,benefit,invitationPath,scan}
