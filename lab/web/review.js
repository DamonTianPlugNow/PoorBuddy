import {$,request} from './common.js'
import {showQueue} from './queue.js'
const tell=message=>{$('notice').textContent=message}
async function api(path,body){
 if(await request('/lab/allowed')!==true)throw Object.assign(new Error(),{status:403})
 if(path==='rpc/club_review'){
   const result=await request('/lab/decide',body)
   if(result.status!==body.outcome)throw Error('未确认')
   return
 }
 return request(path)
}
const close=showQueue('synthetic-reviewer',api,tell)
window.addEventListener('pagehide',close)
