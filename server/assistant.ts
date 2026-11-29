import type { IncomingMessage, ServerResponse } from 'node:http'
import { isAssistantRequest, isAssistantResponse } from '../src/lib/assistant-contract.ts'

const basePath = '/api/assistant/'
const limit = 8192

function send(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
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

function hostedSupabase(value: string | undefined) {
  const url = httpsUrlOf(value)
  return url && /^[a-z]{20}\.supabase\.co$/.test(url.hostname)
    && !url.port && url.pathname === '/' && !url.search && !url.hash ? url : null
}

function isPublicSupabaseKey(key: string) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false
  try { return JSON.parse(Buffer.from(key.split('.')[1]!, 'base64url').toString('utf8')).role === 'anon' }
  catch { return false }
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
  reportConfiguration?: (issues: readonly string[]) => void, lookup: typeof fetch = fetch,
) {
  const endpoint = httpsUrlOf(env.NEXO_ASSISTANT_WEBHOOK_URL)
  const token = env.NEXO_ASSISTANT_WEBHOOK_TOKEN?.trim() ?? ''
  const local = mode === 'local'
  const project = local ? null : hostedSupabase(env.VITE_SUPABASE_URL)
  const publicKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
  const issues: string[] = []
  if (!endpoint || endpoint.hash) issues.push('NEXO_ASSISTANT_WEBHOOK_URL debe ser una URL HTTPS sin credenciales ni fragmento')
  if (!/^[!-~]{16,512}$/.test(token)) issues.push('NEXO_ASSISTANT_WEBHOOK_TOKEN debe tener entre 16 y 512 caracteres sin espacios')
  if (!local) {
    if (!project) issues.push('VITE_SUPABASE_URL debe ser la URL HTTPS del proyecto de Supabase')
    if (!isPublicSupabaseKey(publicKey)) issues.push('VITE_SUPABASE_PUBLISHABLE_KEY debe ser una clave pública o anon')
  }
  // The logs receive only variable names and rules, never the values.
  reportConfiguration?.(issues)
  const ready = issues.length === 0
  const allowedMessages = rate(60)

  function allowedOrigin(req: IncomingMessage) {
    // The published endpoint uses explicit bearer authorization, not ambient cookies.
    if (!local) return !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'
    return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
      && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(req.headers.host ?? '')
      && req.headers.origin === 'http://' + req.headers.host
  }

  async function access(req: IncomingMessage): Promise<'ready' | 'locked' | 'unavailable'> {
    if (local) return 'ready'
    const { authorization, 'x-nexo-company-id': companyId } = req.headers
    if (!project || !authorization || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)
      || typeof companyId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(companyId)) return 'locked'
    const url = new URL('/rest/v1/company_members', project)
    url.searchParams.set('company_id', 'eq.' + companyId)
    url.searchParams.set('select', 'role')
    try {
      // PostgREST verifies the session; memberships_self limits rows to the signed-in user.
      const response = await lookup(url.href, {
        headers: { apikey: publicKey, authorization, accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(5_000),
      })
      if (!response.ok) {
        await response.body?.cancel()
        return response.status === 401 || response.status === 403 ? 'locked' : 'unavailable'
      }
      const rows = await readReply(response)
      if (!Array.isArray(rows)) return 'unavailable'
      return rows.length === 1 && (rows[0]?.role === 'admin' || rows[0]?.role === 'member') ? 'ready' : 'locked'
    } catch { return 'unavailable' }
  }

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = req.url?.split('?', 1)[0]
    if (!path?.startsWith(basePath)) return next()
    const action = path.slice(basePath.length)
    if (action === 'status' && req.method === 'GET') {
      return send(res, 200, { status: !ready ? 'disabled' : !local && !allowedOrigin(req) ? 'locked' : await access(req) })
    }
    if (action !== 'messages') return send(res, 404, { error: 'not_found' })
    if (req.method !== 'POST') return send(res, 405, { error: 'method' })
    if (!ready || !endpoint) return send(res, 503, { error: 'disabled' })
    if (!allowedOrigin(req)) return send(res, 403, { error: 'origin' })
    if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return send(res, 415, { error: 'content_type' })
    }
    const status = await access(req)
    if (status === 'locked') return send(res, 401, { error: 'locked' })
    if (status === 'unavailable') return send(res, 503, { error: 'auth_unavailable' })
    let body: unknown
    try { body = await readInput(req) } catch { return send(res, 400, { error: 'invalid_request' }) }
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
