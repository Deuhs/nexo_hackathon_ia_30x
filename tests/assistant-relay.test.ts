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
  NEXO_ASSISTANT_WEB_ORIGIN: 'https://nexo.example', NEXO_ASSISTANT_WEB_ACCESS_CODE: 'a-private-access-code',
}

function send(handler: ReturnType<typeof createAssistantHandler>, url: string, body?: unknown, overrides: Record<string, string> = {}) {
  const headers = { host: 'nexo.example', origin: config.NEXO_ASSISTANT_WEB_ORIGIN, 'content-type': 'application/json', ...overrides }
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
  it('protege el asistente publicado y reenvía una sola solicitud con el secreto solo en el servidor', async () => {
    const forward = vi.fn(async () => Response.json(reply))
    const handler = createAssistantHandler(config, 'published', forward)
    expect(await send(handler, '/api/assistant/status')).toMatchObject({ status: 200, body: { status: 'locked' } })
    expect(await send(handler, '/api/assistant/messages', request)).toMatchObject({ status: 401 })
    expect(await send(handler, '/api/assistant/session', { code: config.NEXO_ASSISTANT_WEB_ACCESS_CODE }, { origin: 'https://other.example' })).toMatchObject({ status: 403 })
    expect(await send(handler, '/api/assistant/session', { code: 'wrong' })).toMatchObject({ status: 401 })
    expect(forward).not.toHaveBeenCalled()
    const session = await send(handler, '/api/assistant/session', { code: config.NEXO_ASSISTANT_WEB_ACCESS_CODE })
    expect(session.status).toBe(200)
    expect(session.cookie).toContain('HttpOnly; SameSite=Strict; Secure')
    const cookie = session.cookie!.split(';')[0]!
    expect(await send(handler, '/api/assistant/messages', request, { cookie })).toMatchObject({ status: 200, body: reply })
    expect(forward).toHaveBeenCalledExactlyOnceWith(config.NEXO_ASSISTANT_WEBHOOK_URL, expect.objectContaining({
      method: 'POST', redirect: 'error', body: JSON.stringify(request), headers: expect.objectContaining({
        'X-Nexo-Webhook-Token': config.NEXO_ASSISTANT_WEBHOOK_TOKEN,
      }),
    }))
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

  it('rechaza una sesión alterada e invalida las sesiones al reiniciar', async () => {
    const forward = vi.fn(async () => Response.json(reply))
    const handler = createAssistantHandler(config, 'published', forward)
    const session = await send(handler, '/api/assistant/session', { code: config.NEXO_ASSISTANT_WEB_ACCESS_CODE })
    const cookie = session.cookie!.split(';')[0]!
    const altered = cookie.slice(0, -1) + (cookie.endsWith('a') ? 'b' : 'a')
    expect(await send(handler, '/api/assistant/messages', request, { cookie: altered })).toMatchObject({ status: 401 })
    const restarted = createAssistantHandler(config, 'published', forward)
    expect(await send(restarted, '/api/assistant/messages', request, { cookie })).toMatchObject({ status: 401 })
    expect(forward).not.toHaveBeenCalled()
  })

  it('acepta una dirección HTTPS copiada de Nexo con la ruta y el hash del navegador', async () => {
    const forward = vi.fn(async () => Response.json(reply))
    const handler = createAssistantHandler({
      ...config,
      NEXO_ASSISTANT_WEBHOOK_URL: ' "' + config.NEXO_ASSISTANT_WEBHOOK_URL + '" ',
      NEXO_ASSISTANT_WEBHOOK_TOKEN: ' ' + config.NEXO_ASSISTANT_WEBHOOK_TOKEN + ' ',
      NEXO_ASSISTANT_WEB_ORIGIN: 'https://nexo.example/#/pagos/preparar',
    }, 'published', forward)
    expect(await send(handler, '/api/assistant/status')).toMatchObject({ status: 200, body: { status: 'locked' } })
    const session = await send(handler, '/api/assistant/session', { code: config.NEXO_ASSISTANT_WEB_ACCESS_CODE })
    expect(session.status).toBe(200)
    const cookie = session.cookie!.split(';')[0]!
    expect(await send(handler, '/api/assistant/messages', request, { cookie, origin: 'https://other.example' })).toMatchObject({ status: 403 })
    expect(forward).not.toHaveBeenCalled()
    expect(await send(handler, '/api/assistant/messages', request, { cookie })).toMatchObject({ status: 200, body: reply })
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
      NEXO_ASSISTANT_WEB_ORIGIN: 'https://admin:' + credential + '@nexo.example',
      NEXO_ASSISTANT_WEB_ACCESS_CODE: 'short-code',
    }, 'published', forward, report)
    expect(report).toHaveBeenCalledOnce()
    expect(report).toHaveBeenCalledWith(expect.arrayContaining([
      expect.stringContaining('NEXO_ASSISTANT_WEBHOOK_URL'),
      expect.stringContaining('NEXO_ASSISTANT_WEBHOOK_TOKEN'),
      expect.stringContaining('NEXO_ASSISTANT_WEB_ORIGIN'),
      expect.stringContaining('NEXO_ASSISTANT_WEB_ACCESS_CODE'),
    ]))
    const logged = JSON.stringify(report.mock.calls)
    expect(logged).not.toContain(credential)
    expect(logged).not.toContain(token)
    expect(logged).not.toContain('short-code')
    expect(await send(handler, '/api/assistant/status')).toMatchObject({ status: 200, body: { status: 'disabled' } })
    expect(await send(handler, '/api/assistant/messages', request)).toMatchObject({ status: 503 })
    const sameSecret = createAssistantHandler({
      ...config, NEXO_ASSISTANT_WEB_ACCESS_CODE: ' ' + config.NEXO_ASSISTANT_WEBHOOK_TOKEN + ' ',
    }, 'published', forward, report)
    expect(report).toHaveBeenLastCalledWith([expect.stringContaining('debe ser distinto')])
    expect(await send(sameSecret, '/api/assistant/status')).toMatchObject({ status: 200, body: { status: 'disabled' } })
    expect(forward).not.toHaveBeenCalled()
  })
})
