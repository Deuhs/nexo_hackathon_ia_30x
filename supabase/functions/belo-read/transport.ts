import type { BeloReadCall } from './service.ts'

const allowed = new Set(['belo_get_balances', 'belo_get_deposit_addresses', 'belo_get_transfer_networks'])
const versions = new Set(['2025-03-26', '2025-06-18', '2025-11-25'])
const maxBytes = 1024 * 1024
type Rpc = { jsonrpc?: string; id?: number; error?: unknown; result?: unknown }
const matches = (v: unknown, id: number): v is Rpc =>
  !!v && typeof v === 'object' && (v as Rpc).jsonrpc === '2.0' && (v as Rpc).id === id

async function responsePacket(response: Response, id: number): Promise<Rpc> {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('Missing MCP response')
  const mime = response.headers.get('content-type')?.split(';')[0]?.trim()
  const decoder = new TextDecoder()
  let buffer = '', size = 0
  try {
    if (mime !== 'application/json' && mime !== 'text/event-stream') throw new Error('Unsupported MCP response')
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > maxBytes) throw new Error('MCP response exceeded limit')
      buffer += decoder.decode(value, { stream: true })
      if (mime !== 'text/event-stream') continue
      for (;;) {
        const separator = /\r?\n\r?\n/.exec(buffer)
        if (!separator) break
        const event = buffer.slice(0, separator.index)
        buffer = buffer.slice(separator.index + separator[0].length)
        const data = event.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
        if (!data) continue
        const packet: unknown = JSON.parse(data)
        if (matches(packet, id)) return packet
      }
    }
    if (mime === 'application/json') {
      const packet: unknown = JSON.parse(buffer + decoder.decode())
      if (matches(packet, id)) return packet
    }
    throw new Error('No matching MCP response')
  } finally {
    await reader.cancel().catch(() => {})
  }
}

export function createMcpReadCall(settings: { url: string; token: string; fetcher?: typeof fetch }): BeloReadCall {
  const url = new URL(settings.url)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !/^\S{1,8192}$/.test(settings.token)) throw new Error('Invalid MCP connection settings')
  const fetcher = settings.fetcher ?? fetch
  return async (tool, args) => {
    if (!allowed.has(tool)) throw new Error('MCP tool not allowed')
    const headers = new Headers({
      authorization: 'Bearer ' + settings.token,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    })
    const signal = AbortSignal.timeout(12_000)
    async function post(message: object) {
      const response = await fetcher(url, { method: 'POST', headers, signal, redirect: 'error',
        body: JSON.stringify({ jsonrpc: '2.0', ...message }) })
      if (!response.ok) {
        await response.body?.cancel().catch(() => {})
        throw new Error('MCP request failed')
      }
      return response
    }
    const init = await post({ id: 1, method: 'initialize', params: {
      protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'nexo-belo-read', version: '1.0.0' },
    } })
    const initPacket = await responsePacket(init, 1)
    const version = (initPacket.result as { protocolVersion?: string } | undefined)?.protocolVersion
    if (initPacket.error || !version || !versions.has(version)) throw new Error('Unsupported MCP version')
    headers.set('mcp-protocol-version', version)
    const session = init.headers.get('mcp-session-id')
    if (session) headers.set('mcp-session-id', session)
    const ready = await post({ method: 'notifications/initialized' })
    await ready.body?.cancel()
    if (ready.status !== 202) throw new Error('MCP initialization not acknowledged')
    const packet = await responsePacket(await post({ id: 2, method: 'tools/call', params: { name: tool, arguments: args } }), 2)
    const result = packet.result as { isError?: boolean; structuredContent?: unknown; content?: unknown[] } | undefined
    if (packet.error || !result || result.isError) throw new Error('MCP tool failed')
    if (result.structuredContent !== undefined) return result.structuredContent
    const first = result.content?.length === 1 ? result.content[0] as { type?: string; text?: string } | undefined : undefined
    if (first?.type === 'text' && typeof first.text === 'string') return JSON.parse(first.text) as unknown
    throw new Error('MCP tool did not return data')
  }
}
