import { addDays, dateKey } from './presentation'

export type Company = { id: string; name: string; time_zone: string; cutoff: string; base_currency?: string | null }
export type Project = { id: string; name: string; kind: 'project' | 'payroll'; period: string | null }
export type Collaborator = { id: string; name: string; country: string; currency: string; destination: string }
export type CommitmentInput = {
  collaborator_id: string; concept: string; due_date: string; amount: string; currency: string
  receive_currency?: string | null; receive_amount?: string | null
}
export type Commitment = CommitmentInput & { id: string; project_id: string; state: 'pending' | 'realized' | 'reconciling' }
export type Funds = { currency: string; balance: string; reserved: string; free: string }
export type Terms = {
  recipient: string; destination: string; currency: string; debit: string | null; receive: string; fee: string | null;
  receive_currency?: string; fee_currency?: string; rate?: string | null;
  debit_cap?: string; block_reason?: 'route' | 'cap' | null
  route: string | null; cutoff: string; balance: string | null; protected: string; balance_after: string | null;
  free_after: string | null; shortfall: string | null; eligible: boolean
}
export type Proposal = {
  id: string; commitment_id: string; state: 'ready' | 'blocked' | 'deferred' | 'rejected' | 'stale' | 'confirmed';
  terms: Terms; created_at: string; expires_at: string;
}
export type Operation = {
  id: string; proposal_id: string; commitment_id: string; approved_by: string; approved_at: string;
  state: 'realized' | 'failed' | 'reconciling'; terms: Terms; reference: string | null
}
export type Overview = {
  company: Company; role: 'admin' | 'member'; today: string; funds: Funds[]; projects: Project[];
  funding?: { source: 'simulator'; deposits: 'disabled' };
  collaborators: Collaborator[]; commitments: Commitment[]; proposals: Proposal[]; operations: Operation[]
}

export const stateLabel: Record<Proposal['state'] | Operation['state'] | Commitment['state'], string> = {
  ready: 'Lista para revisar', blocked: 'Bloqueada', stale: 'Revisión necesaria',
  deferred: 'Aplazada', rejected: 'Rechazada', confirmed: 'Confirmada',
  pending: 'Pendiente', realized: 'Realizado', failed: 'Fallido', reconciling: 'En conciliación',
}

const today = dateKey()
const cutoff = addDays(today, 5)
const demoTerms: Terms = {
  recipient: 'Alicia Mora', destination: 'Demo ••74', currency: 'USDC', debit: '300', receive: '300', fee: '0',
  route: 'USDC · Demo', cutoff, balance: '1000', protected: '400', balance_after: '700', free_after: '300',
  shortfall: '0', eligible: true,
}
export const demo: Overview = {
  company: { id: 'demo', name: 'Estudio Norte', time_zone: 'America/Bogota', cutoff },
  role: 'member',
  today,
  funds: [{ currency: 'USDC', balance: '1000', reserved: '700', free: '300' }],
  funding: { source: 'simulator', deposits: 'disabled' },
  projects: [{ id: 'editorial', name: 'Sitio editorial', kind: 'project', period: null }],
  collaborators: [
    { id: 'alicia', name: 'Alicia Mora', country: 'CO', currency: 'USDC', destination: 'Demo ••74' },
    { id: 'mateo', name: 'Mateo Ruiz', country: 'CO', currency: 'USDC', destination: 'Demo ••19' },
  ],
  commitments: [
    { id: 'advance', project_id: 'editorial', collaborator_id: 'alicia', concept: 'Anticipo · Identidad visual', amount: '300', currency: 'USDC', due_date: today, state: 'pending' },
    { id: 'final', project_id: 'editorial', collaborator_id: 'mateo', concept: 'Saldo final · Sitio editorial', amount: '400', currency: 'USDC', due_date: cutoff, state: 'pending' },
  ],
  proposals: [{
    id: 'sample', commitment_id: 'advance', state: 'ready', terms: demoTerms,
    created_at: `${today}T12:00:00Z`, expires_at: `${addDays(today, 1)}T12:00:00Z`,
  }],
  operations: [],
}
