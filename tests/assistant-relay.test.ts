import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { createAssistantHandler } from '../server/assistant'
import { isAssistantRequest, isAssistantResponse } from '../src/lib/assistant-contract'

const request = {
  version: 1, request_id: 'a6b7562e-6e97-4f29-883c-b9e16bafce88', message: 'Revisa lo de hoy sin tocar la reserva del viernes',
  calendar: { time_zone: 'America/Bogota', today: '2026-11-30', tomorrow: '2026-12-01', friday: '2026-12-04' },
  context: { previous: null, has_selected_payment: false, person_refs: ['P1'], currencies: ['USDC'] },
}
const decision = {
  intent: 'review_payments', due_from: null, due_through: '2026-11-30', protect_through: '2026-12-04',
  person_ref: 'P1', currency: null, needs: null,
}
const reply = { version: 1, request_id: request.request_id, ...decision }
const config = {
  NEXO_ASSISTANT_WEBHOOK_URL: 'https://workflow.example/webhook/nexo-app', NEXO_ASSISTANT_WEBHOOK_TOKEN: 'a-private-webhook-token',
  VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_assistant_test',
}
const companyId = '1074ccd7-23be-4d55-9e01-2aba8efb9d51'
const login = { authorization: 'Bearer test.session.jwt', 'x-nexo-company-id': companyId }

function send(handler: ReturnType<typeof createAssistantHandler>, url: string, body?: unknown, overrides: Record<string, string> = {}) {
  const headers = { host: 'nexo.example', origin: 'https://nexo.example', 'content-type': 'application/json', ...overrides }
  const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), {
    url, headers, method: body === undefined ? 'GET' : 'POST', socket: { remoteAddress: '127.0.0.1' },
  }) as unknown as IncomingMessage
  return new Promise<{ status: number; body: unknown; cookie?: string }>((resolve, reject) => {
    const res = {
      writeHead(status: number, headers: Record<string, string>) { this.status = status; this.cookie = headers['set-cookie'] },
      status: 0, cookie: undefined as string | undefined,
      end(json: string) { resolve({ status: this.status, body: JSON.parse(json), cookie: this.cookie }) },
    }
    void handler(req, res as unknown as ServerResponse, () => reject(new Error('No relay route')))
  })
}

describe('contrato del asistente', () => {
  it('acepta el contrato v1 y rechaza datos extra, fechas inválidas y referencias fuera de contexto', () => {
    expect(isAssistantRequest(request)).toBe(true)
    expect(isAssistantRequest({ ...request, balance: '1000' })).toBe(false)
    expect(isAssistantRequest({ ...request, message: 'Mi correo es alicia@example.net' })).toBe(false)
    if (!isAssistantRequest(request)) throw new Error('Invalid fixture')
    expect(isAssistantResponse(reply, request)).toBe(true)
    expect(isAssistantResponse({ ...reply, due_through: '2026-02-31' }, request)).toBe(false)
    expect(isAssistantResponse({ ...reply, person_ref: 'P9' }, request)).toBe(false)
    expect(isAssistantResponse({ ...reply, intent: 'approve_payment' }, request)).toBe(false)
    expect(isAssistantResponse({ ...reply, request_id: 'other' }, request)).toBe(false)
  })
})

describe('webhook del asistente', () => {
  it('reutiliza el mismo webhook en local y en la web sin un segundo código de acceso', async () => {
    const forward = vi.fn(async () => Response.json(reply))
    const membership = vi.fn(async () => Response.json([{ role: 'member' }]))
    const handler = createAssistantHandler(config, 'published', forward, undefined, membership)
    expect(await send(handler, '/api/assistant/status')).toMatchObject({ status: 200, body: { status: 'locked' } })
    expect(await send(handler, '/api/assistant/messages', request)).toMatchObject({ status: 401 })
    expect(await send(handler, '/api/assistant/session', { code: config.NEXO_ASSISTANT_WEBHOOK_TOKEN })).toMatchObject({ status: 404 })
    expect(forward).not.toHaveBeenCalled()
    expect(membership).not.toHaveBeenCalled()
    expect(await send(handler, '/api/assistant/status', undefined, login)).toMatchObject({ status: 200, body: { status: 'ready' }, cookie: undefined })
    expect(await send(handler, '/api/assistant/messages', request, login)).toMatchObject({ status: 200, body: reply })
    expect(membership).toHaveBeenLastCalledWith(config.VITE_SUPABASE_URL + '/rest/v1/company_members?company_id=eq.' + companyId + '&select=role', expect.objectContaining({
      redirect: 'error', headers: { apikey: config.VITE_SUPABASE_PUBLISHABLE_KEY, authorization: login.authorization, accept: 'application/json' },
    }))
    const local = createAssistantHandler({
      NEXO_ASSISTANT_WEBHOOK_URL: config.NEXO_ASSISTANT_WEBHOOK_URL, NEXO_ASSISTANT_WEBHOOK_TOKEN: config.NEXO_ASSISTANT_WEBHOOK_TOKEN,
    }, 'local', forward, undefined, membership)
    const loopback = { origin: 'http://127.0.0.1:5173', host: '127.0.0.1:5173' }
    expect(await send(local, '/api/assistant/messages', request, { ...loopback, origin: 'https://other.example' })).toMatchObject({ status: 403 })
    expect(await send(local, '/api/assistant/messages', request, loopback)).toMatchObject({ status: 200, body: reply })
    expect(membership).toHaveBeenCalledTimes(2)
    expect(forward).toHaveBeenCalledTimes(2)
    const downstream = [config.NEXO_ASSISTANT_WEBHOOK_URL, expect.objectContaining({
      method: 'POST', redirect: 'error', body: JSON.stringify(request), headers: expect.objectContaining({
        'X-Nexo-Webhook-Token': config.NEXO_ASSISTANT_WEBHOOK_TOKEN,
      }),
    })]
    expect(forward).toHaveBeenNthCalledWith(1, ...downstream)
    expect(forward).toHaveBeenNthCalledWith(2, ...downstream)
    expect(JSON.stringify(forward.mock.calls)).not.toContain(login.authorization)
    expect(JSON.stringify(forward.mock.calls)).not.toContain(companyId)
  })

  it('queda desactivado sin configuración y no reintenta fallos del webhook', async () => {
    const forward = vi.fn(async () => Response.json({ ...reply, amount: '650' }))
    const local = { origin: 'http://127.0.0.1:5173', host: '127.0.0.1:5173' }
    const disabled = createAssistantHandler({}, 'local', forward)
    expect(await send(disabled, '/api/assistant/messages', request, local)).toMatchObject({ status: 503 })
    const handler = createAssistantHandler(config, 'local', forward)
    expect(await send(handler, '/api/assistant/messages', { ...request, payment_id: '123' }, local)).toMatchObject({ status: 400 })
    expect(await send(handler, '/api/assistant/messages', request, local)).toMatchObject({ status: 502, body: { error: 'invalid_response' } })
    expect(forward).toHaveBeenCalledTimes(1)
    forward.mockRejectedValueOnce(new DOMException('time', 'TimeoutError'))
    expect(await send(handler, '/api/assistant/messages', request, local)).toMatchObject({ status: 504, body: { error: 'timeout' } })
    expect(forward).toHaveBeenCalledTimes(2)
  })

  it('cierra el acceso cuando la sesión no es válida, no pertenece a la empresa o falla la validación', async () => {
    const forward = vi.fn(async () => Response.json(reply))
    const membership = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json([]))
      .mockRejectedValueOnce(new Error('network failure'))
    const handler = createAssistantHandler(config, 'published', forward, undefined, membership)
    expect(await send(handler, '/api/assistant/messages', request, { ...login, 'sec-fetch-site': 'cross-site' })).toMatchObject({ status: 403 })
    expect(await send(handler, '/api/assistant/messages', request, { ...login, 'x-nexo-company-id': 'not-a-company' })).toMatchObject({ status: 401 })
    expect(await send(handler, '/api/assistant/messages', request, { authorization: 'Bearer ' + config.NEXO_ASSISTANT_WEBHOOK_TOKEN, 'x-nexo-company-id': companyId })).toMatchObject({ status: 401 })
    expect(membership).not.toHaveBeenCalled()
    expect(await send(handler, '/api/assistant/messages', request, login)).toMatchObject({ status: 401 })
    expect(await send(handler, '/api/assistant/messages', request, login)).toMatchObject({ status: 401 })
    expect(await send(handler, '/api/assistant/messages', request, login)).toMatchObject({ status: 503, body: { error: 'auth_unavailable' } })
    expect(forward).not.toHaveBeenCalled()
  })

  it('ignora las variables web antiguas aunque tengan el mismo valor y conserva la normalización del webhook', async () => {
    const forward = vi.fn(async () => Response.json(reply))
    const membership = vi.fn(async () => Response.json([{ role: 'admin' }]))
    const report = vi.fn()
    const handler = createAssistantHandler({
      ...config,
      NEXO_ASSISTANT_WEBHOOK_URL: ' "' + config.NEXO_ASSISTANT_WEBHOOK_URL + '" ',
      NEXO_ASSISTANT_WEBHOOK_TOKEN: ' ' + config.NEXO_ASSISTANT_WEBHOOK_TOKEN + ' ',
      NEXO_ASSISTANT_WEB_ORIGIN: 'ignored',
      NEXO_ASSISTANT_WEB_ACCESS_CODE: config.NEXO_ASSISTANT_WEBHOOK_TOKEN,
    }, 'published', forward, report, membership)
    expect(report).toHaveBeenCalledWith([])
    expect(await send(handler, '/api/assistant/messages', request, login)).toMatchObject({ status: 200, body: reply })
    expect(forward).toHaveBeenCalledExactlyOnceWith(config.NEXO_ASSISTANT_WEBHOOK_URL, expect.objectContaining({
      headers: expect.objectContaining({ 'X-Nexo-Webhook-Token': config.NEXO_ASSISTANT_WEBHOOK_TOKEN }),
    }))
  })

  it('identifica valores inválidos al iniciar sin enviar diagnósticos al navegador ni exponer secretos', async () => {
    const report = vi.fn()
    const forward = vi.fn(async () => Response.json(reply))
    const credential = 'sensitive-origin-password'
    const token = 'a secret with spaces'
    const handler = createAssistantHandler({
      NEXO_ASSISTANT_WEBHOOK_TOKEN: token,
      VITE_SUPABASE_URL: 'https://admin:' + credential + '@nexo.example',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_private-key',
    }, 'published', forward, report)
    expect(report).toHaveBeenCalledOnce()
    expect(report).toHaveBeenCalledWith(expect.arrayContaining([
      expect.stringContaining('NEXO_ASSISTANT_WEBHOOK_URL'),
      expect.stringContaining('NEXO_ASSISTANT_WEBHOOK_TOKEN'),
      expect.stringContaining('VITE_SUPABASE_URL'),
      expect.stringContaining('VITE_SUPABASE_PUBLISHABLE_KEY'),
    ]))
    const logged = JSON.stringify(report.mock.calls)
    expect(logged).not.toContain(credential)
    expect(logged).not.toContain(token)
    expect(logged).not.toContain('sb_secret_private-key')
    expect(await send(handler, '/api/assistant/status')).toMatchObject({ status: 200, body: { status: 'disabled' } })
    expect(await send(handler, '/api/assistant/messages', request)).toMatchObject({ status: 503 })
    expect(forward).not.toHaveBeenCalled()
  })
})
