export const demoBalance = '1000'
export const demoProtected = '400'
const lifetimeMs = 5 * 60_000

export type Scenario = 'direct' | 'shortfall' | 'conversion'
type Step = 'initial' | 'ready' | 'expired' | 'reconciling' | 'realized'
type Journey = {
  scenario: Scenario
  step: Step
  expiresAt: number | null
  operation: { id: string; createdAt: number } | null
}
type Action =
  | { type: 'select'; scenario: Scenario }
  | { type: 'quote' | 'confirm'; now: number }
  | { type: 'expire'; expiresAt: number }
  | { type: 'reconcile' | 'reset' }

export const initialJourney: Journey = { scenario: 'direct', step: 'initial', expiresAt: null, operation: null }

// An isolated teaching example: these inputs and results are never sent to a payment API.
export function quoteTerms(scenario: Scenario) {
  const debit = scenario === 'shortfall' ? 650n : 300n
  const fee = scenario === 'conversion' ? 2n : 0n
  const rate = scenario === 'conversion' ? 4000n : 1n
  const balanceAfter = BigInt(demoBalance) - debit
  const free = balanceAfter - BigInt(demoProtected)
  return {
    debit: String(debit), fee: String(fee), rate: String(rate),
    receive: String((debit - fee) * rate), receiveCurrency: scenario === 'conversion' ? 'COP' : 'USDC',
    balanceAfter: String(balanceAfter), freeAfter: String(free < 0n ? 0n : free),
    shortfall: String(free < 0n ? -free : 0n),
  }
}

export function journeyReducer(state: Journey, action: Action): Journey {
  switch (action.type) {
    case 'select':
      return state.step === 'reconciling' || action.scenario === state.scenario
        ? state : { ...initialJourney, scenario: action.scenario }
    case 'quote':
      return state.operation ? state : { ...state, step: 'ready', expiresAt: action.now + lifetimeMs }
    case 'confirm':
      if (state.step !== 'ready' || state.expiresAt === null) return state
      if (action.now >= state.expiresAt) return { ...state, step: 'expired' }
      if (quoteTerms(state.scenario).shortfall !== '0') return state
      return { ...state, step: 'reconciling', operation: { id: 'DEMO-' + action.now, createdAt: action.now } }
    case 'expire':
      return state.step === 'ready' && state.expiresAt === action.expiresAt ? { ...state, step: 'expired' } : state
    case 'reconcile':
      return state.step === 'reconciling' ? { ...state, step: 'realized' } : state
    case 'reset':
      return state.step === 'reconciling' ? state : initialJourney
  }
}
