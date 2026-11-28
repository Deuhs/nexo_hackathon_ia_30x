import { addDays } from './presentation'

export type PayoutInstruction = { dueThrough: string; protectThrough: string | null }

export function parsePayoutInstruction(raw: string, today: string): PayoutInstruction | null {
  const normalized = raw.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
    .replace(/[.!]+$/, '').replace(/\s+/g, ' ')
  if (!/^prepara (?:los )?pagos de hoy(?: y deja cubiertos los del viernes)?$/.test(normalized)) return null
  const includesProtection = normalized.endsWith('del viernes')
  const day = new Date(today + 'T12:00:00Z').getUTCDay()
  const nextFriday = includesProtection ? addDays(today, (5 - day + 7) % 7) : null
  return { dueThrough: today, protectThrough: nextFriday }
}
