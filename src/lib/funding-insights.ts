const decimal = /^\d{1,30}(?:\.\d{1,18})?$/
const factor = 10n ** 18n

function fixed(value: string) {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole + fraction.padEnd(18, '0'))
}

function day(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN
  const timestamp = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : NaN
}

export function estimateYield(balance: string, annualRate: string | null, decimals: number, today: string, until: string) {
  const days = (day(until) - day(today)) / 86_400_000
  if (!annualRate || !decimal.test(balance) || !decimal.test(annualRate) ||
      !Number.isInteger(decimals) || decimals < 0 || decimals > 18 || !Number.isSafeInteger(days) || days < 0) return null
  const scale = 10n ** BigInt(decimals)
  // Simple annual-rate illustration (365 days); round down to the account precision.
  const value = fixed(balance) * fixed(annualRate) * BigInt(days) * scale / (factor * factor * 36_500n)
  const fraction = (value % scale).toString().padStart(decimals, '0').replace(/0+$/, '')
  return { amount: (value / scale).toString() + (fraction ? '.' + fraction : ''), days }
}

export type MarketReference = { pair: string; bid: string; ask: string; observedAt: string }

export async function loadMarketReference(pair: string, fetcher = fetch, now = () => new Date()): Promise<MarketReference | null> {
  try {
    const response = await fetcher('https://api.belo.app/public/price', {
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null
    const data: unknown = await response.json()
    if (!Array.isArray(data) || data.length > 1024) return null
    const rows = data.filter(row => row?.pairCode === pair)
    if (rows.length !== 1) return null
    const { bid, ask } = rows[0]
    if (typeof bid !== 'string' || typeof ask !== 'string' || !decimal.test(bid) || !decimal.test(ask) ||
        fixed(bid) === 0n || fixed(ask) < fixed(bid)) return null
    return { pair, bid, ask, observedAt: now().toISOString() }
  } catch { return null }
}
