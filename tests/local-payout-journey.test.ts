import { describe, expect, it } from 'vitest'
import { initialLocalTour, localPayouts, localTourReducer, tourBalances } from '../src/lib/local-payout-journey'
import { getCurrency, localCurrencyFor } from '../src/lib/currency-catalog'

const now = 1_700_000_000_000
const event = localTourReducer
const funded = () => event(event(initialLocalTour, { type: 'deposit-start' }), { type: 'deposit-confirm' })

describe('recorrido internacional sin credenciales', () => {
  it('no acredita hasta la confirmación y reserva cada débito USDC separado', () => {
    const pending = event(initialLocalTour, { type: 'deposit-start' })
    expect(tourBalances(pending).balance).toBe(0n)
    expect(event(initialLocalTour, { type: 'deposit-confirm' })).toBe(initialLocalTour)
    const ready = event(pending, { type: 'deposit-confirm' })
    expect(tourBalances(ready)).toMatchObject({ balance: 1000n, reserved: 905n, free: 95n })
    expect(event(ready, { type: 'deposit-confirm' })).toBe(ready)
  })

  it('liquida los cinco ejemplos con una consulta a la misma operación incierta', () => {
    let state = funded()
    for (const payout of localPayouts) {
      state = event(state, { type: 'quote', id: payout.id, now })
      expect(state.quote?.debit).toBe(101n)
      const submitted = event(state, { type: 'confirm', now })
      expect(event(submitted, { type: 'confirm', now })).toBe(submitted)
      if (payout.id === 'br') {
        expect(submitted.operations.br?.status).toBe('reconciling')
        expect(tourBalances(submitted)).toEqual(tourBalances(state))
        state = event(submitted, { type: 'reconcile', id: 'br' })
        expect(state.operations.br?.reference).toBe(submitted.operations.br?.reference)
        expect(event(state, { type: 'reconcile', id: 'br' })).toBe(state)
      } else state = submitted
    }
    expect(tourBalances(state)).toEqual({ balance: 495n, reserved: 400n, free: 95n })
    expect(Object.keys(state.operations)).toHaveLength(5)
    expect(event(state, { type: 'reset' })).toBe(initialLocalTour)
  })

  it('bloquea confirmar sin fondos o después de vencer y conserva los códigos fiat y token', () => {
    expect(event(initialLocalTour, { type: 'quote', id: 'co', now })).toBe(initialLocalTour)
    const quoted = event(funded(), { type: 'quote', id: 'co', now })
    const expired = event(quoted, { type: 'confirm', now: now + 5 * 60_000 })
    expect(expired.notice).toBe('expired')
    expect(expired.operations).toEqual({})
    expect(localCurrencyFor('co')).toBe('COP')
    expect(getCurrency('COP')).toMatchObject({ code: 'COP', kind: 'fiat' })
    expect(getCurrency('COLT')).toMatchObject({ code: 'COLt', kind: 'stablecoin' })
  })

  it('exige otra cotización si conciliar otra operación cambia las condiciones revisadas', () => {
    const opened = event(funded(), { type: 'quote', id: 'br', now })
    const pending = event(opened, { type: 'confirm', now })
    const next = event(pending, { type: 'quote', id: 'mx', now })
    const settled = event(next, { type: 'reconcile', id: 'br' })
    const rejected = event(settled, { type: 'confirm', now })
    expect(rejected.notice).toBe('changed')
    expect(rejected.operations.mx).toBeUndefined()
    expect(event(event(rejected, { type: 'quote', id: 'mx', now }), { type: 'confirm', now }).operations.mx?.status).toBe('realized')
  })
})
