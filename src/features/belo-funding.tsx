import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CurrencyLabel } from '@/components/currency-label'
import type { BeloBalances, BeloDeposits, LocalBackend } from '@/lib/local-supabase'
import { displayAmount } from '@/lib/presentation'
import { estimateYield, loadMarketReference, type MarketReference } from '@/lib/funding-insights'

export function BeloFunding({ companyId, canDeposit, read, today, cutoff }: {
  companyId: string; canDeposit: boolean; read: LocalBackend['readBelo']; today: string; cutoff: string
}) {
  const [balances, setBalances] = useState<BeloBalances['balances'] | null>(null)
  const [deposits, setDeposits] = useState<BeloDeposits['deposits'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [yieldDate, setYieldDate] = useState(cutoff)
  const [market, setMarket] = useState<MarketReference | null | undefined>()
  const [marketBusy, setMarketBusy] = useState(false)
  async function loadReference() {
    if (marketBusy) return
    setMarketBusy(true)
    setMarket(undefined)
    setMarket(await loadMarketReference('COLt/ARS'))
    setMarketBusy(false)
  }
  async function load(currency?: string) {
    if (busy) return
    setBusy(true)
    setError(false)
    setDeposits(null)
    if (!currency) setBalances(null)
    try {
      if (currency) setDeposits((await read<BeloDeposits>(companyId, { action: 'deposits', currency })).deposits)
      else setBalances((await read<BeloBalances>(companyId, { action: 'balances' })).balances)
    } catch { setError(true) }
    finally { setBusy(false) }
  }
  return <section aria-labelledby="belo-funding-heading">
    <Card className="surface">
      <h2 id="belo-funding-heading">Cuenta de belo</h2>
      <p className="small-note">Consulta de solo lectura. Estos saldos no se usan en el presupuesto simulado.</p>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void load()}>Consultar belo</Button>
      {busy && <p role="status">Consultando…</p>}
      {error && <p role="alert">No disponible</p>}
      {balances?.length === 0 && <p>No hay saldos informados por belo.</p>}
      {balances && balances.length > 0 && <ul className="line-items">{balances.map(balance => <li key={balance.currency}>
        <span><CurrencyLabel code={balance.currency} /><strong>{displayAmount(balance.available, balance.currency)}</strong></span>
        {canDeposit && <Button type="button" size="sm" variant="ghost" disabled={busy}
          aria-label={'Ver datos de depósito de ' + balance.currency} onClick={() => void load(balance.currency)}>Ver depósito</Button>}
      </li>)}</ul>}
      {deposits && (deposits.length > 0 ? <dl className="terms-list">{deposits.map(entry => <div key={entry.currency + ':' + entry.network}>
        <dt>{entry.currency} · {entry.network}</dt><dd className="break-all">{entry.address}</dd>
      </div>)}</dl> : <p>No hay datos de depósito habilitados para esta moneda.</p>)}
      {balances && balances.length > 0 && <div className="fields">
        <h3>Rendimiento estimado</h3>
        <p className="small-note">Proyección simple, no garantizada ni incluida en el saldo libre.</p>
        <label>Fecha para estimar<input type="date" value={yieldDate} min={today} onChange={event => setYieldDate(event.target.value)} /></label>
        <dl className="terms-list">{balances.map(row => {
          const projection = estimateYield(row.available, row.annualRatePercent, row.decimals, today, yieldDate)
          return <div key={row.currency}><dt>{row.currency}</dt><dd>{projection
            ? displayAmount(projection.amount, row.currency) + ' estimados · ' + row.annualRatePercent +
              '% anual (belo) · ' + projection.days + ' días · Sobre ' + displayAmount(row.available, row.currency)
            : 'Sin estimación'}</dd></div>
        })}</dl>
      </div>}
      <div className="fields">
        <h3>Precio de referencia · COLt/ARS</h3>
        <p className="small-note">Precio público de belo. No es una cotización aprobable.</p>
        <div className="actions"><Button type="button" variant="outline" disabled={marketBusy}
          onClick={() => void loadReference()}>Consultar precio de referencia</Button></div>
        {marketBusy && <p role="status">Consultando referencia…</p>}
        {market === null && <p role="status">Precio de referencia no disponible.</p>}
        {market && <p role="status">Compra: {displayAmount(market.ask, 'ARS')} · Venta: {displayAmount(market.bid, 'ARS')} ·
          Consulta: <time dateTime={market.observedAt}>{new Date(market.observedAt).toLocaleString('es')}</time></p>}
      </div>
    </Card>
  </section>
}
