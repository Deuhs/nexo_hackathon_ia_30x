import { assistantCalendar, assistantSummaries, dialogueLimit, historyLimit, isAssistantHistoryText, type AssistantDecision, type AssistantRequestV2, type DialogueEntry } from './assistant-contract'
import type { Commitment, Overview, Terms } from './model'

export type PaymentPreview = Omit<Terms, 'recipient' | 'destination' | 'balance'>
export type AssistantReferences = ReadonlyMap<string, readonly string[]>
export type PreviousTurn = { decision: AssistantDecision; references: AssistantReferences }
export type AssistantMemory = { history: DialogueEntry[]; references: AssistantReferences }

const vowels: Record<string, string> = { a: '[aáàä]', e: '[eéèë]', i: '[iíìï]', o: '[oóòö]', u: '[uúùü]' }
const normalize = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase().replace(/[áàäéèëíìïóòöúùü]/g, char =>
  char.normalize('NFD').charAt(0))
const namePattern = (name: string) => [...name].map(char =>
  vowels[char] ?? (char === ' ' ? '\\s+' : char.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&'))).join('')

export function buildAssistantTurn(
  overview: Overview, message: string, id: string, previous: PreviousTurn | null, selectedId: string | null,
  memory?: AssistantMemory,
) {
  const byName = new Map<string, Set<string>>()
  const available = new Set(overview.collaborators.map(person => person.id))
  for (const person of overview.collaborators) {
    const full = normalize(person.name)
    for (const name of [full, full.split(' ')[0] ?? '']) {
      if (name.length < 3) continue
      const ids = byName.get(name) ?? new Set<string>()
      ids.add(person.id)
      byName.set(name, ids)
    }
  }
  const references = new Map<string, readonly string[]>()
  const history = memory?.history ?? []
  const mentioned = new Set(history.flatMap(entry => entry.text.match(/\bP[1-9]\d{0,2}\b/g) ?? []))
  for (const [alias, ids] of memory?.references ?? []) {
    const current = ids.filter(person => available.has(person))
    if (mentioned.has(alias) && current.length) references.set(alias, current)
  }
  const remembered = previous?.decision
  if (remembered?.person_ref) {
    const ids = previous?.references.get(remembered.person_ref)?.filter(person => available.has(person))
    if (ids?.length) references.set(remembered.person_ref, ids)
  }
  const names = [...byName.keys()].sort((a, b) => b.length - a.length)
  const pattern = names.length ? new RegExp('(?<![\\p{L}\\p{N}])(?:' + names.map(namePattern).join('|') + ')(?![\\p{L}\\p{N}])', 'giu') : null
  let counter = 1
  const masked = pattern ? message.normalize('NFC').replace(pattern, (name) => {
    const ids = [...(byName.get(normalize(name)) ?? [])].sort()
    if (!ids.length) return 'colaborador'
    const prior = [...references.entries()].find(([, earlier]) => earlier.length === ids.length && earlier.every((id, i) => id === ids[i]))
    if (prior) return prior[0]
    while (references.has('P' + counter) || mentioned.has('P' + counter)) counter++
    if (references.size >= 32) return 'colaborador'
    const alias = 'P' + counter++
    references.set(alias, ids)
    return alias
  }) : message
  const currencies = [...new Set(overview.commitments.filter(item => item.state === 'pending')
    .map(item => item.receive_currency ?? item.currency).filter(code => /^[A-Z]{3,6}$/.test(code)))].slice(0, 12)
  const request: AssistantRequestV2 = {
    version: 2, request_id: id, message: masked.trim(), calendar: assistantCalendar(overview.today, overview.company.time_zone),
    context: {
      previous: remembered && (!remembered.person_ref || references.has(remembered.person_ref))
        && (!remembered.currency || currencies.includes(remembered.currency)) ? remembered : null,
      has_selected_payment: overview.commitments.some(item => item.id === selectedId && item.state === 'pending'),
      person_refs: [...references.keys()], currencies, history,
    },
  }
  return { request, references }
}

export function rememberAssistantTurn(turn: ReturnType<typeof buildAssistantTurn>, response: string): AssistantMemory {
  const text = turn.request.message.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()
  const shortened = text.length <= dialogueLimit ? text
    : text.slice(0, dialogueLimit - 1).replace(/\s+\S*$/, '') + '…'
  const history: DialogueEntry[] = [...turn.request.context.history,
    { role: 'user', text: shortened },
    { role: 'assistant', text: isAssistantHistoryText(response) ? response : assistantSummaries.generic },
  ]
  return { history: history.slice(-historyLimit), references: turn.references }
}

export function findAssistantPayments(data: Overview, decision: AssistantDecision, references: AssistantReferences): Commitment[] {
  const { due_through, due_from, person_ref, currency } = decision
  if (!due_through) return []
  const people = person_ref ? references.get(person_ref) : null
  if (person_ref && !people) return []
  return data.commitments.filter(item => item.state === 'pending'
    && item.due_date <= due_through && (!due_from || item.due_date >= due_from)
    && (!people || people.includes(item.collaborator_id))
    && (!currency || (item.receive_currency ?? item.currency) === currency))
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id.localeCompare(b.id))
}
