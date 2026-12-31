import { $,add,link,focusHere,profile,request } from './common.js'
import {validate} from './validation.js'
const form=$('application')
const fields=['display_name','direction','contribution','links','project_note','consent']
const sample={
 display_name:'纸飞机',direction:'小模型推理与量化',
 contribution:'我实现了分组量化和批量推理，设计了相同硬件、相同输入的对照实验。在这份虚构样例中，单卡吞吐量从每秒 8 张图提升到 21 张。',
 links:[],project_note:'这是一个没有公开仓库的虚构质检项目。团队负责采集与标注，我负责推理优化和复现脚本。'
}
const help=Object.fromEntries(fields.map(id=>[id,$(id).getAttribute('aria-describedby')]))
let busy=false
function busyState(value){
 busy=value
 form.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=value)
 $('sample').disabled=value
 $('reset').disabled=value
 $('submit').textContent=value?'正在处理…':'提交本地申请'
 form.setAttribute('aria-busy',String(value))
}
function values(){
 const data=Object.fromEntries(fields.map(id=>[id,$(id).value.trim()]))
 data.links=data.links.split('\n').map(item=>item.trim()).filter(Boolean)
 data.consent=$('consent').checked
 return data
}
function clearIssues(){
 $('problem').textContent=''
 for(const id of fields){
   $(id+'Issue')?.remove()
   $(id).removeAttribute('aria-invalid')
   if(help[id])$(id).setAttribute('aria-describedby',help[id])
   else $(id).removeAttribute('aria-describedby')
 }
}
function validateFields(){
 clearIssues()
 const errors=Object.entries(validate(values()))
 for(const [id,message] of errors){
   const node=$(id),hint=document.createElement('small')
   hint.id=id+'Issue'
   hint.className='issue'
   hint.textContent=message
   ;(id==='consent'?node.closest('label'):node).after(hint)
   node.setAttribute('aria-invalid','true')
   node.setAttribute('aria-describedby',[hint.id,help[id]].filter(Boolean).join(' '))
 }
 if(!errors.length)return true
 $('problem').textContent='还有 '+errors.length+' 处需要修改。'
 const first=$(errors[0][0])
 first.focus({preventScroll:true})
 first.scrollIntoView({block:'center'})
 return false
}
function preview(){
 if(!$('preview').open)return
 const root=$('projection')
 root.replaceChildren()
 profile(root,values())
 add(root,'p','不会公开项目说明、账号标识或审核意见。')
}
$('preview').ontoggle=preview
form.oninput=()=>{
 if(form.querySelector('[aria-invalid]')){
   const errors=validate(values())
   for(const el of form.querySelectorAll('[aria-invalid]')){
     if(errors[el.id]){$(el.id+'Issue').textContent=errors[el.id];continue}
     $(el.id+'Issue').remove()
     el.removeAttribute('aria-invalid')
     if(help[el.id])el.setAttribute('aria-describedby',help[el.id])
     else el.removeAttribute('aria-describedby')
   }
   const count=form.querySelectorAll('[aria-invalid]').length
   $('problem').textContent=count?'还有 '+count+' 处需要修改。':''
 }
 preview()
}
function fill(data){
 clearIssues()
 for(const id of fields){
  if(id==='consent')$(id).checked=false
  else $(id).value=id==='links'?data.links.join('\n'):data[id]
 }
 preview()
}
$('sample').onclick=()=>{
 if(fields.slice(0,5).some(id=>$(id).value.trim())&&!confirm('替换目前填写的内容？'))return
 fill(sample)
 $('display_name').focus()
}
function view(id){
 for(const key of ['result','entry','loadError'])$(key).hidden=key!==id
 $('resetArea').hidden=!['result','entry'].includes(id)
 $('notice').textContent=''
 window.scrollTo(0,0)
 focusHere($(id).querySelector('h1'))
 document.title=$(id).querySelector('h1').textContent+' · PoorBuddy 本地演示'
}
function status(row){
 const title={approved:'审核通过',pending:'等待人工审核',rejected:'本次申请未通过'}[row.status]
 if(!title)throw new Error('Unknown state')
 const root=$('result')
 root.replaceChildren()
 add(root,'h1',title)
 const message={
   approved:'已在本机公开。只有你和审核员能看到下方的项目说明。',
   pending:'这份申请还没有公开。切换到人工审核，核对材料并作出决定。',
   rejected:'这份申请没有公开。可以保留上次的内容，补充后重新申请。'
 }
 add(root,'p',message[row.status])
 profile(root,row,true)
 const actions=add(root,'div')
 actions.className='actions'
 if(row.status==='approved')link(actions,'./people.html#'+row.id,'查看公开资料').className='button primary'
 else if(row.status==='rejected'){
   const again=add(actions,'button','修改并重新申请')
   again.className='primary'
   again.onclick=()=>{fill(row);view('entry')}
 }else{
   link(actions,'./review.html','切换到人工审核').className='button primary'
   add(actions,'button','刷新状态').onclick=()=>load(true)
 }
}
async function load(preserve=false){
 if(busy)return
 busyState(true)
 $('notice').textContent='正在核对本机申请…'
 try{
  const row=await request('/lab/mine')
  if(row){
    status(row)
    form.reset()
    $('projection').replaceChildren()
    $('preview').open=false
    view('result')
  }else{
    if(preserve)$('problem').textContent='目前没有查到申请，填写内容已保留。'
    view('entry')
  }
  $('recheck').hidden=true
 }catch{
   if(preserve&&!$('entry').hidden){
     $('notice').textContent=''
     $('problem').textContent='仍无法确认，请保留此页并检查本机服务。'
     focusHere($('problem'))
   }else view('loadError')
 }finally{busyState(false)}
}
form.onsubmit=async event=>{
 event.preventDefault()
 if(busy||!validateFields())return
 const data=values()
 busyState(true)
 try{
  const res=await request('/lab/apply',data)
  if(res.status!=='pending')throw new Error()
  form.reset()
  $('projection').replaceChildren()
  $('preview').open=false
  status({...data,status:'pending'})
  view('result')
 }catch(e){
   const text={409:'已有待审核或已通过的申请，请先核对状态。',403:'没有提交权限，请检查本机演示环境。',422:'材料未通过格式检查。请核对链接、必填项和长度。'}
   $('problem').textContent=text[e.status]||'无法确认提交结果。内容已保留，请先核对申请状态，避免重复提交。'
   $('recheck').hidden=false
   focusHere($('problem'))
 }finally{busyState(false)}
}
$('retry').onclick=()=>load()
$('recheck').onclick=()=>load(true)
$('reset').onclick=()=>$('resetDialog').showModal()
$('keep').onclick=()=>$('resetDialog').close()
$('erase').onclick=async()=>{
 if(busy)return
 $('resetDialog').close()
 busyState(true)
 try{await request('/lab/reset',{scope:'local-examples'});location.reload()}
 catch{$('notice').textContent='没有确认清空结果，请重新检查当前状态。';focusHere($('notice'));busyState(false)}
}
load()
