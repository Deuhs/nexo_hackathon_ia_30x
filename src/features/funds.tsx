import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowUpRight, FileCheck, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CurrencyLabel } from '@/components/currency-label'
import { Card } from '@/components/ui/card'
import { Panel } from '@/components/panel'
import { stateLabel, type Operation, type Overview } from '@/lib/model'
import { displayDestination } from '@/lib/presentation'
import { formatMoney } from './payments'
import type { Mutate } from './projects'
import type { LocalBackend } from '@/lib/local-supabase'
import { BeloFunding } from './belo-funding'
import PanelTypesOfMoney from '@/components/panelTypesOfMoney'

export function Funds({ data, route, unknown, onDeposit, onRefresh, focusHistory, mutate, readBelo }: {
  data: Overview; route: string; unknown: boolean; onDeposit: () => void; onRefresh?: () => void; focusHistory?: boolean; mutate?: Mutate
  readBelo?: LocalBackend['readBelo']
}) {
  const operation = data.operations.find(item => item.id === route.split('/')[2])
  const [copied, setCopied] = useState('')
  const [checking, setChecking] = useState(false)
  const [resolution, setResolution] = useState<{ id: string; text: string } | null>(null)
  const [currencyChoice, setCurrencyChoice] = useState<string | null>(null)
  const [savingCurrency, setSavingCurrency] = useState(false)
  const [comparisonOpen, setComparisonOpen] = useState(false)
  const [currencyMessage, setCurrencyMessage] = useState<{ text: string; error?: true } | null>(null)
  const baseCurrency = data.company.base_currency ?? ''
  const selectedCurrency = currencyChoice ?? baseCurrency
  const history = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focusHistory) history.current?.scrollIntoView({ block: 'start' })
  }, [focusHistory])
  const date = (item: Operation) => new Intl.DateTimeFormat('es', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: data.company.time_zone,
  }).format(new Date(item.approved_at))
  function close() {
    setCopied('')
    setResolution(null)
    window.location.hash = '/fondos'
  }
  async function checkResult(item: Operation) {
    if (!mutate || checking || item.state !== 'reconciling') return
    setChecking(true)
    setResolution(null)
    try {
      const result = await mutate<Operation>('nexo_reconcile', { p_operation_id: item.id })
      const text = result.state === 'reconciling'
        ? 'El simulador todavía no confirmó un resultado. El importe sigue protegido.'
        : 'Resultado confirmado por el simulador: ' + stateLabel[result.state].toLowerCase() + '.'
      setResolution({ id: item.id, text })
    } catch (failure) {
      setResolution({ id: item.id, text: failure instanceof Error ? failure.message : 'No se pudo verificar el resultado.' })
    } finally { setChecking(false) }
  }
  async function saveCurrency(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mutate || unknown || savingCurrency || !selectedCurrency || selectedCurrency === baseCurrency) return
    setSavingCurrency(true)
    setCurrencyMessage(null)
    try {
      await mutate('nexo_set_base_currency', { p_currency: selectedCurrency })
      setCurrencyChoice(null)
      setCurrencyMessage({ text: 'Moneda base guardada.' })
    } catch (failure) {
      setCurrencyMessage({ text: failure instanceof Error ? failure.message : 'No se pudo guardar la moneda base.', error: true })
    } finally { setSavingCurrency(false) }
  }
  return <>
    <div className="page-heading"><div><h1>Fondos</h1><p>Consulta saldos, recarga USDC y revisa tus movimientos.</p></div>
      <Button onClick={onDeposit}><ArrowDownToLine aria-hidden="true" /> Recargar</Button></div>
    <div className="home-top">
      <Card className="surface">
        <h2 className="section-heading"><span className="record-link"><Wallet size={19} aria-hidden="true" /> Saldo por moneda</span></h2>
        {data.funding?.source === 'simulator' && <p className="small-note">Fuente: simulador local.</p>}
        {data.funds.length === 0 ? <p className="notice">No hay un saldo verificable.</p> : data.funds.map(fund =>
          <section key={fund.currency}>
            <CurrencyLabel code={fund.currency} />
            <dl className="terms-list">
            <div><dt>Saldo en cuenta</dt><dd>{formatMoney(unknown ? null : fund.balance, fund.currency)}</dd></div>
            <div><dt>Compromisos protegidos</dt><dd>{formatMoney(unknown ? null : fund.reserved, fund.currency)}</dd></div>
            <div><dt>Saldo libre</dt><dd>{formatMoney(unknown ? null : fund.free, fund.currency)}</dd></div>
            </dl>
          </section>)}
        <h3>Moneda base</h3>
        <p className="small-note">Se muestra en Inicio. No convierte ni mueve fondos.</p>
        {mutate && !unknown && data.funding?.source === 'simulator' && data.funds.length > 0 ?
          <form className="fields" onSubmit={saveCurrency}>
            <label>Moneda base de la empresa<select value={selectedCurrency} required disabled={savingCurrency}
              onChange={event => { setCurrencyChoice(event.target.value); setCurrencyMessage(null) }}>
              <option value="" disabled>Elige una moneda</option>
              {data.funds.map(fund => <option key={fund.currency} value={fund.currency}>{fund.currency}</option>)}
            </select></label>
            <div className="actions"><Button type="submit" variant="outline" disabled={savingCurrency || !selectedCurrency || selectedCurrency === baseCurrency}>
              {savingCurrency ? 'Guardando…' : 'Guardar moneda base'}
            </Button></div>
          </form> : <p>{baseCurrency || 'Sin configurar'}</p>}
        {currencyMessage && <p role={currencyMessage.error ? 'alert' : 'status'} className="small-note">{currencyMessage.text}</p>}
      </Card>
      <Card className="surface">
        <h2>Rendimiento</h2>
        <p>Sin estimación. No hay una tasa verificable.</p>
        <div className="actions">
          <Button type="button" variant="outline" aria-haspopup="dialog" onClick={() => setComparisonOpen(true)}>
            Ver comparación simulada
          </Button>
        </div>
      </Card>
    </div>
    {readBelo && (unknown ? <Card className="surface"><h2>Cuenta de belo</h2><p>No disponible</p></Card> :
      <BeloFunding key={data.company.id + ':' + data.role} companyId={data.company.id} today={data.today} cutoff={data.company.cutoff}
        canDeposit={data.role === 'admin'} read={readBelo} />)}
    <section ref={history} className="history-block" aria-labelledby="history-title">
      <div className="section-heading"><h2 id="history-title">Movimientos</h2>{onRefresh && <Button variant="outline" onClick={onRefresh}>Actualizar</Button>}</div>
      <Card className="surface list-surface">{data.operations.length === 0
        ? <div className="empty-block"><strong>Todavía no hay movimientos.</strong><p>Los resultados de las aprobaciones aparecerán aquí.</p><a href="#/pagos">Ver aprobaciones</a></div>
        : <ul className="line-items">{data.operations.map(item => <li key={item.id}>
          <span><a className="record-link" href={'#/fondos/' + item.id}><ArrowUpRight size={16} aria-hidden="true" />{item.terms.recipient}</a><small>{date(item)}</small></span>
          <span className="line-right"><strong>{formatMoney(item.terms.debit, item.terms.currency)}</strong>
            {item.terms.receive_currency && <small>Recibe {formatMoney(item.terms.receive, item.terms.receive_currency)}</small>}
            <small>{stateLabel[item.state]}</small>
          </span>
        </li>)}</ul>}</Card>
    </section>
    <Panel title="Detalle de movimiento" description="Este registro corresponde a una simulación." open={!!operation} onClose={close}>
      {operation && <>
        <dl className="terms-list">
          <div><dt>Estado</dt><dd>{stateLabel[operation.state]}</dd></div>
          <div><dt>Destinatario</dt><dd>{operation.terms.recipient}</dd></div>
          <div><dt>{operation.terms.receive_currency ? 'Débito total' : 'Importe'}</dt><dd>{formatMoney(operation.terms.debit, operation.terms.currency)}</dd></div>
          {operation.terms.receive_currency && <>
            <div><dt>Importe recibido</dt><dd>{formatMoney(operation.terms.receive, operation.terms.receive_currency)}</dd></div>
            <div><dt>Moneda de cobro</dt><dd><CurrencyLabel code={operation.terms.receive_currency} /></dd></div>
            <div><dt>Destino enmascarado</dt><dd>{displayDestination(operation.terms.destination)}</dd></div>
          </>}
          <div><dt>Fecha</dt><dd>{date(operation)}</dd></div>
          <div><dt>Aprobador</dt><dd>{operation.approved_by}</dd></div>
          <div><dt>Referencia</dt><dd>{operation.reference ?? 'Sin referencia confirmada'}</dd></div>
        </dl>
        {operation.state === 'reconciling' && mutate && <Button type="button" variant="outline" disabled={checking} onClick={() => void checkResult(operation)}>
          {checking ? 'Consultando…' : 'Consultar resultado simulado'}
        </Button>}
        {resolution?.id === operation.id && <p className="notice" role="status">{resolution.text}</p>}
        {operation.reference && <><Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(operation.reference!); setCopied('Copiado'); window.setTimeout(() => setCopied(''), 2000) }
          catch { setCopied('No se pudo copiar. Selecciona la referencia para copiarla.') }
        }}><FileCheck aria-hidden="true" /> Copiar referencia del comprobante</Button>
          <p className="small-note" role="status">{copied}</p></>}
      </>}
    </Panel>
    <Panel
      title="Comparativa de monedas"
      description="Ejemplo anual sobre un equivalente de 300 USDC. No son tasas reales ni se usan para calcular tu saldo."
      open={comparisonOpen}
      onClose={() => setComparisonOpen(false)}
    >
      <PanelTypesOfMoney />
    </Panel>
  </>
}
