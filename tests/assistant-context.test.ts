import { expect, it } from 'vitest'
import { buildAssistantTurn, findAssistantPayments, rememberAssistantTurn } from '../src/lib/assistant-context'
import { demo } from './e2e/fixtures'

const requestId = 'a6b7562e-6e97-4f29-883c-b9e16bafce88'
const make = (message: string, previous = null) => buildAssistantTurn(demo, message, requestId, previous, null)

it('reemplaza referencias a nombres sin mandar IDs, destinos ni importes del espacio', () => {
  const { request, references } = make('¿Qué pagos de ALICIA vencen mañana?')
  expect(request.message).toBe('¿Qué pagos de P1 vencen mañana?')
  expect(request.context.person_refs).toEqual(['P1'])
  expect(references.get('P1')).toEqual(['alicia'])
  expect(JSON.stringify(request)).not.toMatch(/Alicia|destino|1000|advance|editorial/)
})

it('distingue vencimientos de un día y los acumulados hasta la fecha indicada', () => {
  const turn = make('Revisa los pagos hasta el cierre')
  const action = {
    intent: 'list_due', due_from: demo.company.cutoff, due_through: demo.company.cutoff,
    protect_through: null, person_ref: null, currency: null, needs: null,
  } as const
  expect(findAssistantPayments(demo, action, turn.references).map(item => item.id)).toEqual(['final'])
  expect(findAssistantPayments(demo, { ...action, due_from: null }, turn.references).map(item => item.id)).toEqual(['advance', 'final'])
})

it('conserva los alias y los últimos turnos sin reenviar nombres ni datos del registro', () => {
  const first = make('¿Qué pagos tiene Alicia Mora?')
  const memory = rememberAssistantTurn(first, '¿Hasta qué fecha quieres revisar?')
  const next = buildAssistantTurn(demo, 'hasta mañana, ella', requestId, null, null, memory)
  expect(next.request.context.history).toEqual([
    { role: 'user', text: '¿Qué pagos tiene P1?' },
    { role: 'assistant', text: '¿Hasta qué fecha quieres revisar?' },
  ])
  expect(next.references.get('P1')).toEqual(['alicia'])
  expect(JSON.stringify(next.request)).not.toMatch(/Alicia|alicia|1000|advance|editorial/)
})
