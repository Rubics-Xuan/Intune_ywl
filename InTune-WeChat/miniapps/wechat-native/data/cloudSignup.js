// Empty by default. Only the explicit cloud test entry uses this environment.
const env=require('./cloudEnv')
let initialized=false
const labels={none:'尚未报名',pending:'审核中',approved:'审核通过',revision:'请重新提交资料',declined:'申请未通过'}
function photoData(filePath){
  return new Promise((resolve,reject)=>{
    wx.getFileSystemManager().readFile({filePath,encoding:'base64',
      success:r=>r.data.length<=400000?resolve(r.data):reject(new Error('PHOTO')),
      fail:()=>reject(new Error('PHOTO'))})
  })
}
async function request(action,d){
  if(!env||!wx.cloud)throw new Error('ENV')
  if(!initialized){wx.cloud.init({env,traceUser:false});initialized=true}
  const data={action,eventId:d.event.id}
  if(action==='review')Object.assign(data,{record:d.record._id,version:d.record.version,decision:d.decision})
  if(action==='submit'){
    if(d.event.onsite)data.badgeTitle=d.badgeTitle?.trim()||''
    const {nick,bio,industry,topics,profileLink,adult,consent,version}=d
    Object.assign(data,{nick,bio,industry,topics,profileLink,adult,consent,version,photo:await photoData(d.photo),
      bp:{school:(d.bpSchool||'').trim(),home:(d.bpHome||'').trim(),mbti:d.mbtis[d.bpMbtiIdx]||'',sign:d.signs[d.bpSignIdx]||'',want:d.bpWant||''}})
  }
  const {result}=await wx.cloud.callFunction({name:'intuneSignup',data,config:{env}})
  if(!result?.ok||result.eventId!==data.eventId||(['submit','status'].includes(action)&&!Object.prototype.hasOwnProperty.call(labels,result.status)))throw new Error(result?.error||'RESPONSE')
  return result
}
const errors={DENIED:'无审核权限',ENV:'请先配置云开发测试环境',PHOTO:'请选用 300 KB 内的 JPG/PNG 图',FORM:'请检查资料格式',CLOSED:'报名已结束',AUTH:'身份核验失败',DATABASE:'数据库暂不可用',STALE:'进度有变化，请刷新'}
module.exports={labels,request,errors}
