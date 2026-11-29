import { expect, test } from '@playwright/test'
import { demo, type Overview } from '../../src/lib/model'

test('guarda la moneda de presentación y mantiene los saldos separados', async ({ page }) => {
  const user = { id: 'funding-test-admin', aud: 'authenticated', role: 'authenticated', email: 'admin@nexo.example', created_at: '2026-11-27T00:00:00Z' }
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: user.id, role: user.role, exp: expires }), 'fixture'].join('.')
  let preference: string | null = null
  let beloAvailable = true
  await page.route('https://api.belo.app/public/price', route => {
    expect(route.request().headers().authorization).toBeUndefined()
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' },
      json: [{ pairCode: 'COLt/ARS', bid: '1.25', ask: '1.3' }] })
  })
  const headers = {
    'access-control-allow-origin': 'http://127.0.0.1:5183',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'apikey,authorization,x-client-info,content-type,prefer,accept,accept-profile,content-profile,x-supabase-api-version',
  }
  await page.route('http://127.0.0.1:54321/**', async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    let json: unknown
    switch (new URL(req.url()).pathname) {
      case '/auth/v1/token':
        json = { access_token: token, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, expires_at: expires, user }
        break
      case '/rest/v1/companies': json = [{ id: demo.company.id }]; break
      case '/rest/v1/rpc/nexo_overview':
        json = { ...demo, role: 'admin', company: { ...demo.company, base_currency: preference },
          funds: [...demo.funds, { currency: 'EUR', balance: '20', reserved: '0', free: '20' }] } satisfies Overview
        break
      case '/rest/v1/rpc/nexo_set_base_currency':
        expect(req.postDataJSON()).toEqual({ p_company_id: demo.company.id, p_currency: 'EUR' })
        preference = 'EUR'; json = null; break
      case '/functions/v1/belo-read': {
        const body = req.postDataJSON()
        expect(body.companyId).toBe(demo.company.id)
        if (!beloAvailable) return route.fulfill({ status: 503, headers, json: { source: 'belo', status: 'unavailable' } })
        if (body.action === 'balances') json = { source: 'belo', status: 'available', balances: [
          { currency: 'COLt', available: '123', decimals: 0, annualRatePercent: null },
        ] }
        else {
          expect(body).toMatchObject({ action: 'deposits', currency: 'COLt' })
          json = { source: 'belo', status: 'available', deposits: [{ currency: 'COLt', network: 'BASE', address: 'solo-prueba-no-utilizable' }] }
        }
        break
      }
      default: return route.fulfill({ status: 404, headers, json: { message: 'Unknown test route' } })
    }
    return route.fulfill({ headers, json })
  })
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(user.email)
  await page.getByLabel('Contraseña').fill('browser-fixture')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByTestId('free-balance')).toHaveText('300 USDC')
  await page.getByRole('link', { name: 'Fondos', exact: true }).click()
  await expect(page.getByText('Fuente: simulador local.')).toBeVisible()
  const currency = page.getByLabel('Moneda base de la empresa')
  await currency.selectOption('EUR')
  await page.getByRole('button', { name: 'Guardar moneda base' }).click()
  await expect(page.getByText('Moneda base guardada.')).toBeVisible()
  await expect(page.getByText('1.000 USDC', { exact: true })).toBeVisible()
  await page.reload()
  await expect(currency).toHaveValue('EUR')
  await page.getByRole('link', { name: 'Inicio', exact: true }).click()
  await expect(page.getByTestId('free-balance')).toHaveText('20 EUR')
  await page.getByRole('link', { name: 'Fondos', exact: true }).click()
  const belo = page.getByRole('region', { name: 'Cuenta de belo' })
  await belo.getByRole('button', { name: 'Consultar belo' }).click()
  await expect(belo.getByText('123 COLt', { exact: true })).toBeVisible()
  await belo.getByRole('button', { name: 'Ver datos de depósito de COLt' }).click()
  await expect(belo.getByText('solo-prueba-no-utilizable')).toBeVisible()
  beloAvailable = false
  await belo.getByRole('button', { name: 'Consultar belo' }).click()
  await expect(belo.getByText('No disponible', { exact: true })).toBeVisible()
  await expect(belo.getByText('123 COLt', { exact: true })).toHaveCount(0)
  await expect(belo.getByText('solo-prueba-no-utilizable')).toHaveCount(0)
  await belo.getByRole('button', { name: 'Consultar precio de referencia' }).click()
  await expect(belo.getByText('No es una cotización aprobable.', { exact: false })).toBeVisible()
  await expect(belo.getByText('Compra: 1,3 ARS', { exact: false })).toBeVisible()
})
