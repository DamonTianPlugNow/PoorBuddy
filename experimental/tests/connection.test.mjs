import {test} from 'node:test'
import assert from 'node:assert/strict'
import {providerList,authorizeURL,queuePath,createTransport} from '../connection.mjs'

// No config file, live fetch, random values or login credentials are needed.
test('deny by default; only explicitly configured social providers',()=>{
  assert.deepEqual(providerList(),[])
  assert.deepEqual(providerList(['github','scholar','github']),['github'])
  assert.throws(()=>authorizeURL('','','scholar',''))
  for (const name of ['github','linkedin_oidc','google']) {
    const redirect='http://127.0.0.1:8765/apply.html'
    const link=new URL(authorizeURL('https://example.invalid',redirect,name,''))
    assert.equal(link.pathname,'/auth/v1/authorize')
    assert.equal(link.searchParams.get('redirect_to'),redirect)
    assert.equal(link.searchParams.get('provider'),name)
    assert.equal(link.searchParams.get('code_challenge_method'),'s256')
  }
})
test('cursor does not skip tied timestamps or depend on a mutable offset',()=>{
  const at='2026-12-27T18:19:20.123456+00:00'
  const path=queuePath('me',{id:'last',submitted_at:at})
  const q=new URLSearchParams(path.split('?')[1])
  assert.equal(q.get('applicant'),'neq.me')
  assert.equal(q.get('status'),'eq.pending')
  assert.equal(q.get('order'),'submitted_at.asc,id.asc')
  assert.equal(q.get('or'),'(submitted_at.gt.'+at+',and(submitted_at.eq.'+at+',id.gt.last))')
  assert.equal(q.has('offset'),false)
  assert.equal(queuePath('me').includes('&or='),false)
})
test('anonymous reads and minimal inserts, no cookies, redirects or cache',async()=>{
  const log=[]
  const api=createTransport('',undefined,async(path,opts)=>{
    log.push(opts)
    return opts.method==='POST'?new Response(null,{status:204}):new Response('[]')
  })
  assert.deepEqual(await api('/rest/v1/club_profiles'),[])
  assert.equal(log[0].headers.Authorization,undefined)
  assert.equal(await api('/rest/v1/club_applications',{consent:true}),null)
  assert.equal(log[1].headers.Prefer,'return=minimal')
  assert.equal(log[1].body,'{"consent":true}')
  for(const opts of log) {
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.redirect,'error')
    assert.equal(opts.cache,'no-store')
  }
})
test('preserve HTTP error code without displaying server payload',async()=>{
  const api=createTransport('',undefined,async()=>new Response('internal text',{status:409}))
  await assert.rejects(api('/rest/v1/club_applications',{}),{status:409,message:'Request failed'})
})
