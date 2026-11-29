import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowUp, MessageCircle, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { assistantSummaries, containsSensitiveText, dialogueReplies, isAssistantRequest, isAssistantResponse, messageLimit } from '@/lib/assistant-contract'
import { buildAssistantTurn, findAssistantPayments, rememberAssistantTurn, type AssistantMemory, type PaymentPreview, type PreviousTurn } from '@/lib/assistant-context'
import type { Commitment, Overview, Proposal } from '@/lib/model'
import { displayAmount, displayDate } from '@/lib/presentation'
import type { Mutate } from './projects'

type RelayState = 'checking' | 'ready' | 'locked' | 'disabled' | 'unavailable'
type Message = { role: 'user' | 'assistant'; text: string }
type Result = { items: Commitment[]; protectThrough: string | null; selectedId: string | null; preview: PaymentPreview | null }

const api = '/api/assistant/'
const initialMessage: Message = {
  role: 'assistant', text: 'Hola. Puedo ayudarte a revisar vencimientos y entender cuánto quedaría disponible después de un pago.',
}
const manualHelp = 'Puedes reintentar o preparar los pagos manualmente.'
const questions = {
  date: dialogueReplies.ask_day_or_cutoff.text,
  payment: dialogueReplies.ask_payment.text,
  request: dialogueReplies.ask_request.text,
}

function explain(preview: PaymentPreview | null) {
  if (!preview) return 'No pude verificar los importes para ese pago.'
  if (preview.block_reason === 'route' || !preview.route) return 'No hay una ruta simulada disponible para este pago.'
  if (preview.block_reason === 'cap') return 'El débito supera el tope configurado para este pago.'
  if (preview.shortfall && preview.shortfall !== '0') {
    return 'Faltan ' + displayAmount(preview.shortfall, preview.currency) + ' para cubrir el pago y la reserva. No se ha realizado ningún pago.'
  }
  if (preview.free_after === null || !preview.eligible) return 'No puedo confirmar que este pago se pueda preparar con los datos disponibles.'
  return 'Con el corte del ' + displayDate(preview.cutoff) + ' quedarían ' + displayAmount(preview.free_after, preview.currency)
    + ' libres. No se ha realizado ningún pago.'
}

export function PaymentAssistant({ data, readOverview, readPreview, mutate, unknown, suspended }: {
  data: Overview; readOverview: () => Promise<Overview>
  readPreview: (id: string, cutoff: string | null) => Promise<PaymentPreview | null>
  mutate?: Mutate; unknown: boolean; suspended: boolean
}) {
  const [open, setOpen] = useState(false)
  const [relay, setRelay] = useState<RelayState>('checking')
  const [thread, setThread] = useState<Message[]>([initialMessage])
  const [result, setResult] = useState<Result | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [unlockCode, setUnlockCode] = useState('')
  const previous = useRef<PreviousTurn | null>(null)
  const memory = useRef<AssistantMemory | undefined>(undefined)
  const active = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const selected = data.commitments.find(item => item.id === result?.selectedId && item.state === 'pending')
  const protection = result?.protectThrough && result.protectThrough > data.company.cutoff ? result.protectThrough : null

  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (!open || suspended) return
    const controller = new AbortController()
    void fetch(api + 'status', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error()
      const status: unknown = (await response.json()).status
      if (!controller.signal.aborted) setRelay(status === 'ready' || status === 'locked' || status === 'disabled' ? status : 'unavailable')
    }).catch(() => { if (!controller.signal.aborted) setRelay('unavailable') })
    return () => controller.abort()
  }, [open, suspended])
  useEffect(() => { if (open && log.current) log.current.scrollTop = log.current.scrollHeight }, [thread, result, error, busy, open])
  useEffect(() => { if (suspended) setOpen(false) }, [suspended])

  function withRequest(run: (signal: AbortSignal) => Promise<void>, failure: string) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    void run(controller.signal).catch(() => {
      if (!controller.signal.aborted) setError(failure)
    }).finally(() => {
      if (active.current === controller) active.current = null
      if (!controller.signal.aborted) setBusy(false)
    })
  }

  function addMessage(role: Message['role'], text: string) {
    setThread(current => [...current.slice(-31), { role, text }])
  }

  function unlock(event: FormEvent) {
    event.preventDefault()
    const code = unlockCode
    setUnlockCode('')
    withRequest(async signal => {
      const reply = await fetch(api + 'session', {
        signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }),
      })
      if (reply.status === 403) {
        setError('El dominio de esta página no coincide con el dominio configurado para el asistente.')
        return
      }
      if (reply.status === 503) { setRelay('disabled'); return }
      if (!reply.ok) throw new Error()
      setRelay('ready')
    }, 'No pudimos activar el asistente. Revisa el código e inténtalo de nuevo.')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const input = draft.trim()
    if (!input || relay !== 'ready' || unknown || active.current) return
    if (containsSensitiveText(input)) {
      setError('Envía solo instrucciones de prueba, sin enlaces, correos, direcciones de pago ni claves.')
      return
    }
    withRequest(async signal => {
      const fresh = await readOverview()
      if (signal.aborted) return
      const turn = buildAssistantTurn(fresh, input, crypto.randomUUID(), previous.current, result?.selectedId ?? null, memory.current)
      if (!isAssistantRequest(turn.request)) {
        setError('No pudimos interpretar el formato de esta consulta. Prueba con un mensaje más corto.')
        return
      }
      addMessage('user', input)
      setDraft('')
      const response = await fetch(api + 'messages', {
        signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(turn.request),
      })
      if (response.status === 401) {
        setRelay('locked')
        setDraft(input)
        return
      }
      if (!response.ok) throw new Error()
      const reply: unknown = await response.json()
      if (!isAssistantResponse(reply, turn.request) || reply.version !== 2) throw new Error()
      const { version: _version, request_id: _id, reply: text, ...decision } = reply
      function answer(visible: string, remembered = visible) {
        memory.current = rememberAssistantTurn(turn, remembered)
        addMessage('assistant', visible)
      }
      if (decision.intent === 'chat') { answer(text ?? initialMessage.text); return }
      if (decision.intent === 'clarify') {
        const question = text ?? questions[decision.needs ?? 'request']
        const last = turn.request.context.history.at(-1)
        answer(last?.role === 'assistant' && last.text.trim().toLowerCase() === question.trim().toLowerCase()
          ? assistantSummaries.clarifyAgain : question)
        return
      }
      if (decision.intent === 'unsupported') {
        answer(assistantSummaries.unsupported)
        return
      }
      const manualCutoff = decision.protect_through ?? (decision.intent === 'explain_payment' ? result?.protectThrough ?? null : null)
      if (decision.intent === 'suggest_cutoff') {
        setResult({ items: [], protectThrough: manualCutoff, selectedId: null, preview: null })
        previous.current = { decision, references: turn.references }
        answer(manualCutoff && manualCutoff > fresh.company.cutoff
          ? 'Puedes proteger los pendientes hasta el ' + displayDate(manualCutoff) + '. El corte todavía no cambió.'
          : 'El corte vigente ya cubre esa fecha.', assistantSummaries.cutoff)
        return
      }
      const items = decision.intent === 'explain_payment'
        ? fresh.commitments.filter(item => item.id === result?.selectedId && item.state === 'pending')
        : findAssistantPayments(fresh, decision, turn.references)
      const selectedId = items.length === 1 && decision.intent !== 'list_due' ? items[0]!.id : null
      const preview = selectedId ? await readPreview(selectedId, manualCutoff) : null
      if (signal.aborted) return
      setResult({ items, selectedId, preview, protectThrough: manualCutoff })
      if (decision.intent !== 'explain_payment') previous.current = { decision, references: turn.references }
      if (selectedId) answer(explain(preview), assistantSummaries.preview)
      else if (!items.length) answer(assistantSummaries.noItems)
      else answer(items.length === 1 ? 'Encontré 1 pago pendiente. Selecciónalo para ver el cálculo.'
        : 'Encontré ' + items.length + ' pagos pendientes. Selecciona uno para ver su cálculo.',
      assistantSummaries.results)
    }, 'No pudimos consultar al asistente. ' + manualHelp)
  }

  function inspect(item: Commitment) {
    if (unknown || !result || !data.commitments.some(row => row.id === item.id && row.state === 'pending')) return
    withRequest(async signal => {
      const preview = await readPreview(item.id, result.protectThrough)
      if (signal.aborted) return
      setResult({ ...result, selectedId: item.id, preview })
      addMessage('assistant', explain(preview))
    }, 'No pudimos consultar el cálculo de este pago.')
  }

  function applyCutoff(date: string) {
    if (unknown || !mutate || data.role !== 'admin' || date <= data.company.cutoff) return
    withRequest(async () => {
      await mutate('nexo_set_cutoff', { p_cutoff: date })
      addMessage('assistant', 'Corte actualizado al ' + displayDate(date) + '. No se ha realizado ningún pago.')
    }, 'No pudimos aplicar el corte. Vuelve a consultar antes de revisar el pago.')
  }

  function review(id: string) {
    if (unknown || !mutate || protection || selected?.id !== id || (result?.preview?.cutoff !== data.company.cutoff)) return
    withRequest(async () => {
      const proposal = await mutate<Proposal>('nexo_prepare', { p_commitment_id: id })
      setOpen(false)
      window.location.hash = '/pagos/' + proposal.id
    }, 'No pudimos preparar la propuesta. ' + manualHelp)
  }

  if (suspended) return null
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger render={<Button className="assistant-bubble" aria-label="Asistente de pagos" />}>
      <MessageCircle aria-hidden="true" />
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop className="overlay" />
      <Dialog.Popup className="sheet assistant-chat" initialFocus={close}>
        <header className="assistant-chat-header">
          <div><Dialog.Title><Sparkles aria-hidden="true" /> Asistente de pagos</Dialog.Title>
            <Dialog.Description>Solo datos de prueba. El asistente no realiza pagos.</Dialog.Description></div>
          <Dialog.Close ref={close} render={<Button variant="ghost" size="icon" aria-label="Cerrar asistente" />}>
            <X aria-hidden="true" />
          </Dialog.Close>
        </header>
        <div ref={log} className="assistant-chat-scroll">
          <div role="log" aria-label="Conversación" aria-live="polite" className="assistant-messages">
            {thread.map((message, index) => <p key={index} data-role={message.role}>
              <span className="sr-only">{message.role === 'user' ? 'Tú: ' : 'Nexo: '}</span>{message.text}
            </p>)}
          </div>
          {result && !unknown && (result.items.length > 0 || protection) && <div className="assistant-results">
            {!!result.items.length && <ul className="assistant-payments" aria-label="Pagos encontrados">
              {result.items.slice(0, 10).map(item => <li key={item.id}>
                <button type="button" aria-pressed={selected?.id === item.id} onClick={() => inspect(item)} disabled={busy}>
                  <span><strong>{data.collaborators.find(person => person.id === item.collaborator_id)?.name ?? 'Colaborador'}</strong>
                    <small>{item.concept} · {displayDate(item.due_date)}</small></span>
                  <strong>{displayAmount(item.receive_amount ?? item.amount, item.receive_currency ?? item.currency)}</strong>
                </button>
              </li>)}
            </ul>}
            {result.items.length > 10 && <p className="small-note">Se muestran 10 de {result.items.length}. Consulta la lista manual para ver los demás.</p>}
            {selected && result.preview && result.preview.cutoff === (protection ?? data.company.cutoff) && <div className="assistant-estimate">
              <dl className="terms-list">
                {([['Débito estimado', result.preview.debit], ['Reserva', result.preview.protected],
                  ['Saldo libre estimado', result.preview.free_after], ['Faltante', result.preview.shortfall]] as const)
                  .filter(([label, value]) => value !== null && (label !== 'Faltante' || value !== '0'))
                  .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayAmount(value!, result.preview!.currency)}</dd></div>)}
              </dl>
              {!result.preview.eligible && <p className="small-note">No disponible para aprobar.</p>}
              {mutate && !protection && <Button disabled={busy} onClick={() => review(selected.id)}>Revisar pago</Button>}
            </div>}
            {protection && <div className="assistant-cutoff">
              <p>Corte sugerido: <strong>{displayDate(protection)}</strong>. Todavía no se ha aplicado.</p>
              {mutate && data.role === 'admin' && <Button variant="outline" disabled={busy} onClick={() => applyCutoff(protection)}>Aplicar corte</Button>}
            </div>}
          </div>}
          {busy && <p role="status" className="small-note assistant-feedback">Consultando…</p>}
          {unknown && <p role="status" className="small-note assistant-feedback">Vuelve a consultar los datos de Nexo antes de revisar pagos.</p>}
          {error && <p role="alert" className="notice error">{error}</p>}
        </div>
        <footer className="assistant-composer">
          {relay === 'locked' && <form className="assistant-message-form" onSubmit={unlock}>
            <label htmlFor="assistant-code">Código de acceso al asistente</label>
            <div><input type="password" id="assistant-code" value={unlockCode} onChange={event => setUnlockCode(event.target.value)} maxLength={256} required />
              <Button type="submit" disabled={busy}>Activar</Button></div>
          </form>}
          {relay === 'ready' && <form className="assistant-message-form" onSubmit={submit}>
            <label htmlFor="assistant-message" className="sr-only">Mensaje</label>
            <div><input id="assistant-message" value={draft} onChange={event => setDraft(event.target.value)} maxLength={messageLimit}
              placeholder="¿Qué pagos vencen mañana?" autoComplete="off" disabled={unknown} />
              <Button size="icon" type="submit" aria-label="Enviar mensaje" disabled={!draft.trim() || busy || unknown}><ArrowUp aria-hidden="true" /></Button></div>
          </form>}
          {relay !== 'ready' && relay !== 'locked' && <p role="status" className="small-note">
            {relay === 'checking' ? 'Conectando el asistente…' : relay === 'disabled'
              ? 'El asistente está desactivado. Revisa los registros del servidor para ver qué variable falta o no es válida.'
              : 'El asistente no está disponible.'}
          </p>}
          <a className="inline-link" href="#/pagos/preparar" onClick={() => setOpen(false)}>Preparar manualmente</a>
        </footer>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>
}
