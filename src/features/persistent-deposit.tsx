import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { CurrencyLabel } from '@/components/currency-label'
import { displayAmount } from '@/lib/presentation'
import type { WorkspaceClient } from '@/lib/browser-workspace-rpc'
import type { Mutate } from './projects'

type Deposit = { id: string; status: 'pending' | 'confirmed'; amount: string; currency: 'USDC' }

export function PersistentDeposit({ backend, companyId, mutate }: {
  backend: WorkspaceClient; companyId: string; mutate?: Mutate
}) {
  const [items, setItems] = useState<Deposit[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [amount, setAmount] = useState('1000')
  const [attempt, setAttempt] = useState(0)
  const inFlight = useRef(false)
  const draft = useRef<{ id: string; amount: string } | null>(null)
  useEffect(() => {
    let ignore = false
    void backend.call<Deposit[]>('nexo_demo_deposits', { p_company_id: companyId })
      .then(rows => { if (!ignore) setItems(rows) })
      .catch(() => { if (!ignore) setError('No se pudo consultar el historial de recargas.') })
    return () => { ignore = true }
  }, [backend, companyId, attempt])

  async function apply(event: FormEvent<HTMLFormElement>, pending?: Deposit) {
    event.preventDefault()
    if (!mutate || !items || inFlight.current) return
    const normalized = amount.trim().replace(',', '.')
    if (!pending && !draft.current && (!/^[0-9]{1,14}(\.[0-9]{1,6})?$/.test(normalized) || !/[1-9]/.test(normalized))) {
      setError('Ingresa un importe positivo con hasta seis decimales.')
      return
    }
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const request = pending ?? (draft.current ??= { id: crypto.randomUUID(), amount: normalized })
      const item = await mutate<Deposit>('nexo_record_usdc_deposit', {
        p_deposit_id: request.id, p_amount: request.amount, p_confirm: Boolean(pending),
      })
      setItems(previous => [item, ...(previous ?? []).filter(entry => entry.id !== item.id)])
      if (!pending || draft.current?.id === pending.id) draft.current = null
    } catch {
      setError('No se pudo verificar la recarga. Consulta el saldo e intenta con la misma referencia; no se acreditará dos veces.')
    } finally { inFlight.current = false; setBusy(false) }
  }
  const pending = items?.find(item => item.status === 'pending')
  return <section aria-labelledby="persistent-deposit-title" className="fields">
    <h3 id="persistent-deposit-title">Recargas de la empresa</h3>
    <CurrencyLabel code="USDC" />
    <p className="small-note">El saldo se actualiza cuando acreditas una recarga pendiente.</p>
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
    {mutate && items && <form className="fields" onSubmit={event => void apply(event, pending)}>
      {!pending && <label>Importe en USDC
        <input inputMode="decimal" required value={amount} disabled={busy || Boolean(draft.current)}
          onChange={event => setAmount(event.target.value)} />
      </label>}
      <div className="actions"><Button type="submit" disabled={busy}>
        {pending ? 'Acreditar recarga' : 'Iniciar recarga'}
      </Button></div>
    </form>}
  </section>
}
