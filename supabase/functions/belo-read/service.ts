import type { DestinationStore } from './destinations.ts'

export type BeloReadTool = 'belo_get_balances' | 'belo_get_deposit_addresses' | 'belo_get_transfer_networks'
export type BeloReadCall = (tool: BeloReadTool, args: Record<string, string>) => Promise<unknown>

type Role = 'admin' | 'member'
type Access = Role | { role: Role; userId: string } | null
type Options = {
  companyId: string
  origin: string
  authorize: (companyId: string, authorization: string) => Promise<Access>
  call: BeloReadCall
  storage?: { store: DestinationStore; call: BeloReadCall }
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const currency = /^[A-Za-z][A-Za-z0-9]{1,11}$/
const decimal = /^\d{1,30}(?:\.\d{1,18})?$/
const routeCode = /^[A-Z][A-Z0-9_]{1,29}$/
const evm = new Set(['ETHEREUM', 'OPTIMISM', 'POLYGON', 'ARBITRUM_ONE', 'BSC', 'BASE', 'AVALANCHE'])
const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Invalid provider object')
  return v as Record<string, unknown>
}
const list = (v: unknown): unknown[] => {
  if (!Array.isArray(v) || v.length > 512) throw new Error('Invalid provider list')
  return v
}
const string = (v: unknown, format: RegExp) => {
  if (typeof v !== 'string' || !format.test(v)) throw new Error('Invalid provider field')
  return v
}
function units(v: string) {
  const [whole, fraction = ''] = v.split('.')
  return BigInt(whole + fraction.padEnd(18, '0'))
}
function precision(v: string) {
  return (v.split('.')[1] ?? '').replace(/0+$/, '').length
}
function normalizeBalances(value: unknown) {
  const seen = new Set<string>()
  return list(object(value).data).map(raw => {
    const row = object(raw)
    const code = string(row.currencyCode, currency)
    const available = string(row.available, decimal)
    const decimals = row.decimals
    if (typeof decimals !== 'number' || !Number.isInteger(decimals) || decimals < 0 ||
        decimals > 18 || precision(available) > decimals || seen.has(code)) throw new Error('Invalid balance precision')
    seen.add(code)
    const rawRate = row.yield && object(row.yield).rate
    const rate = typeof rawRate === 'string' ? rawRate.replace(/%$/, '') : ''
    return { currency: code, available, decimals, annualRatePercent: decimal.test(rate) ? rate : null }
  })
}

export function createBeloReadHandler(options: Options) {
  return async (req: Request): Promise<Response> => {
    const headers: Record<string, string> = { 'cache-control': 'no-store', vary: 'Origin' }
    const requestOrigin = req.headers.get('origin')
    const reply = (status: number, payload?: object) => payload
      ? Response.json({ source: 'belo', ...payload }, { status, headers })
      : new Response(null, { status, headers })
    const unavailable = () => reply(503, { status: 'unavailable' })
    if (requestOrigin && requestOrigin !== options.origin) return reply(403, { status: 'denied' })
    if (requestOrigin && requestOrigin === options.origin) {
      headers['access-control-allow-origin'] = requestOrigin
      headers['access-control-allow-methods'] = 'POST, OPTIONS'
      headers['access-control-allow-headers'] = 'authorization, apikey, content-type, x-client-info'
    }
    if (req.method === 'OPTIONS') return reply(204)
    if (req.method !== 'POST') return reply(405, { status: 'invalid' })
    const auth = req.headers.get('authorization')
    if (!auth || !/^Bearer \S{1,8192}$/.test(auth)) return reply(401, { status: 'denied' })
    let input: Record<string, unknown>
    try {
      // Bound request bodies before parsing. No body field controls a URL or tool name.
      const reader = req.body?.getReader()
      if (!reader) return reply(400, { status: 'invalid' })
      const decoder = new TextDecoder()
      let raw = '', size = 0
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) break
        size += chunk.value.length
        if (size > 4096) { await reader.cancel(); return reply(413, { status: 'invalid' }) }
        raw += decoder.decode(chunk.value, { stream: true })
      }
      input = object(JSON.parse(raw + decoder.decode()))
    } catch { return reply(400, { status: 'invalid' }) }

    const { action, companyId } = input
    if (!['balances', 'deposits', 'validate-route', 'save-destination', 'destination-summary']
      .includes(typeof action === 'string' ? action : '')) {
      return reply(400, { status: 'invalid' })
    }
    if (!uuid.test(options.companyId)) return unavailable()
    if (typeof companyId !== 'string' || !uuid.test(companyId) ||
        companyId.toLowerCase() !== options.companyId.toLowerCase()) return reply(403, { status: 'denied' })
    try {
      const access = await options.authorize(companyId, auth)
      const role = typeof access === 'string' ? access : access?.role
      if (!role || (action !== 'balances' && role !== 'admin')) return reply(403, { status: 'denied' })
      const saving = action === 'save-destination'
      const storage = options.storage
      const { collaboratorId } = input
      const target = typeof access === 'object' && access && uuid.test(access.userId) &&
        typeof collaboratorId === 'string' && uuid.test(collaboratorId)
        ? { companyId: companyId.toLowerCase(), userId: access.userId.toLowerCase(),
            collaboratorId: collaboratorId.toLowerCase() }
        : null
      if (saving || action === 'destination-summary') {
        if (!storage) return unavailable()
        if (!target) return reply(400, { status: 'invalid' })
        if (action === 'destination-summary') {
          return reply(200, { status: 'available', registered: await storage.store.summary(target) })
        }
      }
      if (action === 'balances') {
        return reply(200, { status: 'available', balances: normalizeBalances(await options.call('belo_get_balances', {})) })
      }
      const code = input.currency
      if (typeof code !== 'string' || !currency.test(code)) return reply(400, { status: 'invalid' })
      if (action === 'deposits') {
        const result = await options.call('belo_get_deposit_addresses', { currency: code })
        const deposits = list(object(result).data).map(raw => {
          const item = object(raw)
          if (item.currencyCode !== code) throw new Error('Unexpected deposit currency')
          return { currency: code, network: string(item.network, /^[A-Za-z][A-Za-z0-9_]{1,29}$/).toUpperCase(),
            address: string(item.value, /^[!-~]{1,256}$/) }
        })
        return reply(200, { status: 'available', deposits })
      }
      const { network, destination, amount } = input
      const ineligible = (reason: string) => reply(200, { status: 'available', eligible: false, reason })
      if (typeof network !== 'string' || !routeCode.test(network) || typeof amount !== 'string' ||
          !decimal.test(amount) || units(amount) === 0n) return reply(400, { status: 'invalid' })
      if (saving && (!['COLt', 'USDC'].includes(code) || !['BASE', 'ARBITRUM_ONE', 'BELOTAG'].includes(network))) {
        return ineligible('test-scope')
      }
      if (typeof destination !== 'string' || !(evm.has(network) ? /^0x(?!0{40}$)[0-9a-f]{40}$/i.test(destination)
        : network === 'BELOTAG' && /^@[A-Za-z0-9_.-]{3,40}$/.test(destination))) return ineligible('destination-format')

      const lookup = saving ? storage?.call : options.call
      if (!lookup) return unavailable()
      const balances = normalizeBalances(await lookup('belo_get_balances', {}))
      const balance = balances.find(row => row.currency === code)
      if (!balance) return ineligible('currency')
      if (precision(amount) > balance.decimals) return ineligible('precision')
      const networks = object(await lookup('belo_get_transfer_networks', { currency: code }))
      if (networks.currency !== code) throw new Error('Unexpected route currency')
      const route = list(networks.networks).map(object).find(row => row.addressType === network)
      if (!route || route.available !== true) return ineligible('network')
      const min = string(route.minAmount, decimal)
      const max = string(route.maxAmount, decimal)
      const fee = string(route.fee, decimal)
      if (units(max) < units(min)) throw new Error('Invalid route limits')
      if (units(amount) < units(min) || units(amount) > units(max)) return ineligible('limit')
      if (units(amount) + units(fee) > units(balance.available)) return ineligible('funds')
      if (saving && storage && target) {
        const registered = await storage.store.save(target, { currency: code, network, destination })
        if (!registered) return ineligible('test-scope')
        return reply(200, { status: 'available', eligible: true, fee, min, max, registered })
      }
      return reply(200, { status: 'available', eligible: true, fee, min, max })
    } catch { return unavailable() }
  }
}
