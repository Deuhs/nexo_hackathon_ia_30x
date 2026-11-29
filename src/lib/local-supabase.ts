import { createClient } from '@supabase/supabase-js'
import type { Overview } from './model'

export type BeloBalances = { source: 'belo'; status: 'available'; balances: Array<{
  currency: string; available: string; decimals: number; annualRatePercent: string | null
}> }
export type BeloDeposits = { source: 'belo'; status: 'available'; deposits: Array<{
  currency: string; network: string; address: string
}> }
export type BeloRouteValidation = { source: 'belo'; status: 'available' } & (
  { eligible: true; fee: string; min: string; max: string; registered?: MaskedBeloDestination } |
  { eligible: false; reason: string }
)
type MaskedBeloDestination = { currency: string; network: string; masked: string }
export type BeloDestinationSummary = { source: 'belo'; status: 'available'; registered: MaskedBeloDestination | null }
type BeloRouteInput = { currency: string; network: string; destination: string; amount: string }

function clientSettings() {
  const raw = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!raw && !key) return null
  if (!raw || !key) throw new Error('Completa la URL y la clave pública de Supabase, o inicia sin configuración.')
  const url = new URL(raw)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol)
  const hosted = url.protocol === 'https:' && !url.port && /^[a-z]{20}\.supabase\.co$/.test(url.hostname)
  if ((!local && !hosted) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Usa la URL de Supabase local o la URL HTTPS del proyecto alojado, sin rutas ni credenciales.')
  }
  let isPublic = key.startsWith('sb_publishable_')
  if (!isPublic) {
    try {
      const payload = key.split('.')[1]
      isPublic = !!payload && JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon'
    } catch { isPublic = false }
  }
  if (!isPublic) throw new Error('Usa solo la clave pública o anon del proyecto de Supabase.')
  return { url: url.origin, key, storageKey: hosted ? `nexo-cloud-session:${url.hostname}` : 'nexo-local-session' }
}

function createLocalBackend() {
  const settings = clientSettings()
  if (!settings) return null
  const client = createClient(settings.url, settings.key, { auth: { storageKey: settings.storageKey } })
  async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await client.rpc(name, args)
    if (error) throw new Error(error.code === '42501' ? 'No tienes permiso para esta acción.' : error.message)
    return data as T
  }
  async function overview(companyId?: string) {
    let id = companyId
    if (!id) {
      const { data, error } = await client.from('companies').select('id').order('name').limit(1).maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) throw new Error('La sesión no tiene una empresa de demostración.')
      id = data.id as string
    }
    return call<Overview>('nexo_overview', { p_company_id: id })
  }
  async function readBelo<T extends BeloBalances | BeloDeposits | BeloRouteValidation | BeloDestinationSummary>(companyId: string, input:
    { action: 'balances' } | { action: 'deposits'; currency: string } |
    ({ action: 'validate-route' } & BeloRouteInput) |
    ({ action: 'save-destination'; collaboratorId: string } & BeloRouteInput) |
    { action: 'destination-summary'; collaboratorId: string }) {
    const { data, error } = await client.functions.invoke<T>('belo-read', { body: { ...input, companyId } })
    if (error || data?.source !== 'belo' || data.status !== 'available') throw new Error('No disponible')
    return data
  }
  return { auth: client.auth, overview, call, readBelo }
}
let cachedBackend: ReturnType<typeof createLocalBackend>
export function connectLocal() {
  return cachedBackend ??= createLocalBackend()
}
export type LocalBackend = NonNullable<ReturnType<typeof connectLocal>>
