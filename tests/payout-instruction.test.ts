import { describe, expect, it } from 'vitest'
import { parsePayoutInstruction } from '../src/lib/payout-instruction'

describe('instrucciones del asistente demo', () => {
  it('interpreta hoy y el próximo viernes de la fecha calendario local de la empresa', () => {
    expect(parsePayoutInstruction('Prepará los pagos de hoy y dejá cubiertos los del viernes.', '2026-11-28'))
      .toEqual({ dueThrough: '2026-11-28', protectThrough: '2026-12-04' })
    expect(parsePayoutInstruction('Prepara los pagos de hoy y deja cubiertos los del viernes', '2026-11-27'))
      .toEqual({ dueThrough: '2026-11-27', protectThrough: '2026-11-27' })
  })

  it('admite preparar sin cambiar la fecha del corte', () => {
    expect(parsePayoutInstruction('  Prepara los pagos de hoy  ', '2026-11-28'))
      .toEqual({ dueThrough: '2026-11-28', protectThrough: null })
  })

  it('no interpreta instrucciones para aprobar, pagar o inventar un importe', () => {
    expect(parsePayoutInstruction('Paga todo ahora', '2026-11-28')).toBeNull()
    expect(parsePayoutInstruction('Prepara los pagos de hoy por 2000 USDC', '2026-11-28')).toBeNull()
  })
})
