import { describe, expect, it } from 'vitest'
import { initialJourney, journeyReducer, quoteTerms } from '../src/lib/demo-journey'

const now = 1_700_000_000_000

describe('recorrido de prueba sin credenciales', () => {
  it('distingue los casos de presupuesto y descuenta la comisión antes de aplicar la tasa ficticia', () => {
    expect(quoteTerms('direct')).toMatchObject({ debit: '300', balanceAfter: '700', freeAfter: '300', shortfall: '0' })
    expect(quoteTerms('shortfall')).toMatchObject({ debit: '650', balanceAfter: '350', freeAfter: '0', shortfall: '50' })
    expect(quoteTerms('conversion')).toMatchObject({
      debit: '300', fee: '2', receive: '1192000', receiveCurrency: 'COP', rate: '4000', freeAfter: '300',
    })
  })

  it('bloquea una cotización sin cobertura o vencida y no reutiliza las condiciones de otro escenario', () => {
    const selected = journeyReducer(initialJourney, { type: 'select', scenario: 'shortfall' })
    const blocked = journeyReducer(selected, { type: 'quote', now })
    expect(journeyReducer(blocked, { type: 'confirm', now })).toBe(blocked)
    const quoted = journeyReducer(initialJourney, { type: 'quote', now })
    expect(journeyReducer(quoted, { type: 'confirm', now: now + 5 * 60_000 }).step).toBe('expired')
    const renewed = journeyReducer(quoted, { type: 'quote', now: now + 1000 })
    expect(journeyReducer(renewed, { type: 'expire', expiresAt: quoted.expiresAt! })).toBe(renewed)
    const changed = journeyReducer(quoted, { type: 'select', scenario: 'conversion' })
    expect(changed.step).toBe('initial')
    expect(journeyReducer(changed, { type: 'confirm', now })).toBe(changed)
  })

  it('mantiene una operación incierta, descarta un segundo envío y conserva la referencia al conciliar', () => {
    const quote = journeyReducer(initialJourney, { type: 'quote', now })
    const sent = journeyReducer(quote, { type: 'confirm', now })
    expect(sent).toMatchObject({ step: 'reconciling', operation: { id: 'DEMO-' + now } })
    expect(journeyReducer(sent, { type: 'confirm', now })).toBe(sent)
    expect(journeyReducer(sent, { type: 'quote', now })).toBe(sent)
    const received = journeyReducer(sent, { type: 'reconcile' })
    expect(received).toMatchObject({ step: 'realized', operation: { id: sent.operation?.id } })
    expect(journeyReducer(received, { type: 'reconcile' })).toBe(received)
  })
})
