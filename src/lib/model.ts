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
