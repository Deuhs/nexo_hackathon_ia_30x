import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import type { BeloDestinationSummary, BeloRouteValidation, LocalBackend } from '@/lib/local-supabase'
import type { Collaborator } from '@/lib/model'
import { displayAmount } from '@/lib/presentation'

const reasons: Record<string, string> = {
  network: 'No hay una ruta habilitada.',
  'destination-format': 'El formato del destino no coincide con la red.',
  currency: 'La moneda no está disponible.',
  precision: 'El importe no respeta los decimales de la moneda.',
  limit: 'El importe no está dentro de los límites de la ruta.',
  funds: 'El saldo consultado no cubre el importe y la comisión.',
  'test-scope': 'El colaborador, la moneda o la ruta no están habilitados para este registro de prueba.',
}

export function DestinationCheck({ companyId, person, read }: {
  companyId: string; person: Collaborator; read: LocalBackend['readBelo']
}) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<BeloRouteValidation | 'unavailable' | null>(null)
  const [registration, setRegistration] = useState<BeloDestinationSummary['registered'] | 'unavailable'>()
  const currency = person.currency === 'COLT' ? 'COLt' : person.currency
  const canRegister = import.meta.env.VITE_BELO_TEST_DESTINATIONS === 'true' &&
    person.country === 'CO' && ['USDC', 'COLt'].includes(currency)

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const saving = canRegister && (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'register'
    const input = { currency, network: String(fields.get('network') ?? ''),
      destination: String(fields.get('destination') ?? '').trim(), amount: String(fields.get('amount') ?? '').trim().replace(',', '.') }
    // Clear the full address before waiting for a result. It is not kept in React state.
    form.reset()
    setPending(true)
    setResult(null)
    try {
      const validation = await read<BeloRouteValidation>(companyId, saving
        ? { ...input, action: 'save-destination', collaboratorId: person.id }
        : { ...input, action: 'validate-route' })
      if (saving && validation.eligible && !validation.registered) throw new Error('No se confirmó el registro')
      if (validation.eligible && validation.registered) setRegistration(validation.registered)
      setResult(validation)
    }
    catch { setResult('unavailable') }
    finally { setPending(false) }
  }

  async function reviewRegistration() {
    if (pending) return
    setPending(true)
    setResult(null)
    setRegistration(undefined)
    try {
      const summary = await read<BeloDestinationSummary>(companyId, { action: 'destination-summary', collaboratorId: person.id })
      setRegistration(summary.registered)
    }
    catch { setRegistration('unavailable') }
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
      {canRegister && <>
        <p>Usa únicamente datos ficticios. El registro usa límites simulados y no cambia el destino de pagos.</p>
        <Button type="submit" variant="outline" value="register">Guardar destino de prueba</Button>
        <Button type="button" variant="outline" onClick={reviewRegistration}>Consultar registro de prueba</Button>
      </>}
    </fieldset>
    {result === 'unavailable' ? <p className="notice warning" role="status">No disponible. No se validó el destino.</p>
      : result?.eligible === true ? <div className="notice" role="status">
        <p>{result.registered ? 'Destino de prueba guardado.' : 'Ruta disponible para revisión. No se guardó el destino ni se verificó su titularidad.'}</p>
        <p>{result.registered ? 'Comisión simulada' : 'Comisión informada'}: {displayAmount(result.fee, currency)} · Límites: {displayAmount(result.min, currency)} a {displayAmount(result.max, currency)}</p>
      </div>
      : result && <p className="notice warning" role="status">{reasons[result.reason] ?? 'No se validó el destino.'}</p>}
    {registration !== undefined && <p className="notice" role="status">
      {registration === 'unavailable' ? 'Registro de prueba no disponible.'
        : registration ? `${registration.network} · ${registration.masked} · ${registration.currency}`
          : 'No hay un destino de prueba guardado.'}
    </p>}
  </form>
}
