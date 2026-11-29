import { useEffect, useReducer, useState, type Dispatch } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button, buttonVariants } from '@/components/ui/button'
import { demoBalance, demoProtected, initialJourney, journeyReducer, quoteTerms, type Scenario } from '@/lib/demo-journey'
import { displayAmount } from '@/lib/presentation'
import type { LocalTour, LocalTourAction } from '@/lib/local-payout-journey'
import { LocalPayoutJourney } from './local-payout-journey'

const time = new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Bogota' })

export function DemoJourney({ tour, updateTour, standalone }: {
  tour: LocalTour; updateTour: Dispatch<LocalTourAction>; standalone: boolean
}) {
  const [mode, setMode] = useState<'local' | 'budget'>('local')
  return <>
    <a className="record-link" href="#/"><ArrowLeft size={16} aria-hidden="true" /> Volver a Inicio</a>
    <div className="page-heading">
      <div><h1>Recorrido de prueba</h1><p>Explora fondos, conversión y conciliación sin conectar una cuenta.</p></div>
      <span className="tag">Datos ficticios</span>
    </div>
    <div className="actions local-tour-switch">
      <Button variant="outline" aria-pressed={mode === 'local'} onClick={() => setMode('local')}>Pagos internacionales</Button>
      <Button variant="outline" aria-pressed={mode === 'budget'} onClick={() => setMode('budget')}>Pruebas de presupuesto</Button>
    </div>
    {mode === 'local' ? <LocalPayoutJourney state={tour} dispatch={updateTour} standalone={standalone} /> : <BudgetJourney />}
  </>
}

function BudgetJourney() {
  const [state, dispatch] = useReducer(journeyReducer, initialJourney)
  const terms = quoteTerms(state.scenario)
  const eligible = terms.shortfall === '0'
  const { step, expiresAt, operation } = state
  useEffect(() => {
    if (step !== 'ready' || expiresAt === null) return
    const timer = window.setTimeout(() => dispatch({ type: 'expire', expiresAt }), Math.max(0, expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [step, expiresAt])

  return <>
    <div className="home-top items-start">
      <Card className="surface fields">
        <h2>Fondos y destino</h2>
        <dl className="terms-list">
          <div><dt>Saldo del ejemplo</dt><dd>{displayAmount(demoBalance)}</dd></div>
          <div><dt>Otros compromisos protegidos</dt><dd>{displayAmount(demoProtected)}</dd></div>
          <div><dt>Destinataria</dt><dd>Alicia Mora · Colombia</dd></div>
          <div><dt>Destino de prueba</dt><dd>Demo ••74</dd></div>
        </dl>
        <p>No hay dirección de depósito utilizable.</p>
        <p className="small-note">Este recorrido no consulta a belo. Sus valores son ejemplos, no se guardan y no cambian tu presupuesto.</p>
        <div className="actions">
          <a href="#/pagos/preparar" data-slot="button" data-variant="outline" className={buttonVariants({ variant: 'outline' })}>
            Abrir asistente demo <ArrowRight aria-hidden="true" />
          </a>
        </div>
      </Card>
      <Card className="surface fields">
        <h2>Cotización simulada</h2>
        <label>Escenario de pago<select value={state.scenario} disabled={step === 'reconciling'}
          onChange={event => dispatch({ type: 'select', scenario: event.target.value as Scenario })}>
          <option value="direct">Pago de 300 USDC</option>
          <option value="shortfall">Pago de 650 USDC · con faltante</option>
          <option value="conversion">Conversión ficticia de USDC a COP</option>
        </select></label>
        <div className="actions">
          <Button type="button" variant="outline" disabled={operation !== null} onClick={() => dispatch({ type: 'quote', now: Date.now() })}>
            Generar cotización ficticia
          </Button>
          {step === 'ready' && expiresAt !== null &&
            <Button type="button" variant="ghost" onClick={() => dispatch({ type: 'expire', expiresAt })}>Simular vencimiento</Button>}
        </div>
        {expiresAt !== null && <>
          <dl className="terms-list">
            <div><dt>Débito total</dt><dd>{displayAmount(terms.debit)}</dd></div>
            <div><dt>Importe recibido</dt><dd>{displayAmount(terms.receive, terms.receiveCurrency)}</dd></div>
            <div><dt>Comisión incluida</dt><dd>{displayAmount(terms.fee)}</dd></div>
            {state.scenario === 'conversion' && <div><dt>Tasa ficticia</dt><dd>1 USDC = {displayAmount(terms.rate, 'COP')}</dd></div>}
            <div><dt>Vence a las</dt><dd><time dateTime={new Date(expiresAt).toISOString()}>{time.format(expiresAt)} (Bogotá)</time></dd></div>
            <div><dt>Saldo en cuenta proyectado</dt><dd>{displayAmount(terms.balanceAfter)}</dd></div>
            <div><dt>Saldo libre proyectado</dt><dd>{displayAmount(terms.freeAfter)}</dd></div>
          </dl>
          {!eligible && <p className="notice warning" role="status">Faltan {displayAmount(terms.shortfall)} para proteger los compromisos.</p>}
          {step === 'expired' && <p className="notice warning" role="status">La cotización ficticia venció. Genera una nueva.</p>}
        </>}
        <div className="actions">
          <Button type="button" disabled={step !== 'ready' || !eligible}
            onClick={() => dispatch({ type: 'confirm', now: Date.now() })}>Simular confirmación</Button>
          {step === 'realized' && <Button type="button" variant="outline" onClick={() => dispatch({ type: 'reset' })}>Reiniciar ejemplo</Button>}
        </div>
      </Card>
    </div>
    {operation && <Card className="surface fields history-block">
      <h2>Historial de la simulación</h2>
      <dl className="terms-list">
        <div><dt>Estado</dt><dd role="status">{step === 'reconciling' ? 'En conciliación' : 'Realizado (simulación)'}</dd></div>
        <div><dt>Referencia de la simulación</dt><dd data-testid="demo-operation-reference">{operation.id}</dd></div>
        <div><dt>Hora de la simulación</dt><dd>{time.format(operation.createdAt)} (Bogotá)</dd></div>
      </dl>
      {step === 'reconciling' &&
        <><p>El importe sigue protegido en este ejemplo. No se vuelve a enviar.</p>
          <div className="actions"><Button type="button" variant="outline" onClick={() => dispatch({ type: 'reconcile' })}>Consultar resultado ficticio</Button></div></>}
    </Card>}
  </>
}
