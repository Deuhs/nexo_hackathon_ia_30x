import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isAssistantRequest, isAssistantResponse } from '../src/lib/assistant-contract'

const load = (file: string) => JSON.parse(readFileSync(new URL('../integrations/n8n/' + file, import.meta.url), 'utf8'))
const flow = load('nexo-assistant.n8n.json')
const request = load('request.example.json')
const response = load('response.example.json')

function runCode(name: string, json: unknown, input = request) {
  const code = flow.nodes.find((node: { name: string }) => node.name === name).parameters.jsCode
  const result = new Function('$input', '$', code)(
    { first: () => ({ json }) }, () => ({ first: () => ({ json: { request: input } }) }),
  )
  return result[0].json
}

describe('exportación importable de n8n', () => {
  it('conecta los nodos sin credenciales, con recepción autenticada y errores explícitos', () => {
    expect(flow.active).toBe(false)
    expect(flow.settings).toMatchObject({ saveDataErrorExecution: 'none', saveDataSuccessExecution: 'none', saveManualExecutions: false })
    const ids = new Set(flow.nodes.map((node: { name: string }) => node.name))
    expect(ids.size).toBe(flow.nodes.length)
    for (const [name, ports] of Object.entries(flow.connections)) {
      expect(ids.has(name)).toBe(true)
      const outputs = Object.values(ports as Record<string, { node: string }[][]>).flat(2)
      for (const target of outputs) expect(ids.has(target.node)).toBe(true)
    }
    expect(flow.nodes.every((node: { credentials?: object }) => !node.credentials)).toBe(true)
    expect(flow.nodes[0].parameters).toMatchObject({ httpMethod: 'POST', path: 'nexo-app', authentication: 'headerAuth' })
  })

  it('aplica el mismo contrato a los JSON de ejemplo y al código que ejecuta n8n', () => {
    expect(isAssistantRequest(request)).toBe(true)
    expect(isAssistantResponse(response, request)).toBe(true)
    expect(runCode('Validar entrada', { body: request })).toEqual({ valid: true, request })
    expect(runCode('Validar entrada', { body: { ...request, provider_token: 'not allowed' } })).toEqual({ valid: false })
    const { version: _version, request_id: _id, ...decision } = response
    expect(runCode('Validar decisión', { output: decision })).toEqual({ code: 200, body: response })
    expect(runCode('Validar decisión', { text: JSON.stringify({ output: decision }) })).toEqual({ code: 200, body: response })
    expect(runCode('Validar decisión', { output: { ...decision, intent: 'execute_transfer' } }))
      .toEqual({ code: 502, body: { error: 'invalid_model_output' } })
  })
})
