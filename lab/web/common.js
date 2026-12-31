export const $=id=>document.getElementById(id)
export function add(root,tag,text){
  const el=document.createElement(tag)
  if(text!==undefined)el.textContent=text
  root.append(el)
  return el
}
export function focusHere(el){
  el.tabIndex=-1
  el.focus({preventScroll:true})
  el.scrollIntoView({block:'nearest',behavior:'instant'})
}
export function link(root,url,title){
  const a=add(root,'a',title)
  a.href=url
  return a
}
export async function request(path,data){
  if(path.includes('..')||!/^\/lab\/[a-zA-Z0-9%./-]+$/.test(path))throw new Error('Unexpected path')
  const response=await fetch(path,{
    method:data?'POST':'GET',cache:'no-store',credentials:'omit',redirect:'error',
    headers:{'Content-Type':'application/json','X-PoorBuddy':'offline'},
    body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(8000)
  })
  if(!response.ok)throw Object.assign(new Error('Local request failed'),{status:response.status})
  return response.json()
}
export function profile(root,row,privateView=false){
  const article=add(root,'article')
  add(article,'h2',row.display_name||'尚未填写昵称').dir='auto'
  const dl=add(article,'dl')
  for(const [title,value] of [['研究方向',row.direction],['本人贡献',row.contribution]]){
    add(dl,'dt',title)
    add(dl,'dd',value||'尚未填写')
  }
  if(row.links?.length){
    add(dl,'dt','成果链接 · 由本人提供')
    const ul=add(add(dl,'dd'),'ul')
    for(const url of row.links)add(ul,'li',url).dir='ltr'
  }
  if(privateView && row.project_note){
    add(dl,'dt','项目说明 · 不公开')
    add(dl,'dd',row.project_note)
  }
  return article
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
