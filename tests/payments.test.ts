import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const admin = '00000000-0000-0000-0000-000000000001'
const editor = '00000000-0000-0000-0000-000000000002'
const outsider = '00000000-0000-0000-0000-000000000003'
const company = '00000000-0000-0000-0000-000000000010'
const project = '00000000-0000-0000-0000-000000000020'
const person = '00000000-0000-0000-0000-000000000030'
const payment = '00000000-0000-0000-0000-000000000040'
const protectedPayment = '00000000-0000-0000-0000-000000000041'

type Proposal = { id: string; state: string; terms: {
  balance: string; protected: string; balance_after: string; free_after: string; shortfall: string; eligible: boolean
} }
type Operation = { id: string; state: string; reference?: string }
let db: PGlite

async function identity(user: string) {
  await db.exec('set local role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [user])
}

async function prepare() {
  const result = await db.query<{ proposal: Proposal }>('select public.nexo_prepare($1, $2) as proposal', [company, payment])
  return result.rows[0]!.proposal
}

async function confirm(proposal: Proposal) {
  const result = await db.query<{ operation: Operation }>('select public.nexo_confirm($1, $2) as operation', [company, proposal.id])
  return result.rows[0]!.operation
}

async function reconcile(operation: Operation) {
  const result = await db.query<{ operation: Operation }>('select public.nexo_reconcile($1, $2) as operation', [company, operation.id])
  return result.rows[0]!.operation
}

async function change(sql: string) {
  await db.exec('reset role; ' + sql)
  await identity(admin)
}

async function counts() {
  const result = await db.query<{ count: number }>('select count(*)::integer as count from public.operations')
  return result.rows[0]!.count
}

async function financialState() {
  const result = await db.query<{ snapshot: unknown }>(`
    select jsonb_build_object(
      'funds', (select jsonb_agg(to_jsonb(f) order by f.currency) from public.funds f),
      'commitments', (select jsonb_agg(to_jsonb(c) order by c.id) from public.commitments c),
      'operations', (select jsonb_agg(to_jsonb(o) order by o.id) from public.operations o)
    ) as snapshot
  `)
  return result.rows[0]!.snapshot
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated, anon;
  `)
  const dir = new URL('../supabase/migrations/', import.meta.url)
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(file, dir), 'utf8'))
  }
}, 20_000)

beforeEach(async () => {
  await db.exec(`
    begin;
    insert into auth.users values ('${admin}'),('${editor}'),('${outsider}');
    insert into public.companies (id, name, time_zone, cutoff) values ('${company}', 'Prueba', 'America/Bogota', '2026-11-27');
    insert into public.company_members (company_id, user_id, role) values ('${company}', '${admin}', 'admin'), ('${company}', '${editor}', 'member');
    insert into public.projects (id, company_id, name, kind) values ('${project}', '${company}', 'Proyecto', 'project');
    insert into public.collaborators (id, company_id, name, country, currency, destination) values ('${person}', '${company}', 'Persona demo', 'CO', 'USDC', 'Demo ••42');
    insert into public.funds (company_id, currency, balance) values ('${company}', 'USDC', 1000);
    insert into public.commitments (id, company_id, project_id, collaborator_id, concept, due_date, amount, currency) values
      ('${payment}', '${company}', '${project}', '${person}', 'Anticipo', '2026-11-25', 300, 'USDC'),
      ('${protectedPayment}', '${company}', '${project}', '${person}', 'Saldo final', '2026-11-27', 400, 'USDC');
  `)
  await identity(admin)
})
afterEach(async () => { await db?.exec('rollback') })
afterAll(async () => { await db?.close() })

describe('presupuesto y ejecución simulada de Nexo', () => {
  it('previsualiza un solo pago con el corte sugerido, sin persistir datos ni mostrar destinos', async () => {
    await change("update public.companies set cutoff='2026-11-25' where id='" + company + "'")
    const preview = async (cutoff: string | null) => (await db.query<{ item: Record<string, unknown> }>(
      'select public.nexo_assistant_preview($1,$2,$3) as item', [company, payment, cutoff])).rows[0]!.item
    const overview = () => db.query('select public.nexo_overview($1)', [company])
    const before = await overview()
    expect(await preview(null)).toMatchObject({ cutoff: '2026-11-25', protected: '0', free_after: '700' })
    const next = await preview('2026-11-27')
    expect(next).toMatchObject({ cutoff: '2026-11-27', debit: '300', balance_after: '700', protected: '400', free_after: '300', eligible: true })
    expect(next).not.toHaveProperty('destination')
    expect(next).not.toHaveProperty('recipient')
    expect(await overview()).toEqual(before)
    await change("update public.commitments set amount=650 where id='" + payment + "'")
    expect(await preview('2026-11-27')).toMatchObject({ shortfall: '50', free_after: '-50', eligible: false })
    expect(await counts()).toBe(0)
  })

  it('solo permite consultar la vista previa a miembros de la empresa', async () => {
    const preview = (id = payment) => db.query('select public.nexo_assistant_preview($1,$2,$3) as item', [company, id, null])
    await identity(editor)
    expect((await preview()).rows).toMatchObject([{ item: { free_after: '300' } }])
    expect((await preview('00000000-0000-0000-0000-000000000088')).rows).toEqual([{ item: null }])
    await identity(outsider)
    await expect(preview()).rejects.toThrow('Permiso insuficiente')
  })

  it('acredita una recarga local de 1.000 USDC solo al confirmarla y una sola vez', async () => {
    const id = '00000000-0000-0000-0000-000000000060'
    const deposit = (confirm: boolean) => db.query<{ item: { status: string } }>(
      'select public.nexo_demo_deposit($1,$2,$3) as item', [company, id, confirm])
    const balance = async () => (await db.query<{ balance: string }>(
      "select trim_scale(balance)::text as balance from public.funds where company_id=$1 and currency='USDC'", [company])).rows[0]!.balance
    await change(`delete from public.funds where company_id = '${company}';
      insert into public.funds(company_id,currency,balance) values ('${company}','EUR',20)`)
    expect((await deposit(false)).rows[0]?.item).toMatchObject({ id, status: 'pending', currency: 'USDC', amount: '1000' })
    expect((await db.query('select currency from public.funds')).rows).toEqual([{ currency: 'EUR' }])
    const first = await deposit(true)
    expect(first.rows[0]?.item.status).toBe('confirmed')
    expect(await balance()).toBe('1000')
    expect((await db.query("select trim_scale(balance)::text as balance from public.funds where currency='EUR'")).rows)
      .toEqual([{ balance: '20' }])
    expect((await deposit(true)).rows).toEqual(first.rows)
    expect((await deposit(false)).rows).toEqual(first.rows)
    expect(await balance()).toBe('1000')
    await identity(editor)
    expect((await db.query('select public.nexo_demo_deposits($1) as items', [company])).rows)
      .toEqual([{ items: [first.rows[0]!.item] }])
  })

  it('rechaza recargas de miembros, de otra empresa y confirmaciones sin recarga pendiente', async () => {
    const id = '00000000-0000-0000-0000-000000000060'
    const action = 'select public.nexo_demo_deposit($1,$2,$3)'
    const before = await financialState()
    for (const [user, confirm, code] of [[editor, false, '42501'], [outsider, true, '42501'], [admin, true, '22023']] as const) {
      await identity(user)
      await db.exec('savepoint invalid_deposit')
      await expect(db.query(action, [company, id, confirm])).rejects.toMatchObject({ code })
      await db.exec('rollback to savepoint invalid_deposit')
    }
    expect(await financialState()).toEqual(before)
  })

  async function localCommitment({ country = 'CO', currency = 'COP', amount = '400000', cap = '102', payroll = false } = {}) {
    const collaborator = (await db.query<{ id: string }>(
      'select public.nexo_add_collaborator($1,$2,$3,$4,$5) as id', [company, 'Colaborador local', country, currency, '45'])).rows[0]!.id
    const group = (await db.query<{ id: string }>('select public.nexo_add_project($1,$2,$3,$4,$5) as id',
      [company, 'Grupo internacional', payroll ? 'payroll' : 'project', payroll ? '2026-11' : null,
        JSON.stringify([{ collaborator_id: collaborator, concept: 'Importe acordado', due_date: '2026-11-27',
          amount: cap, currency: 'USDC', receive_currency: currency, receive_amount: amount }])])).rows[0]!.id
    const id = (await db.query<{ id: string }>('select id from public.commitments where project_id=$1', [group])).rows[0]!.id
    return { id, collaborator }
  }

  const localQuote = async (id: string) => (await db.query<{ proposal: Proposal }>(
    'select public.nexo_prepare($1,$2) as proposal', [company, id])).rows[0]!.proposal

  it('paga exactamente en cinco monedas de destino desde USDC, no desde el tope ni desde la moneda de cobro', async () => {
    await change(`delete from public.commitments where id = '${payment}'`)
    const cases = [
      ['CO', 'COP', '400000', '4000'], ['BR', 'BRL', '500', '5'], ['MX', 'MXN', '2000', '20'],
      ['CL', 'CLP', '90000', '900'], ['AR', 'ARS', '100000', '1000'],
    ] as const
    const ids = []
    for (const [index, [country, currency, amount, rate]] of cases.entries()) {
      ids.push({ currency, amount, rate, ...(await localCommitment({ country, currency, amount, payroll: index >= 2 })) })
    }
    for (const { id, currency, amount, rate } of ids) {
      const quote = await localQuote(id)
      expect(quote).toMatchObject({ state: 'ready', terms: { currency: 'USDC', fee: '1', fee_currency: 'USDC', debit: '101',
        receive: amount, receive_currency: currency, rate, debit_cap: '102', eligible: true } })
      const operation = await confirm(quote)
      expect(operation.state).toBe('realized')
      expect(await confirm(quote)).toEqual(operation)
    }
    const result = await db.query<{ overview: { funds: unknown } }>('select public.nexo_overview($1) as overview', [company])
    expect(result.rows[0]?.overview.funds).toEqual([{ currency: 'USDC', balance: '495', reserved: '400', free: '95' }])
  })

  it('bloquea un tope insuficiente o una ruta incompatible; si cambia la cotización exige revisar nuevamente', async () => {
    const cap = await localQuote((await localCommitment({ cap: '100' })).id)
    expect(cap).toMatchObject({ state: 'blocked', terms: { block_reason: 'cap', debit: '101' } })
    const incompatible = await localQuote((await localCommitment({ country: 'MX' })).id)
    expect(incompatible).toMatchObject({ state: 'blocked', terms: { block_reason: 'route', debit: null } })
    const before = await financialState()
    expect((await confirm(cap)).state).toBe('blocked')
    expect((await confirm(incompatible)).state).toBe('blocked')
    expect(await financialState()).toEqual(before)
    const item = await localCommitment({ country: 'CL', currency: 'CLP', amount: '1', cap: '2' })
    const quote = await localQuote(item.id)
    expect(quote).toMatchObject({ state: 'ready', terms: { debit: '1.001112' } })
    await db.exec('set local role anon; savepoint anonymous_approval')
    await expect(confirm(quote)).rejects.toMatchObject({ code: '42501' })
    await db.exec('rollback to savepoint anonymous_approval')
    await change(`update public.collaborators set destination='Demo ••99' where id='${item.collaborator}'`)
    expect((await confirm(quote)).state).toBe('stale')
    const fresh = await localQuote(item.id)
    await change(`update public.proposals set expires_at=clock_timestamp()-interval '1 second' where id='${fresh.id}'`)
    expect((await confirm(fresh)).state).toBe('stale')
    expect(await counts()).toBe(0)
    await expect(localCommitment({ country: 'CL', currency: 'CLP', amount: '1.90', cap: '2' })).rejects
      .toMatchObject({ code: '22023' })
  })

  it('concilia un pago local sobre el mismo registro y mantiene la reserva hasta tener resultado', async () => {
    const item = await localCommitment()
    await change(`update public.commitments set simulation='uncertain' where id='${item.id}';
      insert into app_private.demo_resolution_schedule values ('${item.id}', 'realized', interval '0 seconds')`)
    const quote = await localQuote(item.id)
    const pending = await confirm(quote)
    expect(pending.state).toBe('reconciling')
    expect(await confirm(quote)).toEqual(pending)
    expect((await db.query<{ total: string }>(
      "select nexo_overview($1)->'funds'->0->>'reserved' as total", [company])).rows[0]?.total).toBe('802')
    const result = await reconcile(pending)
    expect(result).toMatchObject({ id: pending.id, state: 'realized', reference: 'DEMO-' + pending.id })
    expect(await reconcile(pending)).toEqual(result)
    expect(await counts()).toBe(1)
    expect((await db.query<{ balance: string }>("select trim_scale(balance)::text as balance from public.funds")).rows[0]?.balance).toBe('899')
  })
  it('aísla los destinos de prueba por empresa y rol y no expone el cifrado en la consulta', async () => {
    await db.exec(`reset role;
      insert into public.companies (id, name, time_zone, cutoff)
      values ('00000000-0000-0000-0000-000000000011', 'Otra empresa', 'UTC', '2026-11-27');
      insert into public.company_members values ('00000000-0000-0000-0000-000000000011', '${outsider}', 'admin');`)
    const before = await financialState()
    const save = 'select public.nexo_store_test_destination($1,$2,$3,$4,$5,$6,$7,$8) as saved'
    const read = 'select public.nexo_test_destination_summary($1,$2,$3) as summary'
    const payload = [company, person, admin, 'USDC', 'BASE', '••••1234',
      Buffer.alloc(12, 13).toString('base64'), Buffer.alloc(58, 7).toString('base64')]
    await identity(admin)
    for (const [sql, args] of [
      [save, payload], [read, [company, person, admin]], ['select * from app_private.belo_test_destinations', []],
    ] as const) {
      await db.exec('savepoint denied_destination')
      await expect(db.query(sql, [...args])).rejects.toMatchObject({ code: '42501' })
      await db.exec('rollback to savepoint denied_destination')
    }
    await db.exec('reset role; set local role service_role')
    for (const user of [editor, outsider]) {
      for (const [sql, args] of [
        [save, [company, person, user, ...payload.slice(3)]], [read, [company, person, user]],
      ] as const) {
        await db.exec('savepoint denied_actor')
        await expect(db.query(sql, [...args])).rejects.toMatchObject({ code: '42501' })
        await db.exec('rollback to savepoint denied_actor')
      }
    }
    expect((await db.query(save, [company, person, admin, 'COLt', ...payload.slice(4)])).rows).toEqual([{ saved: false }])
    expect((await db.query(save, ['00000000-0000-0000-0000-000000000011', person, outsider, ...payload.slice(3)])).rows)
      .toEqual([{ saved: false }])
    expect((await db.query(read, [company, person, admin])).rows).toEqual([{ summary: null }])
    expect((await db.query(save, payload)).rows).toEqual([{ saved: true }])
    expect((await db.query(read, [company, person, admin])).rows)
      .toEqual([{ summary: { currency: 'USDC', network: 'BASE', masked: '••••1234' } }])
    await db.exec(`reset role; update public.collaborators set currency = 'EUR' where id = '${person}'; set local role service_role;`)
    expect((await db.query(save, payload)).rows).toEqual([{ saved: false }])
    expect((await db.query(read, [company, person, admin])).rows).toEqual([{ summary: null }])
    await db.exec(`reset role; update public.collaborators set currency = 'USDC', country = 'MX' where id = '${person}'; set local role service_role;`)
    expect((await db.query(save, payload)).rows).toEqual([{ saved: false }])
    expect((await db.query(read, [company, person, admin])).rows).toEqual([{ summary: null }])
    await db.exec('reset role')
    expect(await financialState()).toEqual(before)
  })
  it('expone la fuente de fondos demo sin direcciones utilizables y conserva las reservas', async () => {
    const result = await db.query<{ overview: { funding: unknown; funds: unknown } }>('select public.nexo_overview($1) as overview', [company])
    expect(result.rows[0]!.overview.funding).toEqual({ source: 'simulator', deposits: 'disabled' })
    expect(result.rows[0]!.overview.funds).toEqual([{ currency: 'USDC', balance: '1000', reserved: '700', free: '300' }])
  })

  it('guarda una moneda base de la empresa sin convertir ni mover fondos', async () => {
    await change(`insert into public.funds (company_id, currency, balance) values ('${company}', 'EUR', 20)`)
    const before = await financialState()
    await db.query('select public.nexo_set_base_currency($1,$2)', [company, 'EUR'])
    const result = await db.query<{ preference: string }>("select public.nexo_overview($1)->'company'->>'base_currency' as preference", [company])
    expect(result.rows[0]!.preference).toBe('EUR')
    expect(await financialState()).toEqual(before)
  })

  it('impide cambiar la moneda base desde una sesión sin rol de administrador o de otra empresa', async () => {
    for (const user of [editor, outsider]) {
      await db.exec('savepoint unauthorized_preference')
      await identity(user)
      await expect(db.query('select public.nexo_set_base_currency($1,$2)', [company, 'USDC'])).rejects.toMatchObject({ code: '42501' })
      await db.exec('rollback to savepoint unauthorized_preference')
    }
    const result = await db.query<{ preference: string | null }>("select public.nexo_overview($1)->'company'->>'base_currency' as preference", [company])
    expect(result.rows[0]!.preference).toBeNull()
  })

  it('rechaza como moneda base una moneda sin saldo registrado para la empresa', async () => {
    await db.exec('savepoint invalid_base_currency')
    await expect(db.query('select public.nexo_set_base_currency($1,$2)', [company, 'GBP'])).rejects.toMatchObject({ code: '22023' })
    await db.exec('rollback to savepoint invalid_base_currency')
    const result = await db.query<{ preference: string | null }>("select public.nexo_overview($1)->'company'->>'base_currency' as preference", [company])
    expect(result.rows[0]!.preference).toBeNull()
  })

  it('no registra ni debita una propuesta simulada vencida', async () => {
    const proposal = await prepare()
    await change(`update public.proposals set expires_at = now() - interval '1 second' where id = '${proposal.id}'`)
    const before = await financialState()
    expect(await confirm(proposal)).toEqual({ state: 'stale' })
    expect(await financialState()).toEqual(before)
  })
  it('devuelve el rol de la empresa y no el rol interno de PostgreSQL', async () => {
    const readRole = async () => (await db.query<{ role: string }>(
      "select public.nexo_overview($1)->>'role' as role", [company],
    )).rows[0]!.role
    expect(await readRole()).toBe('admin')
    await db.exec('reset role')
    await identity(editor)
    expect(await readRole()).toBe('member')
  })

  it('debita 300 y conserva 400 hasta el viernes: quedan 700 en cuenta y 300 libres', async () => {
    const proposal = await prepare()
    expect(proposal.terms).toMatchObject({ eligible: true, protected: '400', balance_after: '700', free_after: '300', shortfall: '0' })
    expect((await confirm(proposal)).state).toBe('realized')
    expect(await counts()).toBe(1)
  })

  it('bloquea 650 y explica un faltante de 50 sin registrar operación', async () => {
    await change(`update public.commitments set amount = 650 where id = '${payment}';`)
    const proposal = await prepare()
    expect(proposal.terms).toMatchObject({ balance: '1000', eligible: false, balance_after: '350', free_after: '-50', shortfall: '50' })
    const before = await financialState()
    expect((await confirm(proposal)).state).toBe('blocked')
    expect(await financialState()).toEqual(before)
  })

  it('devuelve la misma operación tras una doble confirmación', async () => {
    const proposal = await prepare()
    const first = await confirm(proposal)
    expect(first).toMatchObject({ state: 'realized', reference: expect.stringMatching(/^DEMO-/) })
    expect(await confirm(proposal)).toEqual(first)
    expect(await counts()).toBe(1)
  })

  it('rechaza la confirmación si las reservas ya no están cubiertas', async () => {
    const proposal = await prepare()
    await change(`update public.funds set balance = 600 where company_id = '${company}';`)
    const before = await financialState()
    expect((await confirm(proposal)).state).toBe('stale')
    expect(await financialState()).toEqual(before)
  })

  it('no reenvía ni duplica un pago en conciliación aunque se prepare otra propuesta', async () => {
    await change(`update public.commitments set simulation = 'uncertain' where id = '${payment}';`)
    const proposal = await prepare()
    const result = await confirm(proposal)
    expect(result.state).toBe('reconciling')
    expect(await reconcile(result)).toEqual(result)
    expect(await confirm(proposal)).toEqual(result)
    expect(await confirm(await prepare())).toEqual(result)
    expect(await counts()).toBe(1)
    const balance = await db.query<{ balance: string }>('select balance::text from public.funds')
    expect(balance.rows[0]!.balance).toMatch(/^1000(?:\.0+)?$/)
  })

  it('liquida solo una vez al recibir éxito confirmado de la simulación', async () => {
    await change(`update public.commitments set simulation = 'uncertain' where id = '${payment}';
      insert into app_private.demo_resolution_schedule values ('${payment}', 'realized', interval '1 minute');`)
    const proposal = await prepare()
    const uncertain = await confirm(proposal)
    expect(await reconcile(uncertain)).toEqual(uncertain)
    await change(`update public.operations set approved_at = now() - interval '2 minutes' where id = '${uncertain.id}';`)
    const realized = await reconcile(uncertain)
    expect(realized).toMatchObject({ id: uncertain.id, state: 'realized', reference: 'DEMO-' + uncertain.id })
    expect(await reconcile(uncertain)).toEqual(realized)
    expect(await confirm(proposal)).toEqual(realized)
    expect(await counts()).toBe(1)
    expect((await db.query('select trim_scale(balance)::text as balance from public.funds')).rows).toEqual([{ balance: '700' }])
  })

  it('restaura el compromiso pendiente si el simulador confirma el fallo y no debita', async () => {
    await change(`update public.commitments set simulation = 'uncertain' where id = '${payment}';
      insert into app_private.demo_resolution_schedule values ('${payment}', 'failed', interval '0');`)
    const proposal = await prepare()
    const uncertain = await confirm(proposal)
    const failed = await reconcile(uncertain)
    expect(failed).toMatchObject({ id: uncertain.id, state: 'failed', reference: null })
    expect(await reconcile(uncertain)).toEqual(failed)
    expect(await confirm(proposal)).toEqual(failed)
    expect(await counts()).toBe(1)
    expect((await db.query('select state from public.commitments where id = $1', [payment])).rows).toEqual([{ state: 'pending' }])
    expect((await db.query('select trim_scale(balance)::text as balance from public.funds')).rows).toEqual([{ balance: '1000' }])
  })

  it('no permite al miembro alterar la conciliación de un pago', async () => {
    await change(`update public.commitments set simulation = 'uncertain' where id = '${payment}';`)
    const uncertain = await confirm(await prepare())
    const before = await financialState()
    await db.exec('savepoint reconcile_auth; reset role;')
    await identity(editor)
    await expect(reconcile(uncertain)).rejects.toThrow(/Permiso insuficiente/)
    await db.exec('rollback to savepoint reconcile_auth; reset role;')
    await identity(admin)
    expect(await financialState()).toEqual(before)
  })

  it('excluye otros compromisos que vencen después del corte', async () => {
    await change(`update public.commitments set due_date = '2026-11-28' where id = '${protectedPayment}';`)
    expect((await prepare()).terms).toMatchObject({ protected: '0', free_after: '700' })
  })

  it('no permite a un miembro confirmar y no expone datos a otra empresa', async () => {
    const proposal = await prepare()
    const before = await financialState()
    await db.exec('savepoint auth_check; reset role;')
    await identity(editor)
    await expect(confirm(proposal)).rejects.toThrow(/Permiso insuficiente/)
    await db.exec('rollback to savepoint auth_check; reset role;')
    await identity(outsider)
    expect((await db.query('select id from public.commitments')).rows).toEqual([])
    expect(await counts()).toBe(0)
    await db.exec('reset role')
    await identity(admin)
    expect(await financialState()).toEqual(before)
  })
})
