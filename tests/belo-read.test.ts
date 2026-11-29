import { describe, expect, it, vi } from 'vitest'
import { createBeloReadHandler, type BeloReadTool } from '../supabase/functions/belo-read/service'

const company = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'
const origin = 'http://127.0.0.1:5173'
const fixtures = {
  belo_get_balances: { data: [
    { currencyCode: 'COLt', available: '42000', decimals: 0, yield: { rate: '2.5%' }, earned: { today: '0' } },
    { currencyCode: 'USDC', available: '14.123456', decimals: 6 },
  ] },
  belo_get_deposit_addresses: { data: [{ currencyCode: 'COLt', network: 'base', value: 'fixture-only', privateField: 'omit' }] },
  belo_get_transfer_networks: { currency: 'COLt', networks: [
    { addressType: 'ARBITRUM_ONE', available: true, minAmount: '1', maxAmount: '50000', fee: '0' },
    { addressType: 'BASE', available: false, minAmount: '1', maxAmount: '50000', fee: '1' },
  ] },
}

function setup(role: 'admin' | 'member' | null = 'admin') {
  const authorize = vi.fn(async () => role)
  const call = vi.fn(async (tool: BeloReadTool) => fixtures[tool])
  return { authorize, call, handle: createBeloReadHandler({ companyId: company, origin, authorize, call }) }
}

function request(action: string, extras: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return new Request('https://local.invalid/belo-read', { method: 'POST', headers: {
    origin, authorization: 'Bearer user-test-token', 'content-type': 'application/json', ...headers,
  }, body: JSON.stringify({ action, companyId: company, ...extras }) })
}

describe('lecturas por empresa del adaptador de belo', () => {
  it('preserva COLt, los decimales de la cuenta y los importes exactos sin incluir datos innecesarios', async () => {
    const { handle } = setup('member')
    const res = await handle(request('balances'))
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ source: 'belo', status: 'available', balances: [
      { currency: 'COLt', available: '42000', decimals: 0, annualRatePercent: '2.5' },
      { currency: 'USDC', available: '14.123456', decimals: 6, annualRatePercent: null },
    ] })
  })

  it('solo permite consultar datos de depósito al administrador de la empresa habilitada', async () => {
    const test = setup('member')
    expect((await test.handle(request('deposits', { currency: 'COLt' }))).status).toBe(403)
    expect((await test.handle(request('balances', { companyId: other }))).status).toBe(403)
    expect(test.call).not.toHaveBeenCalled()
    const admin = setup()
    const res = await admin.handle(request('deposits', { currency: 'COLt' }))
    expect(await res.json()).toEqual({ source: 'belo', status: 'available', deposits: [{ currency: 'COLt', network: 'BASE', address: 'fixture-only' }] })
  })

  it('reserva la validación de destinos a administradores sin llamar al proveedor para un miembro', async () => {
    const member = setup('member')
    const response = await member.handle(request('validate-route', {
      currency: 'COLt', network: 'ARBITRUM_ONE', amount: '7', destination: '0x' + 'a'.repeat(40),
    }))
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ source: 'belo', status: 'denied' })
    expect(member.call).not.toHaveBeenCalled()
  })

  it('no llama al MCP con origen, sesión o acción no autorizados', async () => {
    const fakeOrigin = setup()
    expect((await fakeOrigin.handle(request('balances', {}, { origin: 'https://other.invalid' }))).status).toBe(403)
    expect((await fakeOrigin.handle(request('balances', {}, { authorization: '' }))).status).toBe(401)
    expect((await fakeOrigin.handle(request('belo_confirm_transfer'))).status).toBe(400)
    expect(fakeOrigin.call).not.toHaveBeenCalled()
    const noMembership = setup(null)
    expect((await noMembership.handle(request('balances'))).status).toBe(403)
    expect(noMembership.call).not.toHaveBeenCalled()
  })

  it('distingue lectura fallida de saldo real cero y nunca usa el simulador', async () => {
    const { handle, call } = setup()
    call.mockRejectedValueOnce(new Error('secret provider detail'))
    const res = await handle(request('balances'))
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ source: 'belo', status: 'unavailable' })
  })

  it('no reenvía ni devuelve el destino si falla la consulta al proveedor', async () => {
    const { handle, call } = setup()
    const destination = '0x' + 'a'.repeat(40)
    call.mockRejectedValueOnce(new Error(destination))
    const response = await handle(request('validate-route', {
      currency: 'COLt', network: 'ARBITRUM_ONE', amount: '7', destination,
    }))
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ source: 'belo', status: 'unavailable' })
    expect(call.mock.calls).toEqual([['belo_get_balances', {}]])
  })

  it('valida precisión, destino, red, límites y cobertura de la comisión sin crear una cotización', async () => {
    const { handle, call } = setup()
    const input = { currency: 'COLt', network: 'ARBITRUM_ONE', destination: `0x${'a'.repeat(40)}`, amount: '123' }
    const valid = await handle(request('validate-route', input))
    expect(await valid.json()).toEqual({ source: 'belo', status: 'available', eligible: true, fee: '0', min: '1', max: '50000' })
    expect(call.mock.calls).toEqual([
      ['belo_get_balances', {}],
      ['belo_get_transfer_networks', { currency: 'COLt' }],
    ])
    for (const patch of [{ network: 'BASE' }, { destination: 'not-an-address' }, { amount: '1.1' }, { amount: '50001' }, { amount: '42001' }]) {
      const res = await handle(request('validate-route', { ...input, ...patch }))
      expect(await res.json()).toMatchObject({ eligible: false })
    }
    expect(call.mock.calls.every(([tool]) => ['belo_get_balances', 'belo_get_transfer_networks'].includes(tool))).toBe(true)
  })
})
