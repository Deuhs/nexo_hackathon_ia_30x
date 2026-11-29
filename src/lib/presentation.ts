export const companyTimeZone = 'America/Bogota'

export function displayDestination(destination: string) {
  return destination.replace(/^Demo /, '')
}

export function dateKey(date = new Date(), timeZone = companyTimeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value
  return [part('year'), part('month'), part('day')].join('-')
}

export function addDays(date: string, days: number) {
  const utc = new Date(date + 'T12:00:00Z')
  utc.setUTCDate(utc.getUTCDate() + days)
  return utc.toISOString().slice(0, 10)
}

export function displayDate(date: string) {
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(date + 'T12:00:00Z'))
}

export function displayAmount(decimal: string, currency = 'USDC') {
  const [integer = '0', fraction = ''] = decimal.split('.')
  const grouped = (integer === '-0' ? '−' : '') + new Intl.NumberFormat('es-CO').format(BigInt(integer))
  return [grouped + (fraction.replace(/0+$/, '') ? ',' + fraction.replace(/0+$/, '') : ''), currency].join(' ')
}
