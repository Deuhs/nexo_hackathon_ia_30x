import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createClient } from '@supabase/supabase-js'

const demo = '10000000-0000-0000-0000-0000000000'
const fixture = '20000000-0000-0000-0000-0000000000'
const company = demo + '10'
const blockedCompany = fixture + '10'
const simultaneousCompany = fixture + '11'
const email = 'admin@nexo.example'

test('Auth, aislamiento, presupuesto, concurrencia y conciliación en Supabase local', async (t) => {
  assert.equal(process.env.NEXO_LOCAL_INTEGRATION, 'disposable', 'Use a dedicated disposable local Supabase stack')
  const url = new URL(process.env.NEXO_LOCAL_API_URL ?? '')
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && url.protocol === 'http:' &&
    !url.username && !url.password && !url.search && !url.hash && url.pathname === '/', 'Only a local HTTP origin is accepted')
  const key = process.env.NEXO_LOCAL_PUBLISHABLE_KEY ?? ''
  const role = key.includes('.') ? JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role : null
  assert.ok(key.startsWith('sb_publishable_') || role === 'anon', 'Use the local publishable or anon key, never a privileged key')

  async function login(address) {
    const client = createClient(url.origin, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await client.auth.signInWithPassword({ email: address, password: 'Nexo-Demo-2026!' })
    assert.ifError(error)
    assert.ok(data.session)
    return { client, token: data.session.access_token }
  }
  const [admin, retry, member, outsider] = await Promise.all([
    login(email), login(email), login('member@nexo.example'), login('other@nexo.example'),
  ])
  assert.ok(admin.token !== retry.token, 'Use two distinct real Auth sessions for simultaneous requests')

  async function rpc(session, tenant, name, args = {}) {
    const { data, error } = await session.client.rpc(name, { p_company_id: tenant, ...args })
    assert.ifError(error)
    return data
  }
  const overview = (session, tenant = company) => rpc(session, tenant, 'nexo_overview')
  const prepare = (session, tenant, id) => rpc(session, tenant, 'nexo_prepare', { p_commitment_id: id })
  const confirm = (session, tenant, proposal) => rpc(session, tenant, 'nexo_confirm', { p_proposal_id: proposal.id })
  const reconcile = (session, item) => rpc(session, company, 'nexo_reconcile', { p_operation_id: item.id })
  const balance = (data) => data.funds.find((fund) => fund.currency === 'USDC').balance

  await t.test('la sesión persiste proyectos y compromisos y no cruza empresas', async () => {
    assert.equal((await overview(admin)).role, 'admin')
    assert.equal((await overview(member)).role, 'member')
    assert.equal((await overview(outsider, blockedCompany)).role, 'admin')
    const hidden = await outsider.client.from('companies').select('id').eq('id', company)
    assert.ifError(hidden.error)
    assert.deepEqual(hidden.data, [])
    await assert.rejects(() => overview(outsider), /Permiso insuficiente/)
    const before = await overview(admin)
    assert.deepEqual(before.funding, { source: 'simulator', deposits: 'disabled' })
    await assert.rejects(() => rpc(member, company, 'nexo_set_base_currency', { p_currency: 'USDC' }), /Permiso insuficiente/)
    await rpc(admin, company, 'nexo_set_base_currency', { p_currency: 'USDC' })
    const after = await overview(retry)
    assert.equal(after.company.base_currency, 'USDC')
    assert.deepEqual(after.funds, before.funds)
    const person = await rpc(admin, company, 'nexo_add_collaborator', {
      p_name: 'Colaborador verificado', p_country: 'CO', p_currency: 'USDC', p_demo_suffix: '77',
    })
    const project = await rpc(admin, company, 'nexo_add_project', {
      p_name: 'Proyecto de verificación', p_kind: 'project', p_period: null,
      p_commitments: [{ collaborator_id: person, concept: 'Importe verificado', amount: '1.25', due_date: '2099-12-31', currency: 'USDC' }],
    })
    const readback = await overview(retry)
    assert.ok(readback.collaborators.some((item) => item.id === person))
    assert.ok(readback.projects.some((item) => item.id === project))
    assert.ok(readback.commitments.some((item) => item.project_id === project && item.amount === '1.25'))
  })

  await t.test('300 deja 700 en cuenta y 300 libres; solo un admin confirma y no duplica', async () => {
    const proposal = await prepare(admin, company, demo + '40')
    assert.equal(proposal.terms.balance_after, '700')
    assert.equal(proposal.terms.protected, '400')
    assert.equal(proposal.terms.free_after, '300')
    await assert.rejects(() => confirm(member, company, proposal), /Permiso insuficiente/)
    const [first, second] = await Promise.all([confirm(admin, company, proposal), confirm(retry, company, proposal)])
    assert.equal(first.state, 'realized')
    assert.deepEqual(first, second)
    assert.equal(balance(await overview(retry)), '700')
  })

  await t.test('650 queda bloqueado por un faltante de 50 y no afecta el saldo', async () => {
    const proposal = await prepare(outsider, blockedCompany, fixture + '40')
    assert.equal(proposal.state, 'blocked')
    assert.equal(proposal.terms.shortfall, '50')
    assert.equal((await confirm(outsider, blockedCompany, proposal)).state, 'blocked')
    const data = await overview(outsider, blockedCompany)
    assert.equal(balance(data), '1000')
    assert.equal(data.operations.length, 0)
  })

  await t.test('dos propuestas sobre el mismo saldo no gastan el doble', async () => {
    const [a, b] = await Promise.all([prepare(admin, simultaneousCompany, fixture + '42'), prepare(retry, simultaneousCompany, fixture + '43')])
    assert.equal(a.state, 'ready')
    assert.equal(b.state, 'ready')
    const states = await Promise.all([confirm(admin, simultaneousCompany, a), confirm(retry, simultaneousCompany, b)])
    assert.deepEqual(states.map((item) => item.state).sort(), ['realized', 'stale'])
    const data = await overview(retry, simultaneousCompany)
    assert.equal(balance(data), '40')
    assert.equal(data.operations.length, 1)
  })

  await t.test('conciliación real y persistencia de la referencia sin reenvío', async () => {
    const success = await confirm(admin, company, await prepare(admin, company, demo + '42'))
    const failure = await confirm(admin, company, await prepare(admin, company, demo + '43'))
    assert.equal(success.state, 'reconciling')
    assert.equal(failure.state, 'reconciling')
    const held = (await overview(admin)).funds.find((fund) => fund.currency === 'USDC')
    assert.deepEqual(held, { currency: 'USDC', balance: '700', reserved: '450', free: '250' })
    await assert.rejects(() => reconcile(member, success), /Permiso insuficiente/)
    await delay(5200)
    const [one, repeat, rejected] = await Promise.all([reconcile(admin, success), reconcile(retry, success), reconcile(admin, failure)])
    assert.equal(one.state, 'realized')
    assert.equal(rejected.state, 'failed')
    assert.deepEqual(one, repeat)
    assert.equal(one.reference, 'DEMO-' + success.id)
    const data = await overview(retry)
    assert.equal(balance(data), '675')
    assert.equal(data.operations.length, 3)
    assert.equal(data.operations.find((op) => op.id === success.id).reference, one.reference)
    assert.equal(data.commitments.find((item) => item.id === failure.commitment_id).state, 'pending')
  })

  await t.test('dos sesiones solo acreditan una vez la misma recarga USDC', async () => {
    const starting = BigInt(balance(await overview(admin)))
    const depositId = demo + '60'
    const args = { p_deposit_id: depositId, p_amount: '1275', p_confirm: false }
    const record = (session, fields = args) => rpc(session, company, 'nexo_record_usdc_deposit', fields)
    const pending = await record(admin)
    assert.equal(pending.status, 'pending')
    assert.equal(pending.amount, '1275')
    assert.equal(BigInt(balance(await overview(retry))), starting)
    args.p_confirm = true
    await assert.rejects(() => record(member), /Permiso insuficiente/)
    await assert.rejects(() => record(retry, { ...args, p_amount: '1276' }), /referencia/)
    assert.equal(BigInt(balance(await overview(retry))), starting)
    const [first, second] = await Promise.all([
      record(admin),
      record(retry),
    ])
    assert.equal(first.status, 'confirmed')
    assert.deepEqual(first, second)
    assert.equal(BigInt(balance(await overview(retry))), starting + 1275n)
  })

  await t.test('persiste un pago en BRL con débito USDC y no permite confirmarlo dos veces', async () => {
    const starting = BigInt(balance(await overview(admin)))
    const person = await rpc(admin, company, 'nexo_add_collaborator', {
      p_name: 'Bruna · prueba', p_country: 'BR', p_currency: 'BRL', p_demo_suffix: '81',
    })
    const payroll = await rpc(admin, company, 'nexo_add_project', {
      p_name: 'Nómina local de prueba', p_kind: 'payroll', p_period: '2099-12',
      p_commitments: [{ collaborator_id: person, concept: 'Importe acordado', due_date: '2099-12-27',
        currency: 'USDC', amount: '102', receive_currency: 'BRL', receive_amount: '500' }],
    })
    const id = (await overview(admin)).commitments.find(row => row.project_id === payroll).id
    const quote = await prepare(member, company, id)
    assert.equal(quote.state, 'ready')
    assert.equal(quote.terms.receive, '500')
    assert.equal(quote.terms.receive_currency, 'BRL')
    assert.equal(quote.terms.debit, '101')
    await assert.rejects(() => confirm(member, company, quote), /Permiso insuficiente/)
    const [first, repeated] = await Promise.all([confirm(admin, company, quote), confirm(retry, company, quote)])
    assert.equal(first.state, 'realized')
    assert.deepEqual(first, repeated)
    assert.equal(BigInt(balance(await overview(retry))), starting - 101n)
  })
})
