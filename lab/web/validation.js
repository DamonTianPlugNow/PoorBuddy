export function validLink(value){
  if(typeof value!=='string'||value.length>1024||/[\s\\\u0000-\u001f\u007f]/.test(value))return false
  const host=/^https:\/\/([^/?#]+)/.exec(value)?.[1]
  if(!host||host.length>253||!host.includes('.')||host.split('.').some(part=>!/^([a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/i.test(part)))return false
  try{return new URL(value).hostname===host.toLowerCase()}catch{return false}
}
export function validate(row){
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
