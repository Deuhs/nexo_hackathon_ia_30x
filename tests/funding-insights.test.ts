import { expect, it, vi } from 'vitest'
import { estimateYield, loadMarketReference } from '../src/lib/funding-insights'

it('proyecta el rendimiento con decimales exactos sin inventar una tasa', () => {
  expect(estimateYield('1000', '36.5', 6, '2026-11-28', '2026-12-08')).toEqual({ amount: '10', days: 10 })
  expect(estimateYield('42000', '2.5', 0, '2026-11-28', '2026-12-05')).toEqual({ amount: '20', days: 7 })
  expect(estimateYield('1000', null, 6, '2026-11-28', '2026-12-08')).toBeNull()
  expect(estimateYield('1000', '1', 6, '2026-11-28', '2026-11-27')).toBeNull()
})

it('distingue el precio público de una cotización y no envía credenciales', async () => {
  const fake = vi.fn<typeof fetch>(async (_url, init) => {
    expect(init?.credentials).toBe('omit')
    expect(init?.headers).toBeUndefined()
    return Response.json([{ pairCode: 'COLt/ARS', bid: '0.6', ask: '0.7' }])
  })
  const result = await loadMarketReference('COLt/ARS', fake, () => new Date('2026-11-28T16:00:00Z'))
  expect(result).toEqual({ pair: 'COLt/ARS', bid: '0.6', ask: '0.7', observedAt: '2026-11-28T16:00:00.000Z' })
  expect(await loadMarketReference('COLt/USDC', fake)).toBeNull()
})
