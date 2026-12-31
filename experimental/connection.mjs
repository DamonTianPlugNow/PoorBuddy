// Plain browser module. No secrets or SDK dependency.
const supported = ['github', 'linkedin_oidc', 'google']
export function providerList(input) {
  return supported.filter(provider => Array.isArray(input) && input.includes(provider))
}

export function authorizeURL(origin, redirect, provider, challenge) {
  if (!supported.includes(provider)) throw Error('Unsupported sign-in method')
  const query = new URLSearchParams({
    provider, redirect_to:redirect, code_challenge:challenge, code_challenge_method:'s256'
  })
  return origin + '/auth/v1/authorize?' + query
}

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

export function createTransport(origin, publishable, fetcher = fetch) {
  return async function request(path, body, token) {
    const headers = {apikey:publishable}
    if (token) headers.Authorization = 'Bearer ' + token
    if (body) headers['Content-Type'] = 'application/json'
    if (path === '/rest/v1/club_applications' && body) headers.Prefer = 'return=minimal'
    const res = await fetcher(origin + path, {
      method:body?'POST':'GET', headers, redirect:'error', credentials:'omit',
      body:JSON.stringify(body), cache:'no-store', signal:AbortSignal.timeout(20000)
    })
    if (!res.ok) {
      const error = new Error('Request failed')
      error.status = res.status
      throw error
    }
    const text = await res.text()
    return text.trim() ? JSON.parse(text) : null
  }
}
