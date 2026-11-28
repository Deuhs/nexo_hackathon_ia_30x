import { describe, expect, it } from 'vitest'
import { addDays, dateKey, displayAmount } from '../src/lib/presentation'

describe('presentación de importes y fechas', () => {
  it('usa la fecha de la empresa en vez del día UTC', () => {
    expect(dateKey(new Date('2026-11-28T02:30:00Z'))).toBe('2026-11-27')
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
  })

  it('muestra la moneda sin perder precisión decimal', () => {
    expect(displayAmount('1000.000001')).toBe('1.000,000001 USDC')
  })
})
