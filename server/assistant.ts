import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isAssistantRequest, isAssistantResponse } from '../src/lib/assistant-contract.ts'

const basePath = '/api/assistant/'
const cookieName = 'nexo_assistant_session'
const limit = 8192
const sessionSeconds = 8 * 3600

function send(res: ServerResponse, status: number, body: object, cookie?: string) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff', ...(cookie ? { 'set-cookie': cookie } : {}),
  })
  res.end(JSON.stringify(body))
}

function httpsUrlOf(value: string | undefined) {
  // A URL cannot contain a literal enclosing quote; env editors can preserve one.
  const text = value?.trim().replace(/^(['"])(.*)\1$/, '$2').trim() ?? ''
  try {
    const url = new URL(text)
    return url.protocol === 'https:' && !url.username && !url.password ? url : null
  } catch { return null }
}

function safeEqual(a: string, b: string, key: Buffer) {
  const digest = (value: string) => createHmac('sha256', key).update(value).digest()
  return timingSafeEqual(digest(a), digest(b))
}

function rate(max: number) {
  let reset = 0
  let count = 0
  return () => {
    if (Date.now() >= reset) { reset = Date.now() + 60_000; count = 0 }
    return ++count <= max
  }
}

async function readInput(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk)
    if ((size += bytes.length) > limit) { req.resume(); throw new Error('Input too large') }
    chunks.push(bytes)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function readReply(response: Response): Promise<unknown> {
  if (!response.headers.get('content-type')?.toLowerCase().startsWith('application/json') || !response.body) return null
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if ((size += value.length) > limit) { await reader.cancel(); return null }
      text += decoder.decode(value, { stream: true })
    }
    try { return JSON.parse(text + decoder.decode()) } catch { return null }
  } finally { reader.releaseLock() }
}

export function createAssistantHandler(
  env: Record<string, string | undefined>, mode: 'local' | 'published', forward: typeof fetch = fetch,
  reportConfiguration?: (issues: readonly string[]) => void,
) {
  const endpoint = httpsUrlOf(env.NEXO_ASSISTANT_WEBHOOK_URL)
  const token = env.NEXO_ASSISTANT_WEBHOOK_TOKEN?.trim() ?? ''
  const publishedOrigin = httpsUrlOf(env.NEXO_ASSISTANT_WEB_ORIGIN)?.origin
  const accessCode = env.NEXO_ASSISTANT_WEB_ACCESS_CODE ?? ''
  const local = mode === 'local'
  const issues: string[] = []
  if (!endpoint || endpoint.hash) issues.push('NEXO_ASSISTANT_WEBHOOK_URL debe ser una URL HTTPS sin credenciales ni fragmento')
  if (!/^[!-~]{16,512}$/.test(token)) issues.push('NEXO_ASSISTANT_WEBHOOK_TOKEN debe tener entre 16 y 512 caracteres sin espacios')
  if (!local) {
    if (!publishedOrigin) issues.push('NEXO_ASSISTANT_WEB_ORIGIN debe ser una URL HTTPS pública de Nexo sin credenciales')
    if (!accessCode.trim() || accessCode.length < 16 || accessCode.length > 256) {
      issues.push('NEXO_ASSISTANT_WEB_ACCESS_CODE debe tener entre 16 y 256 caracteres')
    } else if (accessCode.trim() === token) {
      issues.push('NEXO_ASSISTANT_WEB_ACCESS_CODE debe ser distinto de NEXO_ASSISTANT_WEBHOOK_TOKEN')
    }
  }
  // The logs receive only variable names and rules, never the values.
  reportConfiguration?.(issues)
  const ready = issues.length === 0
  const allowedAttempts = rate(10)
  const allowedMessages = rate(60)
  const temporaryKey = randomBytes(32)
  const sign = (payload: string) => createHmac('sha256', temporaryKey).update(payload).digest('base64url')

  function allowedOrigin(req: IncomingMessage) {
    if (!local) return req.headers.origin === publishedOrigin
    return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
      && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(req.headers.host ?? '')
      && req.headers.origin === 'http://' + req.headers.host
  }

  function authorized(req: IncomingMessage) {
    if (local) return true
    const raw = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(cookieName + '='))
    const value = raw?.slice(cookieName.length + 1) ?? ''
    const match = /^(\d{10}\.[A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(value)
    return !!match?.[1] && !!match[2] && Number(match[1].split('.')[0]) > Date.now() / 1000
      && safeEqual(match[2], sign(match[1]), temporaryKey)
  }

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = req.url?.split('?', 1)[0]
    if (!path?.startsWith(basePath)) return next()
    const action = path.slice(basePath.length)
    if (action === 'status' && req.method === 'GET') {
      return send(res, 200, { status: !ready ? 'disabled' : authorized(req) ? 'ready' : 'locked' })
    }
    if (!(action === 'messages' || action === 'session')) return send(res, 404, { error: 'not_found' })
    if (req.method !== 'POST') return send(res, 405, { error: 'method' })
    if (!ready || !endpoint) return send(res, 503, { error: 'disabled' })
    if (!allowedOrigin(req)) return send(res, 403, { error: 'origin' })
    if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return send(res, 415, { error: 'content_type' })
    }
    if (action === 'messages' && !authorized(req)) return send(res, 401, { error: 'locked' })
    if (action === 'session' && (local || !allowedAttempts())) return send(res, local ? 404 : 429, { error: local ? 'not_found' : 'rate' })
    let body: unknown
    try { body = await readInput(req) } catch { return send(res, 400, { error: 'invalid_request' }) }
    if (action === 'session') {
      if (!body || typeof body !== 'object' || Object.keys(body).length !== 1 || !('code' in body)
        || typeof body.code !== 'string' || body.code.length > 256 || !safeEqual(body.code, accessCode, temporaryKey)) {
        return send(res, 401, { error: 'locked' })
      }
      const payload = Math.floor(Date.now() / 1000 + sessionSeconds) + '.' + randomBytes(16).toString('base64url')
      return send(res, 200, { status: 'ready' }, cookieName + '=' + payload + '.' + sign(payload)
        + '; Path=/api/assistant/; Max-Age=' + sessionSeconds + '; HttpOnly; SameSite=Strict; Secure')
    }
    if (!isAssistantRequest(body)) return send(res, 400, { error: 'invalid_request' })
    if (!allowedMessages()) return send(res, 429, { error: 'rate' })
    const signal = AbortSignal.timeout(15_000)
    try {
      const result = await forward(endpoint.href, {
        method: 'POST', redirect: 'error', signal,
        headers: { 'content-type': 'application/json', accept: 'application/json', 'X-Nexo-Webhook-Token': token },
        body: JSON.stringify(body),
      })
      if (!result.ok) {
        await result.body?.cancel()
        return send(res, 502, { error: 'upstream' })
      }
      const reply = await readReply(result)
      return isAssistantResponse(reply, body) ? send(res, 200, reply) : send(res, 502, { error: 'invalid_response' })
    } catch (error) {
      return signal.aborted || (error instanceof Error && error.name === 'TimeoutError')
        ? send(res, 504, { error: 'timeout' }) : send(res, 502, { error: 'upstream' })
    }
  }
}
