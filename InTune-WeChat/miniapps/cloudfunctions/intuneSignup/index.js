const cloud=require('wx-server-sdk')
const {handle}=require('./service')
const env=process.env.TCB_ENV||process.env.SCF_NAMESPACE
if(!env)throw new Error('Cloud environment missing')
cloud.init({env})
exports.main=async event=>{
  try{return await handle(event,cloud.getWXContext(),cloud.database())}
  catch{return {ok:false,error:'DATABASE'}}
}
