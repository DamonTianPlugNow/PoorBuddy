// Only this adapter can issue requests, exclusively to the temporary loopback service.
const area = location.pathname==='/review.html'?'admin':'app'
const uid = '00000000-0000-4000-a000-00000000000'+(area==='app'?1:3)
const projectURL='https://example.invalid', project=projectURL,publishableKey='offline'
window.events=[]
const respond=(value,status=200)=>new Response(status===204?null:JSON.stringify(value),{status})
const mode=new URLSearchParams(location.search).get('fixture')
if(mode==='ok'||mode==='expired'){
  sessionStorage.setItem(area==='app'?'poorbuddy.github.pkce':'poorbuddy.review.pkce',
    JSON.stringify({callback:location.origin+location.pathname,projectURL,provider:'github',verifier:'offline',
    start:Date.now()-(mode==='expired'?700000:0)}))
}
async function fetch(url,opts){
 const u=new URL(url), path=u.pathname, q=u.searchParams
 const data=opts.body?JSON.parse(opts.body):undefined
 const check=value=>{if(!value){window.events.push('invalid');throw Error('Offline contract mismatch')}}
 check(u.origin===projectURL && opts.credentials==='omit' && opts.cache==='no-store' && opts.redirect==='error' && opts.headers.apikey==='offline')
 window.events.push(path)
 if(path==='/auth/v1/token'){
   check(q.get('grant_type')==='pkce' && data.auth_code==='offline' && data.code_verifier==='offline')
   return respond({access_token:area,refresh_token:'offline',expires_in:3600,user:{id:uid}})
 }
 async function local(endpoint,body){
    const res=await window.fetch('/lab/'+endpoint,{headers:{'Content-Type':'application/json','X-PoorBuddy':'offline'},
      method:body?'POST':'GET',body:JSON.stringify(body),credentials:'omit',redirect:'error'})
    if(!res.ok)throw Object.assign(Error('Local error'),{status:res.status})
    return res.json()
 }
 if(path==='/rest/v1/club_profiles'){
   check(!opts.headers.Authorization && q.get('select')==='display_name,direction,contribution,links' && q.get('id')?.startsWith('eq.'))
   const rows=(await local('profiles')).filter(r=>'eq.'+r.id===q.get('id'))
   return respond(rows)
 }
 check(opts.headers.Authorization==='Bearer '+area)
 if(path==='/rest/v1/rpc/club_is_reviewer' && area==='admin')return respond(!window.revoked && await local('allowed'))
 if(path==='/rest/v1/club_applications'){
   if(area==='admin'){
     check(q.get('applicant')==='neq.'+uid && q.get('status')==='eq.pending' && q.get('limit')==='31' && q.get('order')==='submitted_at.asc,id.asc')
     return respond(await local('queue'))
   }
   if(data){
     check(opts.headers.Prefer==='return=minimal' && Object.keys(data).sort().join(',')==='consent,contribution,direction,display_name,links,project_note')
     await local('apply',data)
     if(window.dropResponse)throw Error('Simulated lost response')
     return respond(null,201)
   }
   check(q.get('applicant')==='eq.'+uid && q.get('order')==='submitted_at.desc' && q.get('limit')==='1')
   const row=await local('mine')
   return respond(row?[row]:[])
 }
 if(path==='/rest/v1/rpc/club_review' && area==='admin'){
   await local('decide',data)
   if(window.dropResponse)throw Error('Simulated lost response')
   return respond(null,204)
 }
 check(false)
}
