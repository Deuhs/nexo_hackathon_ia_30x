import { addDays } from './presentation'

export type PayoutInstruction = { dueThrough: string; protectThrough: string | null }

export function parsePayoutInstruction(raw: string, today: string): PayoutInstruction | null {
  const normalized = raw.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
    .replace(/^[¿¡]/, '').replace(/[.?!]+$/, '').replace(/\s+/g, ' ')
  const day = new Date(today + 'T12:00:00Z').getUTCDay()
  if (!Number.isInteger(day)) return null
  const friday = addDays(today, (5 - day + 7) % 7)
  if (/^prepara (?:los )?pagos de hoy(?: y deja cubiertos los del viernes)?$/.test(normalized)) {
    return { dueThrough: today, protectThrough: normalized.endsWith('del viernes') ? friday : null }
  }
  const query = /^(?:revisa|lista|muestra) (?:los )?pagos (?:de |del )(hoy|manana|viernes)$/.exec(normalized) ??
    /^que pagos vencen (?:el )?(hoy|manana|viernes)$/.exec(normalized)
  if (!query) return null
  return { dueThrough: query[1] === 'manana' ? addDays(today, 1) : query[1] === 'viernes' ? friday : today, protectThrough: null }
}
