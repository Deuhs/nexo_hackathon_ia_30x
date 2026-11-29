import { createBeloReadHandler, type BeloReadCall } from './service.ts'
import { createMcpReadCall } from './transport.ts'

const env = (key: string) => Deno.env.get(key) ?? ''
const companyId = env('NEXO_BELO_READ_COMPANY_ID')
const origin = env('NEXO_BELO_READ_ORIGIN')
const projectUrl = env('SUPABASE_URL')
const anonKey = env('SUPABASE_ANON_KEY')

const disabled: BeloReadCall = async () => { throw new Error('belo read is not configured') }
let call = disabled
if (env('NEXO_BELO_ENABLE_READ') === 'true') {
  try { call = createMcpReadCall({ url: env('NEXO_BELO_MCP_URL'), token: env('NEXO_BELO_MCP_TOKEN') }) }
  catch { /* fail closed without logging settings or credentials */ }
}

Deno.serve(createBeloReadHandler({
  companyId,
  origin,
  call,
  async authorize(id, authorization) {
    const endpoint = new URL('/rest/v1/company_members', projectUrl)
    endpoint.searchParams.set('company_id', 'eq.' + id)
    endpoint.searchParams.set('select', 'role')
    // PostgREST validates this caller's token and memberships_self limits the result to this caller.
    const response = await fetch(endpoint, { headers: { apikey: anonKey, authorization },
      redirect: 'error', signal: AbortSignal.timeout(5_000) })
    if (response.status === 401 || response.status === 403) return null
    if (!response.ok) throw new Error('Membership lookup unavailable')
    const rows = await response.json()
    const role = Array.isArray(rows) && rows.length === 1 ? rows[0]?.role : null
    return role === 'admin' || role === 'member' ? role : null
  },
}))
