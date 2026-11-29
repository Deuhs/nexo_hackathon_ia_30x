import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CurrencyLabel } from '@/components/currency-label'
import { Card } from '@/components/ui/card'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { stateLabel, type Operation, type Overview, type Proposal, type Terms } from '@/lib/model'
import { displayAmount, displayDate, displayDestination } from '@/lib/presentation'
import { parsePayoutInstruction, type PayoutInstruction } from '@/lib/payout-instruction'
import type { Mutate } from './projects'

export function formatMoney(amount: string | null, currency: string) {
  return amount === null ? 'No disponible' : displayAmount(amount, currency)
}

function ReviewAmounts({ terms, unknown }: { terms: Terms; unknown: boolean }) {
  const receiveCurrency = terms.receive_currency ?? terms.currency
  const money = (value: string | null, currency = terms.currency) => formatMoney(unknown ? null : value, currency)
  return <>
    <dl className="terms-list">
      <div><dt>Destino</dt><dd>{displayDestination(terms.destination)}</dd></div>
      <div><dt>Débito</dt><dd>{money(terms.debit)}</dd></div>
      <div><dt>Monto recibido</dt><dd>{money(terms.receive, receiveCurrency)}</dd></div>
      {terms.receive_currency && <div><dt>Moneda de cobro</dt><dd><CurrencyLabel code={receiveCurrency} /></dd></div>}
      <div><dt>{terms.receive_currency ? 'Comisión incluida' : 'Comisión'}</dt><dd>{money(terms.fee, terms.fee_currency ?? terms.currency)}</dd></div>
      <div><dt>Tasa de conversión</dt><dd>{receiveCurrency === terms.currency ? 'No aplica' :
        !unknown && terms.rate ? '1 ' + terms.currency + ' = ' + money(terms.rate, receiveCurrency) : 'No disponible'}</dd></div>
      <div><dt>Ruta</dt><dd>{terms.route ?? 'Sin ruta compatible'}</dd></div>
    </dl>
    <h3>Después de este pago</h3>
    <dl className="terms-list">
      <div><dt>Saldo en cuenta</dt><dd>{money(terms.balance_after)}</dd></div>
      <div><dt>Importe protegido</dt><dd>{money(terms.protected)}</dd></div>
      <div><dt>Saldo libre</dt><dd>{money(terms.free_after)}</dd></div>
    </dl>
  </>
}

function Review({ proposal, operation, mutate, canAdmin, unknown, timeZone }: {
  proposal: Proposal; operation?: Operation; mutate?: Mutate; canAdmin: boolean; unknown: boolean; timeZone: string
}) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [unverified, setUnverified] = useState(false)
  const [clock, setClock] = useState(Date.now)
  const inFlight = useRef(false)
  const cancel = useRef<HTMLButtonElement>(null)
  const terms = proposal.terms
  const expiresAt = Date.parse(proposal.expires_at)
  const expired = !Number.isFinite(expiresAt) || Math.max(clock, Date.now()) >= expiresAt
  useEffect(() => {
    const delay = expiresAt - Date.now()
    if (!Number.isFinite(delay) || delay <= 0) return
    const timer = window.setTimeout(() => setClock(Date.now()), Math.min(delay + 1, 60_000))
    return () => window.clearTimeout(timer)
  }, [expiresAt, clock])
  const missingRate = !!terms.receive_currency && terms.receive_currency !== terms.currency && !terms.rate
  const expiryLabel = Number.isFinite(expiresAt) ? new Intl.DateTimeFormat('es', {
    dateStyle: 'medium', timeStyle: 'short', timeZone,
  }).format(expiresAt) : 'No disponible'
  const confirmable = canAdmin && mutate && !unknown && !operation && !unverified && !expired && !missingRate &&
    proposal.state === 'ready' && terms.eligible
  const canDecide = canAdmin && mutate && !unknown && !operation && ['ready', 'blocked'].includes(proposal.state)
  async function confirm() {
    if (!confirmable || !mutate || inFlight.current || Date.now() >= expiresAt) return
    inFlight.current = true
    setBusy(true)
    setMessage('')
    try {
      const result = await mutate<Operation | { state: 'stale' | 'blocked' }>('nexo_confirm', { p_proposal_id: proposal.id })
      setMessage(result.state === 'stale' ? 'Las condiciones cambiaron. Prepara y revisa una nueva propuesta.'
        : result.state === 'blocked' ? 'La propuesta ya no puede confirmarse.'
          : result.state === 'reconciling' ? 'El resultado está en conciliación. No se enviará otra vez.'
            : result.state === 'failed' ? 'El simulador confirmó que no se ejecutó el pago.' : 'El simulador confirmó el pago.')
    } catch {
      setUnverified(true)
      setMessage('No pudimos verificar el resultado. Consulta Movimientos antes de preparar otro pago.')
    } finally {
      setBusy(false)
      inFlight.current = false
      setDialogOpen(false)
    }
  }
  async function decide(state: 'deferred' | 'rejected') {
    if (!canDecide || !mutate || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      await mutate('nexo_decide', { p_proposal_id: proposal.id, p_decision: state })
      setMessage(state === 'deferred' ? 'Propuesta aplazada. Se conserva el compromiso.' : 'Propuesta rechazada. Se conserva el compromiso.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo registrar la decisión.') }
    finally { setBusy(false); inFlight.current = false }
  }
  return <Card className="surface review-surface">
    <div className="section-heading"><h2>{terms.recipient}</h2><span className="tag">{stateLabel[operation?.state ?? proposal.state]}</span></div>
    <p className="small-note">Corte: {displayDate(terms.cutoff)} · Solo simulación</p>
    <ReviewAmounts terms={terms} unknown={unknown} />
    <dl className="terms-list"><div><dt>Vencimiento</dt><dd>{expiryLabel}</dd></div></dl>
    {!operation && expired && <p className="notice warning" role="status">La cotización venció. Prepara otra propuesta antes de aprobar.</p>}
    {!operation && missingRate && <p className="notice warning" role="status">Falta una tasa verificable para esta conversión.</p>}
    {!operation && terms.block_reason === 'cap' && terms.debit_cap && <p className="notice warning" role="status">
      El débito supera el tope reservado de {formatMoney(terms.debit_cap, terms.currency)}. No se puede aprobar.
    </p>}
    {terms.shortfall && terms.shortfall !== '0' && !unknown && <p className="notice warning" role="status">
      Faltan {formatMoney(terms.shortfall, terms.currency)} para proteger el corte. <a className="inline-link" href="#/fondos">Ver fondos</a>
    </p>}
    {unknown || !canAdmin ? <p className="small-note">{unknown ? 'Vuelve a consultar los datos antes de aprobar.' : 'Solo una sesión de administrador puede confirmar pagos.'}</p> : null}
    {operation?.state === 'reconciling' && <p className="notice warning">Sin confirmación del simulador. No se permite un segundo envío.</p>}
    {operation && <a className="inline-link" href={'#/fondos/' + operation.id}>
      {operation.reference ? 'Ver movimiento y comprobante' : 'Ver movimiento'}
    </a>}
    {message && <p className="notice" role="status">{message}</p>}
    <div className="actions">
      {canAdmin && !operation && <AlertDialog open={dialogOpen} onOpenChange={next => { if (!busy) setDialogOpen(next) }}>
        <AlertDialogTrigger render={<Button disabled={!confirmable || busy} />}><ShieldCheck aria-hidden="true" /> Aprobar pago</AlertDialogTrigger>
        <AlertDialogContent initialFocus={cancel} className="confirm-dialog">
          <AlertDialogTitle>Confirmar pago simulado</AlertDialogTitle>
          <AlertDialogDescription>Revisa el destino y los importes. No se moverá dinero real.</AlertDialogDescription>
          <dl className="terms-list">
            <div><dt>Destinatario</dt><dd>{terms.recipient}</dd></div>
            <div><dt>Destino</dt><dd>{displayDestination(terms.destination)}</dd></div>
            <div><dt>Débito</dt><dd>{formatMoney(terms.debit, terms.currency)}</dd></div>
            <div><dt>Monto recibido</dt><dd>{formatMoney(terms.receive, terms.receive_currency ?? terms.currency)}</dd></div>
            <div><dt>Comisión</dt><dd>{formatMoney(terms.fee, terms.fee_currency ?? terms.currency)}</dd></div>
            <div><dt>Saldo libre posterior</dt><dd>{formatMoney(terms.free_after, terms.currency)}</dd></div>
          </dl>
          <AlertDialogFooter>
            <AlertDialogCancel ref={cancel} disabled={busy}>Cancelar</AlertDialogCancel>
            <Button disabled={busy || !confirmable} onClick={confirm}>{busy ? 'Revalidando…' : 'Confirmar pago'}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
      {canDecide && <><Button variant="outline" disabled={busy} onClick={() => void decide('deferred')}>Aplazar</Button>
        <Button variant="ghost" disabled={busy} onClick={() => void decide('rejected')}>Rechazar propuesta</Button></>}
    </div>
  </Card>
}

export function Payments({ data, route, mutate, unknown }: { data: Overview; route: string; mutate?: Mutate; unknown: boolean }) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [dueThrough, setDueThrough] = useState<string | null>(null)
  const [instruction, setInstruction] = useState<PayoutInstruction | null>(null)
  const suggestedCutoff = instruction?.protectThrough
  const selected = data.proposals.find(proposal => proposal.id === route.split('/')[2])
  const prepareMode = route === '/pagos/preparar'
  async function prepare(id: string) {
    if (!mutate || working) return
    setWorking(true)
    setError('')
    try {
      const proposal = await mutate<Proposal>('nexo_prepare', { p_commitment_id: id })
      window.location.hash = '/pagos/' + proposal.id
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'No fue posible preparar la propuesta.') }
    finally { setWorking(false) }
  }
  function interpret(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = String(new FormData(event.currentTarget).get('instruction') ?? '')
    const result = parsePayoutInstruction(text, data.today)
    setInstruction(result)
    if (result) setDueThrough(result.dueThrough)
    setError(result ? '' : 'Usa una de las instrucciones de ejemplo. El asistente no aprueba ni envía pagos.')
  }
  async function protect(date: string) {
    if (!mutate || working || data.role !== 'admin' || date <= data.company.cutoff) return
    setWorking(true)
    setError('')
    try { await mutate('nexo_set_cutoff', { p_cutoff: date }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo actualizar el corte.') }
    finally { setWorking(false) }
  }
  if (prepareMode) {
    const candidates = data.commitments.filter(item => item.state === 'pending' && (!dueThrough || item.due_date <= dueThrough))
    return <>
      <a className="back-link" href="#/pagos"><ArrowLeft size={16} aria-hidden="true" /> Volver a pagos</a>
      <div className="page-heading"><div><h1>Preparar pagos</h1><p>El asistente selecciona compromisos y explica los importes que calcula Nexo.</p></div></div>
      <section className="assistant-strip"><span className="feature-icon violet"><Sparkles size={22} aria-hidden="true" /></span>
        <div><h2>Preparar pagos de hoy</h2><p>Muestra los pendientes que vencen hoy o antes. El corte vigente es {displayDate(data.company.cutoff)}.</p></div>
        <Button variant="outline" aria-pressed={dueThrough !== null} onClick={() => setDueThrough(dueThrough ? null : data.today)}>{dueThrough ? 'Ver todos' : 'Ver pagos de hoy'}</Button>
      </section>
      <form className="fields form-surface mb-4" onSubmit={interpret}>
        <label>Instrucción para el asistente
          <input name="instruction" maxLength={150} required placeholder="Prepara los pagos de hoy" />
        </label>
        <p className="small-note">Ejemplos: «¿Qué pagos vencen mañana?» o «Prepara los pagos de hoy y deja cubiertos los del viernes».</p>
        <div className="actions"><Button type="submit" variant="outline">Interpretar instrucción</Button></div>
        {instruction && <p role="status">Pagos a revisar hasta el {displayDate(instruction.dueThrough)}, inclusive.
          {suggestedCutoff && (data.company.cutoff >= suggestedCutoff
            ? ' El corte vigente ya incluye el viernes.'
            : ' Corte sugerido: ' + displayDate(suggestedCutoff) + '.')}</p>}
        {suggestedCutoff && suggestedCutoff > data.company.cutoff && mutate && data.role === 'admin' &&
          <div className="actions"><Button type="button" variant="outline" disabled={working} onClick={() => void protect(suggestedCutoff)}>
            Ampliar el corte al viernes
          </Button></div>}
      </form>
      {error && <p role="alert" className="notice error">{error}</p>}
      {!mutate && data.proposals[0] && !unknown && <p className="notice">Vista de solo lectura. <a className="inline-link" href={'#/pagos/' + data.proposals[0].id}>Ver propuesta de ejemplo</a></p>}
      <Card className="surface list-surface">{candidates.length === 0 ? <div className="empty-block">No hay compromisos pendientes para preparar.</div> :
        <ul className="line-items">{candidates.map(item => <li key={item.id}>
          <span><strong>{data.collaborators.find(person => person.id === item.collaborator_id)?.name}</strong><small>{item.concept} · {displayDate(item.due_date)}</small></span>
          <span className="line-right"><strong>{formatMoney(unknown ? null : item.receive_amount ?? item.amount, item.receive_currency ?? item.currency)}</strong>
            {item.receive_currency && <small>Tope: {formatMoney(unknown ? null : item.amount, item.currency)}</small>}
            {mutate && <Button disabled={working} variant="ghost" onClick={() => void prepare(item.id)}>Preparar <ArrowRight aria-hidden="true" /></Button>}</span>
        </li>)}</ul>}</Card>
    </>
  }
  const operation = selected ? data.operations.find(item => item.proposal_id === selected.id ||
    (item.commitment_id === selected.commitment_id && item.state !== 'failed')) : undefined
  return <>
    {selected && <a className="back-link" href="#/pagos"><ArrowLeft size={16} aria-hidden="true" /> Volver a aprobaciones</a>}
    <div className="page-heading"><div><h1>{selected ? 'Revisar pago' : 'Pagos'}</h1>
      <p>{selected ? 'Antes de confirmar, revisa las condiciones y los compromisos protegidos.' : 'Revisa las propuestas. Seleccionar una no envía dinero.'}</p></div>
      <Button nativeButton={false} render={<a href="#/pagos/preparar" />}>Preparar pagos</Button></div>
    <div className={selected ? 'payment-columns has-detail' : 'payment-columns'}>
      <section className="queue" aria-labelledby="queue-title"><h2 id="queue-title" className="block-title">Aprobaciones</h2>
        <Card className="surface list-surface">{data.proposals.length === 0 ? <div className="empty-block">No hay propuestas para revisar.</div> :
          <ul className="line-items">{data.proposals.map(item => <li key={item.id} className={selected?.id === item.id ? 'selected-row' : undefined}>
            <span><a className="record-link" aria-current={item.id === selected?.id ? 'true' : undefined} href={'#/pagos/' + item.id}>{item.terms.recipient}</a>
              <small>{data.commitments.find(row => row.id === item.commitment_id)?.concept ?? 'Propuesta'}</small></span>
            <span className="line-right"><strong>{formatMoney(unknown ? null : item.terms.debit, item.terms.currency)}</strong><small>{stateLabel[item.state]}</small></span>
          </li>)}</ul>}</Card>
      </section>
      {selected && <Review key={selected.id} proposal={selected} operation={operation} mutate={mutate} canAdmin={data.role === 'admin'} unknown={unknown} timeZone={data.company.time_zone} />}
    </div>
  </>
}
