import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import type { BeloRouteValidation, LocalBackend } from '@/lib/local-supabase'
import type { Collaborator } from '@/lib/model'
import { displayAmount } from '@/lib/presentation'

const reasons: Record<string, string> = {
  network: 'No hay una ruta habilitada.',
  'destination-format': 'El formato del destino no coincide con la red.',
  currency: 'La moneda no está disponible.',
  precision: 'El importe no respeta los decimales de la moneda.',
  limit: 'El importe no está dentro de los límites de la ruta.',
  funds: 'El saldo consultado no cubre el importe y la comisión.',
}

export function DestinationCheck({ companyId, person, read }: {
  companyId: string; person: Collaborator; read: LocalBackend['readBelo']
}) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<BeloRouteValidation | 'unavailable' | null>(null)
  const currency = person.currency === 'COLT' ? 'COLt' : person.currency

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const input = { action: 'validate-route' as const, currency, network: String(fields.get('network') ?? ''),
      destination: String(fields.get('destination') ?? '').trim(), amount: String(fields.get('amount') ?? '').trim().replace(',', '.') }
    // Clear the full address before waiting for a result. It is not kept in React state.
    form.reset()
    setPending(true)
    setResult(null)
    try { setResult(await read<BeloRouteValidation>(companyId, input)) }
    catch { setResult('unavailable') }
    finally { setPending(false) }
  }

  return <form className="fields" onSubmit={check} onChange={() => setResult(null)}>
    <p>{person.name} · {person.country} · {currency}</p>
    <fieldset className="fields" disabled={pending}>
      <label>Red o ruta<select name="network" required defaultValue="">
        <option value="" disabled>Selecciona una red</option>
        <option value="BASE">Base</option>
        <option value="ARBITRUM_ONE">Arbitrum One</option>
        <option value="BELOTAG">BeloTag</option>
      </select></label>
      <label>Dirección o BeloTag<input name="destination" required maxLength={80} autoComplete="off" spellCheck={false} /></label>
      <label>Importe de prueba<input name="amount" inputMode="decimal" required maxLength={49}
        pattern="[0-9]+([.,][0-9]+)?" autoComplete="off" /></label>
      <Button type="submit">{pending ? 'Comprobando…' : 'Comprobar destino'}</Button>
    </fieldset>
    {result === 'unavailable' ? <p className="notice warning" role="status">No disponible. No se validó el destino.</p>
      : result?.eligible === true ? <div className="notice" role="status">
        <p>Ruta disponible para revisión. No se guardó el destino ni se verificó su titularidad.</p>
        <p>Comisión informada: {displayAmount(result.fee, currency)} · Límites: {displayAmount(result.min, currency)} a {displayAmount(result.max, currency)}</p>
      </div>
      : result && <p className="notice warning" role="status">{reasons[result.reason] ?? 'No se validó el destino.'}</p>}
  </form>
}
