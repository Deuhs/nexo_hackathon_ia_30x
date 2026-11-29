import { lazy, Suspense, useEffect, useReducer, useState, type FormEvent } from 'react'
import { Home, type HomeSnapshot } from '@/features/home'
import { demo, type Overview } from '@/lib/model'
import type { LocalBackend } from '@/lib/local-supabase'
import type { Mutate } from '@/features/projects'
import { Panel } from '@/components/panel'
import { Shell, useRoute } from '@/components/shell'
import { Button } from '@/components/ui/button'
import { initialLocalTour, localTourReducer } from '@/lib/local-payout-journey'
import { LocalTourDeposit } from '@/features/local-payout-journey'
import { PersistentDeposit } from '@/features/persistent-deposit'

const Projects = lazy(() => import('@/features/projects').then(module => ({ default: module.Projects })))
const Payments = lazy(() => import('@/features/payments').then(module => ({ default: module.Payments })))
const Funds = lazy(() => import('@/features/funds').then(module => ({ default: module.Funds })))
const DemoJourney = lazy(() => import('@/features/demo-journey').then(module => ({ default: module.DemoJourney })))
const demoState = new URLSearchParams(window.location.search).get('demo')
const configured = !['read-only', 'empty', 'loading', 'error'].includes(demoState ?? '') && Boolean(
  import.meta.env.VITE_SUPABASE_URL || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)

const emptyDemo: Overview = {
  ...demo, commitments: [], projects: [], collaborators: [], proposals: [],
  funds: demo.funds.map(fund => ({ ...fund, reserved: '0', free: fund.balance })),
}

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
    <h1>Iniciar sesión</h1><p>Accede a los datos de la empresa de demostración en Supabase local.</p>
    <label>Correo electrónico<input name="email" type="email" autoComplete="username" required /></label>
    <label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
    {error && <p className="notice error" role="alert">{error}</p>}
    <div className="actions"><Button type="submit" disabled={pending}>{pending ? 'Iniciando…' : 'Iniciar sesión'}</Button>
      <a className="inline-link" href="/?demo=read-only">Abrir demo de solo lectura</a>
      <a className="inline-link" href="/?demo=read-only#/demo">Ver recorrido de prueba</a></div>
  </form>
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'No se pudo completar la operación.'
}

export function App() {
  const route = useRoute()
  const [panel, setPanel] = useState<'help' | 'deposit' | null>(null)
  const [backend, setBackend] = useState<LocalBackend | null>(null)
  const [data, setData] = useState<Overview | null>(configured ? null : demoState === 'empty' ? emptyDemo : demo)
  const [pending, setPending] = useState(configured)
  const [offline, setOffline] = useState(!navigator.onLine)
  const [stale, setStale] = useState(false)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [localTour, dispatchTour] = useReducer(localTourReducer, initialLocalTour)

  function applyOverview(value: Overview) {
    setData(value)
    setStale(false)
    setError('')
    setUpdatedAt(new Date())
  }

  useEffect(() => {
    if (!configured) return
    let cancelled = false
    void (async () => {
      try {
        const api = await (await import('@/lib/local-supabase')).connectLocal()
        if (!api || cancelled) return
        setBackend(api)
        const { data: sessionState, error: authError } = await api.auth.getSession()
        if (authError) throw authError
        if (sessionState.session) {
          const overview = await api.overview()
          if (!cancelled) applyOverview(overview)
        }
      } catch (failure) { if (!cancelled) setError(errorText(failure)) }
      finally { if (!cancelled) setPending(false) }
    })()
    return () => { cancelled = true }
  }, [])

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
    if (!backend || offline || pending) return
    setPending(true)
    try { applyOverview(await backend.overview(data?.company.id)) }
    catch (failure) { setStale(true); setError(errorText(failure)) }
    finally { setPending(false) }
  }

  const unknown = offline || stale || demoState === 'error'
  const mutate: Mutate | undefined = backend && data && !unknown ? async <T,>(name: string, args: Record<string, unknown>) => {
    let result: T
    try { result = await backend.call<T>(name, { ...args, p_company_id: data.company.id }) }
    catch (failure) {
      if (name === 'nexo_confirm' || /failed to fetch|network/i.test(errorText(failure))) setStale(true)
      throw failure
    }
    try { applyOverview(await backend.overview(data.company.id)) }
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
    cutoff: data?.company.cutoff ?? demo.company.cutoff,
    upcoming: (data?.commitments ?? []).filter(row => row.state !== 'realized').slice(0, 5).map(row => ({
      id: row.id, name: data?.collaborators.find(person => person.id === row.collaborator_id)?.name ?? 'Colaborador',
      concept: row.concept, amount: unknown ? null : row.receive_amount ?? row.amount,
      date: row.due_date, currency: row.receive_currency ?? row.currency,
    })),
  }
  const openDeposit = () => setPanel('deposit')
  const view = route.split('#')[0] ?? '/'
  return (
    <Shell route={view} companyName={data?.company.name} onHelp={() => setPanel('help')}
      demoHref={data ? '#/demo' : '/?demo=read-only#/demo'}>
      {unknown && <div role="status" className="notice warning connection-banner">
        <div><strong>{offline ? 'Sin conexión' : 'Los saldos no se pudieron verificar'}</strong>
          <p>{updatedAt ? 'Última consulta: ' + new Intl.DateTimeFormat('es', {
            dateStyle: 'short', timeStyle: 'short', timeZone: data?.company.time_zone,
          }).format(updatedAt) : 'No hay una consulta reciente para confirmar los saldos.'}</p></div>
        {backend && <Button variant="outline" disabled={offline || pending} onClick={refresh}>Volver a consultar</Button>}
      </div>}
      {error && <p className="notice error connection-banner" role="alert">{error}</p>}
      {!data ? pending ? <p role="status" className="notice">Conectando a Supabase local…</p> : backend
        ? <AuthForm backend={backend} onSignedIn={applyOverview} />
        : <a className="inline-link" href="/?demo=read-only">Abrir demo de solo lectura</a>
      : <Suspense fallback={<p role="status" className="notice">Cargando vista…</p>}>
        {view === '/' && <Home snapshot={snapshot} loading={pending || demoState === 'loading'} onDeposit={openDeposit}
          onCutoff={adminMutate ? date => { void adminMutate('nexo_set_cutoff', { p_cutoff: date }).catch(failure => setError(errorText(failure))) } : undefined} />}
        {view.startsWith('/proyectos') && <Projects data={data} route={view} mutate={adminMutate}
          readBelo={adminMutate ? readBelo : undefined} />}
        {view.startsWith('/pagos') && <Payments data={data} route={view} mutate={mutate} unknown={unknown} />}
        {view.startsWith('/fondos') && <Funds data={data} route={view} unknown={unknown} onDeposit={openDeposit} onRefresh={backend ? refresh : undefined} focusHistory={route.endsWith('#movimientos')} mutate={adminMutate}
          readBelo={readBelo} standaloneTour={!configured} />}
        {view === '/demo' && <DemoJourney tour={localTour} updateTour={dispatchTour} standalone={!configured} />}
        {view !== '/' && view !== '/demo' && !/^\/(proyectos|pagos|fondos)(\/|$)/.test(view) && <><h1>Página no encontrada</h1><a className="inline-link" href="#/">Volver a Inicio</a></>}
      </Suspense>}
      <Panel title={panel === 'deposit' ? 'Datos de depósito' : 'Ayuda de Nexo'}
        description={panel === 'deposit'
          ? 'Esta demostración no recibe fondos. No se mostrará una dirección que pueda usarse para transferir.'
          : 'Nexo prepara propuestas y calcula reservas. Solo un administrador puede confirmar un pago simulado.'}
        open={panel !== null}
        onClose={() => setPanel(null)}
      >
        {panel === 'deposit' ? <><dl className="terms-list">
          <div><dt>Fuente de fondos</dt><dd>{!unknown && data?.funding?.source === 'simulator' ? 'Simulador local' : 'No disponible'}</dd></div>
          <div><dt>Red o ruta</dt><dd>{!unknown && data?.funding?.deposits === 'disabled' ? 'No habilitada' : 'No disponible'}</dd></div>
        </dl>
          {!configured && <LocalTourDeposit state={localTour} dispatch={dispatchTour} onContinue={() => setPanel(null)} />}
          {backend && data && <PersistentDeposit key={data.company.id} backend={backend} companyId={data.company.id} mutate={adminMutate} />}
        </> : backend && data && <Button variant="outline" onClick={async () => {
          try { const { error: logoutError } = await backend.auth.signOut({ scope: 'local' }); if (logoutError) throw logoutError
            setData(null); setPanel(null); setStale(false); setError('') }
          catch (failure) { setError(errorText(failure)) }
        }}>Cerrar sesión</Button>}
      </Panel>
    </Shell>
  )
}
