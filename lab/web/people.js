import {$,profile,link,add,focusHere,request} from './common.js'
let cycle=0
async function refresh(focus){
 const current=++cycle,root=$('profiles')
 root.replaceChildren()
 $('reload').disabled=true
 $('notice').textContent='正在读取本机公开资料…'
 const id=location.hash.slice(1)
 const title=document.querySelector('h1')
 title.textContent=id?'成员资料':'公开资料'
 if(id)link(root,'./people.html','← 全部公开资料')
 try{
  const rows=id?(/^[0-9a-f-]{36}$/i.test(id)?[await request('/lab/profile/'+id)]:[]):await request('/lab/profiles')
  if(current!==cycle)return
  if(!Array.isArray(rows))throw Error()
  $('notice').textContent=rows.length?'':id?'没有可展示的公开资料。':'还没有通过审核的本地样例。待审核和未通过的申请不会出现在这里。'
  for(const row of rows){
    const card=profile(root,row)
    if(!id)link(card,'#'+row.id,'查看单独页面')
  }
  if(id&&rows.length)document.title=rows[0].display_name+' · 本地公开资料'
  else document.title='公开资料 · PoorBuddy 本地演示'
 }catch(e){
  if(current===cycle)$('notice').textContent=e.status===404?'没有可展示的公开资料。':'无法加载资料，请确认本地服务正在运行后重试。'
 }finally{
  if(current===cycle){
   $('reload').disabled=false
   if(focus)focusHere($('notice').textContent?$('notice'):title)
  }
 }
}
$('reload').onclick=()=>refresh(true)
window.onhashchange=()=>refresh(true)
refresh(false)
