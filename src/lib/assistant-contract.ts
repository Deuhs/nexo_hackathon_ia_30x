export const intents = ['list_due', 'review_payments', 'suggest_cutoff', 'explain_payment', 'clarify', 'unsupported'] as const
export const needs = ['date', 'payment', 'request'] as const
export const messageLimit = 600
export type AssistantDecision = {
  intent: typeof intents[number]
  due_from: string | null
  due_through: string | null
  protect_through: string | null
  person_ref: string | null
  currency: string | null
  needs: typeof needs[number] | null
}
export type AssistantRequest = {
  version: 1
  request_id: string
  message: string
  calendar: { time_zone: string; today: string; tomorrow: string; friday: string }
  context: {
    previous: AssistantDecision | null
    has_selected_payment: boolean
    person_refs: string[]
    currencies: string[]
  }
}
export type AssistantResponse = AssistantDecision & Pick<AssistantRequest, 'version' | 'request_id'>

const decisionKeys = ['intent', 'due_from', 'due_through', 'protect_through', 'person_ref', 'currency', 'needs']
const ref = /^P[1-9]\d{0,2}$/
const currency = /^[A-Z]{3,6}$/
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function exact(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T12:00:00Z')
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value
}

export function assistantCalendar(today: string, time_zone: string): AssistantRequest['calendar'] {
  const date = new Date(today + 'T12:00:00Z')
  const day = (offset: number) => new Date(+date + offset * 86_400_000).toISOString().slice(0, 10)
  return { time_zone, today, tomorrow: day(1), friday: day((5 - date.getUTCDay() + 7) % 7) }
}

export function containsSensitiveText(value: string) {
  return /(?:\b(?:https?:\/\/|www\.)|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b0x[\da-f]{16,}\b|\b(?:sk-[\w-]{12,}|eyJ[\w-]{10,}\.[\w-]{10,})|\b(?:\d[ -]?){12,}\d\b)/i.test(value)
}

function uniqueStrings(value: unknown, pattern: RegExp, max: number): value is string[] {
  return Array.isArray(value) && value.length <= max && new Set(value).size === value.length
    && value.every(item => typeof item === 'string' && pattern.test(item))
}

function isDecision(value: unknown, context: AssistantRequest['context'], previous = false): value is AssistantDecision {
  if (!exact(value, decisionKeys) || !intents.includes(value.intent as AssistantDecision['intent'])) return false
  const { intent, due_from, due_through, protect_through, person_ref, currency: code, needs: need } = value
  if (!(due_from === null || isDateKey(due_from)) || !(due_through === null || isDateKey(due_through))
    || !(protect_through === null || isDateKey(protect_through))
    || !(person_ref === null || (typeof person_ref === 'string' && context.person_refs.includes(person_ref)))
    || !(code === null || (typeof code === 'string' && context.currencies.includes(code)))
    || (due_from !== null && (due_through === null || due_from > due_through))) return false
  if (intent === 'list_due' || intent === 'review_payments') {
    return !!due_through && (intent === 'review_payments' || protect_through === null) && need === null
  }
  if (due_from !== null || due_through !== null || person_ref !== null || code !== null) return false
  if (intent === 'suggest_cutoff') return protect_through !== null && need === null
  if (protect_through !== null) return false
  if (intent === 'explain_payment') return (previous || context.has_selected_payment) && need === null
  if (intent === 'clarify') return needs.includes(need as typeof needs[number])
  return need === null
}

export function isAssistantRequest(value: unknown): value is AssistantRequest {
  if (!exact(value, ['version', 'request_id', 'message', 'calendar', 'context']) || value.version !== 1
    || typeof value.request_id !== 'string' || !uuid.test(value.request_id)
    || typeof value.message !== 'string' || !value.message.trim() || value.message.length > messageLimit
    || containsSensitiveText(value.message)) return false
  const { calendar, context } = value
  if (!exact(calendar, ['time_zone', 'today', 'tomorrow', 'friday']) || !isDateKey(calendar.today)
    || typeof calendar.time_zone !== 'string' || !/^[A-Za-z0-9_+/-]{1,64}$/.test(calendar.time_zone)) return false
  const expected = assistantCalendar(calendar.today, calendar.time_zone)
  if (calendar.tomorrow !== expected.tomorrow || calendar.friday !== expected.friday) return false
  if (!exact(context, ['previous', 'has_selected_payment', 'person_refs', 'currencies'])
    || typeof context.has_selected_payment !== 'boolean'
    || !uniqueStrings(context.person_refs, ref, 32) || !uniqueStrings(context.currencies, currency, 12)) return false
  return context.previous === null || isDecision(context.previous, context as AssistantRequest['context'], true)
}

export function isAssistantResponse(value: unknown, request: AssistantRequest): value is AssistantResponse {
  if (!exact(value, ['version', 'request_id', ...decisionKeys]) || value.version !== 1 || value.request_id !== request.request_id) return false
  const { version: _version, request_id: _id, ...decision } = value
  return isDecision(decision, request.context)
}
