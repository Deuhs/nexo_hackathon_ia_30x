import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import type { PaymentPreview } from '@/lib/assistant-context'
import { Home, type HomeSnapshot } from '@/features/home'
import type { Overview } from '@/lib/model'
import type { WorkspaceClient } from '@/lib/browser-workspace-rpc'
import type { LocalBackend } from '@/lib/local-supabase'
import type { Mutate } from '@/features/projects'
import { Panel } from '@/components/panel'
import { Shell, useRoute } from '@/components/shell'
import { Button } from '@/components/ui/button'
import { PersistentDeposit } from '@/features/persistent-deposit'

const Projects = lazy(() => import('@/features/projects').then(module => ({ default: module.Projects })))
const Payments = lazy(() => import('@/features/payments').then(module => ({ default: module.Payments })))
const Funds = lazy(() => import('@/features/funds').then(module => ({ default: module.Funds })))
const PaymentAssistant = lazy(() => import('@/features/payment-assistant').then(module => ({ default: module.PaymentAssistant })))
const configured = Boolean(import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)

function AuthForm({ backend, onSignedIn }: { backend: LocalBackend; onSignedIn: (overview: Overview) => void }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const values = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      const { error: authError } = await backend.auth.signInWithPassword({
        email: String(values.get('email')), password: String(values.get('password')),
      })
      if (authError) throw authError
      onSignedIn(await backend.overview())
      window.location.hash = '/'
    } catch { setError('No se pudo iniciar sesión. Verifica que Supabase local esté activo y que los datos sean correctos.') }
    finally { setPending(false) }
  }
  return <form className="surface fields form-surface auth-form" onSubmit={submit}>
    <h1>Iniciar sesión</h1><p>Accede al espacio de pruebas de tu empresa.</p>
    <label>Correo electrónico<input name="email" type="email" autoComplete="username" required /></label>
    <label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
    {error && <p className="notice error" role="alert">{error}</p>}
    <Button type="submit" disabled={pending}>{pending ? 'Iniciando…' : 'Iniciar sesión'}</Button>
  </form>
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'No se pudo completar la operación.'
}

export function App() {
  const route = useRoute()
  const [panel, setPanel] = useState<'help' | 'deposit' | null>(null)
  const [backend, setBackend] = useState<LocalBackend | null>(null)
  const [workspace, setWorkspace] = useState<WorkspaceClient | null>(null)
  const [data, setData] = useState<Overview | null>(null)
  const [pending, setPending] = useState(true)
  const [retry, setRetry] = useState(0)
  const [offline, setOffline] = useState(!navigator.onLine)
  const [stale, setStale] = useState(false)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const active = backend ?? workspace

  function applyOverview(value: Overview) {
    setData(value)
    setStale(false)
    setError('')
    setUpdatedAt(new Date())
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        if (!configured) {
          const local = await (await import('@/lib/browser-workspace')).openBrowserWorkspace()
          const overview = await local.overview()
          if (!cancelled) {
            setWorkspace(local)
            applyOverview(overview)
          }
          return
        }
        const api = await (await import('@/lib/local-supabase')).connectLocal()
        if (!api || cancelled) return
        setBackend(api)
        const { data: sessionState, error: authError } = await api.auth.getSession()
        if (authError) throw authError
        if (sessionState.session) {
          const overview = await api.overview()
          if (!cancelled) applyOverview(overview)
        }
      } catch (failure) { if (!cancelled) setError(configured ? errorText(failure) : 'No se pudo abrir el espacio de pruebas. Verifica que el navegador permita guardar datos en este sitio.') }
      finally { if (!cancelled) setPending(false) }
    })()
    return () => { cancelled = true }
  }, [retry])

  useEffect(() => {
    if (route.split('#')[0] === '/demo') window.location.replace('#/')
  }, [route])

  useEffect(() => {
    function disconnected() {
      setOffline(true)
      if (configured) setStale(true)
    }
    function connected() { setOffline(false) }
    window.addEventListener('offline', disconnected)
    window.addEventListener('online', connected)
    return () => {
      window.removeEventListener('offline', disconnected)
      window.removeEventListener('online', connected)
    }
  }, [])

  async function refresh() {
    if (!active || (configured && offline) || pending) return
    setPending(true)
    try { applyOverview(await active.overview(data?.company.id)) }
    catch (failure) { setStale(true); setError(errorText(failure)) }
    finally { setPending(false) }
  }

  const disconnected = configured && offline
  const unknown = disconnected || stale
  const mutate: Mutate | undefined = active && data && !unknown ? async <T,>(name: string, args: Record<string, unknown>) => {
    let result: T
    try { result = await active.call<T>(name, { ...args, p_company_id: data.company.id }) }
    catch (failure) {
      if (name === 'nexo_confirm' || /failed to fetch|network/i.test(errorText(failure))) setStale(true)
      throw failure
    }
    try { applyOverview(await active.overview(data.company.id)) }
    catch (failure) { setStale(true); setError(errorText(failure)) }
    return result
  } : undefined
  const adminMutate = data?.role === 'admin' ? mutate : undefined
  const readBelo = import.meta.env.VITE_BELO_READ === 'true' ? backend?.readBelo : undefined

  const baseCurrency = data?.company.base_currency ?? 'USDC'
  const funds = data?.funds.find(fund => fund.currency === baseCurrency)
  const snapshot: HomeSnapshot = {
    balance: unknown ? null : funds?.balance ?? null,
    reserved: unknown ? null : funds?.reserved ?? null,
    free: unknown ? null : funds?.free ?? null,
    currency: baseCurrency,
    cutoff: data?.company.cutoff ?? '',
    upcoming: (data?.commitments ?? []).filter(row => row.state !== 'realized').slice(0, 5).map(row => ({
      id: row.id, name: data?.collaborators.find(person => person.id === row.collaborator_id)?.name ?? 'Colaborador',
      concept: row.concept, amount: unknown ? null : row.receive_amount ?? row.amount,
      date: row.due_date, currency: row.receive_currency ?? row.currency,
    })),
  }
  const openDeposit = () => setPanel('deposit')
  const view = route.split('#')[0] ?? '/'
  return (
    <Shell route={view} companyName={data?.company.name} onHelp={() => setPanel('help')}>
      {unknown && <div role="status" className="notice warning connection-banner">
        <div><strong>{disconnected ? 'Sin conexión' : 'Los saldos no se pudieron verificar'}</strong>
          <p>{updatedAt ? 'Última consulta: ' + new Intl.DateTimeFormat('es', {
            dateStyle: 'short', timeStyle: 'short', timeZone: data?.company.time_zone,
          }).format(updatedAt) : 'No hay una consulta reciente para confirmar los saldos.'}</p></div>
        {active && <Button variant="outline" disabled={disconnected || pending} onClick={refresh}>Volver a consultar</Button>}
      </div>}
      {error && <p className="notice error connection-banner" role="alert">{error}</p>}
      {!data ? pending ? <p role="status" className="notice">Abriendo el espacio de trabajo…</p> : backend
        ? <AuthForm backend={backend} onSignedIn={applyOverview} />
        : <Button variant="outline" onClick={() => { setError(''); setPending(true); setRetry(value => value + 1) }}>Reintentar</Button>
      : <Suspense fallback={<p role="status" className="notice">Cargando vista…</p>}>
        {view === '/' && <Home snapshot={snapshot} loading={pending} onDeposit={openDeposit}
          onCutoff={adminMutate ? date => { void adminMutate('nexo_set_cutoff', { p_cutoff: date }).catch(failure => setError(errorText(failure))) } : undefined} />}
        {view.startsWith('/proyectos') && <Projects data={data} route={view} mutate={adminMutate}
          readBelo={adminMutate ? readBelo : undefined} />}
        {view.startsWith('/pagos') && <Payments data={data} route={view} mutate={mutate} unknown={unknown} />}
        {view.startsWith('/fondos') && <Funds data={data} route={view} unknown={unknown} onDeposit={openDeposit} onRefresh={active ? refresh : undefined} focusHistory={route.endsWith('#movimientos')} mutate={adminMutate}
          readBelo={readBelo} />}
        {view !== '/' && view !== '/demo' && !/^\/(proyectos|pagos|fondos)(\/|$)/.test(view) && <><h1>Página no encontrada</h1><a className="inline-link" href="#/">Volver a Inicio</a></>}
      </Suspense>}
      {active && data && (view === '/' || /^\/(proyectos|pagos|fondos)(\/|$)/.test(view)) &&
        <Suspense fallback={null}>
          <PaymentAssistant key={data.company.id} data={data} unknown={unknown} mutate={mutate} suspended={panel !== null}
            readOverview={() => active.overview(data.company.id)}
            readPreview={(id, cutoff) => active.call<PaymentPreview | null>('nexo_assistant_preview', {
              p_company_id: data.company.id, p_commitment_id: id, p_protect_through: cutoff,
            })} />
        </Suspense>}
      <Panel title={panel === 'deposit' ? 'Recargar fondos' : 'Ayuda de Nexo'}
        description={panel === 'deposit'
          ? 'Agrega USDC al saldo del espacio de pruebas. No se transfiere dinero real.'
          : 'Nexo prepara propuestas y calcula reservas. Solo un administrador puede confirmar un pago simulado.'}
        open={panel !== null}
        onClose={() => setPanel(null)}
      >
        {panel === 'deposit'
          ? active && data && <PersistentDeposit key={data.company.id} backend={active} companyId={data.company.id} mutate={adminMutate} />
          : backend && data && <Button variant="outline" onClick={async () => {
          try { const { error: logoutError } = await backend.auth.signOut({ scope: 'local' }); if (logoutError) throw logoutError
            setData(null); setPanel(null); setStale(false); setError('') }
          catch (failure) { setError(errorText(failure)) }
        }}>Cerrar sesión</Button>}
      </Panel>
    </Shell>
  )
}
