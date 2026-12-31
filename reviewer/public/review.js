import {callback,publishableKey,projectURL as project} from './settings.js'
import {showQueue} from './queue.js'

const expectedProject='https://project.invalid'
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
const error=params.has('error')||location.hash.includes('error=')
const here=location.origin+location.pathname
if(location.search||location.hash) history.replaceState(null,'',here)
const ready=project===expectedProject && callback==='http://127.0.0.1:18769/'
  && here===callback && /^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)
const storage='poorbuddy.review.pkce'
const tell=message=>{$('notice').textContent=message}
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
let session, expiry, clearQueue
function wipe(){
  clearTimeout(expiry)
  clearQueue?.()
  $('panel').hidden=true
  $('logout').hidden=true
  $('login').hidden=false
  $('github').disabled=!ready
  session=null
}
function deny(){
  wipe()
  tell('未确认审核权限或会话已过期。请重新登录。')
}
async function request(path,body,token){
  if(!ready) throw Error()
  const headers={apikey:publishableKey}
  if(token) headers.Authorization='Bearer '+token
  if(body) headers['Content-Type']='application/json'
  const res=await fetch(project+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body),
    cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok) throw Error()
  if(path.endsWith('/club_review') && res.status!==204) throw Error()
  return res.status===204 ? null : res.json()
}
async function authorized(){
  const current=session
  if(!current || current.until<=Date.now() ||
    await request('/rest/v1/rpc/club_is_reviewer',{},current.token)!==true ||
    current!==session) throw Error()
  return current
}
$('github').onclick=async()=>{
  if(!ready)return
  $('github').disabled=true
  try{
    const verifier=encode(crypto.getRandomValues(new Uint8Array(48)))
    const code_challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
    sessionStorage.setItem(storage,JSON.stringify({verifier,start:Date.now(),callback}))
    const q=new URLSearchParams({provider:'github',redirect_to:callback,code_challenge,code_challenge_method:'s256'})
    location.assign(project+'/auth/v1/authorize?'+q)
  }catch{deny()}
}
$('logout').onclick=async()=>{
  const current=session
  wipe()
  tell('已清空本页。')
  try{if(current) await request('/auth/v1/logout?scope=local',{},current.token)}
  catch{if(!session) tell('本页已清空，未确认服务端退出。请关闭标签页。')}
}
window.addEventListener('pagehide',wipe)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function start(){
  if(!ready)return
  $('github').disabled=false
  tell('本机审核端 · 登录只核对身份和权限，申请须手动加载。')
  const stored=sessionStorage.getItem(storage)
  sessionStorage.removeItem(storage)
  if(error) return tell('登录已取消或未完成。')
  if(!params.has('code')) return
  $('github').disabled=true
  const flow=JSON.parse(stored||'null')
  if(!flow||flow.callback!==callback||!flow.verifier||!Number.isFinite(flow.start)||
     flow.start>Date.now()||Date.now()-flow.start>600000||!params.get('code')||params.getAll('code').length!==1)throw Error()
  const auth=await request('/auth/v1/token?grant_type=pkce',{auth_code:params.get('code'),code_verifier:flow.verifier})
  if(!auth?.access_token||!auth.user?.id||!(auth.expires_in>30))throw Error()
  const lifetime=Math.min(900,auth.expires_in-30)*1000
  session={id:auth.user.id,token:auth.access_token,until:Date.now()+lifetime}
  expiry=setTimeout(deny,lifetime)
  const current=await authorized()
  $('login').hidden=true
  $('logout').hidden=false
  $('panel').hidden=false
  tell('审核权限已确认。此页面最多保留会话 15 分钟。')
  clearQueue=showQueue(current.id,async(path,body)=>{
    try{
      if(!session||session!==current)throw Error()
      await authorized()
      const result=await request('/rest/v1/'+path,body,current.token)
      if(session!==current) throw Error()
      return result
    } catch {
      if(session===current){
        deny()
        if(path==='rpc/club_review')tell('未确认审核结果。请重新登录并核对申请状态，避免重复提交。')
      }
      throw Error()
    }
  },tell)
}
start().catch(deny)
