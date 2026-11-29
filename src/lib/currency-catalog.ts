type Currency = { code: string; name: string; kind: 'fiat' | 'stablecoin'; icon?: string }

const entries: Currency[] = [
  { code: 'USDC', name: 'USD Coin', kind: 'stablecoin', icon: '/currencies/usdc.svg' },
  { code: 'USD', name: 'Dólar estadounidense', kind: 'fiat' },
  { code: 'COP', name: 'Peso colombiano', kind: 'fiat' },
  { code: 'BRL', name: 'Real brasileño', kind: 'fiat' },
  { code: 'MXN', name: 'Peso mexicano', kind: 'fiat' },
  { code: 'CLP', name: 'Peso chileno', kind: 'fiat' },
  { code: 'ARS', name: 'Peso argentino', kind: 'fiat' },
  { code: 'EUR', name: 'Euro', kind: 'fiat' },
  { code: 'COLt', name: 'Stablecoin del peso colombiano', kind: 'stablecoin' },
  { code: 'BRAt', name: 'Stablecoin del real brasileño', kind: 'stablecoin' },
  { code: 'MEXt', name: 'Stablecoin del peso mexicano', kind: 'stablecoin' },
  { code: 'CHLt', name: 'Stablecoin del peso chileno', kind: 'stablecoin' },
  { code: 'ARGt', name: 'Stablecoin del peso argentino', kind: 'stablecoin' },
  { code: 'USDT', name: 'Tether USD', kind: 'stablecoin' },
]
const byCode = new Map(entries.map(entry => [entry.code.toUpperCase(), entry]))
export const getCurrency = (code: string) => byCode.get(code.toUpperCase())
export const localCurrencies = { CO: 'COP', BR: 'BRL', MX: 'MXN', CL: 'CLP', AR: 'ARS' } as const
export type LocalCurrency = (typeof localCurrencies)[keyof typeof localCurrencies]
export const localCurrencyFor = (country: string): LocalCurrency | undefined =>
  Object.hasOwn(localCurrencies, country.toUpperCase()) ? localCurrencies[country.toUpperCase() as keyof typeof localCurrencies] : undefined
export const isLocalCurrency = (code: string): code is LocalCurrency =>
  (Object.values(localCurrencies) as string[]).includes(code)
