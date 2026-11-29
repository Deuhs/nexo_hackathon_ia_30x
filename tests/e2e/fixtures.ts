import { addDays, dateKey } from '../../src/lib/presentation'
import type { Overview, Terms } from '../../src/lib/model'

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
