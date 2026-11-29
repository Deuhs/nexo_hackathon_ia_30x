import { useEffect, useRef, type Dispatch } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CurrencyLabel } from '@/components/currency-label'
import { localDemoDeposit, localPayouts, localReceive, tourBalances, type LocalTour, type LocalTourAction } from '@/lib/local-payout-journey'
import { displayAmount } from '@/lib/presentation'

type Props = { state: LocalTour; dispatch: Dispatch<LocalTourAction> }
const money = (value: bigint, currency = 'USDC') => displayAmount(value.toString(), currency)
const groups = [
  { kind: 'project', title: 'Proyecto · Sitio editorial' },
  { kind: 'payroll', title: 'Nómina · Equipo regional' },
] as const
const time = new Intl.DateTimeFormat('es-CO', { timeStyle: 'medium', timeZone: 'America/Bogota' })

export function LocalTourDeposit({ state, dispatch, onContinue }: Props & { onContinue: () => void }) {
  return <section className="fields" aria-labelledby="local-deposit-title">
    <h3 id="local-deposit-title">Recarga del recorrido internacional</h3>
    <CurrencyLabel code="USDC" />
    <p>Recarga ficticia de {money(localDemoDeposit)}. No hay dirección utilizable ni se realizará una transferencia.</p>
    <dl className="terms-list">
      <div><dt>Estado de la recarga</dt><dd role="status">{state.deposit === 'pending' ? 'Pendiente' : state.deposit === 'confirmed' ? 'Confirmada' : 'Sin iniciar'}</dd></div>
      <div><dt>Saldo del recorrido</dt><dd data-testid="local-deposit-balance">{money(tourBalances(state).balance)}</dd></div>
    </dl>
    <div className="actions">
      {state.deposit === 'idle' && <Button onClick={() => dispatch({ type: 'deposit-start' })}>Iniciar recarga de prueba</Button>}
      {state.deposit === 'pending' && <Button onClick={() => dispatch({ type: 'deposit-confirm' })}>Confirmar recarga simulada</Button>}
      {state.deposit === 'confirmed' && <a href="#/demo" onClick={onContinue} className="record-link">
        Continuar al recorrido <ArrowRight size={16} aria-hidden="true" />
      </a>}
    </div>
  </section>
}

export function LocalPayoutJourney({ state, dispatch, standalone }: Props & { standalone: boolean }) {
  const { balance, reserved, free } = tourBalances(state)
  const quote = state.quote
  const person = localPayouts.find(payout => payout.id === quote?.id)
  const focused = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!quote) return
    focused.current?.focus()
    const timer = window.setTimeout(() => dispatch({ type: 'expire', expiresAt: quote.expiresAt }),
      Math.max(0, quote.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [quote, dispatch])

  return <div className="local-tour">
    <Card className="surface">
      <div className="section-heading">
        <h2>Cinco monedas locales</h2>
        {state.deposit === 'confirmed' && <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'reset' })}>Reiniciar recorrido</Button>}
      </div>
      <p className="small-note">Recarga USDC, paga un proyecto y una nómina, y consulta los comprobantes. Todos los importes y destinos son ficticios.</p>
      <dl className="terms-list">
        <div><dt>Saldo del recorrido</dt><dd data-testid="local-tour-balance">{money(balance)}</dd></div>
        <div><dt>Compromisos protegidos</dt><dd>{money(reserved)}</dd></div>
        <div><dt>Saldo libre</dt><dd data-testid="local-tour-free">{money(free)}</dd></div>
      </dl>
      {state.deposit !== 'confirmed' && <div className="actions">
        <a href={standalone ? '#/fondos' : '/?demo=read-only#/fondos'} className={buttonVariants()} data-slot="button">
          Ir a Fondos <ArrowRight aria-hidden="true" />
        </a>
        <span className="small-note">Abre Recargar y confirma la acreditación ficticia para empezar.</span>
      </div>}
    </Card>
    <div className="local-tour-groups">
      {groups.map(group => <Card key={group.kind} className="surface">
        <h2>{group.title}</h2>
        <ul className="line-items">
          {localPayouts.filter(payout => payout.group === group.kind).map(payout => <li key={payout.id}>
            <span className="local-tour-person"><strong>{payout.name} · {payout.country}</strong><CurrencyLabel code={payout.currency} />
              <small>{payout.destination} · Recibe {money(localReceive(payout), payout.currency)}</small></span>
            <Button variant="outline" size="sm" disabled={state.deposit !== 'confirmed' || !!state.operations[payout.id]}
              aria-label={'Cotizar para ' + payout.name} onClick={() => dispatch({ type: 'quote', id: payout.id, now: Date.now() })}>
              {state.operations[payout.id] ? 'Registrado' : 'Cotizar'}
            </Button>
          </li>)}
        </ul>
      </Card>)}
    </div>
    {state.notice && <p className="notice warning" role="status">
      {state.notice === 'expired' ? 'La cotización local venció.' : 'Las condiciones cambiaron.'} Vuelve a cotizar antes de confirmar.
    </p>}
    {quote && person && <section aria-labelledby="local-quote-title">
      <Card className="surface">
        <h2 id="local-quote-title" ref={focused} tabIndex={-1}>Revisar pago local</h2>
        <p>{person.name} · {person.country} · {person.destination}</p>
        <dl className="terms-list">
          <div><dt>Importe recibido</dt><dd data-testid="local-quote-receive">{money(localReceive(person), person.currency)}</dd></div>
          <div><dt>Débito total</dt><dd data-testid="local-quote-debit">{money(quote.debit)}</dd></div>
          <div><dt>Comisión incluida</dt><dd>{money(quote.fee)}</dd></div>
          <div><dt>Tasa ficticia</dt><dd>1 USDC = {money(person.rate, person.currency)}</dd></div>
          <div><dt>Vencimiento</dt><dd><time dateTime={new Date(quote.expiresAt).toISOString()}>{time.format(quote.expiresAt)} (Bogotá)</time></dd></div>
          <div><dt>Saldo después del pago</dt><dd>{money(quote.balanceAfter)}</dd></div>
          <div><dt>Otros compromisos protegidos</dt><dd>{money(quote.protectedAfter)}</dd></div>
          <div><dt>Saldo libre después del pago</dt><dd>{money(quote.freeAfter)}</dd></div>
        </dl>
        <Button onClick={() => dispatch({ type: 'confirm', now: Date.now() })}>Confirmar pago local de prueba</Button>
      </Card>
    </section>}
    <section aria-labelledby="local-history-title">
      <Card className="surface">
        <h2 id="local-history-title">Historial del recorrido</h2>
        {!Object.keys(state.operations).length ? <p className="small-note">Al confirmar el primer pago, podrás consultar su resultado aquí.</p> :
          <ul className="line-items">{localPayouts.map(payout => {
            const operation = state.operations[payout.id]
            if (!operation) return null
            return <li key={payout.id}>
              <div><strong>{payout.name} · {money(localReceive(payout), payout.currency)}</strong>
                <p role="status">{operation.status === 'reconciling' ? 'En conciliación' : 'Realizado (simulación)'}</p>
                <small data-testid="local-operation-reference">{operation.reference}</small>
                <CurrencyLabel code={payout.currency} />
                {operation.status === 'reconciling' ?
                  <p className="small-note">La reserva sigue protegida. Consultar no reenvía el pago.</p> :
                  <details><summary>Ver comprobante de {payout.name}</summary>
                    <p>Administrador de la demo · Destino {payout.destination}</p>
                    <p>Recibido: {money(localReceive(payout), payout.currency)} · Débito: 101 USDC</p>
                  </details>}
              </div>
              {operation.status === 'reconciling' && <Button variant="outline" size="sm"
                aria-label={'Consultar resultado de ' + payout.name}
                onClick={() => dispatch({ type: 'reconcile', id: payout.id })}>Consultar resultado</Button>}
            </li>
          })}</ul>}
      </Card>
    </section>
  </div>
}
