import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'
import { initializeBrowserWorkspace } from '../src/lib/browser-workspace-db'
import { workspaceClient } from '../src/lib/browser-workspace-rpc'
import type { Operation, Proposal } from '../src/lib/model'

it('acredita el importe USDC exacto una sola vez y lo vincula a la referencia', async () => {
  const db = await PGlite.create()
  try {
    await initializeBrowserWorkspace(db)
    const client = workspaceClient(db)
    const { company } = await client.overview()
    const id = '33333333-3333-4333-8333-333333333333'
    const apply = (amount: string, confirm: boolean) => client.call('nexo_record_usdc_deposit', {
      p_company_id: company.id, p_deposit_id: id, p_amount: amount, p_confirm: confirm,
    })
    const list = () => client.call('nexo_demo_deposits', { p_company_id: company.id })
    for (const amount of ['0', '-1', '1.1234567', '100000000000000', 'NaN'])
      await expect(apply(amount, false)).rejects.toThrow('Importe inválido')
    expect(await list()).toEqual([])
    await expect(apply('1275.125001', true)).rejects.toThrow('no disponible')
    await expect(apply('1275.125001', false)).resolves.toMatchObject({ id, amount: '1275.125001', status: 'pending' })
    await expect(apply('1275.125001', false)).resolves.toMatchObject({ id, status: 'pending' })
    await expect(apply('1275.125002', true)).rejects.toThrow('referencia')
    expect((await client.overview()).funds[0]?.balance).toBe('0')
    const results = await Promise.all([apply('1275.125001', true), apply('1275.125001', true)])
    expect(results[0]).toMatchObject({ id, amount: '1275.125001', status: 'confirmed' })
    expect(results[0]).toEqual(results[1])
    expect(await list()).toEqual([results[0]])
    expect((await client.overview()).funds[0]).toMatchObject({ balance: '1275.125001', free: '770.125001' })
  } finally { await db.close() }
}, 25_000)

it('usa el presupuesto SQL entre recarga, proyecto, cotización y comprobante del mismo espacio', async () => {
  const db = await PGlite.create()
  try {
    await initializeBrowserWorkspace(db)
    const client = workspaceClient(db)
    const initial = await client.overview()
    const companyId = initial.company.id
    const call = <T>(name: string, fields: Record<string, unknown>) => client.call<T>(name, { p_company_id: companyId, ...fields })
    expect(initial.funds[0]?.balance).toBe('0')
    expect(initial.collaborators).toHaveLength(5)
    const id = '11111111-1111-4111-8111-111111111111'
    await call('nexo_demo_deposit', { p_deposit_id: id, p_confirm: false })
    expect((await client.overview()).funds[0]?.balance).toBe('0')
    await call('nexo_demo_deposit', { p_deposit_id: id, p_confirm: true })
    await call('nexo_demo_deposit', { p_deposit_id: id, p_confirm: true })
    expect((await client.overview()).funds[0]).toEqual({ currency: 'USDC', balance: '1000', reserved: '505', free: '495' })

    const commitment = initial.commitments.find(item => item.receive_currency === 'COP')!
    const estimate = await call('nexo_assistant_preview', { p_commitment_id: commitment.id, p_protect_through: null })
    expect(estimate).toMatchObject({ debit: '101', receive: '400000', receive_currency: 'COP' })
    expect(estimate).not.toHaveProperty('destination')
    expect((await client.overview()).proposals).toHaveLength(0)
    const quote = await call<Proposal>('nexo_prepare', { p_commitment_id: commitment.id })
    expect(quote.terms).toMatchObject({ debit: '101', receive: '400000', receive_currency: 'COP' })
    const receipt = await call<Operation>('nexo_confirm', { p_proposal_id: quote.id })
    expect(receipt.state).toBe('realized')
    expect(await call('nexo_confirm', { p_proposal_id: quote.id })).toEqual(receipt)
    await initializeBrowserWorkspace(db)
    const restored = await client.overview()
    expect(restored.funds[0]?.balance).toBe('899')
    expect(restored.operations).toHaveLength(1)
    expect(restored.collaborators).toHaveLength(5)
    for (const name of ['toString', 'constructor', '__proto__', 'nexo_overview)', 'nexo_unlisted'])
      await expect(call(name, {})).rejects.toThrow('Acción no disponible')
    await expect(call('nexo_demo_deposit', { p_deposit_id: 'not-a-uuid', p_confirm: true }))
      .rejects.toThrow('invalid input syntax for type uuid')
    await expect(client.overview('22222222-2222-4222-8222-222222222222')).rejects.toThrow('Permiso insuficiente')
    expect(await client.overview()).toEqual(restored)
  } finally { await db.close() }
}, 25_000)
