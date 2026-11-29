import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'
import { initializeBrowserWorkspace } from '../src/lib/browser-workspace-db'
import { workspaceClient } from '../src/lib/browser-workspace-rpc'
import type { Operation, Proposal } from '../src/lib/model'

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
