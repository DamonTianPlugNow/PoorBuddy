export function queuePath(userId, after) {
  const q = new URLSearchParams({
    select:'id,display_name,direction,contribution,links,project_note,submitted_at',
    status:'eq.pending', applicant:'neq.'+userId,
    order:'submitted_at.asc,id.asc', limit:'31'
  })
  // Keyset pagination remains stable if another reviewer removes earlier rows.
  if (after) {
    const {submitted_at:t, id} = after
    q.set('or','(submitted_at.gt.'+t+',and(submitted_at.eq.'+t+',id.gt.'+id+'))')
  }
  return 'club_applications?'+q
}

const $=id=>document.getElementById(id)
function add(parent,tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  el.dir='auto'
  parent.append(el)
  return el
}
function focusNode(node){
  node.tabIndex=-1
  node.focus({preventScroll:true})
  node.scrollIntoView({block:'nearest'})
}
function details(card,row){
  const title=add(card,'h2',row.display_name)
  title.id='app-'+row.id
  card.setAttribute('aria-labelledby',title.id)
  add(card,'small','申请编号 '+row.id)
  for(const [title,value] of [['研究方向',row.direction],['本人贡献',row.contribution],['项目说明（不公开）',row.project_note]]){
    if(value){add(card,'strong',title);add(card,'p',value)}
  }
  if(row.links.length)add(card,'strong','成果链接（打开前请核对域名）')
  for(const url of row.links){
    let target
    try{target=new URL(url)}catch{continue}
    if(target.protocol!=='https:'||target.username||target.password)continue
    const link=add(card,'a',target.href)
    link.dir='ltr'
    link.href=target.href
    link.target='_blank'
    link.rel='noopener noreferrer nofollow ugc'
  }
}
export function showQueue(uid,api,tell){
  const list=$('queue'),dialog=$('confirm')
  let generation=0, pending=null, busy=false
  function lock(value){
    busy=value
    $('load').disabled=value
    $('clear').disabled=value
    list.querySelectorAll('button').forEach(b=>b.disabled=value)
  }
  function cancel(){
    pending=null
    dialog.close()
    for(const key of ['subject','effect','basis','action'])$(key).textContent=''
  }
  function clear(){
    generation++
    cancel()
    list.replaceChildren()
    $('clear').hidden=true
    $('load').textContent='加载待审申请'
    lock(false)
    tell('')
  }
  function render(row){
    const card=add(list,'article','')
    details(card,row)
    const reason=add(add(card,'label','审核依据（仅后台留档）'),'textarea','')
    reason.maxLength=500
    reason.setAttribute('aria-label','审核依据（仅后台留档） · '+row.display_name)
    reason.rows=3
    reason.autocomplete='off'
    reason.spellcheck=false
    const msg=add(card,'p','')
    msg.setAttribute('role','alert')
    msg.id='error-'+row.id
    reason.setAttribute('aria-describedby',msg.id)
    reason.oninput=()=>{if(reason.value.trim()){msg.textContent='';reason.removeAttribute('aria-invalid')}}
    for(const [outcome,title] of [['approved','通过并公开'],['rejected','不通过']]){
      const button=add(card,'button',title)
      button.setAttribute('aria-label',title+' · '+row.display_name)
      button.className=outcome==='approved'?'primary':'danger'
      button.onclick=()=>{
        if(busy||pending)return
        if(!reason.value.trim()){msg.textContent='请先填写审核依据。';reason.setAttribute('aria-invalid','true');reason.focus();return}
        msg.textContent=''
        pending={card,title,body:{target:row.id,outcome,reason:reason.value.trim()}}
        $('action').textContent='确认'+title+'？'
        $('subject').textContent='申请编号 '+row.id+'\n昵称 '+row.display_name
        $('effect').textContent=outcome==='approved'?'昵称、方向、贡献和成果链接将公开。项目说明不公开。提交后不能重复审核。':'本次申请不会公开。申请人可重新申请。提交后不能重复审核。'
        $('basis').textContent='审核依据\n'+pending.body.reason
        $('commit').className=button.className
        $('commit').textContent=title
        dialog.showModal()
        $('cancel').focus()
      }
    }
  }
  async function load(after){
    if(busy)return
    if([...list.querySelectorAll('textarea')].some(el=>el.value.trim())&&!confirm('继续将清空尚未提交的审核依据。确定继续？'))return
    clear()
    const ticket=generation
    lock(true)
    tell('正在核对权限并加载待审申请…')
    try{
      const rows=await api(queuePath(uid,after))
      if(ticket!==generation)return
      if(!Array.isArray(rows))throw Error()
      rows.slice(0,30).forEach(render)
      if(rows.length>30)add(list,'button','查看下一批').onclick=()=>load(rows[29])
      $('load').textContent='刷新待审申请'
      $('clear').hidden=!rows.length
      tell(rows.length?'本页有 '+Math.min(rows.length,30)+' 份待审申请。':'暂无可审核的申请。')
      focusNode(rows.length?list.querySelector('h2'):$('notice'))
    }catch{if(ticket===generation){clear();tell('无法加载，请检查权限和连接。');focusNode($('notice'))}}
    finally{if(ticket===generation)lock(false)}
  }
  $('load').onclick=()=>load()
  $('clear').onclick=()=>{clear();tell('当前视图已清空。');$('load').focus()}
  $('cancel').onclick=cancel
  dialog.oncancel=e=>{e.preventDefault();cancel()}
  $('commit').onclick=async()=>{
    if(!pending||busy)return
    const {card,title,body}=pending, ticket=generation
    cancel()
    lock(true)
    try{
      await api('rpc/club_review',body)
      if(ticket!==generation)return
      card.replaceChildren()
      const outcome=add(card,'p','已处理 · '+title)
      outcome.setAttribute('role','status')
      focusNode(outcome)
    }catch(e){
      if(ticket!==generation)return
      clear()
      tell(e.status===403?'申请已处理或当前权限不足。请刷新列表核对。':'未确认审核结果。请先刷新核对状态，避免重复提交。')
      focusNode($('notice'))
    }finally{if(ticket===generation)lock(false)}
  }
  return ()=>{
    clear()
    for(const id of ['load','clear','commit','cancel'])$(id).onclick=null
    dialog.oncancel=null
  }
}
