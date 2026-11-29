import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const createClient = vi.hoisted(() => vi.fn(() => ({ auth: {} })))
vi.mock('@supabase/supabase-js', () => ({ createClient }))

const cloudUrl = 'https://abcdefghijklmnopqrst.supabase.co'
const publishableKey = 'sb_publishable_test'

function configure(url: string, key = publishableKey) {
  vi.stubEnv('VITE_SUPABASE_URL', url)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', key)
}

async function loadConnection() {
  return (await import('../src/lib/local-supabase')).connectLocal
}

beforeEach(() => {
  vi.resetModules()
  createClient.mockClear()
})

afterEach(() => vi.unstubAllEnvs())

describe('Supabase connection settings', () => {
  it.each([cloudUrl, 'https://bcdefghijklmnopqrstu.supabase.co'])('opens %s with a project-scoped session', async url => {
    configure(url)
    const connect = await loadConnection()

    expect(connect()).not.toBeNull()
    expect(createClient).toHaveBeenCalledExactlyOnceWith(url, publishableKey, {
      auth: { storageKey: `nexo-cloud-session:${new URL(url).hostname}` },
    })
  })

  it('keeps the existing local session and legacy anon key support', async () => {
    const url = 'http://127.0.0.1:55421'
    const anonKey = `header.${btoa(JSON.stringify({ role: 'anon' }))}.signature`
    configure(url, anonKey)
    const connect = await loadConnection()

    expect(connect()).not.toBeNull()
    expect(createClient).toHaveBeenCalledExactlyOnceWith(url, anonKey, {
      auth: { storageKey: 'nexo-local-session' },
    })
  })

  it('leaves the browser demo unconfigured when both variables are empty', async () => {
    configure('', '')
    const connect = await loadConnection()

    expect(connect()).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('rejects a partial configuration before creating the client', async () => {
    configure(cloudUrl, '')
    const connect = await loadConnection()

    expect(connect).toThrow(/Completa la URL/)
    expect(createClient).not.toHaveBeenCalled()
  })

  it.each([
    'http://abcdefghijklmnopqrst.supabase.co',
    'https://abcdefghijklmnopqrst.supabase.co:8443',
    'https://abcdefghijklmnopqrst.supabase.co.example.test',
    'https://example.test',
    'https://user@abcdefghijklmnopqrst.supabase.co',
    `${cloudUrl}/rest/v1`,
    `${cloudUrl}?mode=test`,
    `${cloudUrl}#test`,
  ])('rejects unsupported endpoints before creating the client: %s', async url => {
    configure(url)
    const connect = await loadConnection()

    expect(connect).toThrow()
    expect(createClient).not.toHaveBeenCalled()
  })

  it.each([
    'sb_secret_test',
    `header.${btoa(JSON.stringify({ role: 'service_role' }))}.signature`,
  ])('rejects privileged keys before creating the client: %s', async key => {
    configure('http://localhost:55421', key)
    const connect = await loadConnection()

    expect(connect).toThrow(/clave pública o anon/)
    expect(createClient).not.toHaveBeenCalled()
  })
})
