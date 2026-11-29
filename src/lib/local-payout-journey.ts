import { localCurrencies } from './currency-catalog'

export const localPayouts = [
  { id: 'co', group: 'project', name: 'Alicia', country: 'Colombia', currency: localCurrencies.CO, rate: 4000n, destination: 'Demo ••84' },
  { id: 'br', group: 'project', name: 'Bruna', country: 'Brasil', currency: localCurrencies.BR, rate: 5n, destination: 'Demo ••81' },
  { id: 'mx', group: 'payroll', name: 'Diego', country: 'México', currency: localCurrencies.MX, rate: 20n, destination: 'Demo ••52' },
  { id: 'cl', group: 'payroll', name: 'Camila', country: 'Chile', currency: localCurrencies.CL, rate: 900n, destination: 'Demo ••56' },
  { id: 'ar', group: 'payroll', name: 'Lucía', country: 'Argentina', currency: localCurrencies.AR, rate: 1000n, destination: 'Demo ••54' },
] as const
export type LocalPayout = (typeof localPayouts)[number]
type PayoutId = LocalPayout['id']
type Receipt = { reference: string; status: 'reconciling' | 'realized' }
const fee = 1n
export const localDemoDeposit = 1000n
const protectedUsdc = 400n
const principal = 100n
const debit = principal + fee

export const localReceive = (payout: LocalPayout) => principal * payout.rate
type LocalQuote = {
  id: PayoutId; debit: bigint; fee: bigint; balanceAfter: bigint; freeAfter: bigint
  protectedAfter: bigint; expiresAt: number
}
export type LocalTour = {
  deposit: 'idle' | 'pending' | 'confirmed'
  operations: Partial<Record<PayoutId, Receipt>>
  quote: LocalQuote | null
  notice: 'expired' | 'changed' | null
}
export type LocalTourAction =
  | { type: 'deposit-start' | 'deposit-confirm' | 'reset' }
  | { type: 'quote'; id: PayoutId; now: number }
  | { type: 'confirm'; now: number }
  | { type: 'expire'; expiresAt: number }
  | { type: 'reconcile'; id: PayoutId }

export const initialLocalTour: LocalTour = { deposit: 'idle', operations: {}, quote: null, notice: null }

export function tourBalances(state: LocalTour) {
  if (state.deposit !== 'confirmed') return { balance: 0n, reserved: 0n, free: 0n }
  const realized = BigInt(localPayouts.filter(payout => state.operations[payout.id]?.status === 'realized').length)
  const balance = localDemoDeposit - realized * debit
  const reserved = protectedUsdc + (BigInt(localPayouts.length) - realized) * debit
  return { balance, reserved, free: balance - reserved }
}

export function localTourReducer(state: LocalTour, action: LocalTourAction): LocalTour {
  switch (action.type) {
    case 'deposit-start':
      return state.deposit === 'idle' ? { ...state, deposit: 'pending' } : state
    case 'deposit-confirm':
      return state.deposit === 'pending' ? { ...state, deposit: 'confirmed' } : state
    case 'quote': {
      if (state.deposit !== 'confirmed' || state.operations[action.id]) return state
      const { balance, reserved, free } = tourBalances(state)
      if (free < 0n) return state
      return { ...state, notice: null, quote: { id: action.id, fee, debit, balanceAfter: balance - debit, freeAfter: free,
        protectedAfter: reserved - debit, expiresAt: action.now + 5 * 60_000 } }
    }
    case 'confirm': {
      const quote = state.quote
      if (!quote || state.operations[quote.id]) return state
      if (action.now >= quote.expiresAt) return { ...state, quote: null, notice: 'expired' }
      const { balance, reserved } = tourBalances(state)
      if (balance - debit !== quote.balanceAfter || reserved - debit !== quote.protectedAfter)
        return { ...state, quote: null, notice: 'changed' }
      const receipt: Receipt = { reference: 'DEMO-LOCAL-' + quote.id.toUpperCase(),
        status: quote.id === 'br' ? 'reconciling' : 'realized' }
      return { ...state, quote: null, operations: { ...state.operations, [quote.id]: receipt } }
    }
    case 'expire':
      return state.quote?.expiresAt === action.expiresAt ? { ...state, quote: null, notice: 'expired' } : state
    case 'reconcile': {
      const receipt = state.operations[action.id]
      return receipt?.status === 'reconciling' ? { ...state,
        operations: { ...state.operations, [action.id]: { ...receipt, status: 'realized' } } } : state
    }
    case 'reset':
      return initialLocalTour
  }
}
