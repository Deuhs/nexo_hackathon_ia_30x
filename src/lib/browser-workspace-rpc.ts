import type { PGlite } from '@electric-sql/pglite'
import type { Overview } from './model'

export type WorkspaceClient = {
  overview: (companyId?: string) => Promise<Overview>
  call: <T>(name: string, args: Record<string, unknown>) => Promise<T>
}
const companyId = '40000000-0000-4000-8000-000000000010'
const signatures = {
  nexo_overview: [],
  nexo_demo_deposits: [],
  nexo_demo_deposit: [['p_deposit_id', 'uuid'], ['p_confirm', 'boolean']],
  nexo_record_usdc_deposit: [['p_deposit_id', 'uuid'], ['p_amount', 'text'], ['p_confirm', 'boolean']],
  nexo_prepare: [['p_commitment_id', 'uuid']],
  nexo_assistant_preview: [['p_commitment_id', 'uuid'], ['p_protect_through', 'date']],
  nexo_confirm: [['p_proposal_id', 'uuid']],
  nexo_reconcile: [['p_operation_id', 'uuid']],
  nexo_decide: [['p_proposal_id', 'uuid'], ['p_decision', 'text']],
  nexo_set_cutoff: [['p_cutoff', 'date']],
  nexo_set_base_currency: [['p_currency', 'text']],
  nexo_add_collaborator: [['p_name', 'text'], ['p_country', 'text'], ['p_currency', 'text'], ['p_demo_suffix', 'text']],
  nexo_add_project: [['p_name', 'text'], ['p_kind', 'text'], ['p_period', 'text'], ['p_commitments', 'jsonb']],
  nexo_add_commitments: [['p_project_id', 'uuid'], ['p_commitments', 'jsonb']],
} as const

export function workspaceClient(db: Pick<PGlite, 'query'>): WorkspaceClient {
  async function call<T>(name: string, args: Record<string, unknown>) {
    if (!Object.hasOwn(signatures, name)) throw new Error('Acción no disponible en este espacio.')
    const signature = signatures[name as keyof typeof signatures]
    const params = [args.p_company_id ?? companyId, ...signature.map(([key, type]) =>
      type === 'jsonb' ? JSON.stringify(args[key]) ?? null : args[key] ?? null)]
    const casts = ['$1::uuid', ...signature.map(([, type], position) => '$' + (position + 2) + '::' + type)]
    // Names/types come only from the allowlist above. All user values are SQL parameters.
    const result = await db.query<{ item: T }>('select public.' + name + '(' + casts.join(',') + ') as item', params)
    return result.rows[0]!.item
  }
  return { call, overview: id => call<Overview>('nexo_overview', { p_company_id: id ?? companyId }) }
}
