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

  it('permite consultar mañana o el viernes sin cambiar el corte', () => {
    expect(parsePayoutInstruction('¿Qué pagos vencen mañana?', '2026-11-28'))
      .toEqual({ dueThrough: '2026-11-29', protectThrough: null })
    expect(parsePayoutInstruction('Revisa los pagos del viernes', '2026-11-28'))
      .toEqual({ dueThrough: '2026-12-04', protectThrough: null })
    expect(parsePayoutInstruction('Lista los pagos de mañana y apruébalos', '2026-11-28')).toBeNull()
  })

  it('no interpreta instrucciones para aprobar, pagar o inventar un importe', () => {
    expect(parsePayoutInstruction('Paga todo ahora', '2026-11-28')).toBeNull()
    expect(parsePayoutInstruction('Prepara los pagos de hoy por 2000 USDC', '2026-11-28')).toBeNull()
  })
})
