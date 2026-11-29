import { expect, it, vi } from 'vitest'
import { createMcpReadCall } from '../supabase/functions/belo-read/transport'

it('negocia una sesión HTTP de MCP y ejecuta solo una lectura permitida', async () => {
  const upstream = vi.fn<typeof fetch>(async (_url, init) => {
    const body = JSON.parse(String(init?.body))
    expect(init?.redirect).toBe('error')
    const headers = new Headers(init?.headers)
    expect(headers.get('authorization')).toBe('Bearer test-mcp-key')
    if (body.method === 'initialize') return Response.json({ jsonrpc: '2.0', id: body.id,
      result: { protocolVersion: '2025-11-25' },
    }, { headers: { 'mcp-session-id': 'test-session' } })
    expect(headers.get('mcp-session-id')).toBe('test-session')
    expect(headers.get('mcp-protocol-version')).toBe('2025-11-25')
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 })
    expect(body).toMatchObject({ method: 'tools/call', params: { name: 'belo_get_transfer_networks', arguments: { currency: 'COLt' } } })
    return new Response('data: ' + JSON.stringify({
      jsonrpc: '2.0', id: body.id, result: { structuredContent: { currency: 'COLt', networks: [] } },
    }) + '\n\n', { headers: { 'content-type': 'text/event-stream' } })
  })
  const read = createMcpReadCall({ url: 'https://mcp.example.test/read', token: 'test-mcp-key', fetcher: upstream })
  expect(await read('belo_get_transfer_networks', { currency: 'COLt' })).toEqual({ currency: 'COLt', networks: [] })
  expect(upstream).toHaveBeenCalledTimes(3)
  await expect(read('belo_confirm_transfer' as never, {})).rejects.toThrow()
  expect(upstream).toHaveBeenCalledTimes(3)
})

it('no contacta un destino sin HTTPS ni acepta un error de herramienta como datos', async () => {
  const upstream = vi.fn<typeof fetch>()
  expect(() => createMcpReadCall({ url: 'http://mcp.example.test/read', token: 'test-key', fetcher: upstream })).toThrow()
  expect(upstream).not.toHaveBeenCalled()
  upstream.mockResolvedValueOnce(Response.json({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-11-25' } }))
    .mockResolvedValueOnce(new Response(null, { status: 202 }))
    .mockResolvedValueOnce(Response.json({ jsonrpc: '2.0', id: 2, result: { isError: true, structuredContent: { data: [] } } }))
  const read = createMcpReadCall({ url: 'https://mcp.example.test/read', token: 'test-key', fetcher: upstream })
  await expect(read('belo_get_balances', {})).rejects.toThrow()
})
