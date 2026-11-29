import { createBeloReadHandler, type BeloReadCall } from './service.ts'
import { createMcpReadCall } from './transport.ts'
import { createDestinationStore, type DestinationStore } from './destinations.ts'

const env = (key: string) => Deno.env.get(key) ?? ''
const companyId = env('NEXO_BELO_READ_COMPANY_ID')
const origin = env('NEXO_BELO_READ_ORIGIN')
const projectUrl = env('SUPABASE_URL')
const anonKey = env('SUPABASE_ANON_KEY')

const disabled: BeloReadCall = async () => { throw new Error('belo read is not configured') }
// This internal fixture is never a fallback for a provider request.
const testRoute: BeloReadCall = async (tool, args) => {
  if (tool === 'belo_get_balances') return { data: [
    { currencyCode: 'USDC', decimals: 6, available: '1000' },
    { currencyCode: 'COLt', decimals: 0, available: '100000' },
  ] }
  if (tool === 'belo_get_transfer_networks' && (args.currency === 'USDC' || args.currency === 'COLt')) {
    return { currency: args.currency, networks: ['BASE', 'ARBITRUM_ONE', 'BELOTAG'].map(addressType => ({
      addressType, available: true, minAmount: '1', maxAmount: args.currency === 'USDC' ? '500' : '50000', fee: '0',
    })) }
  }
  throw new Error('Unsupported test route lookup')
}
let call = disabled
if (env('NEXO_BELO_ENABLE_READ') === 'true') {
  try { call = createMcpReadCall({ url: env('NEXO_BELO_MCP_URL'), token: env('NEXO_BELO_MCP_TOKEN') }) }
  catch { /* fail closed without logging settings or credentials */ }
}

let storage: DestinationStore | undefined
if (env('NEXO_BELO_ENABLE_TEST_DESTINATIONS') === 'true') {
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')
  try {
    if (!serviceKey) throw new Error('Missing local service key')
    storage = createDestinationStore(env('NEXO_BELO_TEST_DESTINATION_KEY'), async (name, args) => {
      const endpoint = new URL('/rest/v1/rpc/' + name, projectUrl)
      const response = await fetch(endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5_000),
        headers: { apikey: serviceKey, authorization: 'Bearer ' + serviceKey, 'content-type': 'application/json' },
        body: JSON.stringify(args),
      })
      if (!response.ok) throw new Error('Private destination store unavailable')
      return await response.json()
    })
  } catch { /* Registration stays disabled when its private configuration is invalid. */ }
}

Deno.serve(createBeloReadHandler({
  companyId,
  origin,
  call,
  storage: storage ? { store: storage, call: testRoute } : undefined,
  async authorize(id, authorization) {
    const endpoint = new URL('/rest/v1/company_members', projectUrl)
    endpoint.searchParams.set('company_id', 'eq.' + id)
    endpoint.searchParams.set('select', 'role,user_id')
    // PostgREST validates this caller's token and memberships_self limits the result to this caller.
    const response = await fetch(endpoint, { headers: { apikey: anonKey, authorization },
      redirect: 'error', signal: AbortSignal.timeout(5_000) })
    if (response.status === 401 || response.status === 403) return null
    if (!response.ok) throw new Error('Membership lookup unavailable')
    const rows = await response.json()
    const membership = Array.isArray(rows) && rows.length === 1 ? rows[0] : null
    return (membership?.role === 'admin' || membership?.role === 'member') && typeof membership.user_id === 'string'
      ? { role: membership.role, userId: membership.user_id }
      : null
  },
}))
