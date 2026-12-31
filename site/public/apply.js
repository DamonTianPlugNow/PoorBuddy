import { projectURL, publishableKey } from './public-settings.js'

const callback = 'https://site.invalid/apply.html'
const base = location.origin + location.pathname
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const configured = base === callback &&
  /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(projectURL) &&
  /^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)
const providers = ['github']
const loginReady = configured
const $ = id => document.getElementById(id)
const request = createTransport(projectURL, publishableKey)

function authorizeURL(origin, redirect, provider, challenge) {
  if (provider !== 'github' || redirect !== callback) throw Error('Unsupported sign-in method')
  const query = new URLSearchParams({
    provider, redirect_to:redirect, code_challenge:challenge, code_challenge_method:'s256'
  })
  return origin + '/auth/v1/authorize?' + query
}

function createTransport(origin, publishable, fetcher = fetch) {
  return async function request(path, body, token) {
    if (!configured || origin !== projectURL) throw Error('Inactive site')
    const headers = {apikey:publishable}
    if (token) headers.Authorization = 'Bearer ' + token
    if (body) headers['Content-Type'] = 'application/json'
    if (path === '/rest/v1/club_applications' && body) headers.Prefer = 'return=minimal'
    const res = await fetcher(origin + path, {
      method:body?'POST':'GET', headers, redirect:'error', credentials:'omit',
      body:JSON.stringify(body), cache:'no-store', signal:AbortSignal.timeout(20000)
    })
    if (!res.ok || (path === '/rest/v1/club_applications' && body && ![201,204].includes(res.status))) {
      const error = new Error('Request failed')
      error.status = res.status
      throw error
    }
    const text = await res.text()
    return text.trim() ? JSON.parse(text) : null
  }
}

const params = new URLSearchParams(location.search)
const authError = params.has('error') || location.hash.includes('error=')
const code = params.get('code')
if (params.has('code') || authError || location.hash) history.replaceState(null, '', base)
const notice = message => { $('notice').textContent = message }
function add(parent, tag, text) {
  const node = document.createElement(tag)
  node.textContent = text
  parent.append(node)
  return node
}

// Keep tokens in memory only. Only the short-lived PKCE verifier crosses the redirect.
const verifierKey = 'poorbuddy.github.pkce'
let session, refreshing
function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
async function login(provider) {
  if (!loginReady || !providers.includes(provider)) return
  const verifier = encode(crypto.getRandomValues(new Uint8Array(48)))
  const challenge = encode(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  sessionStorage.setItem(verifierKey, JSON.stringify({verifier, provider, projectURL, start: Date.now()}))
  location.assign(authorizeURL(projectURL,callback,provider,challenge))
}
async function exchange(grant, payload) {
  const data = await request('/auth/v1/token?grant_type='+grant, payload)
  if (!data?.access_token || !uuid.test(data.user?.id) || !data.refresh_token || !(data.expires_in>0) || (session && session.id!==data.user.id)) throw Error('Missing session')
  session = { token:data.access_token, refresh:data.refresh_token, id:data.user.id,
    expires:Date.now()+data.expires_in*1000 }
}
async function activeToken() {
  if (!session) throw Error('Login required')
  if (Date.now() > session.expires-60000) {
    refreshing ??= exchange('refresh_token',{refresh_token:session.refresh}).finally(()=>{refreshing=null})
    await refreshing
  }
  return session.token
}
async function api(path, body) {
  return request('/rest/v1/'+path, body, await activeToken())
}
function showLogin() {
  $('login').hidden = false
  $('offline').hidden = loginReady
  document.querySelectorAll('[data-provider]').forEach(btn=>{
    btn.disabled = !loginReady || !providers.includes(btn.dataset.provider)
    btn.onclick = () => login(btn.dataset.provider).catch(()=>notice('无法开始登录，请允许本标签页使用会话存储。'))
  })
}
$('logout').onclick = async () => {
  $('logout').disabled = true
  try {await request('/auth/v1/logout?scope=local',{},await activeToken())}
  catch { alert('未确认服务端退出。此标签页将清除本地会话。') }
  session = null
  location.replace(base)
}
window.addEventListener('pagehide', () => {
  session=null
  $('entry').reset()
  $('publicFields').replaceChildren()
  $('result').replaceChildren()
})
window.addEventListener('pageshow', event=>{ if(event.persisted) location.reload() })

function form(preview=false) {
  $('application').hidden = false
  $('mode').textContent = preview ? '仅预览 · 填写内容不会保存或发送。' : '只需讲清楚你做了什么。提交后，回到这里查看进度。'
  $('submit').textContent = preview ? '检查填写内容（不提交）' : '提交人工审核'
  $('back').hidden = !preview
  focusTitle($('application'))
}
$('preview').onclick = () => {
  if (loginReady) return
  $('login').hidden = true
  form(true)
  window.scrollTo(0,0)
}
function validLink(value){
  if(typeof value!=='string'||value.length>1024||/[\s\\\u0000-\u001f\u007f]/.test(value))return false
  const host=/^https:\/\/([^/?#]+)/.exec(value)?.[1]
  if(!host||host.length>253||!host.includes('.')||host.split('.').some(part=>!/^([a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/i.test(part)))return false
  try{return new URL(value).hostname===host.toLowerCase()}catch{return false}
}
function validate(row){
  const errors={}
  for(const [field,name,max] of [['display_name','公开昵称',40],['direction','AI 研究方向',120],['contribution','本人贡献',1500],['project_note','项目说明',3000]]){
    if(field!=='project_note'&&!row[field].trim())errors[field]='请填写'+name+'。'
    else if(row[field].length>max)errors[field]=name+'不能超过 '+max+' 字。'
  }
  if(!row.links.length&&!row.project_note.trim())errors.project_note='请写一段项目说明，或在上方添加成果链接。'
  const bad=row.links.findIndex(item=>!validLink(item))
  if(row.links.length>8)errors.links='最多可提交 8 条链接。'
  else if(bad!==-1)errors.links='第 '+(bad+1)+' 条链接无效。请使用完整的 HTTPS 网址，不带账号、密码或端口。'
  if(!row.consent)errors.consent='请确认公开范围后再提交。'
  return errors
}
const entry=$('entry')
const feedback=entry.querySelector('.error')
const field=name=>entry.elements.namedItem(name)
function focusTitle(parent){
  const title=parent.querySelector('h1,h2')
  title.tabIndex=-1
  title.focus()
}
function readFields(){
  const values=Object.fromEntries(['display_name','direction','contribution','links','project_note']
    .map(name=>[name,field(name).value.trim()]))
  values.links=values.links.split('\n').map(s=>s.trim()).filter(Boolean)
  values.consent=field('consent').checked
  return values
}
function clearIssue(input){
  if(!input.hasAttribute('aria-invalid'))return
  input.removeAttribute('aria-invalid')
  if(input.dataset.help)input.setAttribute('aria-describedby',input.dataset.help)
  else input.removeAttribute('aria-describedby')
  $(input.name+'Issue')?.remove()
}
function validateEntry(data){
  for(const el of entry.elements)clearIssue(el)
  const errors=Object.entries(validate(data))
  for(const [key,message] of errors){
    const input=field(key)
    const hint=document.createElement('small')
    hint.className='fieldIssue'
    hint.id=key+'Issue'
    hint.textContent=message
    input.closest('label').after(hint)
    input.dataset.help=input.getAttribute('aria-describedby')||''
    input.setAttribute('aria-describedby',(hint.id+' '+input.dataset.help).trim())
    input.setAttribute('aria-invalid','true')
  }
  if(!errors.length)return true
  feedback.textContent='请修改标出的 '+errors.length+' 处内容。'
  const first=field(errors[0][0])
  first.focus()
  first.scrollIntoView({block:'center'})
  return false
}
function previewFields(){
  if(!$('projection').open)return
  const data=readFields(), root=$('publicFields')
  root.replaceChildren()
  for(const [label,value] of [['昵称',data.display_name],['研究方向',data.direction],
      ['本人贡献',data.contribution],['成果链接',data.links.join('\n')]]){
    add(root,'strong',label)
    add(root,'p',value||'未填写')
  }
}
$('projection').ontoggle=previewFields
entry.oninput=()=>{
  const errors=validate(readFields())
  for(const el of entry.querySelectorAll('[aria-invalid]')){
    if(!errors[el.name])clearIssue(el)
    else $(el.name+'Issue').textContent=errors[el.name]
  }
  const count=entry.querySelectorAll('[aria-invalid]').length
  feedback.textContent=count?'请修改标出的 '+count+' 处内容。':''
  previewFields()
}
let inFlight=false
function lockEntry(value){
  inFlight=value
  entry.setAttribute('aria-busy',String(value))
  for(const el of entry.elements)el.disabled=value
}
function feedbackError(text){
  feedback.textContent=text
  feedback.focus()
}
entry.onsubmit=async event=>{
  event.preventDefault()
  if(inFlight)return
  const data=readFields()
  if(!validateEntry(data))return
  if(!loginReady)return feedbackError('格式检查通过。仅供预览，未提交或保存任何资料。')
  if(!session)return feedbackError('登录已失效，请重新登录。')
  lockEntry(true)
  feedback.textContent=''
  try{
    await api('club_applications',data)
    displayStatus({...data,status:'pending'})
  }catch(e){
    $('checkStatus').hidden=false
    const messages={409:'已有一份申请，请先核对状态。',401:'登录已过期。请先保留填写内容，再重新登录。',403:'当前账号无权提交。请检查登录身份或联系管理员。',422:'请检查材料格式和长度。'}
    feedbackError(messages[e.status]||'未能确认提交结果。内容已保留，请先核对状态，避免重复提交。')
  }finally{lockEntry(false)}
}
$('checkStatus').onclick=async()=>{
  if(inFlight||!session)return
  lockEntry(true)
  try{
    const row=await latest()
    if(row && row.status!=='rejected')displayStatus(row)
    else feedbackError('暂时没有查到新的有效申请，已保留本页内容。')
  }catch{feedbackError('仍无法核对，请检查网络和登录状态。')}
  finally{lockEntry(false)}
}
function details(parent,row) {
  add(parent,'h2',row.display_name)
  add(parent,'strong','研究方向')
  add(parent,'p',row.direction)
  add(parent,'strong','本人贡献')
  add(parent,'p',row.contribution)
  if(row.links.length) add(parent,'strong','成果链接 · 由本人提供')
  for(const url of row.links) {
    if(!validLink(url)) continue
    const link=add(parent,'a',url)
    link.href=url
    link.setAttribute('aria-label',url+'（在新标签页打开）')
    link.target='_blank'
    link.rel='noopener noreferrer nofollow ugc'
  }
  if(row.project_note && !params.has('profile')) {
    add(parent,'strong','项目说明 · 不公开')
    add(parent,'p',row.project_note)
  }
}
async function latest() {
  const [row]=await api('club_applications?select=id,status,display_name,direction,contribution,links,project_note&applicant=eq.'+encodeURIComponent(session.id)+'&order=submitted_at.desc&limit=1')
  return row
}
async function ownApplication(){
  const row=await latest()
  if(!row)return form()
  displayStatus(row)
}
function displayStatus(row){
  if(!['pending','approved','rejected'].includes(row?.status))throw Error('Unexpected application status')
  $('application').hidden=true
  $('checkStatus').hidden=true
  $('projection').open=false
  $('publicFields').replaceChildren()
  entry.reset()
  feedback.textContent=''
  notice('')
  const result=$('result')
  result.replaceChildren()
  result.hidden=false
  add(result,'h1', {approved:'审核通过',pending:'等待人工审核',rejected:'本次申请未通过'}[row.status])
  if(row.status==='approved') add(result,'a','查看公开资料 ↗').href=base+'?profile='+row.id
  else add(result,'p','这份申请没有公开。')
  details(result,row)
  focusTitle(result)
  if(row.status==='pending'){
    const refresh=add(result,'button','刷新审核状态')
    refresh.onclick=async()=>{
      refresh.disabled=true
      try{await ownApplication()}catch{notice('无法更新状态，当前仍显示上次读取的结果。')}
      finally{refresh.disabled=false}
    }
  }
  if(row.status==='rejected') {
    const retry=add(result,'button','重新申请')
    retry.onclick=()=>{
      for(const key of ['display_name','direction','contribution','project_note'])field(key).value=row[key]||''
      field('links').value=row.links.join('\n')
      field('consent').checked=false
      result.replaceChildren()
      result.hidden=true
      form()
    }
  }
}
async function start(){
  notice('')
  if(params.has('profile')){
    const id=params.get('profile')
    if(!configured || !uuid.test(id)) return notice('没有可展示的公开资料。')
    const [row]=await request('/rest/v1/club_profiles?select=display_name,direction,contribution,links&id=eq.'+id)
    if(!row) return notice('没有可展示的公开资料。')
    $('result').hidden=false
    add($('result'),'h1','公开资料')
    details($('result'),row)
    focusTitle($('result'))
    return
  }
  if(!loginReady || !code || authError || params.getAll('code').length!==1){
    if(authError) sessionStorage.removeItem(verifierKey)
    showLogin()
    if(authError || params.has('code')) notice('登录未完成，请重新从本站发起。')
    return
  }
  const stored=sessionStorage.getItem(verifierKey)
  sessionStorage.removeItem(verifierKey)
  const pending=JSON.parse(stored || 'null')
  if(!pending || Date.now()<pending.start || pending.projectURL!==projectURL || !providers.includes(pending.provider) || !pending.verifier || !Number.isFinite(pending.start) || Date.now()-pending.start>600000) throw Error('Expired login')
  await exchange('pkce',{auth_code:code,code_verifier:pending.verifier})
  $('logout').hidden=false
  await ownApplication()
}
start().catch(()=>{
  if(!session && !params.has('profile')) showLogin()
  if(params.has('profile')){
    notice('无法读取公开资料，请检查网络后刷新重试。')
    add($('notice'),'button','重新加载').onclick=()=>location.reload()
  }else if(session){
    notice('已登录，但无法读取申请。请检查网络后重试。')
    const retry=add($('notice'),'button','重新读取')
    retry.onclick=async()=>{
      retry.disabled=true
      try{await ownApplication();notice('')}catch{retry.disabled=false}
    }
  }else notice('登录未完成。请在同一标签页重新发起登录。')
})
