import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CurrencyLabel } from '@/components/currency-label'
import { displayAmount } from '@/lib/presentation'
import type { LocalBackend } from '@/lib/local-supabase'
import type { Mutate } from './projects'

type Deposit = { id: string; status: 'pending' | 'confirmed'; amount: string; currency: 'USDC' }

export function PersistentDeposit({ backend, companyId, mutate }: {
  backend: LocalBackend; companyId: string; mutate?: Mutate
}) {
  const [items, setItems] = useState<Deposit[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const inFlight = useRef(false)
  const requestId = useRef<string | null>(null)
  useEffect(() => {
    let ignore = false
    void backend.call<Deposit[]>('nexo_demo_deposits', { p_company_id: companyId })
      .then(rows => { if (!ignore) setItems(rows) })
      .catch(() => { if (!ignore) setError('No se pudo consultar el historial de recargas.') })
    return () => { ignore = true }
  }, [backend, companyId, attempt])

  async function apply(pending?: Deposit) {
    if (!mutate || !items || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const id = pending?.id ?? (requestId.current ??= crypto.randomUUID())
      const item = await mutate<Deposit>('nexo_demo_deposit', { p_deposit_id: id, p_confirm: !!pending })
      setItems(previous => [item, ...(previous ?? []).filter(entry => entry.id !== item.id)])
      requestId.current = null
    } catch {
      setError('No se pudo verificar la recarga. Consulta el saldo e intenta con la misma referencia; no se acreditará dos veces.')
    } finally { inFlight.current = false; setBusy(false) }
  }
  const pending = items?.find(item => item.status === 'pending')
  return <section aria-labelledby="persistent-deposit-title" className="fields">
    <h3 id="persistent-deposit-title">Recargas simuladas de la empresa</h3>
    <CurrencyLabel code="USDC" />
    <p className="small-note">Solo se acreditan en Supabase local. No se consulta ni se modifica una cuenta de belo.</p>
    {items === null && !error && <p role="status">Consultando recargas…</p>}
    {error && <p role="alert" className="notice warning">{error}</p>}
    {items === null && error && <div className="actions"><Button variant="outline" onClick={() => {
      setError('')
      setAttempt(value => value + 1)
    }}>Reintentar consulta</Button></div>}
    {items?.length === 0 && <p className="small-note">No hay recargas de prueba registradas.</p>}
    {items && items.length > 0 && <ul className="line-items">{items.map(item => <li key={item.id}>
      <span><strong>{displayAmount(item.amount, item.currency)}</strong><small>Referencia · {item.id.slice(-8)}</small></span>
      <span>{item.status === 'confirmed' ? 'Confirmada' : 'Pendiente'}</span>
    </li>)}</ul>}
    {mutate && items && <div className="actions">
      {pending ?
        <Button disabled={busy} onClick={() => void apply(pending)}>Confirmar recarga simulada</Button> :
        <Button disabled={busy} onClick={() => void apply()}>Iniciar recarga de prueba</Button>}
    </div>}
  </section>
}
